export type CurrencyCode = "USD" | "EUR" | "ARS";

export interface WalletBalanceItem {
  currency: CurrencyCode;
  amount: string;
}

export interface WalletBalancesResponse {
  balances: WalletBalanceItem[];
}

export type TransactionType =
  | "buy"
  | "sell"
  | "convert"
  | "add"
  | "send"
  | string;

export interface TransactionItem {
  id?: string;
  transactionId?: string;
  type: TransactionType;
  amount?: string;
  amountDebited?: string;
  amountCredited?: string;
  currency?: CurrencyCode;
  createdAt?: string;
  status?: string;
  fromCurrency?: CurrencyCode;
  toCurrency?: CurrencyCode;
  exchangeRate?: string;
}

export interface TransactionsResponse {
  items?: TransactionItem[];
  transactions?: TransactionItem[];
  movements?: TransactionItem[];
  data?: TransactionItem[];
  total?: number;
  limit?: number;
  offset?: number;
}

export interface ExchangeRateResponse {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  rate: string;
  provider?: string;
  fetchedAt: string;
}

export interface ConvertTransactionRequest {
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  amount: string;
}

export interface BuyOrSellCurrencyRequest {
  currency: "USD" | "EUR";
  amount: string;
}

export interface TransactionMutationResponse {
  transactionId: string;
  type: "buy" | "sell" | "convert" | string;
  fromCurrency?: CurrencyCode;
  toCurrency?: CurrencyCode;
  amountDebited?: string;
  amountCredited?: string;
  exchangeRate?: string;
  status: string;
  createdAt?: string;
}
