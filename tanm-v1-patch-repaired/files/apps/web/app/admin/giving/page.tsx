"use client";

import { useState } from "react";
import { Alert, Badge, Button, Input, Pager, Select, Spinner, Table, Td, Textarea, Th, statusTone } from "@/components/ui";
import { api, ApiError, openBlob } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, fmtDateTime, fmtMoney, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Rec {
  id: string; source: string; amount: string; currency: string; givenOn: string; purpose: string; method: string; reference: string | null;
  notes: string | null; status: string; reviewNotes: string | null; proofAssetId: string | null; receipt: { number: string } | null;
  donor: { id: string; email: string; firstName: string | null; lastName: string | null } | null;
}
interface Tx {
  id: string; provider: string; providerReference: string; amount: string; currency: string; status: string; channel: string | null;
  paidAt: string | null; failureReason: string | null; createdAt: string; intent: { purpose: string; donorEmail: string | null }; givingRecord: { id: string } | null;
}

function Records() {
  const { can, user } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("PENDING_VERIFICATION");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [open, setOpen] = useState<Rec | null>(null);
  const [notes, setNotes] = useState("");
  const [reason, setReason] = useState("");
  const [fix, setFix] = useState({ amount: "", purpose: "", notes: "" });
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const qs = `page=${page}${status ? `&status=${status}` : ""}${source ? `&source=${source}` : ""}${applied ? `&search=${encodeURIComponent(applied)}` : ""}`;
  const { data, loading, error, reload } = useApi<{ items: Rec[]; total: number; page: number; pageSize: number; pendingVerification: number }>(`/admin/giving/records?${qs}`);

  const review = async (action: "VERIFY" | "REJECT" | "REQUEST_CORRECTION") => {
    if (!open) return;
    try {
      const r = await api<{ receiptNumber: string | null }>(`/admin/giving/records/${open.id}/review`, { method: "PATCH", body: { action, notes: notes || undefined } });
      setMsg({ kind: "success", text: action === "VERIFY" ? `Verified. Receipt ${r.receiptNumber} issued.` : "Record updated." });
      setOpen(null);
      setNotes("");
      await reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "Could not update record" });
    }
  };
  const correct = async () => {
    if (!open) return;
    try {
      await api(`/admin/giving/records/${open.id}`, {
        method: "PATCH",
        body: { reason, amount: fix.amount ? Number(fix.amount) : undefined, purpose: fix.purpose || undefined, notes: fix.notes || undefined },
      });
      setMsg({ kind: "success", text: "Correction saved and recorded in the audit log." });
      setOpen(null);
      setReason("");
      setFix({ amount: "", purpose: "", notes: "" });
      await reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? (e.details ?? [e.message]).join(". ") : "Could not save correction" });
    }
  };

  const own = open && (open.donor?.id === user?.id);

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(search); }}>
        <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option>
          {["PENDING_VERIFICATION", "VERIFIED", "CORRECTION_REQUESTED", "REJECTED"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
        </Select>
        <Select label="Source" value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }}>
          <option value="">All</option><option value="MANUAL">Manual</option><option value="ELECTRONIC">Electronic</option>
        </Select>
        <Input label="Reference or donor email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button variant="secondary">Search</Button>
      </form>
      {data && <p className="text-sm text-muted">{data.pendingVerification} manual record(s) awaiting verification.</p>}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      {open && (
        <div className="space-y-4 rounded-xl border border-brand bg-card p-5">
          <h2 className="font-semibold">Giving record: {fmtMoney(open.amount, open.currency)} on {fmtDate(open.givenOn)}</h2>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-medium">Donor</dt><dd className="text-muted">{open.donor ? `${[open.donor.firstName, open.donor.lastName].filter(Boolean).join(" ")} (${open.donor.email})` : "Guest"}</dd></div>
            <div><dt className="font-medium">Source / method</dt><dd className="text-muted">{titleCase(open.source)} / {titleCase(open.method)}</dd></div>
            <div><dt className="font-medium">Purpose</dt><dd className="text-muted">{titleCase(open.purpose)}</dd></div>
            <div><dt className="font-medium">Reference</dt><dd className="font-mono text-muted">{open.reference ?? "-"}</dd></div>
            {open.notes && <div className="sm:col-span-2"><dt className="font-medium">Donor notes</dt><dd className="text-muted">{open.notes}</dd></div>}
          </dl>
          {open.proofAssetId && <Button variant="secondary" onClick={() => openBlob(`/assets/${open.proofAssetId}`).catch((e) => setMsg({ kind: "error", text: e.message }))}>View proof of giving</Button>}

          {open.source === "MANUAL" && ["PENDING_VERIFICATION", "CORRECTION_REQUESTED"].includes(open.status) && can("finance.verify_giving") && (
            <div className="space-y-3 border-t border-line pt-4">
              {own && <Alert kind="warning">You cannot verify or reject your own giving record.</Alert>}
              <Textarea label="Review notes (required to reject or request correction)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
              <div className="flex flex-wrap gap-2">
                {open.status === "PENDING_VERIFICATION" && <Button disabled={Boolean(own)} onClick={() => review("VERIFY")}>Verify &amp; issue receipt</Button>}
                {open.status === "PENDING_VERIFICATION" && <Button variant="secondary" disabled={Boolean(own)} onClick={() => review("REQUEST_CORRECTION")}>Request correction</Button>}
                <Button variant="danger" disabled={Boolean(own)} onClick={() => review("REJECT")}>Reject</Button>
              </div>
            </div>
          )}
          {open.receipt && <p className="text-sm">Receipt: <strong>{open.receipt.number}</strong></p>}

          {can("finance.correct_giving") && (
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer text-sm font-semibold">Correct this record</summary>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input label="New amount (manual records only)" type="number" step="0.01" value={fix.amount} onChange={(e) => setFix({ ...fix, amount: e.target.value })} />
                <Select label="Purpose" value={fix.purpose} onChange={(e) => setFix({ ...fix, purpose: e.target.value })}>
                  <option value="">Unchanged</option>{["GENERAL", "PARTNERSHIP", "PROJECT", "OTHER"].map((p) => <option key={p} value={p}>{titleCase(p)}</option>)}
                </Select>
                <Textarea label="Notes" rows={2} value={fix.notes} onChange={(e) => setFix({ ...fix, notes: e.target.value })} />
                <Textarea label="Reason for correction (required, audited)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <Button className="mt-3" variant="secondary" disabled={!reason.trim()} onClick={correct}>Save correction</Button>
            </details>
          )}
          <Button variant="ghost" onClick={() => setOpen(null)}>Close</Button>
        </div>
      )}

      {loading ? <Spinner /> : error ? <Alert kind="error">{error}</Alert> : (
        <>
          <Table>
            <thead><tr><Th>Date</Th><Th>Donor</Th><Th>Amount</Th><Th>Source</Th><Th>Status</Th><Th>Receipt</Th><Th /></tr></thead>
            <tbody>
              {data?.items.map((r) => (
                <tr key={r.id}>
                  <Td>{fmtDate(r.givenOn)}</Td>
                  <Td>{r.donor?.email ?? <span className="text-muted">Guest</span>}</Td>
                  <Td>{fmtMoney(r.amount, r.currency)}</Td>
                  <Td>{titleCase(r.source)}</Td>
                  <Td><Badge tone={statusTone(r.status)}>{titleCase(r.status)}</Badge></Td>
                  <Td>{r.receipt?.number ?? "-"}</Td>
                  <Td><button className="text-xs font-semibold text-brand underline" onClick={() => { setOpen(r); setNotes(""); setMsg(null); }}>Open</button></Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
        </>
      )}
    </div>
  );
}

function Transactions() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { data, loading, error } = useApi<{ items: Tx[]; total: number; page: number; pageSize: number }>(`/admin/giving/transactions?page=${page}${status ? `&status=${status}` : ""}`);
  if (loading) return <Spinner />;
  if (error) return <Alert kind="error">{error}</Alert>;
  return (
    <div className="space-y-4">
      <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All</option>{["PENDING", "SUCCESS", "FAILED", "FLAGGED"].map((s) => <option key={s}>{s}</option>)}
      </Select>
      <Table>
        <thead><tr><Th>Created</Th><Th>Reference</Th><Th>Amount</Th><Th>Donor</Th><Th>Status</Th><Th>Giving record</Th></tr></thead>
        <tbody>
          {data?.items.map((t) => (
            <tr key={t.id}>
              <Td>{fmtDateTime(t.createdAt)}</Td>
              <Td><span className="font-mono text-xs">{t.providerReference}</span></Td>
              <Td>{fmtMoney(t.amount, t.currency)}</Td>
              <Td>{t.intent.donorEmail ?? "-"}</Td>
              <Td><Badge tone={statusTone(t.status)}>{t.status}</Badge>{t.failureReason && <p className="mt-1 max-w-xs text-xs text-muted">{t.failureReason}</p>}</Td>
              <Td>{t.givingRecord ? "Recorded" : "-"}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </div>
  );
}

export default function AdminGiving() {
  const { can } = useAuth();
  const [tab, setTab] = useState<"records" | "tx">("records");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Giving</h1>
      <div className="flex gap-2 border-b border-line">
        {can("finance.view_giving") && <button onClick={() => setTab("records")} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === "records" ? "border-brand text-brand" : "border-transparent text-muted"}`}>Giving records</button>}
        {can("finance.view_transactions") && <button onClick={() => setTab("tx")} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === "tx" ? "border-brand text-brand" : "border-transparent text-muted"}`}>Payment transactions</button>}
      </div>
      {tab === "records" && can("finance.view_giving") ? <Records /> : <Transactions />}
    </div>
  );
}
