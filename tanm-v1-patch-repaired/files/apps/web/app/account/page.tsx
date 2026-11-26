"use client";

import Link from "next/link";
import { useState } from "react";
import { RequireAuth } from "@/components/RequireAuth";
import { Alert, Badge, Button, Card, Container, EmptyState, Input, LinkButton, PageHeader, Spinner } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDateTime } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Reg { id: string; status: string; event: { id: string; slug: string; title: string; startsAt: string; location: string | null } }
interface Notif { id: string; title: string; body: string; linkUrl: string | null; readAt: string | null; createdAt: string }

function Profile() {
  const { user, reload } = useAuth();
  const [f, setF] = useState({ firstName: user?.firstName ?? "", lastName: user?.lastName ?? "", phone: user?.phone ?? "" });
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/users/me", { method: "PATCH", body: f });
      await reload();
      setMsg({ kind: "success", text: "Profile saved." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Could not save" });
    }
  };
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Profile</h2>
      <form onSubmit={save} className="space-y-3">
        <p className="text-sm text-muted">{user?.email}</p>
        <Input label="First name" maxLength={100} value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} />
        <Input label="Last name" maxLength={100} value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} />
        <Input label="Phone" maxLength={30} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button>Save profile</Button>
      </form>
    </Card>
  );
}

function Password() {
  const [f, setF] = useState({ currentPassword: "", newPassword: "" });
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api("/auth/change-password", { body: f });
      setF({ currentPassword: "", newPassword: "" });
      setMsg({ kind: "success", text: "Password changed. Other devices have been signed out." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Could not change password" });
    }
  };
  return (
    <Card>
      <h2 className="mb-3 font-semibold">Change password</h2>
      <form onSubmit={save} className="space-y-3">
        <Input label="Current password" type="password" autoComplete="current-password" required value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} />
        <Input label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button variant="secondary">Change password</Button>
      </form>
    </Card>
  );
}

function Account() {
  const { user, isPartner, isStaff } = useAuth();
  const regs = useApi<Reg[]>("/events/registrations/mine");
  const notifs = useApi<{ items: Notif[]; unreadCount: number }>("/notifications");
  const readAll = async () => { await api("/notifications/read-all", { method: "POST" }); await notifs.reload(); };
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card>
          <h2 className="mb-3 font-semibold">Notifications {notifs.data?.unreadCount ? <Badge tone="amber">{notifs.data.unreadCount} new</Badge> : null}</h2>
          {notifs.loading ? <Spinner /> : notifs.data?.items.length ? (
            <>
              <ul className="space-y-3">
                {notifs.data.items.slice(0, 10).map((n) => (
                  <li key={n.id} className={`text-sm ${n.readAt ? "text-muted" : ""}`}>
                    <p className="font-medium">{n.linkUrl ? <Link href={n.linkUrl} className="hover:text-brand">{n.title}</Link> : n.title}</p>
                    <p>{n.body}</p>
                    <p className="text-xs text-muted">{fmtDateTime(n.createdAt)}</p>
                  </li>
                ))}
              </ul>
              <Button variant="ghost" className="mt-3" onClick={readAll}>Mark all as read</Button>
            </>
          ) : <p className="text-sm text-muted">No notifications yet.</p>}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">My event registrations</h2>
          {regs.loading ? <Spinner /> : regs.data?.length ? (
            <ul className="space-y-2 text-sm">
              {regs.data.map((r) => (
                <li key={r.id}><Link className="font-medium hover:text-brand" href={`/events/${r.event.slug}`}>{r.event.title}</Link> <span className="text-muted">| {fmtDateTime(r.event.startsAt)}{r.event.location ? ` | ${r.event.location}` : ""}</span></li>
              ))}
            </ul>
          ) : <EmptyState title="You have not registered for any events"><Link className="underline" href="/events">Browse events</Link></EmptyState>}
        </Card>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/partner/giving" variant="secondary">My giving &amp; receipts</LinkButton>
          {isPartner && <LinkButton href="/partner" variant="secondary">Partner portal</LinkButton>}
          {!isPartner && <LinkButton href="/partnership" variant="secondary">Become a partner</LinkButton>}
          {isStaff && <LinkButton href="/admin" variant="secondary">Admin portal</LinkButton>}
        </div>
      </div>
      <div className="space-y-6">
        {user && <Profile />}
        <Password />
      </div>
    </div>
  );
}

export default function AccountPage() {
  return (
    <>
      <PageHeader title="My account" />
      <Container className="py-10"><RequireAuth><Account /></RequireAuth></Container>
    </>
  );
}
