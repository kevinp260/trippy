import {
  Ban,
  CheckCheck,
  CircleCheck,
  CircleDashed,
  Clock3,
  Moon,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import type { TimelineItemType, TimelinePaymentStatus, TimelineStatus } from "../../types";
import styles from "./cues.module.css";
import { TravelIcon } from "./travel-components";

/*
 * The cue vocabulary from docs/DESIGN.md ("Cues"). Pages use these rather than
 * colouring things themselves, so a state looks the same wherever it appears.
 *
 * Every cue carries a word or an icon as well as a colour. A cue can be made
 * `quiet` (icon and word, no colour) so that a card shows at most one accent:
 * the most urgent state keeps its colour and the rest go quiet.
 */

type Tone = "neutral" | "primary" | "success" | "warning" | "danger";

function Chip({
  tone,
  icon: Icon,
  quiet = false,
  dashed = false,
  children,
}: {
  tone: Tone;
  icon: LucideIcon;
  quiet?: boolean;
  dashed?: boolean;
  children: ReactNode;
}) {
  const toneClass = quiet ? styles.toneNeutral : styles[`tone${tone[0].toUpperCase()}${tone.slice(1)}`];
  return (
    <span className={`${styles.chip} ${toneClass} ${dashed ? styles.chipDashed : ""}`}>
      <Icon aria-hidden="true" size={13} strokeWidth={2.2} />
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------- time */

/**
 * Where a moment sits relative to now. `past` is dimmed, `now` is marked,
 * `next` is highlighted, `later` is plain. Only one row in a list is `now` or
 * `next` at a time.
 */
export type TimeState = "past" | "now" | "next" | "later";

/** The class for a row in a given time state. Works on any row element. */
export function timeCueClass(state: TimeState) {
  if (state === "past") return styles.timePast;
  if (state === "now") return styles.timeNow;
  if (state === "next") return styles.timeNext;
  return styles.timeLater;
}

/** The word that goes with `now` and `next`, so the state is never colour alone. */
export function TimeTag({ state }: { state: TimeState }) {
  if (state === "now") return <span className={`${styles.timeTag} ${styles.timeTagNow}`}>Now</span>;
  if (state === "next") return <span className={`${styles.timeTag} ${styles.timeTagNext}`}>Next</span>;
  // Past rows are dimmed; screen readers get the word instead of the dimming.
  if (state === "past") return <span className={styles.visuallyHidden}>Earlier</span>;
  return null;
}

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

/**
 * A countdown to a moment. Neutral, and primary inside the last hour, which is
 * when it becomes the thing to act on. It never turns warning: lateness is not
 * a fact the app has.
 */
export function CountdownChip({ target, now, quiet = false }: { target: string; now: number; quiet?: boolean }) {
  const targetMs = new Date(target).getTime();
  const text = Number.isFinite(targetMs) ? countdownText(targetMs, now) : null;
  if (!text) return null;
  const soon = targetMs - now < 60 * 60000;
  return (
    <Chip icon={Clock3} quiet={quiet} tone={soon ? "primary" : "neutral"}>
      <time dateTime={target}>{text}</time>
    </Chip>
  );
}

/* ----------------------------------------------------------------- gaps */

export type GapKind = "free" | "tight" | "overnight" | "overlap";

function gapDuration(minutes: number) {
  const total = Math.abs(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (!hours) return `${rest}m`;
  return `${hours}h${rest ? ` ${rest}m` : ""}`;
}

/**
 * The space between two items. Free time is a quiet dashed line, overnight a
 * quiet line with a moon, tight a solid warning line, an overlap a solid
 * danger line. Only tight and overlap are coloured: they are the ones to act on.
 */
export function GapCue({ minutes, kind }: { minutes: number; kind: GapKind }) {
  const presentation = {
    free: { icon: null, word: "Free time", className: styles.gapFree },
    overnight: { icon: Moon, word: "Overnight", className: styles.gapOvernight },
    tight: { icon: TriangleAlert, word: "Tight", className: styles.gapTight },
    overlap: { icon: TriangleAlert, word: "Overlaps", className: styles.gapOverlap },
  }[kind];
  const Icon = presentation.icon;
  return (
    <div className={`${styles.gap} ${presentation.className}`}>
      <span aria-hidden="true" className={styles.gapLine} />
      <span className={styles.gapLabel}>
        {Icon ? <Icon aria-hidden="true" size={13} strokeWidth={2.2} /> : null}
        <strong>{presentation.word}</strong>
        {kind === "overnight" ? null : <span>{kind === "overlap" ? `by ${gapDuration(minutes)}` : gapDuration(minutes)}</span>}
      </span>
    </div>
  );
}

/* -------------------------------------------------------- booking state */

const bookingPresentation: Record<TimelineStatus, { icon: LucideIcon; word: string; tone: Tone }> = {
  planned: { icon: CircleDashed, word: "Planned", tone: "neutral" },
  booked: { icon: CircleCheck, word: "Booked", tone: "success" },
  completed: { icon: CheckCheck, word: "Done", tone: "neutral" },
  cancelled: { icon: Ban, word: "Cancelled", tone: "danger" },
};

export function BookingStatus({ status, quiet = false }: { status: TimelineStatus; quiet?: boolean }) {
  const presentation = bookingPresentation[status];
  return <Chip icon={presentation.icon} quiet={quiet} tone={presentation.tone}>{presentation.word}</Chip>;
}

const paymentPresentation: Record<Exclude<TimelinePaymentStatus, "unknown">, { word: string; tone: Tone }> = {
  unpaid: { word: "Unpaid", tone: "warning" },
  partial: { word: "Part paid", tone: "warning" },
  paid: { word: "Paid", tone: "success" },
};

/** Nothing for `unknown`: most plans never say, and a chip for that is noise. */
export function PaymentStatus({ status, quiet = false }: { status: TimelinePaymentStatus; quiet?: boolean }) {
  if (status === "unknown") return null;
  const presentation = paymentPresentation[status];
  return <Chip icon={Wallet} quiet={quiet} tone={presentation.tone}>{presentation.word}</Chip>;
}

/* ------------------------------------------------------ missing details */

export type MissingDetail = "time" | "date" | "place" | "address" | "ticket" | "reference" | "check-out";

const missingWords: Record<MissingDetail, string> = {
  time: "No time",
  date: "No date",
  place: "No place",
  address: "No address",
  ticket: "No ticket",
  reference: "No reference",
  "check-out": "No check-out",
};

/**
 * One hint per missing detail, naming it. A hint is not an error: it is quiet
 * (dashed outline, no fill) and never a bare count like "3 missing".
 */
export function MissingHint({ what }: { what: MissingDetail }) {
  return <Chip dashed icon={CircleDashed} quiet tone="neutral">{missingWords[what]}</Chip>;
}

/* -------------------------------------------------------------- catalog */

const catalogTypes: Array<{ type: TimelineItemType; label: string }> = [
  { type: "flight", label: "Flight" },
  { type: "train", label: "Train" },
  { type: "bus", label: "Bus" },
  { type: "transport", label: "Transfer" },
  { type: "hotel", label: "Stay" },
  { type: "restaurant", label: "Meal" },
  { type: "event", label: "Event" },
  { type: "activity", label: "Activity" },
  { type: "reminder", label: "Reminder" },
  { type: "custom", label: "Custom" },
];

/** Every cue once, for /design-system. Rendered on a light and a dark ground. */
export function CueCatalog({ now }: { now: number }) {
  const minutes = (value: number) => new Date(now + value * 60000).toISOString();
  return (
    <div className={styles.catalog}>
      <div className={styles.catalogGroup}>
        <h3>Item type</h3>
        <p>One tint per kind of thing, on the icon tile only.</p>
        <div className={styles.typeGrid}>
          {catalogTypes.map(({ type, label }) => (
            <span className={styles.typeCell} key={type}><TravelIcon size="compact" type={type} />{label}</span>
          ))}
        </div>
      </div>

      <div className={styles.catalogGroup}>
        <h3>Time</h3>
        <p>Past dimmed, now marked, next highlighted.</p>
        <ol className={styles.timeList}>
          {([
            ["past", "09:10", "flight", "Tirana to Valencia flight"],
            ["now", "11:40", "flight", "Arrive in Valencia"],
            ["next", "15:00", "hotel", "Check in at Hotel Caro"],
            ["later", "21:00", "event", "Flamenco show"],
          ] as const).map(([state, time, type, title]) => (
            <li className={`${styles.timeRow} ${timeCueClass(state)}`} key={state}>
              <time>{time}</time>
              <TravelIcon size="compact" type={type} />
              <span className={styles.timeTitle}>{title}</span>
              <TimeTag state={state} />
            </li>
          ))}
        </ol>
        <div className={styles.chipRow}>
          <CountdownChip now={now} target={minutes(25)} />
          <CountdownChip now={now} target={minutes(200)} />
          <CountdownChip now={now} target={minutes(60 * 24 * 12)} />
        </div>
      </div>

      <div className={styles.catalogGroup}>
        <h3>Gaps</h3>
        <p>Only tight and overlapping gaps are coloured.</p>
        <GapCue kind="free" minutes={200} />
        <GapCue kind="overnight" minutes={720} />
        <GapCue kind="tight" minutes={30} />
        <GapCue kind="overlap" minutes={-15} />
      </div>

      <div className={styles.catalogGroup}>
        <h3>Booking and payment</h3>
        <p>An icon and a word each. Unknown payment shows nothing.</p>
        <div className={styles.chipRow}>
          <BookingStatus status="planned" />
          <BookingStatus status="booked" />
          <BookingStatus status="completed" />
          <BookingStatus status="cancelled" />
        </div>
        <div className={styles.chipRow}>
          <PaymentStatus status="unpaid" />
          <PaymentStatus status="partial" />
          <PaymentStatus status="paid" />
        </div>
      </div>

      <div className={styles.catalogGroup}>
        <h3>Missing details</h3>
        <p>Name what is missing. Never a bare count.</p>
        <div className={styles.chipRow}>
          <MissingHint what="time" />
          <MissingHint what="place" />
          <MissingHint what="ticket" />
          <MissingHint what="reference" />
        </div>
      </div>

      <div className={styles.catalogGroup}>
        <h3>One accent per card</h3>
        <p>The most urgent state keeps its colour; the rest go quiet.</p>
        <article className={styles.exampleCard}>
          <TravelIcon type="train" />
          <div className={styles.exampleBody}>
            <strong>Valencia to Madrid train</strong>
            <span>Wed 12:10 · València Joaquín Sorolla</span>
            <div className={styles.chipRow}>
              <PaymentStatus status="unpaid" />
              <BookingStatus quiet status="booked" />
              <CountdownChip now={now} quiet target={minutes(60 * 24 + 30)} />
              <MissingHint what="reference" />
            </div>
          </div>
        </article>
      </div>
    </div>
  );
}
