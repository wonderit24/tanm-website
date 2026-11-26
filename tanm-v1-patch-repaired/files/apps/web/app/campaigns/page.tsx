import Link from "next/link";
import { Img } from "@/components/Img";
import { Container, EmptyState, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { sget, type Paged } from "@/lib/server";

export const metadata = { title: "Campaigns | TANM" };

export default async function CampaignsPage() {
  const data = await sget<Paged<{ id: string; slug: string; title: string; description: string | null; imageUrl: string | null; startsOn: string | null }>>("/content/campaigns?pageSize=30");
  return (
    <>
      <PageHeader title="Campaigns" subtitle="Initiatives that bring events, messages, stories and resources together." />
      <Container className="py-10">
        {data?.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((c) => (
              <Link key={c.id} href={`/campaigns/${c.slug}`} className="overflow-hidden rounded-xl border border-line bg-card shadow-sm hover:border-brand">
                <Img src={c.imageUrl} alt="" className="h-40 w-full object-cover" />
                <div className="p-5"><h2 className="font-semibold">{c.title}</h2>{c.startsOn && <p className="text-xs text-muted">{fmtDate(c.startsOn)}</p>}{c.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{c.description}</p>}</div>
              </Link>
            ))}
          </div>
        ) : <EmptyState title="No campaigns yet" />}
      </Container>
    </>
  );
}
