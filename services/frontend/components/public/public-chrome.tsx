import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./public.module.css";

/**
 * The header every signed-out page wears.
 *
 * `trailing` is the one thing that differs between them: "Log in" on the
 * landing, the other document on a legal page, nothing on the small auth
 * screens. Everything else — the wordmark, its position, the way it links home
 * — is the same, because on those pages it is the same site.
 */
export function PublicHeader({ trailing }: { trailing?: ReactNode }) {
  return (
    <header className={styles.header}>
      <Link className={styles.wordmark} href="/">Trippy</Link>
      {trailing ? <nav aria-label="Page" className={styles.nav}>{trailing}</nav> : null}
    </header>
  );
}

/**
 * The footer every signed-out page wears, with the same three links.
 *
 * The legal pages used to carry their own — the sibling document and "Back to
 * Trippy" — which meant the two places a visitor is most likely to be reading
 * about their data offered different ways out of it.
 */
export function PublicFooter({ current }: { current?: "privacy" | "terms" }) {
  return (
    <footer className={styles.footer}>
      {/* The page you are on is named, not linked. A link back to where you
          already are looks like a way out and is not one. */}
      {current === "privacy" ? (
        <span aria-current="page" className={styles.footerCurrent}>Privacy Policy</span>
      ) : (
        <Link href="/privacy">Privacy Policy</Link>
      )}
      {current === "terms" ? (
        <span aria-current="page" className={styles.footerCurrent}>Terms of Service</span>
      ) : (
        <Link href="/terms">Terms of Service</Link>
      )}
      <a href="mailto:info@kvn.onl">info@kvn.onl</a>
    </footer>
  );
}

/** Applies the prose link treatment to whatever it wraps: links in sentences. */
export const proseLinks = styles.prose;

/** Applies the chrome treatment: lists of destinations, not running text. */
export const navLinks = styles.nav;
