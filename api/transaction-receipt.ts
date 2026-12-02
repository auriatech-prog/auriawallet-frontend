import fs from "node:fs";
import path from "node:path";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { SESClient, SendRawEmailCommand } from "@aws-sdk/client-ses";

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

function encodeMimeHeader(value: string): string {
  return `=?UTF-8?B?${Buffer.from(value, "utf-8").toString("base64")}?=`;
}

function wrapBase64(base64: string, lineLength = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += lineLength) {
    lines.push(base64.slice(i, i + lineLength));
  }
  return lines.join("\r\n");
}

function buildRawEmailWithInlineLogo(params: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  logoBase64: string;
}): Uint8Array {
  const relatedBoundary = `----=_Part_Related_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const altBoundary = `----=_Part_Alt_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  const mimeLines = [
    `From: ${params.from}`,
    `To: ${params.to}`,
    `Subject: ${encodeMimeHeader(params.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/related; boundary="${relatedBoundary}"; type="multipart/alternative"`,
    "",
    `--${relatedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    "",
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(Buffer.from(params.text, "utf-8").toString("base64")),
    "",
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    wrapBase64(Buffer.from(params.html, "utf-8").toString("base64")),
    "",
    `--${altBoundary}--`,
    "",
    `--${relatedBoundary}`,
    'Content-Type: image/png; name="auria-logo.png"',
    "Content-Transfer-Encoding: base64",
    "Content-ID: <auria-wallet-logo>",
    'Content-Disposition: inline; filename="auria-logo.png"',
    "",
    wrapBase64(params.logoBase64),
    "",
    `--${relatedBoundary}--`,
    "",
  ];

  return Buffer.from(mimeLines.join("\r\n"), "utf-8");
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

  // 3. Leer el logo desde public/auria-logo.png y enviar vía AWS SES (SendRawEmail)
  try {
    const logoPath = path.join(process.cwd(), "public", "auria-logo.png");
    const logoBase64 = fs.readFileSync(logoPath).toString("base64");

    const rawMessage = buildRawEmailWithInlineLogo({
      from: fromEmail,
      to: body.recipientEmail.trim(),
      subject: body.subject,
      text: body.text,
      html: body.html,
      logoBase64,
    });

    const command = new SendRawEmailCommand({
      RawMessage: {
        Data: rawMessage,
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
