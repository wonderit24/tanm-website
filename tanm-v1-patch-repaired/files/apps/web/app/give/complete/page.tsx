"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Alert, Container, LinkButton, Spinner } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtMoney } from "@/lib/format";

interface Result { status: string; amount: string; currency: string; receiptNumber: string | null }

function Complete() {
  const sp = useSearchParams();
  const reference = sp.get("reference") ?? sp.get("trxref");
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!reference) return;
    let tries = 0;
    const check = async () => {
      try {
        const r = await api<Result>(`/giving/verify/${encodeURIComponent(reference)}`, { noAuth: true });
        setRes(r);
        if (r.status === "PENDING" && tries++ < 5) setTimeout(check, 3000); // webhook may land a moment later
      } catch (e) {
        setError(e instanceof ApiError ? e.message : "Could not confirm payment");
      }
    };
    void check();
  }, [reference]);

  if (!reference) return <Alert kind="error">No payment reference was provided.</Alert>;
  if (error) return <Alert kind="error">{error}</Alert>;
  if (!res) return <Spinner label="Confirming your payment with the provider..." />;
  if (res.status === "SUCCESS")
    return (
      <div className="space-y-4">
        <Alert kind="success">Thank you! Your gift of {fmtMoney(res.amount, res.currency)} was confirmed.{res.receiptNumber && <> Receipt number: <strong>{res.receiptNumber}</strong>.</>}</Alert>
        <p className="text-sm text-muted">If you gave while signed in, your receipt is also available in your <Link className="underline" href="/partner/giving">giving history</Link>.</p>
        <LinkButton href="/">Back to home</LinkButton>
      </div>
    );
  if (res.status === "PENDING") return <Alert kind="info">We are still waiting for confirmation from the payment provider. This page will update automatically; you can also check back shortly.</Alert>;
  return (
    <div className="space-y-4">
      <Alert kind="error">This payment was not completed{res.status === "FLAGGED" ? " and has been flagged for review by our finance team" : ""}. If you were charged, our finance team will follow up with you; you can also contact us with your payment reference.</Alert>
      <LinkButton href="/give">Try again</LinkButton>
    </div>
  );
}

export default function GiveCompletePage() {
  return (
    <Container className="max-w-xl py-14">
      <h1 className="mb-6 text-2xl font-bold">Payment status</h1>
      <Suspense><Complete /></Suspense>
    </Container>
  );
}
