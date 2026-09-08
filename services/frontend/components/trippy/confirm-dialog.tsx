"use client";

import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { Button } from "./ui";
import styles from "./styles.module.css";

/**
 * The one confirm dialog, instead of six.
 *
 * Every destructive action in the app had grown its own copy of the same
 * markup — an overlay, a heading, a line of consequence, and a row of two
 * buttons. Five of the six were identical apart from their words, one had
 * drifted onto the wrong container class and rendered 20px wider without a
 * shadow, and only the account-deletion one could be closed with Escape or put
 * focus anywhere useful. Behaviour that exists in one of six places is not
 * behaviour, it is an accident.
 *
 * `children` and `asForm` are here for that one: it carries a disclosure and a
 * password field between the copy and the buttons, and it wants Enter to
 * submit.
 */
export function ConfirmDialog({
  title,
  children,
  body,
  error,
  confirmLabel,
  busyLabel,
  busy = false,
  confirmIcon,
  cancelLabel = "Cancel",
  tone = "danger",
  asForm = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  /** Anything between the consequence and the buttons. */
  children?: ReactNode;
  body?: ReactNode;
  error?: string | null;
  confirmLabel: string;
  /** Shown while `busy`. Falls back to the label, so it is never blank. */
  busyLabel?: string;
  busy?: boolean;
  confirmIcon?: LucideIcon;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  /** Wrap in a form so Enter confirms. For dialogs holding a field. */
  asForm?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    // Into the first field if there is one, so a password dialog is ready to
    // type into; otherwise onto the way out, which is the safer default for
    // something that is about to destroy work.
    const panel = panelRef.current;
    const target = panel?.querySelector<HTMLElement>("input, textarea, select")
      ?? panel?.querySelector<HTMLElement>("button");
    target?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  const actions = (
    <>
      {body ? <p>{body}</p> : null}
      {children}
      {error ? <p className={styles.formError}>{error}</p> : null}
      <div className={styles.headingActions}>
        <Button disabled={busy} onClick={onCancel} type="button" variant="secondary">
          {cancelLabel}
        </Button>
        <Button
          disabled={busy}
          icon={confirmIcon}
          onClick={asForm ? undefined : onConfirm}
          type={asForm ? "submit" : "button"}
          variant={tone}
        >
          {busy ? busyLabel ?? confirmLabel : confirmLabel}
        </Button>
      </div>
    </>
  );

  return (
    <div aria-label={title} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
      {asForm ? (
        <form
          className={styles.v2ConfirmDialog}
          onSubmit={(event) => { event.preventDefault(); onConfirm(); }}
          ref={panelRef as React.RefObject<HTMLFormElement>}
        >
          <h2>{title}</h2>
          {actions}
        </form>
      ) : (
        <div className={styles.v2ConfirmDialog} ref={panelRef as React.RefObject<HTMLDivElement>}>
          <h2>{title}</h2>
          {actions}
        </div>
      )}
    </div>
  );
}
