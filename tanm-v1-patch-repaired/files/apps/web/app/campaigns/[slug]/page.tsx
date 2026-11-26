import { notFound } from "next/navigation";
import { Body } from "@/components/Body";
import { Hub } from "@/components/Hub";
import { Img } from "@/components/Img";
import { Container, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";
import { sget } from "@/lib/server";

export default async function CampaignPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = await sget<{ id: string; title: string; description: string | null; imageUrl: string | null; startsOn: string | null; endsOn: string | null }>(`/content/campaigns/${encodeURIComponent(slug)}`);
  if (!c) notFound();
  return (
    <>
      <PageHeader title={c.title} subtitle={c.startsOn ? `${fmtDate(c.startsOn)}${c.endsOn ? ` to ${fmtDate(c.endsOn)}` : ""}` : undefined} />
      <Container className="space-y-10 py-10">
        <Img src={c.imageUrl} alt="" className="max-h-80 w-full rounded-xl object-cover" />
        <Body text={c.description} className="max-w-3xl" />
        <Hub filter={{ campaignId: c.id }} />
      </Container>
    </>
  );
}
