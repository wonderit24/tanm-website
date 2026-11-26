"use client";

import { useState } from "react";
import { Alert, Button, Card, Input, Spinner, Table, Td, Th } from "@/components/ui";
import { downloadFile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtMoney, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Giving { currency: string; count: number; total: string; byMonth: { key: string; total: string }[]; byPurpose: { key: string; total: string }[]; bySource: { key: string; total: string }[] }
interface PartnerReport { applications: { status: string; count: number }[]; partners: { status: string; count: number }[] }

function GivingReport() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const qs = `${from ? `from=${from}` : ""}${from && to ? "&" : ""}${to ? `to=${to}` : ""}`;
  const { data, loading, error } = useApi<Giving>(`/admin/reports/giving${qs ? `?${qs}` : ""}`);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold">Giving (verified only)</h2>
      <div className="flex flex-wrap items-end gap-3">
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button variant="secondary" onClick={() => downloadFile(`/admin/reports/giving.csv${qs ? `?${qs}` : ""}`, "verified-giving.csv").catch((e) => setErr(e.message))}>Export CSV</Button>
      </div>
      {err && <Alert kind="error">{err}</Alert>}
      {loading ? <Spinner /> : error ? <Alert kind="error">{error}</Alert> : data && (
        <>
          <div className="grid gap-4 sm:grid-cols-2"><Card><p className="text-sm text-muted">Total verified</p><p className="text-2xl font-bold">{fmtMoney(data.total, data.currency)}</p></Card><Card><p className="text-sm text-muted">Gifts</p><p className="text-2xl font-bold">{data.count}</p></Card></div>
          <div className="grid gap-6 lg:grid-cols-3">
            {([["By month", data.byMonth], ["By purpose", data.byPurpose], ["By source", data.bySource]] as const).map(([title, rows]) => (
              <div key={title}>
                <h3 className="mb-2 text-sm font-semibold">{title}</h3>
                <Table><thead><tr><Th>{title.replace("By ", "")}</Th><Th>Total</Th></tr></thead>
                  <tbody>{rows.map((r) => <tr key={r.key}><Td>{title === "By month" ? r.key : titleCase(r.key)}</Td><Td>{fmtMoney(r.total, data.currency)}</Td></tr>)}</tbody></Table>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PartnersReport() {
  const { data, loading, error } = useApi<PartnerReport>("/admin/reports/partners");
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error}</Alert>;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Partnership</h2>
      <div className="grid gap-6 sm:grid-cols-2">
        <Table><thead><tr><Th>Applications</Th><Th>Count</Th></tr></thead><tbody>{data.applications.map((r) => <tr key={r.status}><Td>{titleCase(r.status)}</Td><Td>{r.count}</Td></tr>)}</tbody></Table>
        <Table><thead><tr><Th>Partners</Th><Th>Count</Th></tr></thead><tbody>{data.partners.map((r) => <tr key={r.status}><Td>{titleCase(r.status)}</Td><Td>{r.count}</Td></tr>)}</tbody></Table>
      </div>
    </section>
  );
}

export default function AdminReports() {
  const { can } = useAuth();
  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-bold">Reports</h1>
      {can("finance.view_reports") && <GivingReport />}
      {can("reports.view") && <PartnersReport />}
    </div>
  );
}
