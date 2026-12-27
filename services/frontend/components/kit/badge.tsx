import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./badge.module.css";

/**
 * `now` is the waypoint orange and means happening or next. `danger` is
 * something to put right. A badge always carries a word, so the colour is
 * never the only sign.
 */
export type BadgeTone = "neutral" | "info" | "now" | "success" | "danger";

export function Badge({
  tone = "neutral", icon: Icon, hint = false, children,
}: {
  tone?: BadgeTone;
  icon?: LucideIcon;
  /** An outline instead of a fill, for something not filled in yet. */
  hint?: boolean;
  children: ReactNode;
}) {
  return (
    <span className={cx(styles.badge, styles[tone], hint && styles.hint)}>
      {Icon ? <Icon aria-hidden="true" size={14} strokeWidth={2.2} /> : null}
      {children}
    </span>
  );
}

/** A plain number beside a title: how many there are. */
export function Count({ children }: { children: ReactNode }) {
  return <span className={styles.count}>{children}</span>;
}
