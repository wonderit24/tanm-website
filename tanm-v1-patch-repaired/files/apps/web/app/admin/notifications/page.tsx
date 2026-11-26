"use client";

import { useState } from "react";
import { Alert, Button, Input, Select, Textarea } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function AdminNotifications() {
  const { can } = useAuth();
  const everyone = can("communications.manage");
  const [f, setF] = useState({ audience: "PARTNERS", title: "", body: "", linkUrl: "" });
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirm(`Send this in-app notification to ${f.audience === "ALL" ? "ALL users" : "all active partners"}?`)) return;
    setBusy(true);
    try {
      const r = await api<{ recipients: number }>("/admin/notifications/broadcast", { body: { ...f, linkUrl: f.linkUrl || undefined } });
      setMsg({ kind: "success", text: `Sent to ${r.recipients} recipient(s).` });
      setF({ ...f, title: "", body: "", linkUrl: "" });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? (err.details ?? [err.message]).join(". ") : "Could not send" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Send a notification</h1>
      <Alert>Broadcasts appear in each person&apos;s in-app notifications. Email broadcasts are not part of V1; transactional emails (receipts, approvals, password resets) are sent individually when SMTP is configured.</Alert>
      <form onSubmit={send} className="space-y-4">
        <Select label="Audience" value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}>
          <option value="PARTNERS">Active partners</option>{everyone && <option value="ALL">All users</option>}
        </Select>
        <Input label="Title" required maxLength={150} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <Textarea label="Message" required maxLength={2000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <Input label="Link (optional, site path like /events)" value={f.linkUrl} onChange={(e) => setF({ ...f, linkUrl: e.target.value })} />
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <Button disabled={busy}>{busy ? "Sending..." : "Send"}</Button>
      </form>
    </div>
  );
}
