"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "./auth-provider";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { ready, isAuthenticated, verificationRequired } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !isAuthenticated) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
    if (
      ready &&
      isAuthenticated &&
      verificationRequired &&
      pathname !== "/verify-email-required"
    ) {
      router.replace(`/verify-email-required?next=${encodeURIComponent(pathname)}`);
    }
  }, [ready, isAuthenticated, verificationRequired, pathname, router]);

  if (!ready || !isAuthenticated || verificationRequired) {
    return (
      <main className="page-shell">
        <div className="surface-card centered-card">
          <p className="muted-copy">Loading your workspace...</p>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
