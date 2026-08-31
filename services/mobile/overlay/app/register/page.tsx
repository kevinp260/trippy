"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/**
 * The web build redirects on the server. A static export has no server, so the
 * same hop happens on the client. Both land on `/?mode=register`, keeping the
 * emailed and deep-linked URLs identical across web and native.
 */
function RegisterRedirect() {
  const router = useRouter();
  const params = useSearchParams();

  useEffect(() => {
    const next = new URLSearchParams(params.toString());
    next.set("mode", "register");
    router.replace(`/?${next.toString()}`);
  }, [params, router]);

  return null;
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterRedirect />
    </Suspense>
  );
}
