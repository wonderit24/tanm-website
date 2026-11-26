"use client";

import Link from "next/link";
import { useState } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { Alert, Badge, Button, Card, Container, EmptyState, Input, LinkButton, PageHeader, Select, Spinner, statusTone } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { fmtDate, fmtMoney, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Dashboard {
  partner: { status: string; since: string };
  giving: { thisMonth: string; thisYear: string; pendingVerification: number; currency: string };
  recent: { id: string; amount: string; currency: string; givenOn: string; purpose: string; status: string; receipt: { number: string } | null }[];
  commitments: { id: string; frequency: string; amount: string | null; notes: string | null }[];
  announcements: { id: string; title: string; body: string }[];
}

function Portal() {
  const { data, error, loading, reload } = useApi<Dashboard>("/partner/dashboard");
  const [freq, setFreq] = useState("MONTHLY");
  const [amt, setAmt] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error ?? "Could not load your dashboard"}</Alert>;

  const addCommitment = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      await api("/partner/commitments", { body: { frequency: freq, amount: amt ? Number(amt) : undefined } });
      setAmt("");
      await reload();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "Could not save");
    }
  };
  const stop = async (id: string) => {
    await api(`/partner/commitments/${id}`, { method: "PATCH", body: { isActive: false } });
    await reload();
  };

  return (
    <div className="space-y-8">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-sm text-muted">Verified giving this month</p><p className="mt-1 text-2xl font-bold">{fmtMoney(data.giving.thisMonth, data.giving.currency)}</p></Card>
        <Card><p className="text-sm text-muted">Verified giving this year</p><p className="mt-1 text-2xl font-bold">{fmtMoney(data.giving.thisYear, data.giving.currency)}</p></Card>
        <Card><p className="text-sm text-muted">Awaiting verification</p><p className="mt-1 text-2xl font-bold">{data.giving.pendingVerification}</p></Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <LinkButton href="/give">Give online</LinkButton>
        <LinkButton href="/give/record" variant="secondary">Record a gift</LinkButton>
        <LinkButton href="/partner/giving" variant="secondary">History, receipts &amp; statements</LinkButton>
        <LinkButton href="/resources" variant="secondary">Partner resources</LinkButton>
      </div>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Recent giving</h2>
        {data.recent.length ? (
          <ul className="divide-y divide-line rounded-xl border border-line bg-card">
            {data.recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>{fmtDate(r.givenOn)} | {titleCase(r.purpose)}</span>
                <span className="flex items-center gap-3"><strong>{fmtMoney(r.amount, r.currency)}</strong><Badge tone={statusTone(r.status)}>{titleCase(r.status)}</Badge></span>
              </li>
            ))}
          </ul>
        ) : <EmptyState title="No giving recorded yet" />}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 font-semibold">My partnership commitment</h2>
          <p className="mb-3 text-xs text-muted">A commitment is a voluntary statement of intent to help us plan. It is not a debt, creates no balance owed, and you can change or stop it any time.</p>
          {data.commitments.length ? (
            <ul className="mb-4 space-y-2 text-sm">
              {data.commitments.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2">
                  <span>{titleCase(c.frequency)}{c.amount ? ` | ${fmtMoney(c.amount)}` : ""}</span>
                  <button className="text-xs text-muted underline" onClick={() => stop(c.id)}>Stop</button>
                </li>
              ))}
            </ul>
          ) : <p className="mb-4 text-sm text-muted">You have not set a commitment.</p>}
          <form onSubmit={addCommitment} className="space-y-3">
            <Select label="How often" value={freq} onChange={(e) => setFreq(e.target.value)}>
              {["MONTHLY", "QUARTERLY", "ANNUALLY", "ONE_TIME", "FLEXIBLE"].map((f) => <option key={f} value={f}>{titleCase(f)}</option>)}
            </Select>
            <Input label="Intended amount in NGN (optional)" type="number" min={1} step="0.01" value={amt} onChange={(e) => setAmt(e.target.value)} />
            {msg && <Alert kind="error">{msg}</Alert>}
            <Button variant="secondary">Add commitment</Button>
          </form>
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Announcements</h2>
          {data.announcements.length ? data.announcements.map((a) => (
            <div key={a.id} className="mb-3 text-sm"><p className="font-medium">{a.title}</p><p className="text-muted">{a.body}</p></div>
          )) : <p className="text-sm text-muted">No announcements.</p>}
        </Card>
      </section>
    </div>
  );
}

export default function PartnerPage() {
  return (
    <>
      <PageHeader title="Partner portal" subtitle="Your partnership, giving and resources in one place." />
      <Container className="py-10">
        <RequireAuth partnerOnly><Portal /></RequireAuth>
        <p className="mt-8 text-sm text-muted">Not a partner yet? <Link className="underline" href="/partnership">Learn about partnership</Link>.</p>
      </Container>
    </>
  );
}
