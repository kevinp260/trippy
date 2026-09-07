"use client";

import { CalendarClock, RotateCcw } from "lucide-react";
import { useState } from "react";

import { useAuth } from "../layout/auth-provider";
import { formatDateTime } from "../../lib/formatters";
import { formatRequestError } from "./common";
import { Button, Shell } from "./ui";
import styles from "./styles.module.css";

/**
 * The only screen an account inside its deletion window can reach.
 *
 * Nothing has been destroyed yet — that is the point of the window — so this
 * says when it will be and offers the way back. The rest of the app is refused
 * by the server, so there is nothing to show even if this rendered it.
 */
export function AccountScheduled({ scheduledFor }: { scheduledFor: string }) {
  const { logout } = useAuth();
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function restore() {
    setRestoring(true);
    setError(null);
    try {
      await fetch("/api/auth/account/deletion", { method: "DELETE" });
      // Reloaded rather than refreshed, for the reason given in `LegalGate`:
      // the page underneath mounted while the server was refusing it and is
      // holding that error, so a soft transition reveals a failure screen.
      window.location.reload();
    } catch (restoreError) {
      setError(formatRequestError(restoreError, "Unable to restore your account."));
      setRestoring(false);
    }
  }

  return (
    <Shell>
      <section className={styles.stateSurface}>
        <span className={styles.stateIcon}><CalendarClock aria-hidden="true" size={24} /></span>
        <h2>Scheduled for deletion</h2>
        <p>
          Your account, the trips only you can edit, and everything on them will be deleted on{" "}
          {formatDateTime(scheduledFor)}. Trips you share with another editor will pass to them
          instead. Nothing has been deleted yet.
        </p>
        {error ? <p className={styles.formError}>{error}</p> : null}
        <div className={styles.headingActions}>
          <Button disabled={restoring} icon={RotateCcw} onClick={() => void restore()}>
            {restoring ? "Restoring" : "Restore my account"}
          </Button>
          <Button disabled={restoring} onClick={() => void logout()} variant="secondary">
            Sign out
          </Button>
        </div>
      </section>
    </Shell>
  );
}
