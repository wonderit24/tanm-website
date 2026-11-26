"use client";

import { useState } from "react";
import { Alert, Badge, Button, Pager, Select, Spinner, Table, Td, Textarea, Th, statusTone } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface App { id: string; status: string; motivation: string | null; submittedAt: string; reviewNotes: string | null; applicant: { email: string; firstName: string | null; lastName: string | null; phone: string | null } }
interface PartnerRow { id: string; status: string; createdAt: string; user: { email: string; firstName: string | null; lastName: string | null }; commitments: { frequency: string; amount: string | null }[] }

function Applications() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const { data, loading, error, reload } = useApi<{ items: App[]; total: number; page: number; pageSize: number }>(`/partnership/applications/all?page=${page}${status ? `&status=${status}` : ""}`);
  const canDecide = can("partnership.approve_application");

  const decide = async (id: string, to: string) => {
    try {
      await api(`/partnership/applications/${id}/review`, { method: "PATCH", body: { status: to, reviewNotes: notes || undefined } });
      setMsg({ kind: "success", text: `Application ${titleCase(to).toLowerCase()}.` });
      setOpen(null);
      setNotes("");
      await reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "Could not update" });
    }
  };

  return (
    <div className="space-y-4">
      <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All</option>
        {["SUBMITTED", "UNDER_REVIEW", "REQUIRES_INFORMATION", "APPROVED", "DECLINED"].map((s) => <option key={s} value={s}>{titleCase(s)}</option>)}
      </Select>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {loading ? <Spinner /> : error ? <Alert kind="error">{error}</Alert> : (
        <>
          <Table>
            <thead><tr><Th>Applicant</Th><Th>Submitted</Th><Th>Status</Th><Th>Actions</Th></tr></thead>
            <tbody>
              {data?.items.map((a) => (
                <tr key={a.id}>
                  <Td>
                    <p className="font-medium">{[a.applicant.firstName, a.applicant.lastName].filter(Boolean).join(" ") || a.applicant.email}</p>
                    <p className="text-xs text-muted">{a.applicant.email}{a.applicant.phone ? ` | ${a.applicant.phone}` : ""}</p>
                    {a.motivation && <p className="mt-1 max-w-md text-xs">{a.motivation}</p>}
                    {a.reviewNotes && <p className="mt-1 text-xs italic text-muted">Notes: {a.reviewNotes}</p>}
                  </Td>
                  <Td>{fmtDate(a.submittedAt)}</Td>
                  <Td><Badge tone={statusTone(a.status)}>{titleCase(a.status)}</Badge></Td>
                  <Td>
                    {canDecide && ["SUBMITTED", "UNDER_REVIEW", "REQUIRES_INFORMATION"].includes(a.status) && (
                      open === a.id ? (
                        <div className="w-64 space-y-2">
                          <Textarea label="Notes to applicant (optional)" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                          <div className="flex flex-wrap gap-2">
                            <Button onClick={() => decide(a.id, "APPROVED")}>Approve</Button>
                            <Button variant="secondary" onClick={() => decide(a.id, "UNDER_REVIEW")}>Under review</Button>
                            <Button variant="secondary" onClick={() => decide(a.id, "REQUIRES_INFORMATION")}>Need info</Button>
                            <Button variant="danger" onClick={() => decide(a.id, "DECLINED")}>Decline</Button>
                            <Button variant="ghost" onClick={() => setOpen(null)}>Close</Button>
                          </div>
                        </div>
                      ) : <button className="text-xs font-semibold text-brand underline" onClick={() => { setOpen(a.id); setMsg(null); }}>Review</button>
                    )}
                  </Td>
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

function Partners() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi<{ items: PartnerRow[]; total: number; page: number; pageSize: number }>(`/admin/partners?page=${page}`);
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = async (p: PartnerRow) => {
    const next = p.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
    const reason = next === "SUSPENDED" ? prompt("Reason for suspending this partner (recorded in the audit log):") : undefined;
    if (next === "SUSPENDED" && !reason) return;
    try {
      await api(`/admin/partners/${p.id}/status`, { method: "PATCH", body: { status: next, reason } });
      await reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Could not update");
    }
  };
  if (loading) return <Spinner />;
  if (error) return <Alert kind="error">{error}</Alert>;
  return (
    <div className="space-y-4">
      {msg && <Alert kind="error">{msg}</Alert>}
      <Table>
        <thead><tr><Th>Partner</Th><Th>Since</Th><Th>Commitments (informational)</Th><Th>Status</Th>{can("partnership.manage_partners") && <Th>Actions</Th>}</tr></thead>
        <tbody>
          {data?.items.map((p) => (
            <tr key={p.id}>
              <Td><p className="font-medium">{[p.user.firstName, p.user.lastName].filter(Boolean).join(" ") || p.user.email}</p><p className="text-xs text-muted">{p.user.email}</p></Td>
              <Td>{fmtDate(p.createdAt)}</Td>
              <Td>{p.commitments.length ? p.commitments.map((c) => titleCase(c.frequency) + (c.amount ? ` ${c.amount}` : "")).join("; ") : "-"}</Td>
              <Td><Badge tone={statusTone(p.status)}>{p.status}</Badge></Td>
              {can("partnership.manage_partners") && <Td><button className="text-xs underline" onClick={() => toggle(p)}>{p.status === "ACTIVE" ? "Suspend" : "Reactivate"}</button></Td>}
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </div>
  );
}

export default function AdminPartnership() {
  const [tab, setTab] = useState<"apps" | "partners">("apps");
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Partnership</h1>
      <div className="flex gap-2 border-b border-line">
        {([["apps", "Applications"], ["partners", "Partners"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === k ? "border-brand text-brand" : "border-transparent text-muted"}`}>{l}</button>
        ))}
      </div>
      {tab === "apps" ? <Applications /> : <Partners />}
    </div>
  );
}
