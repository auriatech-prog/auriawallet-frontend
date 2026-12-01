import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SESClient, SendEmailCommand } from "@aws-sdk/client-ses";

interface ReceiptRequestBody {
  transactionId: string;
  recipientEmail: string;
  subject: string;
  text: string;
  html: string;
}

const sesClient = new SESClient({
  region: process.env.AWS_REGION,
  credentials:
    process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
      ? {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        }
      : undefined,
});

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parseBody(rawBody: unknown): Partial<ReceiptRequestBody> | undefined {
  if (typeof rawBody === "string") {
    try {
      return JSON.parse(rawBody) as Partial<ReceiptRequestBody>;
    } catch {
      return undefined;
    }
  }
  if (rawBody && typeof rawBody === "object") {
    return rawBody as Partial<ReceiptRequestBody>;
  }
  return undefined;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  // 1. Validar el secreto Bearer
  const expectedSecret = process.env.RECEIPT_FUNCTION_SECRET;
  const authHeader = req.headers.authorization;
  const token =
    typeof authHeader === "string" && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";

  if (!expectedSecret || token !== expectedSecret) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  // 2. Validar el body (los 5 campos de texto obligatorios)
  const body = parseBody(req.body);

  if (
    !body ||
    !isNonEmptyString(body.transactionId) ||
    !isNonEmptyString(body.recipientEmail) ||
    !isNonEmptyString(body.subject) ||
    !isNonEmptyString(body.text) ||
    !isNonEmptyString(body.html)
  ) {
    return res.status(400).json({ error: "Invalid request body" });
  }

  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!fromEmail || !process.env.AWS_REGION) {
    return res.status(500).json({ error: "SES server configuration missing" });
  }

  // 3. Enviar email vía AWS SES
  try {
    const command = new SendEmailCommand({
      Source: fromEmail,
      Destination: {
        ToAddresses: [body.recipientEmail.trim()],
      },
      Message: {
        Subject: {
          Data: body.subject,
          Charset: "UTF-8",
        },
        Body: {
          Text: {
            Data: body.text,
            Charset: "UTF-8",
          },
          Html: {
            Data: body.html,
            Charset: "UTF-8",
          },
        },
      },
    });

    await sesClient.send(command);

    return res.status(204).end();
  } catch (error: unknown) {
    const err = error as {
      name?: string;
      Code?: string;
      code?: string;
      message?: string;
      $metadata?: { httpStatusCode?: number };
    };

    const errorName = err?.name ?? "";
    const errorCode = err?.Code ?? err?.code ?? "";
    const statusCode = err?.$metadata?.httpStatusCode;
    const message = String(err?.message ?? "");

    const isSesRateLimit =
      statusCode === 429 ||
      errorName === "Throttling" ||
      errorName === "ThrottlingException" ||
      errorName === "TooManyRequestsException" ||
      errorName === "LimitExceededException" ||
      errorCode === "Throttling" ||
      /rate exceeded|throttl|daily message quota/i.test(message);

    if (isSesRateLimit) {
      return res.status(429).json({ error: "SES rate limit exceeded" });
    }

    console.error("[transaction-receipt] Error sending email via SES:", {
      transactionId: body.transactionId,
      errorName,
      message,
    });

    return res.status(502).json({ error: "Failed to send receipt email" });
  }
}
