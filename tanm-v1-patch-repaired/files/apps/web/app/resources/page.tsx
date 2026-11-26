import Link from "next/link";
import { MemberResources } from "@/components/MemberResources";
import { Badge, Container, EmptyState, PageHeader } from "@/components/ui";
import { titleCase } from "@/lib/format";
import { sget, toQuery, type Paged } from "@/lib/server";

export const metadata = { title: "Resources | TANM" };
const TYPES = ["DEVOTIONAL", "STUDY_GUIDE", "DOCUMENT", "LINK", "OTHER"];

interface Res { id: string; slug: string; title: string; type: string; summary: string | null; access: string; locked?: boolean }

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  // Server-side listing is anonymous and therefore public-only; members-only items load client-side after sign-in (MemberResources).
  const data = await sget<Paged<Res>>(`/content/resources${toQuery({ q: str("q"), type: str("type"), pageSize: 30 })}`);
  return (
    <>
      <PageHeader title="Resources" subtitle="Devotionals, study guides and downloads to help you grow." />
      <Container className="py-8">
        <form action="/resources" className="mb-6 flex flex-wrap gap-3">
          <input name="q" defaultValue={str("q")} placeholder="Search resources" aria-label="Search resources" className="rounded-lg border border-line bg-background px-3 py-2 text-sm" />
          <select name="type" defaultValue={str("type") ?? ""} aria-label="Type" className="rounded-lg border border-line bg-background px-3 py-2 text-sm">
            <option value="">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
          </select>
          <button className="rounded-lg bg-brand-solid px-4 py-2 text-sm font-semibold text-white">Search</button>
        </form>
        {data?.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((r) => (
              <Link key={r.id} href={`/resources/${r.slug}`} className="rounded-xl border border-line bg-card p-5 shadow-sm hover:border-brand">
                <div className="mb-2 flex items-center gap-2">
                  <Badge tone="blue">{titleCase(r.type)}</Badge>
                  {r.access !== "PUBLIC" && <Badge tone="amber">{r.access === "PARTNERS" ? "Partners" : "Members"}</Badge>}
                </div>
                <h2 className="font-semibold">{r.title}</h2>
                {r.summary && <p className="mt-2 text-sm text-muted">{r.summary}</p>}
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title="No public resources found" />
        )}
        <MemberResources q={str("q")} type={str("type")} />
      </Container>
    </>
  );
}
