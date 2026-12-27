"use client";

import { useSyncExternalStore, type ReactNode } from "react";

import styles from "./split.module.css";

const WIDE = "(min-width: 1081px)";

/** True where a page has room for a map beside it. */
export function useWide() {
  return useSyncExternalStore(
    (listener) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", listener);
      return () => query.removeEventListener("change", listener);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/** A column that scrolls, and on a wide screen a map or a globe beside it that does not. */
export function Split({ children, side, id }: { children: ReactNode; side?: ReactNode; id?: string }) {
  const wide = useWide();
  return (
    <div className={styles.split} data-side={Boolean(side) || undefined} id={id}>
      <div className={styles.column}>{children}</div>
      {side && wide ? <div className={styles.side}>{side}</div> : null}
    </div>
  );
}
