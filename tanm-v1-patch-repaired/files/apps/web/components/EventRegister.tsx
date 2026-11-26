"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Alert, Button } from "./ui";

export function EventRegister({ eventId, open, full }: { eventId: string; open: boolean; full?: boolean }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const [registered, setRegistered] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ event: { id: string } }[]>("/events/registrations/mine")
      .then((rows) => setRegistered(rows.some((r) => r.event.id === eventId)))
      .catch(() => setRegistered(false));
  }, [user, eventId]);

  if (loading) return null;
  if (!open) return <Alert>Registration is not open for this event.</Alert>;
  if (!user) {
    return (
      <Alert>
        <Link className="font-semibold underline" href={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link> or{" "}
        <Link className="font-semibold underline" href="/register">create an account</Link> to register.
      </Alert>
    );
  }
  const act = async (method: "POST" | "DELETE") => {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/events/${eventId}/register`, { method });
      setRegistered(method === "POST");
      setMsg({ kind: "success", text: method === "POST" ? "You are registered. A confirmation was added to your notifications." : "Your registration was cancelled." });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof ApiError ? e.message : "Something went wrong" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {registered ? (
        <Button variant="secondary" disabled={busy} onClick={() => act("DELETE")}>Cancel my registration</Button>
      ) : (
        <Button disabled={busy || full} onClick={() => act("POST")}>{full ? "Event is full" : busy ? "Registering..." : "Register"}</Button>
      )}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
    </div>
  );
}
