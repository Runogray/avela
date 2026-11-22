"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BackArrow } from "./BackArrow";
import { TransactionStatus } from "./TransactionStatus";
import { apiErrorMessage } from "@/lib/api";
import { topUp, topUpFee, topUpStatus, type TopUpStatus } from "@/lib/wallet";

/* ------------------------------------------------------------------ *
 * Dote, Wallet Top Up (mobile, Figma 14552:16663). Amount entry +
 * quick chips → pay on Paystack (fee on top, so the whole amount lands
 * in the wallet). Paystack sends the host back here with ?reference=,
 * and we show how it went (Figma 14556:19149 / 14556:19246).
 * ------------------------------------------------------------------ */

const MIN = 500;
const MAX = 2_000_000;
const CHIPS = [5000, 10000, 25000, 50000];

const txDate = (d: Date) =>
  d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/** The /wallet/top-up page: also where Paystack sends the host back to. */
export function WalletTopUpRoute() {
  const reference = useSearchParams().get("reference") || "";
  return <WalletTopUp key={reference} returnRef={reference} />;
}

export function WalletTopUp({ onClose, returnRef = "" }: { onClose?: () => void; returnRef?: string } = {}) {
  const router = useRouter();
  const [amount, setAmount] = useState(10000);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Back from Paystack: the top-up we're showing the result of.
  const reference = returnRef;
  const [result, setResult] = useState<TopUpStatus | null>(null);
  const [checking, setChecking] = useState(!!returnRef);
  const close = onClose ?? (() => router.push("/wallet"));

  const valid = amount >= MIN && amount <= MAX;

  // What it costs: the amount plus Paystack's fee on top.
  const [quote, setQuote] = useState<{ amount: number; fee: number; total: number } | null>(null);
  useEffect(() => {
    if (!valid) return;
    let alive = true;
    const t = setTimeout(() => {
      topUpFee(amount * 100)
        .then((q) => alive && setQuote({ amount, fee: q.fee_kobo / 100, total: q.total_kobo / 100 }))
        .catch(() => alive && setQuote(null));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [amount, valid]);
  const fee = quote && quote.amount === amount ? quote : null;

  async function check(ref: string) {
    setChecking(true);
    try {
      setResult(await topUpStatus(ref));
    } catch {
      setResult(null);
    } finally {
      setChecking(false);
    }
  }

  // Paystack sends the host back to /wallet/top-up?reference=...
  useEffect(() => {
    if (!returnRef) return;
    let alive = true;
    topUpStatus(returnRef)
      .then((r) => alive && setResult(r))
      .catch(() => alive && setResult(null))
      .finally(() => alive && setChecking(false));
    return () => {
      alive = false;
    };
  }, [returnRef]);

  async function pay() {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await topUp(amount * 100); // kobo
      window.location.href = res.checkout_url;
    } catch (err) {
      setError(apiErrorMessage(err, "We couldn’t start your top-up. Please try again."));
      setBusy(false);
    }
  }

  function startOver() {
    router.replace("/wallet/top-up");
  }

  if (reference) {
    const naira = (k: number) => Math.round(k / 100);
    if (result?.status === "paid") {
      const paid = new Date(result.paid_at || result.created_at);
      return (
        <TransactionStatus
          variant="success"
          amount={naira(result.amount_kobo)}
          subtitle={`₦${naira(result.amount_kobo).toLocaleString()} has been added to your wallet.`}
          rows={[
            { label: "Amount", value: `+₦${naira(result.amount_kobo).toLocaleString()}`, accent: "green" },
            { label: "Paystack fee", value: `₦${naira(result.fee_kobo).toLocaleString()}` },
            { label: "Date", value: txDate(paid) },
            { label: "Reference", value: result.reference },
            { label: "Balance now", value: `₦${naira(result.balance_kobo).toLocaleString()}` },
          ]}
          buttonLabel="Wallet"
          onPrimary={() => router.push("/wallet")}
        />
      );
    }
    if (result?.status === "failed") {
      return (
        <TransactionStatus
          variant="failed"
          amount={naira(result.amount_kobo)}
          subtitle="Paystack didn’t take the payment, so nothing was charged. You can try again."
          rows={[
            { label: "Amount", value: `₦${naira(result.amount_kobo).toLocaleString()}`, accent: "red" },
            { label: "Reference", value: result.reference },
          ]}
          buttonLabel="Try again"
          onPrimary={startOver}
        />
      );
    }
    // Still open (or we couldn't check): Paystack may not have confirmed yet.
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-white px-6 text-center font-dote">
        {checking ? (
          <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-teal/25 border-t-teal" />
        ) : (
          <span className="grid size-14 place-items-center rounded-full bg-teal/10 text-[26px]">⏳</span>
        )}
        <h1 className="text-[22px] font-medium tracking-[-0.4px] text-[#1c1611]">
          {checking ? "Checking with Paystack…" : "Waiting for Paystack"}
        </h1>
        {!checking && (
          <p className="max-w-[340px] text-[15px] leading-[22px] text-[#8a8177]">
            {result
              ? "Paystack hasn’t confirmed this payment yet. If you paid, it’ll show in your wallet within a few minutes."
              : "We couldn’t check this top-up just now. Please try again."}
          </p>
        )}
        <div className="mt-2 flex w-full max-w-[340px] flex-col gap-3">
          <button
            type="button"
            onClick={() => check(reference)}
            disabled={checking}
            className="h-[52px] rounded-[50px] bg-teal text-[14px] tracking-[0.35px] text-teal-ink transition hover:brightness-95 disabled:opacity-60"
          >
            Check again
          </button>
          <button type="button" onClick={() => router.push("/wallet")} className="text-[14px] font-medium text-[#7a7266] hover:text-[#1c1611]">
            Back to wallet
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${onClose ? "h-full" : "min-h-screen"} flex-col bg-white font-dote`}>
      <div className="mx-auto flex w-full max-w-[440px] flex-1 flex-col">
        {/* header */}
        <header className="flex items-center px-6 py-[18px]">
          <button
            type="button"
            onClick={close}
            aria-label={onClose ? "Close" : "Back"}
            className="grid place-items-center rounded-[10px] border border-teal bg-[#cbf5ff]/30 p-[6px]"
          >
            <BackArrow className="size-4 text-teal" />
          </button>
        </header>

        {/* body */}
        <div className="flex flex-1 flex-col gap-[18px] px-6 pt-[26px]">
          <div className="flex flex-col gap-2">
            <h1 className="font-dote text-[28px] font-medium tracking-[-0.4px] text-[#1c1611]">Top Up</h1>
            <p className="text-[15px] leading-[22px] text-[#8a8177]">
              Top up your wallet to buy with escrow protection.
            </p>
          </div>

          {/* amount card */}
          <div className="flex flex-col gap-6 rounded-[16px] border border-[#e5e5e5] bg-white p-4">
            <div className="flex flex-col gap-[18px]">
              <div className="flex items-start justify-between tracking-[0.2px]">
                <span className="text-[12px] text-[#292929]">AMOUNT</span>
                <span className="flex items-center gap-1 text-[10px] font-medium text-[#737373]">
                  <span>Min ₦{MIN.toLocaleString()}</span>
                  <span className="text-[#c4c4c4]">·</span>
                  <span>Max ₦{MAX.toLocaleString()}</span>
                </span>
              </div>
              <div className="flex items-center gap-[2px]">
                <span className="text-[35px] font-semibold leading-none text-[#0e0e0e]">₦</span>
                <input
                  inputMode="numeric"
                  value={amount ? amount.toLocaleString() : ""}
                  onChange={(e) => {
                    const n = Number(e.target.value.replace(/[^\d]/g, ""));
                    setAmount(Math.min(MAX * 10, n || 0));
                  }}
                  placeholder="0"
                  className="w-full min-w-0 bg-transparent text-[34px] font-semibold leading-none text-[#0e0e0e] outline-none placeholder:text-[#cccccc]"
                  style={{ caretColor: "#00829f" }}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-[10px]">
              {CHIPS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setAmount(c)}
                  className={`rounded-[10px] border px-[7px] py-[6px] text-[12px] font-medium tracking-[0.2px] transition ${
                    amount === c
                      ? "border-teal bg-teal/10 text-teal"
                      : "border-[#e5e5e5] bg-[#f5f5f5] text-[#141414] hover:border-[#cfcfcf]"
                  }`}
                >
                  ₦{c.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {fee && (
            <p className="-mt-1 rounded-[12px] border border-[#e5e5e5] bg-[#fafafa] px-[15px] py-[11px] text-[13px] leading-[19px] text-[#221a10]">
              {`₦${fee.amount.toLocaleString()} + ₦${fee.fee.toLocaleString()} Paystack fee = `}
              <b>{`₦${fee.total.toLocaleString()}`}</b>
              {`. Your wallet gets the full ₦${fee.amount.toLocaleString()}.`}
            </p>
          )}

          {/* privacy banner */}
          <div className="flex items-center gap-[9px] rounded-[12px] bg-[#ebfaff] px-[15px] py-[13px]">
            <span className="grid shrink-0 place-items-center rounded-full border border-[#acebf8] bg-[#dbf8ff] p-[6px]">
              <ShieldTick className="size-5 text-teal" />
            </span>
            <p className="text-[13px] leading-[19px] text-[#221a10]">
              You&rsquo;ll pay securely on Paystack by card, bank transfer or USSD, then come back here. Your
              balance updates the moment Paystack confirms.
            </p>
          </div>
        </div>

        {/* CTA */}
        <div className="flex flex-col gap-3 px-6 py-6">
          {error && (
            <p role="alert" className="rounded-[12px] border border-[#f5d0c9] bg-[#fff5f3] px-4 py-3 text-[13px] leading-relaxed text-[#a3321f]">
              {error}
            </p>
          )}
          <button
            type="button"
            disabled={!valid || busy}
            onClick={pay}
            className="flex h-[56px] w-full items-center justify-center rounded-[50px] text-[14px] tracking-[0.35px] text-teal-ink transition disabled:cursor-not-allowed disabled:bg-[#d0ebf1] enabled:bg-teal enabled:hover:brightness-95"
          >
            {busy ? "Opening Paystack…" : fee ? `Pay ₦${fee.total.toLocaleString()} on Paystack` : "Continue to Paystack"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ShieldTick({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.2-2.8 7.5-7 9-4.2-1.5-7-4.8-7-9V6l7-3Z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}
