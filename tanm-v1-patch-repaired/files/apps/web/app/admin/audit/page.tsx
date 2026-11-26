"use client";

import { useState } from "react";
import { Alert, Button, Input, Pager, Spinner, Table, Td, Th } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Entry {
  id: string; action: string; entityType: string; entityId: string | null; createdAt: string; ipAddress: string | null;
  previousState: unknown; newState: unknown; metadata: unknown; actor: { email: string } | null;
}

export default function AdminAudit() {
  const [page, setPage] = useState(1);
  const [entityType, setEntityType] = useState("");
  const [action, setAction] = useState("");
  const [applied, setApplied] = useState({ entityType: "", action: "" });
  const qs = `page=${page}${applied.entityType ? `&entityType=${encodeURIComponent(applied.entityType)}` : ""}${applied.action ? `&action=${encodeURIComponent(applied.action)}` : ""}`;
  const { data, loading, error } = useApi<{ items: Entry[]; total: number; page: number; pageSize: number }>(`/admin/audit?${qs}`);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Audit log</h1>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied({ entityType, action }); }}>
        <Input label="Entity type (e.g. GivingRecord)" value={entityType} onChange={(e) => setEntityType(e.target.value)} />
        <Input label="Action contains (e.g. giving.)" value={action} onChange={(e) => setAction(e.target.value)} />
        <Button variant="secondary">Filter</Button>
      </form>
      {loading ? <Spinner /> : error ? <Alert kind="error">{error}</Alert> : (
        <>
          <Table>
            <thead><tr><Th>When</Th><Th>Who</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
            <tbody>
              {data?.items.map((a) => (
                <tr key={a.id}>
                  <Td>{fmtDateTime(a.createdAt)}</Td>
                  <Td>{a.actor?.email ?? <span className="text-muted">system</span>}</Td>
                  <Td><span className="font-mono text-xs">{a.action}</span></Td>
                  <Td>{a.entityType}<br /><span className="font-mono text-xs text-muted">{a.entityId}</span></Td>
                  <Td>
                    <details><summary className="cursor-pointer text-xs text-brand">View</summary>
                      <pre className="mt-2 max-w-md overflow-x-auto whitespace-pre-wrap rounded bg-soft p-2 text-xs">{JSON.stringify({ before: a.previousState, after: a.newState, meta: a.metadata, ip: a.ipAddress }, null, 2)}</pre>
                    </details>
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
