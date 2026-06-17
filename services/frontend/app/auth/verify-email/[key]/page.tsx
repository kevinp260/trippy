"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";

import { apiBaseUrl } from "../../../../lib/api/client";

export default function VerifyEmailPage() {
  const params = useParams<{ key: string }>();
  const [message, setMessage] = useState("Verifying your email...");

  useEffect(() => {
    let active = true;

    const timeout = window.setTimeout(() => {
      if (active) {
        window.location.replace(`${apiBaseUrl}/auth/verify-email/${params.key}/`);
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [params.key]);

  return (
    <main className="page-shell auth-page">
      <section className="auth-card surface-card">
        <span className="eyebrow">Tripline</span>
        <h1>Verify email</h1>
        <p className="muted-copy">{message}</p>
      </section>
    </main>
  );
}
