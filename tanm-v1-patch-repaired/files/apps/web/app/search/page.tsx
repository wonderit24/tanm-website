import Link from "next/link";
import { Container, EmptyState, PageHeader } from "@/components/ui";
import { sget } from "@/lib/server";

export const metadata = { title: "Search | TANM" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const data = q.length >= 2 ? await sget<{ hits: { type: string; title: string; summary: string | null; url: string }[] }>(`/search?q=${encodeURIComponent(q)}`) : null;
  return (
    <>
      <PageHeader title="Search" subtitle="Ministries, events, media, resources and pages." />
      <Container className="max-w-3xl py-8">
        <form action="/search" className="mb-6 flex gap-3">
          <input name="q" defaultValue={q} placeholder="What are you looking for?" aria-label="Search" className="flex-1 rounded-lg border border-line bg-background px-3 py-2" />
          <button className="rounded-lg bg-brand-solid px-4 py-2 font-semibold text-white">Search</button>
        </form>
        {q.length > 0 && q.length < 2 && <p className="text-sm text-muted">Type at least two characters.</p>}
        {data && (data.hits.length ? (
          <ul className="space-y-4">
            {data.hits.map((h) => (
              <li key={h.url} className="rounded-xl border border-line bg-card p-4">
                <p className="text-xs uppercase text-muted">{h.type}</p>
                <Link href={h.url} className="font-semibold text-brand hover:underline">{h.title}</Link>
                {h.summary && <p className="mt-1 text-sm text-muted">{h.summary}</p>}
              </li>
            ))}
          </ul>
        ) : <EmptyState title={`No results for "${q}"`} />)}
      </Container>
    </>
  );
}
