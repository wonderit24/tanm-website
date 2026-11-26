import Link from "next/link";
import { Container, EmptyState, PageHeader } from "@/components/ui";
import { sget, type Paged } from "@/lib/server";

export const metadata = { title: "Series | TANM" };

export default async function SeriesListPage() {
  const data = await sget<Paged<{ id: string; slug: string; title: string; description: string | null }>>("/content/series?pageSize=30");
  return (
    <>
      <PageHeader title="Series" subtitle="Message series and teaching collections." />
      <Container className="py-10">
        {data?.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((s) => (
              <Link key={s.id} href={`/series/${s.slug}`} className="rounded-xl border border-line bg-card p-5 shadow-sm hover:border-brand">
                <h2 className="font-semibold">{s.title}</h2>{s.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{s.description}</p>}
              </Link>
            ))}
          </div>
        ) : <EmptyState title="No series yet" />}
      </Container>
    </>
  );
}
