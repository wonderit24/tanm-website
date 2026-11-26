"use client";

import Link from "next/link";
import { Alert, Card, Spinner } from "@/components/ui";
import { fmtMoney } from "@/lib/format";
import { useApi } from "@/lib/hooks";

interface Dash {
  partnership?: { pendingApplications: number; activePartners: number };
  finance?: { pendingVerification: number; verifiedThisMonth: string; verifiedCountThisMonth: number; flaggedTransactions: number; currency: string };
  events?: { upcoming: number; registrationsNext30Days: number };
  content?: { unpublishedMedia: number; unpublishedResources: number; unpublishedPages: number };
  communications?: { newContactMessages: number };
  users?: { total: number; active: number };
}

function Stat({ label, value, href, warn }: { label: string; value: string | number; href?: string; warn?: boolean }) {
  const body = (
    <Card className={warn ? "border-amber-300" : ""}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </Card>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default function AdminDashboard() {
  const { data, loading, error } = useApi<Dash>("/admin/dashboard");
  if (loading) return <Spinner />;
  if (error || !data) return <Alert kind="error">{error ?? "Could not load the dashboard"}</Alert>;
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      {data.partnership && (
        <section><h2 className="mb-3 font-semibold">Partnership</h2><div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Applications awaiting review" value={data.partnership.pendingApplications} href="/admin/partnership" warn={data.partnership.pendingApplications > 0} />
          <Stat label="Active partners" value={data.partnership.activePartners} href="/admin/partnership" />
        </div></section>
      )}
      {data.finance && (
        <section><h2 className="mb-3 font-semibold">Finance</h2><div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Manual gifts awaiting verification" value={data.finance.pendingVerification} href="/admin/giving" warn={data.finance.pendingVerification > 0} />
          <Stat label="Verified this month" value={fmtMoney(data.finance.verifiedThisMonth, data.finance.currency)} />
          <Stat label="Flagged payments" value={data.finance.flaggedTransactions} href="/admin/giving" warn={data.finance.flaggedTransactions > 0} />
        </div></section>
      )}
      {data.events && (
        <section><h2 className="mb-3 font-semibold">Events</h2><div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Upcoming events" value={data.events.upcoming} href="/admin/content/events" />
          <Stat label="Registrations (next 30 days)" value={data.events.registrationsNext30Days} />
        </div></section>
      )}
      {data.content && (
        <section><h2 className="mb-3 font-semibold">Content</h2><div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Unpublished media" value={data.content.unpublishedMedia} href="/admin/content/media" />
          <Stat label="Unpublished resources" value={data.content.unpublishedResources} href="/admin/content/resources" />
          <Stat label="Unpublished pages" value={data.content.unpublishedPages} href="/admin/content/pages" />
        </div></section>
      )}
      {data.communications && <section><h2 className="mb-3 font-semibold">Communications</h2><div className="grid gap-4 sm:grid-cols-3"><Stat label="New contact messages" value={data.communications.newContactMessages} href="/admin/contact" warn={data.communications.newContactMessages > 0} /></div></section>}
      {data.users && <section><h2 className="mb-3 font-semibold">Users</h2><div className="grid gap-4 sm:grid-cols-3"><Stat label="Total accounts" value={data.users.total} href="/admin/users" /><Stat label="Active accounts" value={data.users.active} /></div></section>}
    </div>
  );
}
