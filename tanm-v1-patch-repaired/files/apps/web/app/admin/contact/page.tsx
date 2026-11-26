"use client";

import { useState } from "react";
import { Alert, Badge, Pager, Spinner, Table, Td, Th, statusTone } from "@/components/ui";
import { api } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Msg { id: string; name: string; email: string; subject: string | null; message: string; status: string; createdAt: string }

export default function AdminContact() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApi<{ items: Msg[]; total: number; page: number; pageSize: number }>(`/admin/contact?page=${page}`);
  const handle = async (id: string) => { await api(`/admin/contact/${id}`, { method: "PATCH", body: { status: "HANDLED" } }); await reload(); };
  if (loading) return <Spinner />;
  if (error) return <Alert kind="error">{error}</Alert>;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Contact messages</h1>
      <Table>
        <thead><tr><Th>Received</Th><Th>From</Th><Th>Message</Th><Th>Status</Th></tr></thead>
        <tbody>
          {data?.items.map((m) => (
            <tr key={m.id}>
              <Td>{fmtDateTime(m.createdAt)}</Td>
              <Td><p className="font-medium">{m.name}</p><a className="text-xs text-brand underline" href={`mailto:${m.email}`}>{m.email}</a></Td>
              <Td><p className="font-medium">{m.subject}</p><p className="max-w-lg whitespace-pre-line text-sm">{m.message}</p></Td>
              <Td><Badge tone={statusTone(m.status)}>{m.status}</Badge>{m.status === "NEW" && <button className="ml-2 text-xs underline" onClick={() => handle(m.id)}>Mark handled</button>}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {data && <Pager page={data.page} pageSize={data.pageSize} total={data.total} onChange={setPage} />}
    </div>
  );
}
