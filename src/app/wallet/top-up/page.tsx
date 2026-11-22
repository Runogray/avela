import type { Metadata } from "next";
import { Suspense } from "react";
import { WalletTopUpRoute } from "@/components/dote/WalletTopUp";

export const metadata: Metadata = { title: "Top up" };

export default function WalletTopUpPage() {
  return (
    <Suspense fallback={null}>
      <WalletTopUpRoute />
    </Suspense>
  );
}
