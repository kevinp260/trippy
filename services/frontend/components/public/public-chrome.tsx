import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import styles from "./public.module.css";

/**
 * The header every signed-out page wears.
 *
 * The mark and the wordmark together, the way the signed-in Shell draws them —
 * a visitor meets this header and the app's own in the same session, and a
 * wordmark that appears only after signing in is a different product as far as
 * anyone can tell.
 *
 * `trailing` is the one thing that differs between pages: "Log in" on the
 * landing, the other document on a legal page, the opposite form on an auth
 * screen.
 */
export function PublicHeader({ trailing }: { trailing?: ReactNode }) {
  return (
    <header className={styles.header}>
      <Link className={styles.wordmark} href="/">
        <span className={styles.mark}>
          <Image alt="" className={styles.markLight} height={32} src="/pwa/trippy-mark-light.svg" width={32} />
          <Image alt="" className={styles.markDark} height={32} src="/pwa/trippy-mark-dark.svg" width={32} />
        </span>
        Trippy
      </Link>
      {trailing ? <nav aria-label="Page" className={styles.nav}>{trailing}</nav> : null}
    </header>
  );
}

/**
 * The footer every signed-out page wears.
 *
 * Two groups rather than three loose links: who this is on one side, where to
 * go on the other. The legal pages used to carry their own — the sibling
 * document and "Back to Trippy" — which meant the two places a visitor is most
 * likely to be reading about their data offered different ways out of it.
 */
export function PublicFooter({ current }: { current?: "privacy" | "terms" }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.footerBrand}>
        <span className={styles.footerName}>Trippy</span>
        <span>Personal trip timelines. Open beta.</span>
      </div>

      <nav aria-label="Site" className={styles.footerLinks}>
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
      </nav>
    </footer>
  );
}

/** Applies the prose link treatment to whatever it wraps: links in sentences. */
export const proseLinks = styles.prose;

/** Applies the chrome treatment: lists of destinations, not running text. */
export const navLinks = styles.nav;
