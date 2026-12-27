"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";

import { apiBaseUrl } from "../../../../lib/api/client";
import { EntryScreen } from "../../../../components/public/entry-screen";

export default function VerifyEmailPage() {
  const params = useParams<{ key: string }>();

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

  return <EntryScreen intro="One moment." status title="Verifying your email" />;
}
