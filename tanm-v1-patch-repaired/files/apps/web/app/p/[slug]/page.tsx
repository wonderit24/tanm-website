import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { Container, PageHeader } from "@/components/ui";
import { sget } from "@/lib/server";

interface CmsPage { title: string; body: string; seoTitle: string | null; seoDescription: string | null }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const page = await sget<CmsPage>(`/content/pages/${encodeURIComponent(slug)}`);
  return { title: page ? `${page.seoTitle ?? page.title} | TANM` : "TANM", description: page?.seoDescription ?? undefined };
}

export default async function CmsPageView({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const page = await sget<CmsPage>(`/content/pages/${encodeURIComponent(slug)}`);
  if (!page) notFound();
  return (
    <>
      <PageHeader title={page.title} />
      <Container className="max-w-3xl py-10"><Body text={page.body} /></Container>
    </>
  );
}
