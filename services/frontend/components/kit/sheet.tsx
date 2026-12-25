"use client";

import type { LucideIcon } from "lucide-react";
import { ArrowLeft, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CSSProperties, FormEvent, PointerEvent, ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";

import { Button } from "./button";
import { cx } from "./cx";
import { FormMessage } from "./fields";
import styles from "./sheet.module.css";

/** How far down a sheet has to be pulled before letting go closes it. */
const CLOSE_AFTER = 110;

/**
 * The one thing that opens over a page.
 *
 * On a phone it rises from the bottom edge, under the thumb, and can be pulled
 * down to close. On a wider screen it is a panel on the right, so the page it
 * came from stays in view; `centered` puts it in the middle instead, for a
 * question that has to be answered first.
 *
 * Focus moves in and comes back, Escape and a tap outside close it, and the
 * page behind does not scroll: react-aria does all of that.
 */
export function Sheet({
  title, leading, children, onClose, onBack, footer, onSubmit, centered = false, locked = false, hideTitle = false, role = "dialog",
}: {
  title: string;
  /** What the sheet is about, beside its title: a type tile. */
  leading?: ReactNode;
  children: ReactNode;
  onClose: () => void;
  /** Shown when this is a step inside a sheet: an arrow beside the title. */
  onBack?: () => void;
  /** Stays at the bottom while the rest scrolls: the way on. */
  footer?: ReactNode;
  /** Makes the sheet a form, so Enter in a field sends it. */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  centered?: boolean;
  /** Work in hand: a stray tap outside does not throw it away. */
  locked?: boolean;
  /** When the content opens with its own title. It is still read out. */
  hideTitle?: boolean;
  role?: "dialog" | "alertdialog";
}) {
  const [pulled, setPulled] = useState(0);
  const start = useRef<number | null>(null);
  const body = useRef<HTMLDivElement>(null);

  // Another step of the same sheet starts at its top.
  useEffect(() => { body.current?.scrollTo(0, 0); }, [title]);

  function pull(event: PointerEvent<HTMLDivElement>) {
    if (start.current === null) return;
    setPulled(Math.max(0, event.clientY - start.current));
  }

  function release() {
    if (start.current === null) return;
    start.current = null;
    if (pulled > CLOSE_AFTER) onClose();
    setPulled(0);
  }

  const inside = (
    <>
      <div className={styles.body} ref={body}>
        <div className={cx(styles.head, hideTitle && styles.srOnly)}>
          {onBack ? <button aria-label="Back" className={styles.back} onClick={onBack} type="button"><ArrowLeft aria-hidden="true" size={22} /></button> : null}
          {leading}
          <Heading className={styles.title} slot="title">{title}</Heading>
        </div>
        {children}
      </div>
      {footer ? <div className={styles.footer}>{footer}</div> : null}
    </>
  );

  return (
    <ModalOverlay
      className={cx(styles.overlay, centered && styles.overlayCentered)}
      isDismissable={!locked}
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
    >
      <Modal
        className={cx(styles.sheet, centered && styles.centered)}
        data-pulling={pulled > 0 || undefined}
        style={{ "--pulled": `${pulled}px` } as CSSProperties}
      >
        <Dialog className={styles.dialog} role={role}>
          <div
            aria-hidden="true"
            className={styles.grab}
            onPointerCancel={release}
            onPointerDown={(event) => {
              start.current = event.clientY;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerMove={pull}
            onPointerUp={release}
          />
          <button aria-label="Close" className={styles.close} onClick={onClose} type="button">
            <X aria-hidden="true" size={22} />
          </button>
          {/* React hands a submit on to every form this sheet was declared
              inside, though the page does not: saving a place would save the
              plan behind it as well. */}
          {onSubmit ? <form className={styles.form} onSubmit={(event) => { event.stopPropagation(); onSubmit(event); }}>{inside}</form> : inside}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

/**
 * The one way to ask "are you sure". It says what will happen, and its button
 * says what it does ("Delete trip"), never "OK".
 */
export function ConfirmDialog({
  title, children, body, error, confirmLabel, busyLabel, busy = false, confirmIcon,
  cancelLabel = "Cancel", tone = "danger", asForm = false, onCancel, onConfirm,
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
  /** For a dialog holding a field: Enter confirms. */
  asForm?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Sheet
      centered
      footer={(
        <div className={styles.answers}>
          <Button disabled={busy} onClick={onCancel} variant="secondary">{cancelLabel}</Button>
          <Button
            className={tone === "danger" ? styles.destroy : undefined}
            disabled={busy}
            icon={confirmIcon}
            onClick={asForm ? undefined : onConfirm}
            type={asForm ? "submit" : "button"}
          >
            {busy ? busyLabel ?? confirmLabel : confirmLabel}
          </Button>
        </div>
      )}
      locked={busy}
      onClose={onCancel}
      onSubmit={asForm ? (event) => { event.preventDefault(); onConfirm(); } : undefined}
      role="alertdialog"
      title={title}
    >
      {body ? <p>{body}</p> : null}
      {children}
      {error ? <FormMessage>{error}</FormMessage> : null}
    </Sheet>
  );
}
