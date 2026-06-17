"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Field, TextInput } from "../../components/forms/field-controls";
import { useAuth } from "../../components/layout/auth-provider";
import { FormMessage } from "../../components/ui/form-message";

export default function RegisterPage() {
  const { register, ready, isAuthenticated } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && isAuthenticated) {
      router.replace("/trips");
    }
  }, [ready, isAuthenticated, router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await register(form);
      if (response.autoLoggedIn) {
        router.replace("/trips");
        return;
      }
      setSuccessMessage(response.detail);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to create your account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="page-shell auth-page">
      <section className="auth-card surface-card">
        <span className="eyebrow">Tripline</span>
        <h1>Create your trip workspace</h1>
        <p className="muted-copy">Start with one real trip and keep the timeline flexible while details come together.</p>
        <form className="form-card auth-form" onSubmit={handleSubmit}>
          <Field label="Username">
            <TextInput value={form.username} onChange={(event) => setForm((current) => ({ ...current, username: event.target.value }))} />
          </Field>
          <Field label="Email">
            <TextInput type="email" value={form.email} onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))} />
          </Field>
          <Field label="Password">
            <TextInput type="password" value={form.password} onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))} />
          </Field>
          {successMessage ? <FormMessage tone="success">{successMessage}</FormMessage> : null}
          {error ? <FormMessage>{error}</FormMessage> : null}
          <button className="button button-primary" disabled={submitting} type="submit">
            {submitting ? "Creating..." : "Create account"}
          </button>
        </form>
        <p className="auth-footer">
          Already registered? <Link href={successMessage ? "/login?registered=1" : "/login"}>Log in here</Link>.
        </p>
      </section>
    </main>
  );
}
