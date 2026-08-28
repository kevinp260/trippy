import {
  ArrowRight,
  BedDouble,
  BellRing,
  BusFront,
  CarFront,
  MapPin,
  MapPinned,
  Plane,
  Sparkles,
  Star,
  TrainFront,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import type { TimelineItemType, TripPlaceCategory } from "../../types";
import styles from "./travel-components.module.css";

type TravelTone = "blue" | "teal" | "orange" | "violet" | "pink" | "coral" | "green" | "slate";

const typePresentation: Record<TimelineItemType, { icon: LucideIcon; tone: TravelTone }> = {
  flight: { icon: Plane, tone: "blue" },
  train: { icon: TrainFront, tone: "orange" },
  bus: { icon: BusFront, tone: "green" },
  hotel: { icon: BedDouble, tone: "violet" },
  event: { icon: Star, tone: "pink" },
  activity: { icon: Sparkles, tone: "pink" },
  restaurant: { icon: Utensils, tone: "coral" },
  transport: { icon: CarFront, tone: "teal" },
  reminder: { icon: BellRing, tone: "orange" },
  custom: { icon: MapPin, tone: "slate" },
};

const placePresentation: Record<TripPlaceCategory, { icon: LucideIcon; tone: TravelTone }> = {
  city: { icon: MapPinned, tone: "teal" },
  airport: { icon: Plane, tone: "blue" },
  station: { icon: TrainFront, tone: "orange" },
  hotel: { icon: BedDouble, tone: "violet" },
  venue: { icon: Star, tone: "pink" },
  restaurant: { icon: Utensils, tone: "coral" },
  activity: { icon: Sparkles, tone: "pink" },
  other: { icon: MapPin, tone: "slate" },
};

const toneClass: Record<TravelTone, string> = {
  blue: styles.toneBlue,
  teal: styles.toneTeal,
  orange: styles.toneOrange,
  violet: styles.toneViolet,
  pink: styles.tonePink,
  coral: styles.toneCoral,
  green: styles.toneGreen,
  slate: styles.toneSlate,
};

export function TravelIcon({ type, size = "default" }: { type: TimelineItemType; size?: "default" | "compact" }) {
  const presentation = typePresentation[type];
  const Icon = presentation.icon;
  return (
    <span aria-hidden="true" className={`${styles.travelIcon} ${toneClass[presentation.tone]} ${size === "compact" ? styles.travelIconCompact : ""}`}>
      <Icon size={size === "compact" ? 15 : 19} strokeWidth={1.9} />
    </span>
  );
}

export function PlaceIcon({ category, size = "default" }: { category: TripPlaceCategory; size?: "default" | "compact" }) {
  const presentation = placePresentation[category];
  const Icon = presentation.icon;
  return (
    <span aria-hidden="true" className={`${styles.travelIcon} ${toneClass[presentation.tone]} ${size === "compact" ? styles.travelIconCompact : ""}`}>
      <Icon size={size === "compact" ? 15 : 19} strokeWidth={1.9} />
    </span>
  );
}

export function MetricCard({
  href,
  icon: Icon,
  label,
  tone,
  value,
}: {
  /** Null renders a non-interactive placeholder: there is nothing to view yet. */
  href: string | null;
  icon: LucideIcon;
  label: string;
  tone: TravelTone;
  value: number | string;
}) {
  const body = (
    <>
      <span aria-hidden="true" className={`${styles.metricIcon} ${toneClass[tone]}`}><Icon size={18} strokeWidth={1.8} /></span>
      <strong>{value}</strong>
      <span className={styles.metricLabel}>{label}</span>
      {href ? <span className={styles.metricAction}>View all <ArrowRight aria-hidden="true" size={12} /></span> : null}
    </>
  );

  if (!href) {
    return <div className={`${styles.metricCard} ${styles.metricCardEmpty}`}>{body}</div>;
  }

  return <Link className={styles.metricCard} href={href}>{body}</Link>;
}
