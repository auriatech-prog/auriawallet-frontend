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
