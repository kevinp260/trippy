"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Field, TextInput } from "../../components/forms/field-controls";
import { useAuth } from "../../components/layout/auth-provider";
import { FormMessage } from "../../components/ui/form-message";
import { ApiError } from "../../lib/api/client";

export default function LoginPage() {
  const { login, ready, isAuthenticated, resendVerificationEmail } = useAuth();
  const router = useRouter();
  const [nextPath, setNextPath] = useState("/trips");
  const [loginValue, setLoginValue] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verificationLogin, setVerificationLogin] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(params.get("next") || "/trips");
    const verified = params.get("verified");
    const registered = params.get("registered");

    if (verified === "success") {
      setNotice("Your email is verified. You can log in now.");
    } else if (verified === "invalid") {
      setNotice("That verification link is invalid or has expired.");
    } else if (registered === "1") {
      setNotice("Verification email sent. Confirm your email before logging in.");
    }
  }, []);

  useEffect(() => {
    if (ready && isAuthenticated) {
      router.replace(nextPath);
    }
  }, [ready, isAuthenticated, router, nextPath]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setVerificationLogin(null);

    try {
      await login({ login: loginValue, password });
      router.replace(nextPath);
    } catch (submitError) {
      if (
        submitError instanceof ApiError &&
        submitError.code === "email_verification_required"
      ) {
        setVerificationLogin(loginValue);
        try {
          const detail = await resendVerificationEmail(loginValue);
          setNotice(detail);
        } catch {
          setNotice("Email verification is required before you can log in.");
        }
      } else {
        setError(submitError instanceof Error ? submitError.message : "Unable to log in.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!verificationLogin) {
      return;
    }
    setError(null);
    const detail = await resendVerificationEmail(verificationLogin);
    setNotice(detail);
  }

  return (
    <main className="page-shell auth-page">
      <section className="auth-card surface-card">
        <span className="eyebrow">Tripline</span>
        <h1>Log in to your trip timeline</h1>
        <p className="muted-copy">Keep what is next, the ticket link, and the travel gap in one place.</p>
        <form className="form-card auth-form" onSubmit={handleSubmit}>
          <Field label="Username or email">
            <TextInput value={loginValue} onChange={(event) => setLoginValue(event.target.value)} />
          </Field>
          <Field label="Password">
            <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
          {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
          {error ? <FormMessage>{error}</FormMessage> : null}
          {verificationLogin ? (
            <button className="button button-secondary" onClick={() => void handleResend()} type="button">
              Send verification email again
            </button>
          ) : null}
          <button className="button button-primary" disabled={submitting} type="submit">
            {submitting ? "Logging in..." : "Log in"}
          </button>
        </form>
        <p className="auth-footer">
          Need an account? <Link href="/register">Create one here</Link>.
        </p>
      </section>
    </main>
  );
}
