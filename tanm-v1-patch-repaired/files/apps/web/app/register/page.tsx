"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert, Button, Container, Input } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export default function RegisterPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [f, setF] = useState({ firstName: "", lastName: "", email: "", password: "" });
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    try {
      await api("/auth/register", { body: f, noAuth: true });
      await login(f.email, f.password);
      router.push("/account");
    } catch (err) {
      setErrors(err instanceof ApiError ? (err.details ?? [err.message]) : ["Something went wrong"]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Container className="max-w-md py-14">
      <h1 className="mb-2 text-2xl font-bold">Join TANM</h1>
      <p className="mb-6 text-sm text-muted">An account lets you register for events and track your giving. It does not make you a partner; you can apply for partnership separately.</p>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" autoComplete="given-name" maxLength={100} value={f.firstName} onChange={set("firstName")} />
          <Input label="Last name" autoComplete="family-name" maxLength={100} value={f.lastName} onChange={set("lastName")} />
        </div>
        <Input label="Email" type="email" autoComplete="email" required value={f.email} onChange={set("email")} />
        <Input label="Password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} hint="At least 8 characters." value={f.password} onChange={set("password")} />
        {errors.length > 0 && <Alert kind="error">{errors.map((m) => <div key={m}>{m}</div>)}</Alert>}
        <Button className="w-full" disabled={busy}>{busy ? "Creating account..." : "Create account"}</Button>
        <p className="text-center text-sm text-muted">Already have an account? <Link href="/login" className="underline">Sign in</Link></p>
      </form>
    </Container>
  );
}
