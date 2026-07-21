"use client";

import { ArrowLeft, CircleAlert, Clock3, Plus, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import styles from "./trippy-prototypes.module.css";
import { TrippyButton, TrippyLinkButton } from "./trippy-ui";

export function TrippyPageHeading({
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

export function TrippyRequestSurface({
  state,
  noun,
  error,
  onRetry,
  backHref = "/globe",
}: {
  state: "loading" | "empty" | "error";
  noun: string;
  error?: string | null;
  onRetry?: () => void;
  backHref?: string;
}) {
  const Icon = state === "error" ? CircleAlert : state === "empty" ? Plus : Clock3;
  const title = state === "loading"
    ? `Loading ${noun}`
    : state === "empty"
      ? `No ${noun} yet`
      : `Could not load ${noun}`;

  return (
    <section className={styles.stateSurface}>
      <span className={styles.stateIcon}><Icon aria-hidden="true" size={24} /></span>
      <h2>{title}</h2>
      {state === "error" ? <p>{error || "Your saved data is unchanged."}</p> : null}
      {state === "loading" ? (
        <div aria-label="Loading" className={styles.loadingRows}>
          <span /><span /><span />
        </div>
      ) : state === "error" && onRetry ? (
        <TrippyButton icon={RotateCcw} onClick={onRetry} variant="secondary">Try again</TrippyButton>
      ) : (
        <TrippyLinkButton href={backHref} icon={ArrowLeft} variant="secondary">Back to trips</TrippyLinkButton>
      )}
    </section>
  );
}

export function formatRequestError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
