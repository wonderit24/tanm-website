"use client";

import { useState } from "react";
import { Alert, Badge, Button, Input, Pager, Spinner, Table, Td, Th } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDate } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface UserRow { id: string; email: string; firstName: string | null; lastName: string | null; isActive: boolean; createdAt: string; roles: string[]; partner: { status: string } | null }
interface Role { id: string; name: string; description: string | null }

export default function AdminUsers() {
  const { can, user: me } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const users = useApi<{ items: UserRow[]; total: number; page: number; pageSize: number }>(`/admin/users?page=${page}${applied ? `&search=${encodeURIComponent(applied)}` : ""}`);
  const roles = useApi<Role[]>("/admin/roles");
  const manage = can("users.manage");

  const saveRoles = async () => {
    if (!editing) return;
    try {
      await api(`/admin/users/${editing.id}/roles`, { method: "PUT", body: { roles: picked } });
      setMsg({ kind: "success", text: "Roles updated." });
      setEditing(null);
      await users.reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "Could not update roles" });
    }
  };
  const toggleActive = async (u: UserRow) => {
    try {
      await api(`/admin/users/${u.id}/active`, { method: "PATCH", body: { isActive: !u.isActive } });
      await users.reload();
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "Could not update user" });
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Users &amp; roles</h1>
      <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied(search); }}>
        <Input label="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Button variant="secondary">Search</Button>
      </form>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {editing && (
        <div className="space-y-3 rounded-xl border border-line bg-card p-5">
          <h2 className="font-semibold">Roles for {editing.email}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {roles.data?.map((r) => (
              <label key={r.id} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={picked.includes(r.name)} onChange={(e) => setPicked(e.target.checked ? [...picked, r.name] : picked.filter((x) => x !== r.name))} />
                <span><strong>{r.name}</strong><span className="block text-xs text-muted">{r.description}</span></span>
              </label>
            ))}
          </div>
          <div className="flex gap-3"><Button onClick={saveRoles}>Save roles</Button><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
        </div>
      )}
      {users.loading ? <Spinner /> : users.error ? <Alert kind="error">{users.error}</Alert> : (
        <>
          <Table>
            <thead><tr><Th>Name</Th><Th>Email</Th><Th>Roles</Th><Th>Partner</Th><Th>Joined</Th><Th>Status</Th>{manage && <Th>Actions</Th>}</tr></thead>
            <tbody>
              {users.data?.items.map((u) => (
                <tr key={u.id}>
                  <Td>{[u.firstName, u.lastName].filter(Boolean).join(" ") || "-"}</Td>
                  <Td>{u.email}</Td>
                  <Td>{u.roles.length ? u.roles.join(", ") : <span className="text-muted">None</span>}</Td>
                  <Td>{u.partner ? <Badge tone={u.partner.status === "ACTIVE" ? "green" : "red"}>{u.partner.status}</Badge> : "-"}</Td>
                  <Td>{fmtDate(u.createdAt)}</Td>
                  <Td><Badge tone={u.isActive ? "green" : "red"}>{u.isActive ? "Active" : "Disabled"}</Badge></Td>
                  {manage && (
                    <Td>
                      <div className="flex gap-3 text-xs">
                        <button className="font-semibold text-brand underline" onClick={() => { setEditing(u); setPicked(u.roles); setMsg(null); }}>Roles</button>
                        {u.id !== me?.id && <button className="underline" onClick={() => toggleActive(u)}>{u.isActive ? "Disable" : "Enable"}</button>}
                      </div>
                    </Td>
                  )}
                </tr>
              ))}
            </tbody>
          </Table>
          {users.data && <Pager page={users.data.page} pageSize={users.data.pageSize} total={users.data.total} onChange={setPage} />}
        </>
      )}
    </div>
  );
}
