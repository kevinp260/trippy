"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { RequestSurface } from "../trippy/common";
import { Shell } from "../trippy/ui";
import { LoadingCard } from "../ui/loading-card";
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
    if (
      pathname === "/globe" ||
      pathname === "/dashboard" ||
      pathname === "/today" ||
      pathname === "/design-system" ||
      pathname.startsWith("/trips")
    ) {
      return (
        <Shell>
          <RequestSurface noun="workspace" state="loading" />
        </Shell>
      );
    }

    return (
      <main className="page-shell">
        <LoadingCard message="Loading your workspace..." />
      </main>
    );
  }

  return <>{children}</>;
}
