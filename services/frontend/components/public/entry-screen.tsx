import type { ReactNode } from "react";

import { cx } from "../kit";
import { PublicFooter, PublicHeader, proseLinks } from "./public-chrome";
import styles from "./entry-screen.module.css";

/**
 * The one shape of every small signed-out page: logging in, a new password,
 * an invite. A title, a sentence, what to fill in, and a way elsewhere.
 */
export function EntryScreen({ title, intro, trailing, footer, children, status }: {
  title: string;
  intro?: ReactNode;
  /** The one link in the header. */
  trailing?: ReactNode;
  /** The sentence under the form that leads somewhere else. */
  footer?: ReactNode;
  children?: ReactNode;
  /** The intro is news rather than an introduction: read it out. */
  status?: boolean;
}) {
  return (
    <main className={styles.screen}>
      <PublicHeader trailing={trailing} />
      <div className={styles.body}>
        <section className={cx(styles.card, proseLinks)}>
          <h1>{title}</h1>
          {intro ? <p role={status ? "status" : undefined}>{intro}</p> : null}
          {children}
          {footer ? <p>{footer}</p> : null}
        </section>
      </div>
      <PublicFooter />
    </main>
  );
}

/** "or", between two ways in. */
export function EntryDivider() {
  return <p className={styles.divider}><span>or</span></p>;
}
