import Link from "next/link";
import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { Container, PageHeader } from "@/components/ui";
import { fmtDate, titleCase, youtubeEmbed } from "@/lib/format";
import { assetUrl, sget } from "@/lib/server";

interface MediaDetail {
  title: string; type: string; description: string | null; speaker: string | null; topic: string | null; scripture: string | null;
  publishedAt: string | null; externalUrl: string | null;
  fileAsset: { id: string; mimeType: string; kind: string; originalName: string } | null;
  thumbnailAssetId: string | null;
  series: { title: string } | null; event: { title: string; slug: string } | null; ministry: { name: string; slug: string } | null;
}

export default async function MediaDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const m = await sget<MediaDetail>(`/content/media/${encodeURIComponent(slug)}`);
  if (!m) notFound();
  const embed = youtubeEmbed(m.externalUrl);
  const file = assetUrl(m.fileAsset?.id);
  return (
    <>
      <PageHeader title={m.title} subtitle={[titleCase(m.type), m.speaker, fmtDate(m.publishedAt)].filter(Boolean).join(" | ")} />
      <Container className="max-w-4xl space-y-6 py-10">
        {embed && (
          <div className="aspect-video overflow-hidden rounded-xl border border-line">
            <iframe src={embed} title={m.title} className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
          </div>
        )}
        {file && m.fileAsset?.kind === "VIDEO" && <video controls preload="metadata" className="w-full rounded-xl" src={file} />}
        {file && m.fileAsset?.kind === "AUDIO" && <audio controls preload="metadata" className="w-full" src={file} />}
        {file && m.fileAsset?.kind === "IMAGE" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file} alt={m.title} className="w-full rounded-xl" />
        )}
        {file && m.fileAsset?.kind === "DOCUMENT" && <a className="font-semibold text-brand underline" href={file} target="_blank" rel="noopener">Open document</a>}
        {!embed && m.externalUrl && <a className="font-semibold text-brand underline" href={m.externalUrl} target="_blank" rel="noopener noreferrer">Open external link</a>}
        <Body text={m.description} />
        <dl className="grid gap-2 rounded-xl border border-line bg-card p-4 text-sm sm:grid-cols-2">
          {m.topic && <div><dt className="font-semibold">Topic</dt><dd className="text-muted">{m.topic}</dd></div>}
          {m.scripture && <div><dt className="font-semibold">Scripture</dt><dd className="text-muted">{m.scripture}</dd></div>}
          {m.series && <div><dt className="font-semibold">Series</dt><dd className="text-muted">{m.series.title}</dd></div>}
          {m.event && <div><dt className="font-semibold">Event</dt><dd><Link className="text-brand" href={`/events/${m.event.slug}`}>{m.event.title}</Link></dd></div>}
          {m.ministry && <div><dt className="font-semibold">Ministry</dt><dd><Link className="text-brand" href={`/ministries/${m.ministry.slug}`}>{m.ministry.name}</Link></dd></div>}
        </dl>
      </Container>
    </>
  );
}
