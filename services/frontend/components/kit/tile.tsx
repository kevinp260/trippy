import {
  BedDouble, BellRing, BusFront, CarFront, MapPin, MapPinned, Plane, Sparkles, Star, TrainFront, Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { TimelineItemType, TripPlaceCategory } from "../../types";
import { cx } from "./cx";
import styles from "./tile.module.css";

type Kind = "flight" | "train" | "stay" | "meal" | "event" | "ride" | "note";

const types: Record<TimelineItemType, { icon: LucideIcon; kind: Kind }> = {
  flight: { icon: Plane, kind: "flight" },
  train: { icon: TrainFront, kind: "train" },
  bus: { icon: BusFront, kind: "ride" },
  transport: { icon: CarFront, kind: "ride" },
  hotel: { icon: BedDouble, kind: "stay" },
  restaurant: { icon: Utensils, kind: "meal" },
  event: { icon: Star, kind: "event" },
  activity: { icon: Sparkles, kind: "event" },
  reminder: { icon: BellRing, kind: "note" },
  custom: { icon: MapPin, kind: "note" },
};

const places: Record<TripPlaceCategory, { icon: LucideIcon; kind: Kind }> = {
  city: { icon: MapPinned, kind: "ride" },
  airport: { icon: Plane, kind: "flight" },
  station: { icon: TrainFront, kind: "train" },
  hotel: { icon: BedDouble, kind: "stay" },
  venue: { icon: Star, kind: "event" },
  restaurant: { icon: Utensils, kind: "meal" },
  activity: { icon: Sparkles, kind: "event" },
  other: { icon: MapPin, kind: "note" },
};

export type TileState = "past" | "now" | "idea";

/** `medium` in a row, `small` where a row is dense, `large` heading a page or sheet. */
type TileSize = "small" | "medium" | "large";

const iconSize: Record<TileSize, number> = { small: 15, medium: 17, large: 23 };

function Tile({ icon: Icon, kind, size, state }: { icon: LucideIcon; kind: Kind; size: TileSize; state?: TileState }) {
  return (
    <span aria-hidden="true" className={cx(styles.tile, styles[kind], styles[size], state && styles[state])}>
      <Icon size={iconSize[size]} strokeWidth={2} />
    </span>
  );
}

/** What kind of thing an item is: one colour and one icon each, everywhere. */
export function TypeTile({ type, size = "medium", state }: { type: TimelineItemType; size?: TileSize; state?: TileState }) {
  return <Tile {...types[type]} size={size} state={state} />;
}

/** The same for a saved place. */
export function PlaceTile({ category, size = "medium" }: { category: TripPlaceCategory; size?: TileSize }) {
  return <Tile {...places[category]} size={size} />;
}

/** A trip or a photo at the start of a row: the picture, or a pin until there is one. */
export function Thumb({ image, icon: Icon = MapPin }: { image?: string | null; icon?: LucideIcon }) {
  return (
    <span aria-hidden="true" className={styles.thumb} style={image ? { backgroundImage: `url(${encodeURI(image)})` } : undefined}>
      {image ? null : <Icon size={22} />}
    </span>
  );
}
