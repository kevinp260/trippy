import { Ban, CheckCheck, CircleCheck, CircleDashed, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type { TimelinePaymentStatus, TimelineStatus } from "../../types";
import { Badge, type BadgeTone } from "./badge";

/*
 * What a state looks like, said once (docs/DESIGN.md, "Cues"). Every cue is an
 * icon and a word as well as a colour. `quiet` drops the colour, so a card can
 * keep one accent: the thing to act on.
 */

/**
 * "in 45 min", "in 3h 20m", "tomorrow", "in 12 days". Null once the moment has
 * passed: a countdown never counts up.
 */
export function countdownText(targetMs: number, nowMs: number) {
  const minutes = Math.round((targetMs - nowMs) / 60000);
  if (minutes < 0) return null;
  if (minutes < 1) return "now";
  if (minutes < 60) return `in ${minutes} min`;
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return `in ${hours}h${rest ? ` ${rest}m` : ""}`;
  }
  // Whole calendar days from here on, counted in the reader's zone.
  const start = new Date(nowMs);
  const end = new Date(targetMs);
  const days = Math.round(
    (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate())
      - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86_400_000,
  );
  if (days <= 1) return "tomorrow";
  return `in ${days} days`;
}

const booking: Record<TimelineStatus, { icon: LucideIcon; word: string; tone: BadgeTone }> = {
  planned: { icon: CircleDashed, word: "Planned", tone: "neutral" },
  booked: { icon: CircleCheck, word: "Booked", tone: "success" },
  completed: { icon: CheckCheck, word: "Done", tone: "neutral" },
  cancelled: { icon: Ban, word: "Cancelled", tone: "danger" },
};

export function BookingStatus({ status, quiet = false }: { status: TimelineStatus; quiet?: boolean }) {
  const { icon, word, tone } = booking[status];
  return <Badge icon={icon} tone={quiet ? "neutral" : tone}>{word}</Badge>;
}

const payment: Record<Exclude<TimelinePaymentStatus, "unknown">, { word: string; tone: BadgeTone }> = {
  unpaid: { word: "Unpaid", tone: "danger" },
  partial: { word: "Part paid", tone: "danger" },
  paid: { word: "Paid", tone: "success" },
};

/** Nothing for `unknown`: most plans never say, and a badge for that is noise. */
export function PaymentStatus({ status, quiet = false }: { status: TimelinePaymentStatus; quiet?: boolean }) {
  if (status === "unknown") return null;
  const { word, tone } = payment[status];
  return <Badge icon={Wallet} tone={quiet ? "neutral" : tone}>{word}</Badge>;
}

export type MissingDetail = "time" | "date" | "place" | "address" | "ticket" | "reference" | "check-out";

const missing: Record<MissingDetail, string> = {
  time: "No time",
  date: "No date",
  place: "No place",
  address: "No address",
  ticket: "No ticket",
  reference: "No reference",
  "check-out": "No check-out",
};

/** "No ticket": the words on their own, for a sentence. */
export const missingWords = (what: MissingDetail) => missing[what];

/** Names what is missing, one hint each: an outline, never an error. */
export function MissingHint({ what }: { what: MissingDetail }) {
  return <Badge hint icon={CircleDashed}>{missing[what]}</Badge>;
}
