"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../components/layout/auth-provider";
import { FormMessage } from "../../components/ui/form-message";
import { LoadingCard } from "../../components/ui/loading-card";
import { PublicFooter, PublicHeader, proseLinks } from "../../components/public/public-chrome";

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
  const [nextPath, setNextPath] = useState("/globe");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(params.get("next") || "/globe");
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (!isAuthenticated) {
      router.replace(`/?mode=login&next=${encodeURIComponent(nextPath)}`);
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
    router.replace("/?mode=login");
  }

  if (!ready) {
    return (
      <main className="auth-screen">
        <PublicHeader />
        <div className="auth-screen-body">
          <LoadingCard message="Checking your verification status..." />
        </div>
        <PublicFooter />
      </main>
    );
  }

  return (
    <main className="auth-screen">
      <PublicHeader />
      <div className="auth-screen-body">
      <section className={`auth-screen-card ${proseLinks}`}>
        <h1>Verify your email to continue</h1>
        <p>
          Email verification is now required for account access. We&apos;ll keep the process here so it doesn&apos;t feel like a broken session.
        </p>
        {verificationEmail ? (
          <p>
            Waiting for verification from <strong>{verificationEmail}</strong>.
          </p>
        ) : null}
        {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        <div className="auth-screen-actions">
          <button className="auth-screen-button" disabled={submitting} onClick={() => void handleVerified()} type="button">
            I verified my email
          </button>
          <button className="auth-screen-button is-quiet" disabled={submitting} onClick={() => void handleResend()} type="button">
            Resend verification email
          </button>
          <button className="auth-screen-button is-quiet" disabled={submitting} onClick={() => void handleLogout()} type="button">
            Log out
          </button>
        </div>
        <p className="auth-screen-footer">
          Need to use a different account? <Link href="/login">Back to login</Link>.
        </p>
      </section>
      </div>
      <PublicFooter />
    </main>
  );
}
