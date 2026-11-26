import { notFound } from "next/navigation";
import { ResourceView } from "@/components/ResourceView";
import { Container, PageHeader } from "@/components/ui";
import { titleCase } from "@/lib/format";
import { sget } from "@/lib/server";

export default async function ResourcePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await sget<{
    slug: string; title: string; type: string; summary: string | null; body: string | null; access: string; locked?: boolean;
    fileAsset: { id: string; originalName: string; mimeType: string } | null;
  }>(`/content/resources/${encodeURIComponent(slug)}`);
  if (!r) notFound();
  return (
    <>
      <PageHeader title={r.title} subtitle={titleCase(r.type)} />
      <Container className="max-w-3xl py-10"><ResourceView slug={slug} initial={r} /></Container>
    </>
  );
}
