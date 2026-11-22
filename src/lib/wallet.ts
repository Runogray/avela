/** Wallet API client — balances, ledger, fee quote, withdraw, NIN verify. */
import { apiFetch } from "./api";

export interface WalletBalance {
  available_kobo: number;
  pending_kobo: number;
  nin_verified: boolean;
  should_nudge_verification: boolean;
  has_pin: boolean;
  has_bank: boolean;
}

export interface BankAccount {
  bank_name: string;
  /** The bank's code (from listBanks); needed to pay into the account. */
  bank_code?: string;
  account_number: string;
  /** Filled by the bank's lookup on save, not typed. */
  account_name?: string;
  /** Guests can pay this host by card (Paystack is set up for the account). */
  card_ready?: boolean;
}

export interface Bank {
  name: string;
  code: string;
}

export type LedgerKind = "gift_in" | "topup" | "settle" | "withdrawal" | "fee" | "reversal";
export interface LedgerEntry {
  id: string;
  kind: LedgerKind;
  amount_kobo: number; // negative for withdrawal/fee
  memo: string;
  created_at: string;
}

export interface Quote {
  amount_kobo: number;
  fee_kobo: number;
  net_kobo: number;
}

export interface WithdrawalReq {
  id: string;
  amount_kobo: number;
  fee_kobo: number;
  net_kobo: number;
  status: string;
  created_at: string;
}

export function getWallet() {
  return apiFetch<WalletBalance>("/wallet/");
}
export function getTransactions() {
  return apiFetch<LedgerEntry[]>("/wallet/transactions/");
}
export function getWithdrawals() {
  return apiFetch<WithdrawalReq[]>("/wallet/withdrawals/");
}
export function quoteWithdrawal(amountKobo: number) {
  return apiFetch<Quote>(`/wallet/quote/?amount_kobo=${amountKobo}`);
}
export function withdraw(amountKobo: number, pin?: string) {
  return apiFetch<WithdrawalReq>("/wallet/withdraw/", {
    method: "POST",
    body: { amount_kobo: amountKobo, pin },
  });
}
export function setWithdrawalPin(pin: string) {
  return apiFetch<{ has_pin: boolean }>("/wallet/set-pin/", {
    method: "POST",
    body: { pin },
  });
}
/** The saved payout account (also where guests transfer cash gifts), or null. */
export function getBankAccount() {
  return apiFetch<BankAccount | null>("/wallet/bank-account/");
}
export function saveBankAccount(body: { bank_name: string; bank_code: string; account_number: string }) {
  return apiFetch<BankAccount>("/wallet/bank-account/", { method: "PUT", body });
}
/** Nigerian banks with their codes. */
export function listBanks() {
  return apiFetch<Bank[]>("/wallet/banks/");
}
/** The name on an account, from the bank (404 if it can't be found). */
export function resolveAccount(bankCode: string, accountNumber: string) {
  return apiFetch<{ account_name: string }>("/wallet/resolve-account/", {
    method: "POST",
    body: { bank_code: bankCode, account_number: accountNumber },
  });
}

/** What a top-up costs: the amount plus Paystack's fee, paid on top. */
export function topUpFee(amountKobo: number) {
  return apiFetch<{ amount_kobo: number; fee_kobo: number; total_kobo: number }>(
    `/wallet/top-up-fee/?amount_kobo=${amountKobo}`,
  );
}

/** Start a top-up: returns the Paystack page to pay on. Paystack brings the
 *  host back to /wallet/top-up?reference=... on this site. */
export function topUp(amountKobo: number) {
  return apiFetch<{ reference: string; checkout_url: string; topup_id: string; amount_kobo: number; fee_kobo: number }>(
    "/wallet/top-up/",
    { method: "POST", body: { amount_kobo: amountKobo, return_origin: window.location.origin } },
  );
}

export interface TopUpStatus {
  reference: string;
  /** "initiated" = Paystack hasn't confirmed it (yet). */
  status: "initiated" | "paid" | "failed";
  amount_kobo: number;
  fee_kobo: number;
  paid_at: string | null;
  created_at: string;
  balance_kobo: number;
}

/** Where a top-up stands; the API checks with Paystack if it's still open. */
export function topUpStatus(reference: string) {
  return apiFetch<TopUpStatus>(`/wallet/top-up/${encodeURIComponent(reference)}/`);
}

export function verifyNin(nin: string) {
  return apiFetch<{ nin_verified: boolean }>("/verify-nin/", {
    method: "POST",
    body: { nin },
  });
}
