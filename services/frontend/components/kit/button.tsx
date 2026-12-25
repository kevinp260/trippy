import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

import { cx } from "./cx";
import styles from "./button.module.css";

/**
 * `primary` is the one thing to do here, `secondary` anything beside it,
 * `quiet` a way out or a small aside, `danger` something that removes. `float`
 * lies over the page: the way to the map and back.
 */
export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "float";

type Look = {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  /** The full width of its column: the way on at the end of a form or sheet. */
  wide?: boolean;
  /** For a dense row. Below 640px it becomes a square with the icon alone. */
  compact?: boolean;
};

function look({ variant = "primary", wide, compact }: Look, className?: string) {
  return cx(styles.button, styles[variant], wide && styles.wide, compact && styles.compact, className);
}

function Content({ icon: Icon, compact, children }: Look & { children: ReactNode }) {
  return (
    <>
      {Icon ? <Icon aria-hidden="true" size={compact ? 17 : 19} /> : null}
      {compact && Icon ? <span className={styles.label}>{children}</span> : children}
    </>
  );
}

export function Button({
  variant, icon, wide, compact, children, className, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & Look) {
  return (
    <button className={look({ variant, wide, compact }, className)} type="button" {...props}>
      <Content compact={compact} icon={icon}>{children}</Content>
    </button>
  );
}

export function LinkButton({
  variant, icon, wide, compact, children, className, ...props
}: Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & Look & { href: string }) {
  return (
    <Link className={look({ variant, wide, compact }, className)} {...props}>
      <Content compact={compact} icon={icon}>{children}</Content>
    </Link>
  );
}

/**
 * An icon that acts. `soft` sits on a filled square in a row, `ghost` on
 * nothing, in a header or a corner. Always 44px, whatever the icon's size.
 */
export function IconButton({
  label, icon: Icon, tone = "soft", className, ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  label: string;
  icon: LucideIcon;
  tone?: "soft" | "ghost" | "danger";
}) {
  return (
    <button aria-label={label} className={cx(styles.icon, styles[tone], className)} title={label} type="button" {...props}>
      <Icon aria-hidden="true" size={20} />
    </button>
  );
}

/** A button that opens the phone's or the computer's own file picker. */
export function FileButton({
  variant = "secondary", icon, wide, children, disabled, ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & Look & { children: ReactNode }) {
  return (
    <label className={cx(look({ variant, wide }), styles.file)} data-disabled={disabled || undefined}>
      <Content icon={icon}>{children}</Content>
      <input disabled={disabled} type="file" {...props} />
    </label>
  );
}

/** Buttons side by side, the one to press first. */
export function ButtonRow({ children }: { children: ReactNode }) {
  return <div className={styles.row}>{children}</div>;
}

/** An icon that goes somewhere: the same 44px square as `IconButton`. */
export function IconLink({ label, icon: Icon, href, tone = "soft", newTab = false }: {
  label: string;
  icon: LucideIcon;
  href: string;
  tone?: "soft" | "ghost";
  /** For a ticket or a map, which are not pages of ours. */
  newTab?: boolean;
}) {
  return (
    <Link aria-label={label} className={cx(styles.icon, styles[tone])} href={href} rel={newTab ? "noreferrer" : undefined} target={newTab ? "_blank" : undefined} title={label}>
      <Icon aria-hidden="true" size={20} />
    </Link>
  );
}
