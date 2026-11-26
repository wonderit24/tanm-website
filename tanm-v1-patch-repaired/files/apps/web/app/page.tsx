import Link from "next/link";
import { Body } from "@/components/Body";
import { Img } from "@/components/Img";
import { Container, EmptyState, LinkButton } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";
import { assetUrl, sget } from "@/lib/server";

interface Home {
  sections: { key: string; title: string | null; body: string | null; data: Record<string, string> | null }[];
  events: { id: string; slug: string; title: string; startsAt: string; location: string | null; imageUrl: string | null }[];
  media: { id: string; slug: string; title: string; type: string; speaker: string | null; thumbnailAssetId: string | null }[];
  announcements: { id: string; title: string; body: string; isImportant: boolean }[];
  ministries: { id: string; slug: string; name: string; summary: string | null; imageUrl: string | null }[];
  testimonies: { id: string; slug: string; title: string; authorName: string; body: string }[];
}

export default async function HomePage() {
  const home = await sget<Home>("/site/home");
  const section = (key: string) => home?.sections.find((s) => s.key === key);
  const hero = section("hero");
  const about = section("about");
  const heroImage = hero?.data?.imageUrl || home?.events?.[0]?.imageUrl || null;

  return (
    <>
      <section className="home-hero text-white">
        <Container className="home-hero-inner grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.05fr_.95fr] lg:gap-16">
          <div className="max-w-2xl">
            <p className="home-kicker text-xs font-bold uppercase">TEENS AFLAME NETWORK MINISTRY</p>
            <h1 className="home-display-title mt-5 max-w-3xl text-4xl font-extrabold leading-[1.04] tracking-tight sm:text-6xl">
              {hero?.title ?? "A generation alive with purpose."}
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-white/85">
              {hero?.body ?? "We help teenagers discover faith, find their people, and live out the purpose God has placed in them."}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <LinkButton href="/events" variant="highlight" className="rounded-full px-5 py-3">Find your next event <span aria-hidden>-&gt;</span></LinkButton>
              <LinkButton href="/ministries" variant="ghost" className="rounded-full border border-white/45 px-5 py-3 text-white hover:bg-white/10">Explore our ministries</LinkButton>
            </div>
            <p className="mt-10 text-sm text-white/65">A place to belong. A faith to grow. A generation on fire.</p>
          </div>
          <div className="home-hero-visual">
            <Img src={heroImage} alt="TANM community gathering" className="home-hero-image" />
            <div className="home-hero-caption"><span className="home-hero-dot" /> Faith grows when we grow together</div>
          </div>
        </Container>
      </section>

      {home?.announcements?.length ? (
        <section aria-label="Announcements" className="border-b border-line bg-soft">
          <Container className="space-y-2 py-4 text-sm">
            {home.announcements.map((a) => (
              <p key={a.id}><strong className={a.isImportant ? "text-brand" : ""}>{a.title}:</strong> <span className="text-muted">{a.body}</span></p>
            ))}
          </Container>
        </section>
      ) : null}

      <section className="home-section home-mission">
        <Container className="grid gap-8 md:grid-cols-[.8fr_1.2fr] md:items-start">
          <div><p className="home-kicker text-xs font-bold uppercase">OUR HEART</p><h2 className="home-section-title mt-3 text-3xl font-bold">{about?.title ?? "Faith that moves beyond Sunday."}</h2></div>
          {about?.body ? <Body text={about.body} className="max-w-3xl text-lg leading-8 text-muted" /> : <p className="max-w-3xl text-lg leading-8 text-muted">TANM is a community where young people can know God, build lasting friendships, and find the courage to make a difference in their world.</p>}
        </Container>
      </section>

      <Container className="home-section">
        <div className="mb-6 flex items-end justify-between">
          <div><p className="home-kicker text-xs font-bold uppercase">COME ALONG</p><h2 className="home-section-title mt-2 text-3xl font-bold">Upcoming events</h2></div>
          <Link href="/events" className="text-sm font-semibold text-brand">All events</Link>
        </div>
        {home?.events?.length ? (
          <div className="grid gap-5 md:grid-cols-3">
            {home.events.map((e) => (
              <Link key={e.id} href={`/events/${e.slug}`} className="home-tile group overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                <Img src={e.imageUrl} alt="" className="h-48 w-full object-cover" />
                <div className="p-4">
                  <p className="text-xs font-semibold uppercase text-brand">{fmtDateTime(e.startsAt)}</p>
                  <h3 className="mt-1 font-semibold group-hover:text-brand">{e.title}</h3>
                  {e.location && <p className="mt-1 text-sm text-muted">{e.location}</p>}
                </div>
              </Link>
            ))}
          </div>
        ) : <EmptyState title="No upcoming events right now">Check back soon, or follow our announcements.</EmptyState>}
      </Container>

      <Container className="home-section">
        <div className="mb-6 flex items-end justify-between">
          <div><p className="home-kicker text-xs font-bold uppercase">FIND YOUR PEOPLE</p><h2 className="home-section-title mt-2 text-3xl font-bold">Our ministries</h2></div>
          <Link href="/ministries" className="text-sm font-semibold text-brand">All ministries</Link>
        </div>
        {home?.ministries?.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {home.ministries.map((m) => (
              <Link key={m.id} href={`/ministries/${m.slug}`} className="home-tile rounded-2xl border border-line bg-card p-6 shadow-sm">
                {m.imageUrl ? <Img src={m.imageUrl} alt="" className="mb-5 h-40 w-full rounded-xl object-cover" /> : <span className="mb-5 flex h-11 w-11 items-center justify-center rounded-full bg-soft text-lg text-brand" aria-hidden>✦</span>}
                <h3 className="text-lg font-semibold text-accent">{m.name}</h3>
                {m.summary && <p className="mt-2 text-sm leading-6 text-muted">{m.summary}</p>}
              </Link>
            ))}
          </div>
        ) : <EmptyState title="Ministries will appear here" />}
      </Container>

      <Container className="home-section">
        <div className="mb-6 flex items-end justify-between">
          <div><p className="home-kicker text-xs font-bold uppercase">WATCH · LISTEN · GROW</p><h2 className="home-section-title mt-2 text-3xl font-bold">Latest media</h2></div>
          <Link href="/media" className="text-sm font-semibold text-brand">Media library</Link>
        </div>
        {home?.media?.length ? (
          <div className="grid gap-5 md:grid-cols-3">
            {home.media.map((m) => (
              <Link key={m.id} href={`/media/${m.slug}`} className="home-tile overflow-hidden rounded-2xl border border-line bg-card shadow-sm">
                <Img src={assetUrl(m.thumbnailAssetId)} alt="" className="h-40 w-full object-cover" />
                <div className="p-4">
                  <p className="text-xs uppercase text-muted">{m.type}</p>
                  <h3 className="font-semibold">{m.title}</h3>
                  {m.speaker && <p className="text-sm text-muted">{m.speaker}</p>}
                </div>
              </Link>
            ))}
          </div>
        ) : <EmptyState title="Media will appear here" />}
      </Container>

      {home?.testimonies?.length ? (
        <section className="bg-soft py-14">
          <Container>
            <p className="home-kicker text-xs font-bold uppercase">LIVES IN MOTION</p>
            <h2 className="home-section-title mb-6 mt-2 text-3xl font-bold">Stories from our community</h2>
            <div className="grid gap-5 md:grid-cols-3">
              {home.testimonies.map((t) => (
                <blockquote key={t.id} className="rounded-2xl border border-line bg-card p-6">
                  <p className="line-clamp-5 text-sm leading-6">“{t.body}”</p>
                  <footer className="mt-4 text-sm font-semibold">{t.authorName}</footer>
                </blockquote>
              ))}
            </div>
          </Container>
        </section>
      ) : null}

      <section className="home-invite">
        <Container className="flex flex-col items-start justify-between gap-6 py-12 sm:flex-row sm:items-center">
          <div><p className="home-kicker text-xs font-bold uppercase">YOUR NEXT CHAPTER STARTS HERE</p><h2 className="mt-3 text-3xl font-bold text-white">There’s a place for you at TANM.</h2></div>
          <LinkButton href="/register" variant="highlight" className="shrink-0 rounded-full px-5 py-3">Join the community <span aria-hidden>→</span></LinkButton>
        </Container>
      </section>
    </>
  );
}
