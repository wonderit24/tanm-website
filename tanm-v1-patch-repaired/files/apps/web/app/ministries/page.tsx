import Link from "next/link";
import { Img } from "@/components/Img";
import { Container, EmptyState, PageHeader } from "@/components/ui";
import { sget, type Paged } from "@/lib/server";

export const metadata = { title: "Ministries | TANM" };

export default async function MinistriesPage() {
  const data = await sget<Paged<{ id: string; slug: string; name: string; summary: string | null; imageUrl: string | null }>>("/content/ministries?pageSize=50");
  return (
    <>
      <PageHeader title="Ministries" subtitle="Find where you belong and where you can serve." />
      <Container className="py-10">
        {data?.items.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {data.items.map((m) => (
              <Link key={m.id} href={`/ministries/${m.slug}`} className="overflow-hidden rounded-xl border border-line bg-card shadow-sm hover:border-brand">
                <Img src={m.imageUrl} alt="" className="h-40 w-full object-cover" />
                <div className="p-5">
                  <h2 className="font-semibold">{m.name}</h2>
                  {m.summary && <p className="mt-2 text-sm text-muted">{m.summary}</p>}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState title="No ministries published yet" />
        )}
      </Container>
    </>
  );
}
