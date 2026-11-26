import Link from "next/link";
import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { Img } from "@/components/Img";
import { Container, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { sget, toQuery, type Paged } from "@/lib/server";

interface Ministry { id: string; name: string; summary: string | null; description: string | null; imageUrl: string | null }

export default async function MinistryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ministry = await sget<Ministry>(`/content/ministries/${encodeURIComponent(slug)}`);
  if (!ministry) notFound();
  const [events, media] = await Promise.all([
    sget<Paged<{ id: string; slug: string; title: string; startsAt: string }>>(`/content/events${toQuery({ ministryId: ministry.id, when: "upcoming", pageSize: 5 })}`),
    sget<Paged<{ id: string; slug: string; title: string }>>(`/content/media${toQuery({ ministryId: ministry.id, pageSize: 5 })}`),
  ]);
  return (
    <>
      <PageHeader title={ministry.name} subtitle={ministry.summary ?? undefined} />
      <Container className="grid gap-10 py-10 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Img src={ministry.imageUrl} alt="" className="mb-6 max-h-80 w-full rounded-xl object-cover" />
          <Body text={ministry.description} />
        </div>
        <aside className="space-y-8">
          <div>
            <h2 className="mb-3 font-semibold">Upcoming events</h2>
            {events?.items.length ? (
              <ul className="space-y-2 text-sm">
                {events.items.map((e) => (
                  <li key={e.id}><Link className="font-medium hover:text-brand" href={`/events/${e.slug}`}>{e.title}</Link><br /><span className="text-muted">{fmtDateTime(e.startsAt)}</span></li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">No upcoming events.</p>}
          </div>
          <div>
            <h2 className="mb-3 font-semibold">Media</h2>
            {media?.items.length ? (
              <ul className="space-y-2 text-sm">{media.items.map((m) => <li key={m.id}><Link className="hover:text-brand" href={`/media/${m.slug}`}>{m.title}</Link></li>)}</ul>
            ) : <p className="text-sm text-muted">No media yet.</p>}
          </div>
        </aside>
      </Container>
    </>
  );
}
