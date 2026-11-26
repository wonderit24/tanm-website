"use client";

import Link from "next/link";
import { useState } from "react";
import { ManualGivingForm, type ManualRecord } from "@/components/ManualGivingForm";
import { RequireAuth } from "@/components/RequireAuth";
import { Alert, Badge, Button, Container, EmptyState, PageHeader, Select, Spinner, Table, Td, Th, statusTone } from "@/components/ui";
import { fmtDate, fmtMoney, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Rec {
  id: string; source: string; amount: string; currency: string; givenOn: string; purpose: string; method: string; reference: string | null;
  notes: string | null; status: string; reviewNotes: string | null; receipt: { id: string; number: string } | null;
}
interface Statement { year: number; currency: string; total: string; count: number; items: { id: string; amount: string; givenOn: string; purpose: string; receiptNumber: string | null }[] }

function History() {
  const year = new Date().getFullYear();
  const [stmtYear, setStmtYear] = useState(String(year));
  const [editing, setEditing] = useState<Rec | null>(null);
  const { data, loading, error, reload } = useApi<Rec[]>("/giving/mine");
  const stmt = useApi<Statement>(`/giving/mine/statement?year=${stmtYear}`);

  if (loading) return <Spinner />;
  if (error) return <Alert kind="error">{error}</Alert>;

  if (editing) {
    return (
      <div className="max-w-2xl space-y-4">
        <Alert kind="warning">Correction requested: {editing.reviewNotes}</Alert>
        <ManualGivingForm existing={{ id: editing.id, amount: editing.amount, givenOn: editing.givenOn, purpose: editing.purpose, method: editing.method, reference: editing.reference, notes: editing.notes } as ManualRecord} onDone={() => { setEditing(null); void reload(); }} />
        <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <section>
        <h2 className="mb-3 text-lg font-semibold">All giving</h2>
        <p className="mb-3 text-xs text-muted">Only <strong>verified</strong> gifts count toward totals and statements. Recorded gifts appear here as soon as you submit them.</p>
        {data?.length ? (
          <Table>
            <thead><tr><Th>Date</Th><Th>Amount</Th><Th>Purpose</Th><Th>How</Th><Th>Status</Th><Th>Receipt</Th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.givenOn)}</Td>
                  <Td>{fmtMoney(r.amount, r.currency)}</Td>
                  <Td>{titleCase(r.purpose)}</Td>
                  <Td>{r.source === "ELECTRONIC" ? "Online" : titleCase(r.method)}</Td>
                  <Td>
                    <Badge tone={statusTone(r.status)}>{titleCase(r.status)}</Badge>
                    {r.reviewNotes && r.status !== "VERIFIED" && <p className="mt-1 text-xs text-muted">{r.reviewNotes}</p>}
                    {r.status === "CORRECTION_REQUESTED" && <button className="mt-1 block text-xs font-semibold text-brand underline" onClick={() => setEditing(r)}>Correct and resubmit</button>}
                  </Td>
                  <Td>{r.receipt ? <Link className="font-medium text-brand underline" href={`/receipts/${r.id}`}>{r.receipt.number}</Link> : <span className="text-muted">-</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState title="No giving yet">Your online and recorded gifts will appear here.</EmptyState>}
      </section>

      <section className="print:block">
        <div className="no-print mb-3 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">Annual statement</h2>
          <div className="flex items-end gap-3">
            <Select label="Year" value={stmtYear} onChange={(e) => setStmtYear(e.target.value)}>
              {[year, year - 1, year - 2, year - 3].map((y) => <option key={y}>{y}</option>)}
            </Select>
            <Button variant="secondary" onClick={() => window.print()}>Print / save as PDF</Button>
          </div>
        </div>
        {stmt.loading ? <Spinner /> : stmt.data && (
          <div>
            <p className="mb-3 text-sm">Verified giving for {stmt.data.year}: <strong>{fmtMoney(stmt.data.total, stmt.data.currency)}</strong> across {stmt.data.count} gift(s).</p>
            {stmt.data.items.length ? (
              <Table>
                <thead><tr><Th>Date</Th><Th>Purpose</Th><Th>Receipt</Th><Th>Amount</Th></tr></thead>
                <tbody>{stmt.data.items.map((i) => <tr key={i.id}><Td>{fmtDate(i.givenOn)}</Td><Td>{titleCase(i.purpose)}</Td><Td>{i.receiptNumber ?? "-"}</Td><Td>{fmtMoney(i.amount, stmt.data!.currency)}</Td></tr>)}</tbody>
              </Table>
            ) : <p className="text-sm text-muted">No verified gifts in {stmt.data.year}.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

export default function PartnerGivingPage() {
  return (
    <>
      <PageHeader title="My giving" subtitle="History, receipts and statements." />
      <Container className="py-10"><RequireAuth><History /></RequireAuth></Container>
    </>
  );
}
