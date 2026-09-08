"use client";

import Link from "next/link";
import { useState } from "react";

import { Field, TextInput } from "../../../components/forms/field-controls";
import { useAuth } from "../../../components/layout/auth-provider";
import { FormMessage } from "../../../components/ui/form-message";
import { PublicFooter, PublicHeader, proseLinks } from "../../../components/public/public-chrome";

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      setNotice(await requestPasswordReset(email));
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to send a reset link right now.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <PublicHeader />
      <div className="auth-screen-body">
      <section className={`auth-screen-card ${proseLinks}`}>
        <h1>Reset your password</h1>
        <p>
          Enter the address you signed up with and we will send a link to choose a new
          password.
        </p>

        {/* The reply is the same whether or not the address has an account, so
            the form stays available rather than claiming the mail was sent. */}
        {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          <Field label="Email">
            <TextInput
              autoComplete="email"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </Field>
          <div className="auth-screen-actions">
            <button className="auth-screen-button" disabled={submitting} type="submit">
              {submitting ? "Sending..." : "Send reset link"}
            </button>
          </div>
        </form>

        <p className="auth-screen-footer">
          Remembered it? <Link href="/?mode=login">Back to log in</Link>.
        </p>
      </section>
      </div>
      <PublicFooter />
    </main>
  );
}
