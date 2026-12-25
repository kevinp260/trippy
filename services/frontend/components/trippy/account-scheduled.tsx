"use client";

import { CalendarClock, RotateCcw } from "lucide-react";
import { useState } from "react";

import { useAuth } from "../layout/auth-provider";
import { formatDateTime } from "../../lib/formatters";
import { formatRequestError } from "./common";
import styles from "./account.module.css";
import { Button, FormMessage, StatePanel } from "../kit";
import { Shell } from "../layout/shell";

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
      <StatePanel
        action={(
          <div className={styles.decide}>
            {error ? <FormMessage>{error}</FormMessage> : null}
            <Button disabled={restoring} icon={RotateCcw} onClick={() => void restore()} wide>
              {restoring ? "Restoring" : "Restore my account"}
            </Button>
            <Button disabled={restoring} onClick={() => void logout()} variant="secondary" wide>Sign out</Button>
          </div>
        )}
        icon={CalendarClock}
        title="Scheduled for deletion"
        tone="danger"
      >
        Your account, the trips only you can edit, and everything on them will be deleted on{" "}
        {formatDateTime(scheduledFor)}. Trips you share with another editor will pass to them
        instead. Nothing has been deleted yet.
      </StatePanel>
    </Shell>
  );
}
