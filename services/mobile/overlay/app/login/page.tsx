"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/**
 * The web build redirects on the server. A static export has no server, so the
 * same hop happens on the client. Both land on `/?mode=login`, keeping the
 * emailed and deep-linked URLs identical across web and native.
 */
function LoginRedirect() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const next = new URLSearchParams(params.toString());
    next.set("mode", "login");
    router.replace(`/?${next.toString()}`);
  }, [params, router]);

  return null;
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginRedirect />
    </Suspense>
  );
}
