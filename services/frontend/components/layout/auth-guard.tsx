"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { AccountScheduled } from "../trippy/account-scheduled";
import { LegalGate } from "../trippy/legal-acceptance";
import { useAuth } from "./auth-provider";
import { Shell } from "./shell";

/**
 * Three different situations used to share one screen: still checking, signed
 * out, and unverified all rendered "Loading workspace". Only the first is a
 * wait, and it is a short one, so it shows the app frame with the top-edge
 * line rather than a panel. The other two are leaving, so they render nothing.
 */
export function AuthGuard({ children, waiting }: {
  children: React.ReactNode;
  /** What the page looks like on its way, in its own shell. */
  waiting?: React.ReactNode;
}) {
  const { ready, isAuthenticated, user, verificationRequired, sessionExpired } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (!isAuthenticated) {
      // Straight to the landing rather than /login, which is only a server
      // redirect to the same place and made signing out a two-hop exit.
      const next = encodeURIComponent(pathname);
      router.replace(
        sessionExpired
          ? `/login?expired=1&next=${next}`
          : `/login?next=${next}`,
      );
      return;
    }

    if (verificationRequired && pathname !== "/verify-email-required") {
      router.replace(`/verify-email-required?next=${encodeURIComponent(pathname)}`);
    }
  }, [ready, isAuthenticated, verificationRequired, sessionExpired, pathname, router]);

  // Still checking. The chrome does not depend on the answer, so it paints now
  // and `Shell` runs the progress line off `ready`.
  if (!ready) {
    return waiting ?? <Shell>{null}</Shell>;
  }

  // On the way out. Nothing is loading, so nothing says it is.
  if (!isAuthenticated || verificationRequired) {
    return null;
  }

  // Asked to be deleted and still inside the window. The server refuses
  // everything else, so this is the whole app until they cancel or it happens.
  if (user?.deletion_scheduled_for) {
    return <AccountScheduled scheduledFor={user.deletion_scheduled_for} />;
  }

  // Owes agreement to something using Trippy is conditional on. Checked after
  // deletion for the same reason the server checks it in that order: somebody
  // on their way out is not asked to sign a new contract on the way.
  if (user?.legal?.blocking) {
    return <LegalGate document={user.legal.blocking} />;
  }

  return <>{children}</>;
}
