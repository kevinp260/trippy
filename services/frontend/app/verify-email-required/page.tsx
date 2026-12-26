"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useAuth } from "../../components/layout/auth-provider";
import { EntryScreen } from "../../components/public/entry-screen";
import { Button, FormMessage } from "../../components/kit";
import { formatRequestError } from "../../lib/request-error";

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
  const [nextPath, setNextPath] = useState("/today");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setNextPath(params.get("next") || "/today");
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
      setError(formatRequestError(resendError, "Unable to resend the verification email."));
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

  if (!ready) return <EntryScreen intro="One moment." status title="Checking your account" />;

  return (
    <EntryScreen
      intro={<>We sent a link to {verificationEmail ? <strong>{verificationEmail}</strong> : "your email"}. Open it, then come back here.</>}
      title="Verify your email to continue"
    >
      {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
      {error ? <FormMessage>{error}</FormMessage> : null}
      <Button disabled={submitting} onClick={() => void handleVerified()} wide>I verified my email</Button>
      <Button disabled={submitting} onClick={() => void handleResend()} variant="secondary" wide>Send it again</Button>
      <Button disabled={submitting} onClick={() => void handleLogout()} variant="quiet" wide>Log out</Button>
    </EntryScreen>
  );
}
