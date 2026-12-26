import type { ReactNode, Ref } from "react";

import styles from "./band.module.css";
import { cx } from "./cx";

/**
 * The deep band a trip opens with: its name, a line about where it stands, and
 * who and what belongs to it at the end. Parts inside it read light on dark by
 * themselves, because the band changes what the tokens mean.
 */
export function Band({ title, note, leading, actions, children, image, backdrop }: {
  title: string;
  note?: ReactNode;
  /** Before the title: the way back. */
  leading?: ReactNode;
  actions?: ReactNode;
  /** Under the title: a countdown, a cover's figures. */
  children?: ReactNode;
  /** A picture behind it all, darkened so the words stay readable. */
  image?: string | null;
  /** Something drawn behind it all instead: the globe a trip is on. */
  backdrop?: ReactNode;
}) {
  return (
    <header className={cx(styles.deep, styles.band, image ? styles.cover : null, backdrop ? styles.scene : null)} style={image ? { backgroundImage: `linear-gradient(#0b3a5533, #0b2a44d9), url("${image}")` } : undefined}>
      {backdrop ? <div aria-hidden="true" className={styles.backdrop}>{backdrop}</div> : null}
      <div className={styles.top}>
        {leading}
        {image ? <span className={styles.space} /> : <h1>{title}</h1>}
        {actions}
      </div>
      {image ? <h1>{title}</h1> : null}
      {note ? <p className={styles.note}>{note}</p> : null}
      {children}
    </header>
  );
}

/** How long until it starts, as the one big thing on the band. */
export function Countdown({ value, children }: { value: number; children: ReactNode }) {
  return <p className={styles.countdown}><b>{value}</b> {children}</p>;
}

/**
 * The band's second half, which stays on screen: the days of the trip, and at
 * most one button at their end, which is then never far and covers nothing.
 */
export function BandDays({ children, action, ref }: { children: ReactNode; action?: ReactNode; ref?: Ref<HTMLDivElement> }) {
  return (
    <div className={cx(styles.deep, styles.days)} ref={ref}>
      {children}
      {action ? <div className={styles.daysAction}>{action}</div> : null}
    </div>
  );
}

/** Lets the first card of the page overlap the band. */
export function BandTail({ children }: { children: ReactNode }) {
  return <div className={styles.tail}>{children}</div>;
}
