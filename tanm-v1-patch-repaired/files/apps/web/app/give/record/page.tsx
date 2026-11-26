"use client";

import Link from "next/link";
import { useState } from "react";
import { ManualGivingForm } from "@/components/ManualGivingForm";
import { RequireAuth } from "@/components/RequireAuth";
import { Alert, Container, PageHeader } from "@/components/ui";

export default function RecordGiftPage() {
  const [done, setDone] = useState(false);
  return (
    <>
      <PageHeader title="Record a gift" subtitle="Made a bank transfer or cash gift? Record it here." />
      <Container className="max-w-2xl py-10">
        <RequireAuth partnerOnly>
          {done ? (
            <Alert kind="success">
              Your gift was recorded and is <strong>awaiting verification</strong>. You will be notified once our finance team has reviewed it,
              and your receipt will be issued then. Track it in your <Link className="font-semibold underline" href="/partner/giving">giving history</Link>.
            </Alert>
          ) : (
            <>
              <div className="mb-6"><Alert kind="info">Recorded gifts are not counted in totals or receipted until an authorised reviewer verifies them.</Alert></div>
              <ManualGivingForm onDone={() => setDone(true)} />
            </>
          )}
        </RequireAuth>
      </Container>
    </>
  );
}
