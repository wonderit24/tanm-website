"use client";

import { useState } from "react";
import { Alert, Button, Container, Input } from "@/components/ui";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/auth/forgot-password", { body: { email }, noAuth: true });
    } catch {
      /* identical response either way, so the page cannot be used to discover accounts */
    }
    setSent(true);
    setBusy(false);
  };
  return (
    <Container className="max-w-md py-14">
      <h1 className="mb-6 text-2xl font-bold">Reset your password</h1>
      {sent ? (
        <Alert kind="success">If an account exists for that email, we have sent a reset link. It expires in one hour.</Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button className="w-full" disabled={busy}>Send reset link</Button>
        </form>
      )}
    </Container>
  );
}
