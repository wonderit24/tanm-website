import Link from "next/link";
import { Img } from "@/components/Img";
import { Container, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate, titleCase } from "@/lib/format";
import { assetUrl, sget, toQuery, type Paged } from "@/lib/server";

export const metadata = { title: "Media | TANM" };
const TYPES = ["MESSAGE", "VIDEO", "AUDIO", "PHOTO", "TESTIMONY", "REEL", "EXCERPT"];

interface MediaItem { id: string; slug: string; type: string; title: string; speaker: string | null; publishedAt: string | null; thumbnailAssetId: string | null; series: { title: string } | null }

export default async function MediaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const data = await sget<Paged<MediaItem>>(`/content/media${toQuery({ q: str("q"), type: str("type"), speaker: str("speaker"), pageSize: 24, page: str("page") })}`);
  return (
    <>
      <PageHeader title="Media library" subtitle="Messages, videos, audio and photos from TANM." />
      <Container className="py-8">
        <form action="/media" className="mb-6 flex flex-wrap gap-3">
          <input name="q" defaultValue={str("q")} placeholder="Search title, speaker, topic, scripture" aria-label="Search media" className="min-w-64 rounded-lg border border-line bg-background px-3 py-2 text-sm" />
          <select name="type" defaultValue={str("type") ?? ""} aria-label="Type" className="rounded-lg border border-line bg-background px-3 py-2 text-sm">
            <option value="">All types</option>
            {TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}
          </select>
          <button className="rounded-lg bg-brand-solid px-4 py-2 text-sm font-semibold text-white">Search</button>
        </form>
        {data?.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((m) => (
              <Link key={m.id} href={`/media/${m.slug}`} className="overflow-hidden rounded-xl border border-line bg-card shadow-sm hover:border-brand">
                <Img src={assetUrl(m.thumbnailAssetId)} alt="" className="h-44 w-full object-cover" />
                <div className="space-y-1 p-4">
                  <p className="text-xs uppercase text-muted">{titleCase(m.type)}{m.series ? ` | ${m.series.title}` : ""}</p>
                  <h2 className="font-semibold">{m.title}</h2>
                  <p className="text-sm text-muted">{[m.speaker, fmtDate(m.publishedAt)].filter(Boolean).join(" | ")}</p>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title="No media found" />
        )}
      </Container>
    </>
  );
}
