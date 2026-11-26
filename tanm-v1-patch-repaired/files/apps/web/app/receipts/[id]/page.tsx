"use client";

import { useParams } from "next/navigation";
import { RequireAuth } from "@/components/RequireAuth";
import { Alert, Button, Container, Spinner } from "@/components/ui";
import { fmtDate, fmtMoney, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Receipt { number: string; issuedAt: string; organisation: string; donor: string; amount: string; currency: string; givenOn: string; purpose: string; method: string; reference: string | null }

function View() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error } = useApi<Receipt>(`/giving/mine/${id}/receipt`);
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error ?? "Receipt not found"}</Alert>;
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-card p-8">
      <h1 className="text-2xl font-bold">{data.organisation}</h1>
      <p className="text-sm text-muted">Giving receipt</p>
      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between"><dt className="text-muted">Receipt number</dt><dd className="font-mono font-semibold">{data.number}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Issued</dt><dd>{fmtDate(data.issuedAt)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Received from</dt><dd>{data.donor}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Date of gift</dt><dd>{fmtDate(data.givenOn)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Purpose</dt><dd>{titleCase(data.purpose)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Method</dt><dd>{titleCase(data.method)}</dd></div>
        {data.reference && <div className="flex justify-between"><dt className="text-muted">Reference</dt><dd className="font-mono">{data.reference}</dd></div>}
        <div className="flex justify-between border-t border-line pt-3 text-base"><dt className="font-semibold">Amount</dt><dd className="font-bold">{fmtMoney(data.amount, data.currency)}</dd></div>
      </dl>
      <p className="mt-6 text-xs text-muted">Thank you for your generosity.</p>
      <div className="no-print mt-6"><Button onClick={() => window.print()}>Print / save as PDF</Button></div>
    </div>
  );
}

export default function ReceiptPage() {
  return <Container className="py-10"><RequireAuth><View /></RequireAuth></Container>;
}
