import { apiClient, createIdempotencyKey } from "./apiClient";
import type {
  BuyOrSellCurrencyRequest,
  ConvertTransactionRequest,
  CurrencyCode,
  ExchangeRateResponse,
  TransactionItem,
  TransactionMutationResponse,
  TransactionsResponse,
  WalletBalancesResponse,
} from "../types/wallet";

export interface GetTransactionsParams {
  limit?: number;
  offset?: number;
}

export interface GetExchangeRateParams {
  from: CurrencyCode;
  to: CurrencyCode;
}

export interface DepositTransactionRequest {
  currency: CurrencyCode;
  amount: string | number;
}

export interface TransferTransactionRequest {
  currency: CurrencyCode;
  amount: string | number;
  recipientEmail?: string;
  recipientAlias?: string;
}

export interface WalletAliasResponse {
  alias: string;
}

function formatDecimalAmount(amount: string | number): string {
  const numeric = typeof amount === "number" ? amount : Number(amount.trim());
  if (!Number.isFinite(numeric)) {
    return String(amount).trim().replace(",", ".");
  }
  return numeric.toFixed(2);
}

function extractTransactions(
  payload: TransactionsResponse | TransactionItem[],
): TransactionItem[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  return (
    payload.items ??
    payload.transactions ??
    payload.movements ??
    payload.data ??
    []
  );
}

export const walletService = {
  getBalances(): Promise<WalletBalancesResponse> {
    return apiClient.get<WalletBalancesResponse>("/api/wallet/balances");
  },

  getAlias(): Promise<WalletAliasResponse> {
    return apiClient.get<WalletAliasResponse>("/api/wallet/alias");
  },

  async getTransactions(
    params: GetTransactionsParams = {},
  ): Promise<TransactionItem[]> {
    const limit = params.limit ?? 20;
    const offset = params.offset ?? 0;
    const searchParams = new URLSearchParams({
      limit: String(limit),
      offset: String(offset),
    });

    const response = await apiClient.get<
      TransactionsResponse | TransactionItem[]
    >(`/api/transactions?${searchParams.toString()}`);

    return extractTransactions(response);
  },

  getExchangeRate({
    from,
    to,
  }: GetExchangeRateParams): Promise<ExchangeRateResponse> {
    const searchParams = new URLSearchParams({
      from,
      to,
    });

    return apiClient.get<ExchangeRateResponse>(
      `/api/exchange-rates?${searchParams.toString()}`,
    );
  },

  deposit(
    payload: DepositTransactionRequest,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<TransactionMutationResponse> {
    return apiClient.post<TransactionMutationResponse>(
      "/api/transactions/deposit",
      {
        currency: payload.currency,
        amount: formatDecimalAmount(payload.amount),
      },
      { idempotencyKey },
    );
  },

  transfer(
    payload: TransferTransactionRequest,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<TransactionMutationResponse> {
    const trimmedAlias = payload.recipientAlias?.trim();
    const trimmedEmail = payload.recipientEmail?.trim().toLowerCase();

    const recipientPayload = trimmedAlias
      ? { recipientAlias: trimmedAlias }
      : { recipientEmail: trimmedEmail };

    return apiClient.post<TransactionMutationResponse>(
      "/api/transactions/transfer",
      {
        currency: payload.currency,
        amount: formatDecimalAmount(payload.amount),
        ...recipientPayload,
      },
      { idempotencyKey },
    );
  },

  convertCurrency(
    payload: ConvertTransactionRequest,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<TransactionMutationResponse> {
    return apiClient.post<TransactionMutationResponse>(
      "/api/transactions/convert",
      payload,
      { idempotencyKey },
    );
  },

  buyCurrency(
    payload: BuyOrSellCurrencyRequest,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<TransactionMutationResponse> {
    return apiClient.post<TransactionMutationResponse>(
      "/api/transactions/buy",
      payload,
      { idempotencyKey },
    );
  },

  sellCurrency(
    payload: BuyOrSellCurrencyRequest,
    idempotencyKey = createIdempotencyKey(),
  ): Promise<TransactionMutationResponse> {
    return apiClient.post<TransactionMutationResponse>(
      "/api/transactions/sell",
      payload,
      { idempotencyKey },
    );
  },
};
