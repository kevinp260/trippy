import type { CSSProperties } from "react";

import bandStyles from "./band.module.css";
import { cx } from "./cx";
import styles from "./loading.module.css";
import mosaicStyles from "./mosaic.module.css";

/** One grey shape, the size of what will stand there. */
export function Skeleton({ width = "100%", height = 16, round = false }: { width?: CSSProperties["width"]; height?: CSSProperties["height"]; round?: boolean }) {
  return <span aria-hidden="true" className={cx(styles.bone, round && styles.round)} style={{ width, height }} />;
}

/**
 * How far along something is. With `value` (0 to 1) it says so. Without, nobody
 * knows, and it moves on ever more slowly without ever arriving; `done` is what
 * brings it to the end.
 */
export function LoadingBar({ value, done = false, label }: { value?: number | null; done?: boolean; label?: string }) {
  const known = typeof value === "number";
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      aria-valuemax={label && known ? 100 : undefined}
      aria-valuemin={label && known ? 0 : undefined}
      aria-valuenow={label && known ? Math.round(value * 100) : undefined}
      className={cx(styles.bar, !known && styles.guess, done && styles.done)}
      role={label ? "progressbar" : undefined}
    >
      <span style={known && !done ? { transform: `scaleX(${Math.max(0.04, value)})` } : undefined} />
    </span>
  );
}

const WIDTHS = ["62%", "48%", "70%", "55%"];

/** Rows on their way: a plan, a list of trips. The shell already says "Loading" aloud. */
export function SkeletonList({ groups = 2, rows = 3, picture = 34 }: { groups?: number; rows?: number; picture?: number }) {
  return (
    <div aria-hidden="true" className={cx(styles.waiting, styles.list)}>
      {Array.from({ length: groups }, (_, group) => (
        <div className={styles.rows} key={group}>
          <Skeleton height={20} width="38%" />
          {Array.from({ length: rows }, (__, row) => (
            <div className={styles.row} key={row}>
              <Skeleton height={picture} round={picture < 48} width={picture} />
              <div>
                <Skeleton width={WIDTHS[(group + row) % WIDTHS.length]} />
                <Skeleton height={13} width={WIDTHS[(group + row + 2) % WIDTHS.length]} />
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A day of pictures on its way, in the shape `Mosaic` gives them. */
export function SkeletonMosaic({ days = 2, className }: { days?: number; /** What the page puts around its own pictures. */ className?: string }) {
  return (
    <div aria-hidden="true" className={cx(styles.waiting, styles.list)}>
      {Array.from({ length: days }, (_, day) => (
        <div className={styles.rows} key={day}>
          <Skeleton height={20} width="42%" />
          <div className={className}>
            <div className={cx(mosaicStyles.mosaic, mosaicStyles.all)}>
              {Array.from({ length: 5 }, (__, index) => (
                <span className={cx(mosaicStyles.tile, index < 2 && mosaicStyles.half)} key={index}><Skeleton height="100%" /></span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** A row of chips on its way. */
export function SkeletonChips() {
  return (
    <div aria-hidden="true" className={cx(styles.waiting, styles.chips)}>
      {[150, 128, 170].map((width) => <Skeleton height={44} key={width} width={width} />)}
    </div>
  );
}

/** A trip's band on its way: its name, where it stands, its days. */
export function SkeletonBand() {
  return (
    <div aria-hidden="true" className={cx(bandStyles.deep, styles.band)}>
      <Skeleton height={26} width="58%" />
      <Skeleton height={15} width="40%" />
      <div className={styles.days}>
        {Array.from({ length: 7 }, (_, day) => <Skeleton height={60} key={day} width={48} />)}
      </div>
    </div>
  );
}
