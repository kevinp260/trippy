"use client";

import { Scale } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useAuth } from "../layout/auth-provider";
import type { LegalDocumentState } from "../../types";
import { formatRequestError } from "./common";
import styles from "./account.module.css";
import { Button, CheckField, FormMessage, StatePanel } from "../kit";
import { Shell } from "../layout/shell";

/**
 * The screen for a document that using Trippy is conditional on.
 *
 * Two audiences reach it and it reads for both: somebody who signed in with
 * Google, who was never shown a tick box, and somebody who accepted an earlier
 * edition of the Terms that has since been rewritten. The copy says which of
 * the two it is rather than asking everyone to work it out.
 *
 * There is a tick here as well as a button, for the same reason the
 * registration form has one: the record has to be of a decision somebody made,
 * and a button that says "Continue" is a decision about continuing.
 */
export function LegalGate({ document }: { document: LegalDocumentState }) {
  const { acceptLegalDocuments, logout, user } = useAuth();
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Everything outstanding is settled in one go, so somebody who is behind on
  // both is not shown a second screen the moment they clear the first.
  const outstanding = user?.legal?.outstanding ?? [document];
  const alsoReading = outstanding.filter((entry) => entry.document !== document.document);

  async function accept() {
    setSaving(true);
    setError(null);
    try {
      await acceptLegalDocuments(outstanding.map((entry) => entry.document));
      // A reload rather than a state change. Every page renders `AuthGuard`
      // from inside itself, so the page under this screen has already mounted,
      // already had its own request refused, and is holding that error; letting
      // React swap this screen out would reveal "Could not load trips" and a
      // Try again button. Reloading remounts the page against the state that
      // now applies. It happens at most once per edition of the Terms.
      window.location.reload();
    } catch (acceptError) {
      setError(formatRequestError(acceptError, "Could not record that just now."));
      setSaving(false);
    }
  }

  return (
    <Shell>
      <StatePanel
        action={(
          <div className={styles.decide}>
            <CheckField
              checked={agreed}
              label={(
                <>
                  I agree to the <Link href={document.path} target="_blank">{document.label}</Link>
                  {alsoReading.length > 0 ? (
                    <>
                      {" "}and have read the{" "}
                      {alsoReading.map((entry) => (
                        <Link href={entry.path} key={entry.document} target="_blank">
                          {entry.label}
                        </Link>
                      ))}
                    </>
                  ) : null}
                  .
                </>
              )}
              onChange={(event) => setAgreed(event.target.checked)}
            />
            {error ? <FormMessage>{error}</FormMessage> : null}
            <Button disabled={!agreed || saving} onClick={() => void accept()} wide>
              {saving ? "Saving" : "Agree and continue"}
            </Button>
            {/* Leaving has to stay possible. Nobody is trapped by a contract they
                have decided not to agree to. */}
            <Button disabled={saving} onClick={() => void logout()} variant="secondary" wide>Sign out</Button>
          </div>
        )}
        icon={Scale}
        title={document.seen_before ? `The ${document.label} has changed` : `Read the ${document.label}`}
      >
        {document.seen_before
          ? "A new version is in force, so the one you agreed to before no longer applies."
          : `Trippy needs your agreement to the ${document.label} before you carry on.`}{" "}
        Your trips and everything on them are untouched and waiting.
      </StatePanel>
    </Shell>
  );
}
