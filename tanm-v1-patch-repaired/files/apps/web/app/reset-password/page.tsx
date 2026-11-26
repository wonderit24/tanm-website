"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Alert, Button, Container, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";

function ResetForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api("/auth/reset-password", { body: { token, password }, noAuth: true });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not reset password");
    }
  };
  if (!token) return <Alert kind="error">This reset link is missing its token. Request a new one.</Alert>;
  if (done) return <Alert kind="success">Password updated. <Link href="/login" className="font-semibold underline">Sign in</Link></Alert>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <Input label="New password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <Alert kind="error">{error}</Alert>}
      <Button className="w-full">Set new password</Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <Container className="max-w-md py-14">
      <h1 className="mb-6 text-2xl font-bold">Choose a new password</h1>
      <Suspense><ResetForm /></Suspense>
    </Container>
  );
}
