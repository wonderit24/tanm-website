import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { EventRegister } from "@/components/EventRegister";
import { Hub } from "@/components/Hub";
import { Img } from "@/components/Img";
import { Container, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { sget } from "@/lib/server";

interface EventDetail {
  id: string; title: string; description: string | null; imageUrl: string | null; startsAt: string; endsAt: string | null;
  location: string | null; organizer: string | null; status: string; registrationEnabled: boolean; capacity: number | null;
  registrationDeadline: string | null; ministry: { name: string; slug: string } | null;
}

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const e = await sget<EventDetail>(`/content/events/${encodeURIComponent(slug)}`);
  if (!e) notFound();
  const open = e.registrationEnabled && e.status === "REGISTRATION_OPEN";
  return (
    <>
      <PageHeader title={e.title} subtitle={`${fmtDateTime(e.startsAt)}${e.location ? ` | ${e.location}` : ""}`} />
      <Container className="grid gap-10 py-10 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Img src={e.imageUrl} alt="" className="max-h-96 w-full rounded-xl object-cover" />
          <Body text={e.description} />
        </div>
        <aside className="space-y-4 rounded-xl border border-line bg-card p-5">
          <dl className="space-y-2 text-sm">
            <div><dt className="font-semibold">When</dt><dd className="text-muted">{fmtDateTime(e.startsAt)}{e.endsAt ? ` to ${fmtDateTime(e.endsAt)}` : ""}</dd></div>
            {e.location && <div><dt className="font-semibold">Where</dt><dd className="text-muted">{e.location}</dd></div>}
            {e.organizer && <div><dt className="font-semibold">Organizer</dt><dd className="text-muted">{e.organizer}</dd></div>}
            {e.ministry && <div><dt className="font-semibold">Ministry</dt><dd className="text-muted">{e.ministry.name}</dd></div>}
            {e.registrationDeadline && <div><dt className="font-semibold">Register by</dt><dd className="text-muted">{fmtDateTime(e.registrationDeadline)}</dd></div>}
          </dl>
          {e.registrationEnabled ? <EventRegister eventId={e.id} open={open} /> : <p className="text-sm text-muted">No registration needed for this event.</p>}
        </aside>
      </Container>
      <Container className="pb-12"><Hub filter={{ eventId: e.id }} include={["media", "testimonies", "resources"]} /></Container>
    </>
  );
}
