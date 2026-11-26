import { Container, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <Container className="max-w-xl py-24 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-muted">We could not find what you were looking for.</p>
      <div className="mt-6"><LinkButton href="/">Back to home</LinkButton></div>
    </Container>
  );
}
