"use client";

import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

import { cx } from "./cx";
import styles from "./lines.module.css";
import { useToast } from "./toast";

/** A booking reference, large enough to read out at a desk. Tap to copy. */
export function CopyReference({ label = "Booking reference", value, compact = false }: {
  label?: string;
  value: string;
  /** Beside other buttons rather than a row of its own. */
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const text = useRef<HTMLElement | null>(null);
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast("Copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Where the clipboard is refused, select it so it can be copied by hand.
      if (text.current) window.getSelection()?.selectAllChildren(text.current);
    }
  }

  return (
    <button aria-label={`Copy ${label.toLowerCase()} ${value}`} className={cx(styles.reference, compact && styles.referenceCompact)} onClick={() => void copy()} type="button">
      <small>{label}</small>
      <b ref={text}>{value}</b>
      {copied ? <Check aria-hidden="true" size={22} /> : <Copy aria-hidden="true" size={22} />}
    </button>
  );
}
