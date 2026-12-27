"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { frame, landPath, readLand, type Land, type Place } from "./coast";
import { cx } from "./cx";
import { Thumb } from "./tile";
import styles from "./tile.module.css";

const SIZE = 64;

/** Loaded once, after the first list that wants it is on screen. */
let loading: Promise<Land[]> | null = null;
const loadLand = () => (loading ??= import("./land.json").then((file) => readLand(file.default)).catch((error) => { loading = null; throw error; }));

/**
 * A trip at the start of its row: its own picture, or the coast it went to with
 * its places on it. Drawn here, so no map provider is asked for anything.
 */
export function MapThumb({ image, places, here = false, icon }: {
  image?: string | null;
  places: readonly Place[];
  /** The trip under way: its places are orange. */
  here?: boolean;
  /** For a trip with neither. */
  icon?: LucideIcon;
}) {
  const [land, setLand] = useState<Land[] | null>(null);
  const drawn = !image && places.length > 0;

  useEffect(() => {
    if (!drawn) return undefined;
    let gone = false;
    // Without it the sea and the places are still there.
    loadLand().then((loaded) => { if (!gone) setLand(loaded); }, () => undefined);
    return () => { gone = true; };
  }, [drawn]);

  const view = useMemo(() => (drawn ? frame(places, SIZE) : null), [drawn, places]);
  const path = useMemo(() => (land && view ? landPath(land, view, SIZE) : ""), [land, view]);

  if (!view) return <Thumb icon={icon} image={image} />;
  return (
    <span aria-hidden="true" className={cx(styles.thumb, styles.map, here && styles.here)}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {path ? <path className={styles.land} d={path} /> : null}
        {view.spots.length > 1 ? <polyline className={styles.way} points={view.spots.map((spot) => spot.join(",")).join(" ")} /> : null}
        {view.spots.map(([x, y], index) => <circle className={styles.spot} cx={x} cy={y} key={index} r={view.spots.length > 3 ? 2.8 : 3.6} />)}
      </svg>
    </span>
  );
}
