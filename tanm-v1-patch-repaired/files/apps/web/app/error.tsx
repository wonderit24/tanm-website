"use client";

import { Button, Container } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <Container className="max-w-xl py-24 text-center">
      <h1 className="text-3xl font-bold">Something went wrong</h1>
      <p className="mt-3 text-muted">An unexpected error occurred. Please try again.</p>
      <div className="mt-6"><Button onClick={reset}>Try again</Button></div>
    </Container>
  );
}
