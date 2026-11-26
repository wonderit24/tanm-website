"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Badge, Button, Card, Container, LinkButton, PageHeader, Textarea, statusTone } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { fmtDate, titleCase } from "@/lib/format";

interface Application { id: string; status: string; submittedAt: string; reviewNotes: string | null }

export default function PartnershipPage() {
  const { user, loading, isPartner } = useAuth();
  const [apps, setApps] = useState<Application[] | null>(null);
  const [motivation, setMotivation] = useState("");
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<Application[]>("/partnership/applications").then(setApps).catch(() => setApps([]));
  useEffect(() => {
    if (user) void load();
  }, [user]);

  const active = apps?.find((a) => ["SUBMITTED", "UNDER_REVIEW", "REQUIRES_INFORMATION", "APPROVED"].includes(a.status));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api("/partnership/applications", { body: { motivation } });
      setMsg({ kind: "success", text: "Application submitted. We will let you know once it has been reviewed." });
      setMotivation("");
      await load();
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Could not submit" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Partner with TANM" subtitle="Stand with us as we raise a generation on fire for God." />
      <Container className="grid gap-8 py-10 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <h2 className="text-xl font-bold">What partnership means</h2>
          <p className="leading-7 text-muted">
            Partners are a committed family of supporters who pray, serve and give toward the work of TANM. Partnership is a voluntary,
            relational commitment. Applying is separate from giving: a gift never makes you a partner on its own, and a partnership
            commitment never creates a debt or obligation.
          </p>
          <p className="leading-7 text-muted">Once approved you gain access to the partner portal: your giving history, receipts, statements, and partner-only resources.</p>
          <LinkButton href="/give" variant="secondary">Give without partnering</LinkButton>
        </div>
        <Card>
          <h2 className="mb-3 font-semibold">Apply</h2>
          {loading ? null : !user ? (
            <p className="text-sm text-muted"><Link className="font-semibold text-brand underline" href="/login?next=/partnership">Sign in</Link> or <Link className="font-semibold text-brand underline" href="/register">create an account</Link> to apply.</p>
          ) : isPartner ? (
            <div className="space-y-3 text-sm"><Alert kind="success">You are an approved TANM partner.</Alert><LinkButton href="/partner">Open partner portal</LinkButton></div>
          ) : active ? (
            <div className="space-y-2 text-sm">
              <p>Your application: <Badge tone={statusTone(active.status)}>{titleCase(active.status)}</Badge></p>
              <p className="text-muted">Submitted {fmtDate(active.submittedAt)}</p>
              {active.reviewNotes && <Alert>{active.reviewNotes}</Alert>}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <Textarea label="Why would you like to partner with TANM? (optional)" maxLength={2000} value={motivation} onChange={(e) => setMotivation(e.target.value)} />
              <Button disabled={busy}>{busy ? "Submitting..." : "Submit application"}</Button>
            </form>
          )}
          {msg && <div className="mt-3"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
        </Card>
      </Container>
    </>
  );
}
