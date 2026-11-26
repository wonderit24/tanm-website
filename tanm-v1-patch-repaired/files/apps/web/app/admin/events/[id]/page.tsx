"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Alert, Badge, Button, Spinner, Table, Td, Th, statusTone } from "@/components/ui";
import { api, ApiError, downloadFile } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDateTime, titleCase } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Data {
  event: { id: string; title: string; capacity: number | null }; active: number; total: number;
  items: { id: string; status: string; createdAt: string; user: { email: string; firstName: string | null; lastName: string | null; phone: string | null } }[];
}

export default function EventRegistrations() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAuth();
  const { data, loading, error, reload } = useApi<Data>(`/admin/events/${id}/registrations`);
  const [msg, setMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const mark = async (rid: string, attended: boolean) => {
    try {
      await api(`/admin/events/registrations/${rid}`, { method: "PATCH", body: { attended } });
      await reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Could not update");
    }
  };
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error ?? "Not found"}</Alert>;
  return (
    <div className="space-y-4">
      <Link href="/admin/content/events" className="text-sm text-brand underline">Back to events</Link>
      <h1 className="text-2xl font-bold">{data.event.title}: registrations</h1>
      <p className="text-sm text-muted">{data.active} active registration(s){data.event.capacity ? ` of ${data.event.capacity} places` : ""}.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => downloadFile(`/admin/events/${id}/registrations.csv`, "registrations.csv").catch((e) => setMsg(e.message))}>Export CSV</Button>
        {can("events.manage") && (
          <Button variant="secondary" onClick={async () => {
            if (!confirm("Send a reminder to everyone currently registered?")) return;
            try { const r = await api<{ recipients: number }>(`/admin/events/${id}/remind`, { method: "POST" }); setInfo(`Reminder sent to ${r.recipients} attendee(s).`); setMsg(null); }
            catch (e) { setMsg(e instanceof ApiError ? e.message : "Could not send reminders"); }
          }}>Send reminder</Button>
        )}
      </div>
      {info && <Alert kind="success">{info}</Alert>}
      {msg && <Alert kind="error">{msg}</Alert>}
      <Table>
        <thead><tr><Th>Name</Th><Th>Email</Th><Th>Phone</Th><Th>Registered</Th><Th>Status</Th>{can("events.manage") && <Th>Attendance</Th>}</tr></thead>
        <tbody>
          {data.items.map((r) => (
            <tr key={r.id}>
              <Td>{[r.user.firstName, r.user.lastName].filter(Boolean).join(" ") || "-"}</Td>
              <Td>{r.user.email}</Td><Td>{r.user.phone ?? "-"}</Td><Td>{fmtDateTime(r.createdAt)}</Td>
              <Td><Badge tone={statusTone(r.status)}>{titleCase(r.status)}</Badge></Td>
              {can("events.manage") && <Td>{r.status !== "CANCELLED" && <button className="text-xs underline" onClick={() => mark(r.id, r.status !== "ATTENDED")}>{r.status === "ATTENDED" ? "Undo" : "Mark attended"}</button>}</Td>}
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
