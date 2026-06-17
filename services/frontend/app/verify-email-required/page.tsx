"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../components/layout/auth-provider";
import { FormMessage } from "../../components/ui/form-message";
import { LoadingCard } from "../../components/ui/loading-card";

const RESEND_STORAGE_PREFIX = "tripline-verification-sent";

export default function VerifyEmailRequiredPage() {
  const {
    ready,
    isAuthenticated,
    verificationRequired,
    verificationEmail,
    resendVerificationEmail,
    refreshProfile,
    logout,
  } = useAuth();
  const router = useRouter();
  const [nextPath, setNextPath] = useState("/trips");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(params.get("next") || "/trips");
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (!isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(nextPath)}`);
      return;
    }

    if (!verificationRequired) {
      router.replace(nextPath);
    }
  }, [ready, isAuthenticated, verificationRequired, nextPath, router]);

  useEffect(() => {
    if (!verificationRequired || !verificationEmail) {
      return;
    }

    const storageKey = `${RESEND_STORAGE_PREFIX}:${verificationEmail}`;
    if (window.sessionStorage.getItem(storageKey) === "1") {
      return;
    }

    window.sessionStorage.setItem(storageKey, "1");
    void resendVerificationEmail(verificationEmail)
      .then((detail) => setNotice(detail))
      .catch(() => setNotice("Email verification is required before you can continue."));
  }, [verificationRequired, verificationEmail, resendVerificationEmail]);

  async function handleResend() {
    setSubmitting(true);
    setError(null);

    try {
      const detail = await resendVerificationEmail(verificationEmail ?? undefined);
      setNotice(detail);
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : "Unable to resend the verification email.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerified() {
    setSubmitting(true);
    setError(null);

    try {
      await refreshProfile();
    } catch {
      setError("We could not confirm your verification yet. Try again in a moment.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  if (!ready) {
    return (
      <main className="page-shell auth-page">
        <LoadingCard message="Checking your verification status..." />
      </main>
    );
  }

  return (
    <main className="page-shell auth-page">
      <section className="auth-card surface-card">
        <span className="eyebrow">Tripline</span>
        <h1>Verify your email to continue</h1>
        <p className="muted-copy">
          Email verification is now required for account access. We&apos;ll keep the process here so it doesn&apos;t feel like a broken session.
        </p>
        {verificationEmail ? (
          <p className="muted-copy">
            Waiting for verification from <strong>{verificationEmail}</strong>.
          </p>
        ) : null}
        {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        <div className="hero-actions">
          <button className="button button-primary" disabled={submitting} onClick={() => void handleVerified()} type="button">
            I verified my email
          </button>
          <button className="button button-secondary" disabled={submitting} onClick={() => void handleResend()} type="button">
            Resend verification email
          </button>
          <button className="button button-ghost" disabled={submitting} onClick={() => void handleLogout()} type="button">
            Log out
          </button>
        </div>
        <p className="auth-footer">
          Need to use a different account? <Link href="/login">Back to login</Link>.
        </p>
      </section>
    </main>
  );
}
