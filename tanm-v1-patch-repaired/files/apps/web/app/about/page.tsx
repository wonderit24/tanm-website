import { Body } from "@/components/Body";
import { Img } from "@/components/Img";
import { Container, PageHeader } from "@/components/ui";
import { sget, type Paged } from "@/lib/server";

export const metadata = { title: "About | TANM" };

export default async function AboutPage() {
  const [page, leaders, faqs] = await Promise.all([
    sget<{ title: string; body: string }>("/content/pages/about"),
    sget<Paged<{ id: string; name: string; role: string; bio: string | null; imageUrl: string | null }>>("/content/leadership?pageSize=50"),
    sget<Paged<{ id: string; question: string; answer: string }>>("/content/faqs?pageSize=50"),
  ]);
  return (
    <>
      <PageHeader title={page?.title ?? "About TANM"} subtitle="Teens Aflame Network Ministry" />
      <Container className="max-w-3xl py-10">
        {page ? <Body text={page.body} /> : <p className="text-muted">Our story is being written. Check back soon.</p>}
      </Container>
      {leaders?.items.length ? (
        <Container className="py-8">
          <h2 className="mb-5 text-2xl font-bold">Leadership</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {leaders.items.map((l) => (
              <div key={l.id} className="rounded-xl border border-line bg-card p-5">
                <Img src={l.imageUrl} alt={l.name} className="mb-3 h-40 w-full rounded-lg object-cover" />
                <h3 className="font-semibold">{l.name}</h3>
                <p className="text-sm text-brand">{l.role}</p>
                {l.bio && <p className="mt-2 text-sm text-muted">{l.bio}</p>}
              </div>
            ))}
          </div>
        </Container>
      ) : null}
      {faqs?.items.length ? (
        <Container className="max-w-3xl py-8">
          <h2 className="mb-5 text-2xl font-bold">Frequently asked questions</h2>
          <div className="space-y-3">
            {faqs.items.map((f) => (
              <details key={f.id} className="rounded-lg border border-line bg-card p-4">
                <summary className="cursor-pointer font-medium">{f.question}</summary>
                <p className="mt-2 text-sm text-muted">{f.answer}</p>
              </details>
            ))}
          </div>
        </Container>
      ) : null}
    </>
  );
}
