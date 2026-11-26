import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { Hub } from "@/components/Hub";
import { Container, PageHeader } from "@/components/ui";
import { sget } from "@/lib/server";

export default async function SeriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = await sget<{ id: string; title: string; description: string | null }>(`/content/series/${encodeURIComponent(slug)}`);
  if (!s) notFound();
  return (
    <>
      <PageHeader title={s.title} />
      <Container className="space-y-10 py-10">
        <Body text={s.description} className="max-w-3xl" />
        <Hub filter={{ seriesId: s.id }} include={["media", "resources"]} />
      </Container>
    </>
  );
}
