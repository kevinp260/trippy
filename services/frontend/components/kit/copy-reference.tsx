"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

import { IconButton } from "./button";
import { cx } from "./cx";
import styles from "./lines.module.css";
import { useToast } from "./toast";

/** Copies a value and says so. Gives back whether it just did. */
function useCopy(value: string, onRefused?: () => void) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("Copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onRefused?.();
    }
  }
  return { copied, copy: () => void copy() };
}

/** Copying as the quick button of a row, whose text already shows the value. */
export function CopyIcon({ label, value }: { label: string; value: string }) {
  const { copied, copy } = useCopy(value);
  return <IconButton icon={copied ? Check : Copy} label={label} onClick={copy} />;
}

/** A booking reference, large enough to read out at a desk. Tap to copy. */
export function CopyReference({ label = "Booking reference", value, compact = false }: {
  label?: string;
  value: string;
  /** Beside other buttons rather than a row of its own. */
  compact?: boolean;
}) {
  const text = useRef<HTMLElement | null>(null);
  // Where the clipboard is refused, select it so it can be copied by hand.
  const { copied, copy } = useCopy(value, () => { if (text.current) window.getSelection()?.selectAllChildren(text.current); });

  return (
    <button aria-label={`Copy ${label.toLowerCase()} ${value}`} className={cx(styles.reference, compact && styles.referenceCompact)} onClick={copy} type="button">
      <small>{label}</small>
      <b ref={text}>{value}</b>
      {copied ? <Check aria-hidden="true" size={22} /> : <Copy aria-hidden="true" size={22} />}
    </button>
  );
}
