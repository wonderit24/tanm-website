import { Container, EmptyState, PageHeader } from "@/components/ui";
import { sget, type Paged } from "@/lib/server";

export const metadata = { title: "Stories | TANM" };

export default async function TestimoniesPage() {
  const data = await sget<Paged<{ id: string; title: string; authorName: string; body: string }>>("/content/testimonies?pageSize=50");
  return (
    <>
      <PageHeader title="Stories" subtitle="What God is doing in and through TANM." />
      <Container className="py-10">
        {data?.items.length ? (
          <div className="grid gap-5 md:grid-cols-2">
            {data.items.map((t) => (
              <article key={t.id} className="rounded-xl border border-line bg-card p-6">
                <h2 className="font-semibold">{t.title}</h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-6">{t.body}</p>
                <p className="mt-3 text-sm font-semibold text-brand">{t.authorName}</p>
              </article>
            ))}
          </div>
        ) : <EmptyState title="No stories published yet" />}
      </Container>
    </>
  );
}
