import Link from "next/link";
import { Img } from "@/components/Img";
import { Badge, Container, EmptyState, PageHeader, statusTone } from "@/components/ui";
import { fmtDateTime, titleCase } from "@/lib/format";
import { sget, toQuery, type Paged } from "@/lib/server";

export const metadata = { title: "Events | TANM" };

interface EventItem { id: string; slug: string; title: string; startsAt: string; location: string | null; imageUrl: string | null; status: string; ministry: { name: string } | null }

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const when = sp.when === "past" ? "past" : "upcoming";
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const data = await sget<Paged<EventItem>>(`/content/events${toQuery({ when, q, pageSize: 30 })}`);
  return (
    <>
      <PageHeader title="Events" subtitle="Gatherings, camps, conferences and outreaches." />
      <Container className="py-8">
        <form className="mb-6 flex flex-wrap items-center gap-3" action="/events">
          <input name="q" defaultValue={q} placeholder="Search events" aria-label="Search events" className="rounded-lg border border-line bg-background px-3 py-2 text-sm" />
          <select name="when" defaultValue={when} aria-label="Time" className="rounded-lg border border-line bg-background px-3 py-2 text-sm">
            <option value="upcoming">Upcoming</option>
            <option value="past">Past</option>
          </select>
          <button className="rounded-lg bg-brand-solid px-4 py-2 text-sm font-semibold text-white">Filter</button>
        </form>
        {data?.items.length ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((e) => (
              <Link key={e.id} href={`/events/${e.slug}`} className="overflow-hidden rounded-xl border border-line bg-card shadow-sm hover:border-brand">
                <Img src={e.imageUrl} alt="" className="h-40 w-full object-cover" />
                <div className="space-y-1 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase text-brand">{fmtDateTime(e.startsAt)}</p>
                    {e.status === "REGISTRATION_OPEN" && <Badge tone={statusTone(e.status)}>{titleCase(e.status)}</Badge>}
                  </div>
                  <h2 className="font-semibold">{e.title}</h2>
                  {e.location && <p className="text-sm text-muted">{e.location}</p>}
                  {e.ministry && <p className="text-xs text-muted">{e.ministry.name}</p>}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title={when === "past" ? "No past events found" : "No upcoming events found"} />
        )}
      </Container>
    </>
  );
}
