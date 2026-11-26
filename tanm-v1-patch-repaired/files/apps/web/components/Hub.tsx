import Link from "next/link";
import { Img } from "./Img";
import { fmtDate, fmtDateTime, titleCase } from "@/lib/format";
import { assetUrl, sget, toQuery, type Paged } from "@/lib/server";

type Filter = { eventId?: string; campaignId?: string; seriesId?: string };
interface M { id: string; slug: string; title: string; type: string; speaker: string | null; publishedAt: string | null; thumbnailAssetId: string | null }
interface T { id: string; title: string; authorName: string; body: string }
interface R { id: string; slug: string; title: string; type: string; summary: string | null }
interface E { id: string; slug: string; title: string; startsAt: string; location: string | null }

/**
 * A "content hub": everything attached to an event, campaign or series (events, messages and media,
 * testimonies, resources). Only PUBLISHED / public items are returned by the API.
 */
export async function Hub({ filter, include = ["events", "media", "testimonies", "resources"] }: { filter: Filter; include?: ("events" | "media" | "testimonies" | "resources")[] }) {
  const f = toQuery({ ...filter, pageSize: 12 });
  const [events, media, testimonies, resources] = await Promise.all([
    include.includes("events") && !filter.eventId ? sget<Paged<E>>(`/content/events${f}`) : null,
    include.includes("media") ? sget<Paged<M>>(`/content/media${f}`) : null,
    include.includes("testimonies") && !filter.seriesId ? sget<Paged<T>>(`/content/testimonies${f}`) : null,
    include.includes("resources") ? sget<Paged<R>>(`/content/resources${f}`) : null,
  ]);
  const empty = ![events, media, testimonies, resources].some((x) => x?.items.length);
  if (empty) return null;
  return (
    <div className="space-y-12">
      {events?.items.length ? (
        <section><h2 className="mb-4 text-xl font-bold">Events</h2>
          <ul className="grid gap-3 sm:grid-cols-2">{events.items.map((e) => (
            <li key={e.id} className="rounded-xl border border-line bg-card p-4"><Link href={`/events/${e.slug}`} className="font-semibold hover:text-brand">{e.title}</Link><p className="text-sm text-muted">{fmtDateTime(e.startsAt)}{e.location ? ` | ${e.location}` : ""}</p></li>
          ))}</ul></section>
      ) : null}
      {media?.items.length ? (
        <section><h2 className="mb-4 text-xl font-bold">Messages &amp; media</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{media.items.map((m) => (
            <Link key={m.id} href={`/media/${m.slug}`} className="overflow-hidden rounded-xl border border-line bg-card shadow-sm hover:border-brand">
              <Img src={assetUrl(m.thumbnailAssetId)} alt="" className="h-36 w-full object-cover" />
              <div className="p-4"><p className="text-xs uppercase text-muted">{titleCase(m.type)}</p><p className="font-semibold">{m.title}</p><p className="text-sm text-muted">{[m.speaker, fmtDate(m.publishedAt)].filter(Boolean).join(" | ")}</p></div>
            </Link>
          ))}</div></section>
      ) : null}
      {testimonies?.items.length ? (
        <section><h2 className="mb-4 text-xl font-bold">Testimonies</h2>
          <div className="grid gap-4 md:grid-cols-2">{testimonies.items.map((t) => (
            <blockquote key={t.id} className="rounded-xl border border-line bg-card p-5"><p className="text-sm leading-6">{t.body}</p><footer className="mt-2 text-sm font-semibold">{t.authorName}</footer></blockquote>
          ))}</div></section>
      ) : null}
      {resources?.items.length ? (
        <section><h2 className="mb-4 text-xl font-bold">Resources</h2>
          <ul className="space-y-2">{resources.items.map((r) => (
            <li key={r.id}><Link href={`/resources/${r.slug}`} className="font-medium text-brand hover:underline">{r.title}</Link>{r.summary && <span className="text-sm text-muted"> - {r.summary}</span>}</li>
          ))}</ul></section>
      ) : null}
    </div>
  );
}
