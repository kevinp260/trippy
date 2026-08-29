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
    <main className="auth-screen">
      <section className="auth-screen-card">
        <span className="auth-screen-eyebrow">Trippy</span>
        <h1>Verify email</h1>
        <p>{message}</p>
      </section>
    </main>
  );
}
