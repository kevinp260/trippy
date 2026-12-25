import { Play } from "lucide-react";
import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./mosaic.module.css";
import { useMediaSource } from "./use-media-source";

export type MosaicItem = {
  id: string;
  /** What it is called, for whoever cannot see it. */
  label: string;
  src?: string;
  video?: boolean;
  /** In place of the picture while there is none: it is on its way, or failed. */
  children?: ReactNode;
  onOpen?: () => void;
};

function Picture({ src }: { src: string }) {
  const ref = useMediaSource<HTMLImageElement>(src);
  return <img alt="" decoding="async" fetchPriority="low" loading="lazy" ref={ref} />;
}

function Clip({ src }: { src: string }) {
  const ref = useMediaSource<HTMLVideoElement>(src);
  return <video aria-hidden="true" muted playsInline preload="metadata" ref={ref} tabIndex={-1} />;
}

/**
 * A day's pictures edge to edge: two large, then rows of three. With `limit`,
 * the last one shown says how many more there are and leads to them.
 */
export function Mosaic({ items, limit, onMore }: { items: readonly MosaicItem[]; limit?: number; onMore?: () => void }) {
  const shown = limit ? items.slice(0, limit) : items;
  const hidden = items.length - shown.length;
  // One is wide, two or four are pairs. Otherwise a pair opens rows of three.
  const pairs = shown.length === 1 ? 0 : shown.length === 2 || shown.length === 4 ? shown.length : (shown.length - 2) % 3 === 0 ? 2 : (shown.length - 4) % 3 === 0 ? 4 : 0;
  return (
    <div className={cx(styles.mosaic, shown.length === 1 && styles.single, !limit && styles.all)}>
      {shown.map((item, index) => {
        const last = hidden > 0 && index === shown.length - 1;
        const inside = (
          <>
            {item.src ? (item.video
              ? <Clip src={item.src} />
              : <Picture src={item.src} />) : <span className={styles.waiting}>{item.children}</span>}
            {item.video && item.src && !last ? <span className={styles.play}><Play aria-hidden="true" size={16} /></span> : null}
            {last ? <span className={styles.more}>+{hidden + 1}</span> : null}
          </>
        );
        const classes = cx(styles.tile, index < pairs && styles.half);
        const onPress = last ? onMore : item.onOpen;
        return onPress
          ? <button aria-label={last ? `${hidden + 1} more` : item.label} className={classes} key={item.id} onClick={onPress} type="button">{inside}</button>
          : <div className={classes} key={item.id}>{inside}</div>;
      })}
    </div>
  );
}
