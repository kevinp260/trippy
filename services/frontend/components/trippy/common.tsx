"use client";

import { ArrowLeft, CircleAlert, Plus, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./styles.module.css";
import { Button, LinkButton } from "./ui";

export function PageHeading({
  title,
  eyebrow,
  copy,
  actions,
}: {
  title: string;
  eyebrow: string;
  copy: string;
  actions?: ReactNode;
}) {
  return (
    <header className={styles.pageHeading}>
      <div>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h1>{title}</h1>
        <p>{copy}</p>
      </div>
      {actions ? <div className={styles.headingActions}>{actions}</div> : null}
    </header>
  );
}

/**
 * A panel for the two states that have somewhere to go: nothing here yet, and
 * it did not load. Waiting is deliberately not one of them — it used to share
 * this shell, which made every load look like a status report, and it is now
 * the top-edge line in `Shell` instead.
 */
export function RequestSurface({
  state,
  noun,
  error,
  onRetry,
  backHref = "/globe",
}: {
  state: "empty" | "error";
  noun: string;
  error?: string | null;
  onRetry?: () => void;
  backHref?: string;
}) {
  const Icon = state === "error" ? CircleAlert : Plus;
  const title = state === "empty" ? `No ${noun} yet` : `Could not load ${noun}`;

  return (
    <section className={styles.stateSurface}>
      <span className={styles.stateIcon}><Icon aria-hidden="true" size={24} /></span>
      <h2>{title}</h2>
      {state === "error" ? <p>{error || "Your saved data is unchanged."}</p> : null}
      {state === "error" && onRetry ? (
        <Button icon={RotateCcw} onClick={onRetry} variant="secondary">Try again</Button>
      ) : (
        <LinkButton href={backHref} icon={ArrowLeft} variant="secondary">Back to trips</LinkButton>
      )}
    </section>
  );
}

export function formatRequestError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
