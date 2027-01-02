"use client";

import { Check, ImageIcon, Play, RotateCw } from "lucide-react";
import type { ReactNode, Ref } from "react";

import { cx } from "./cx";
import { LoadingBar } from "./loading";
import styles from "./mosaic.module.css";
import { useMedia } from "./use-media";

export type MosaicItem = {
  id: string;
  /** What it is called, for whoever cannot see it. */
  label: string;
  src?: string;
  /** It plays, and says so with its sign. */
  video?: boolean;
  /** The address is the video itself: nobody has made a picture of it yet. */
  clip?: boolean;
  /** It has drawn its first moment, which can be kept as its picture. */
  onClip?: (clip: HTMLVideoElement) => void;
  /** In place of the picture while there is none: it is on its way, or failed. */
  children?: ReactNode;
  onOpen?: () => void;
  /** Where one of them is picked: whether it is this one. */
  chosen?: boolean;
};

function Tile({ item, half, more }: { item: MosaicItem; half: boolean; more?: { count: number; onMore?: () => void } }) {
  const { ref, state, waiting, retry, settle, fail } = useMedia<HTMLImageElement | HTMLVideoElement>(
    // Not the very start, or some phones draw nothing until it plays.
    item.src && item.clip ? `${item.src}#t=0.1` : item.src,
  );
  const failed = Boolean(item.src) && state === "failed";
  const Icon = failed ? RotateCw : item.video ? Play : ImageIcon;
  const inside = (
    <>
      {!item.src ? <span className={styles.waiting}>{item.children}</span> : null}
      {item.src && item.clip ? (
        /* A phone that saves data stops before the first picture. Then the
           tile with its play sign is what there is. */
        <video aria-hidden="true" data-ready={state === "ready" || undefined} muted onError={fail} onLoadedData={(event) => { settle(); item.onClip?.(event.currentTarget); }} onSuspend={settle} playsInline preload="metadata" ref={ref as Ref<HTMLVideoElement>} tabIndex={-1} />
      ) : null}
      {item.src && !item.clip ? (
        <img alt="" data-ready={state === "ready" || undefined} decoding="async" fetchPriority="low" onError={fail} onLoad={settle} ref={ref as Ref<HTMLImageElement>} />
      ) : null}
      {item.src ? (
        <span aria-hidden={failed ? undefined : true} className={styles.coming} data-done={state === "ready" || undefined}>
          <Icon aria-hidden="true" size={failed ? 20 : 22} />
          {failed ? "Try again" : waiting || state === "ready" ? <LoadingBar done={state === "ready"} /> : null}
        </span>
      ) : null}
      {item.video && state === "ready" && !more ? <span className={styles.play}><Play aria-hidden="true" size={16} /></span> : null}
      {item.chosen ? <span className={styles.chosen}><Check aria-hidden="true" size={18} strokeWidth={3} /></span> : null}
      {more ? <span className={styles.more}>+{more.count}</span> : null}
    </>
  );
  const classes = cx(styles.tile, half && styles.half);
  const press = more ? more.onMore : failed ? retry : item.onOpen;
  const label = more ? `${more.count} more` : failed ? `${item.label} did not load. Try again` : item.label;
  return press
    ? <button aria-label={label} aria-pressed={item.chosen} className={classes} onClick={press} type="button">{inside}</button>
    : <div className={classes}>{inside}</div>;
}

/**
 * A day's pictures edge to edge: two large, then rows of three. With `limit`,
 * the last one shown says how many more there are and leads to them. Each has a
 * place and a bar until it is in, and says when it does not come.
 *
 * `even` is for picking one of them: all the same size, whatever holds them.
 */
export function Mosaic({ items, limit, onMore, even = false }: { items: readonly MosaicItem[]; limit?: number; onMore?: () => void; even?: boolean }) {
  const shown = limit ? items.slice(0, limit) : items;
  const hidden = items.length - shown.length;
  // One is wide, two or four are pairs. Otherwise a pair opens rows of three.
  const pairs = even || shown.length === 1 ? 0 : shown.length === 2 || shown.length === 4 ? shown.length : (shown.length - 2) % 3 === 0 ? 2 : (shown.length - 4) % 3 === 0 ? 4 : 0;
  return (
    <div className={cx(styles.mosaic, !even && shown.length === 1 && styles.single, !even && !limit && styles.all)}>
      {shown.map((item, index) => (
        <Tile half={index < pairs} item={item} key={item.id} more={hidden > 0 && index === shown.length - 1 ? { count: hidden + 1, onMore } : undefined} />
      ))}
    </div>
  );
}
