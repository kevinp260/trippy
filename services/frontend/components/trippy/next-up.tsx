"use client";

import { ArrowRight, Download, Navigation, Ticket } from "lucide-react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { TimelineItem } from "../../types";
import { MapAction, resolveMapSource } from "./common";
import { CountdownChip, MissingHint } from "./cues";
import { localDateKey, missingDetailKeys, timelineAnchor, timelineLocation } from "./data";
import { buildExternalDirectionsUrl } from "./maps/map-data";
import { TravelIcon } from "./travel-components";
import styles from "./trip-mode.module.css";
import { LinkButton } from "./ui";

/** What the big time on the card means, in the traveller's words. */
function anchorLabel(item: TimelineItem) {
  if (item.be_there_at) return "Be there by";
  if (item.occurrence_kind === "departure") return "Departs";
  if (item.occurrence_kind === "arrival") return "Arrives";
  if (item.occurrence_kind === "check_in") return "Check in from";
  if (item.occurrence_kind === "check_out") return "Check out by";
  return "Starts";
}

/** "Today", "Tomorrow", or "Sat 8 Nov" for anything further out. */
function dayLabel(value: string, now: number) {
  const key = localDateKey(new Date(value));
  const today = localDateKey(new Date(now));
  const tomorrow = localDateKey(new Date(now + 86_400_000));
  if (key === today) return "Today";
  if (key === tomorrow) return "Tomorrow";
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", month: "short" }).format(new Date(value));
}

function clock(value: string) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

/**
 * The next thing to do, and everything needed to do it, in one card.
 *
 * Shared by Today, the trip page and (as a slimmer bar) the globe, so the
 * answer to "what now?" reads the same wherever it is asked. The booking
 * reference is set large because it is what gets read out at a counter.
 */
export function NextUpCard({
  item,
  tripId,
  now,
  eyebrow = "Next up",
}: {
  item: TimelineItem;
  tripId: string;
  now: number;
  eyebrow?: string;
}) {
  const anchor = timelineAnchor(item);
  const mapSource = resolveMapSource(item);
  const isTransfer = item.type === "transport";
  const coordinates = item.latitude !== null && item.longitude !== null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude))
    ? [Number(item.longitude), Number(item.latitude)] as const
    : null;
  // A transfer's map action is already directions between its two ends.
  const directionsUrl = !isTransfer && coordinates
    ? buildExternalDirectionsUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, coordinates)
    : null;
  const missing = missingDetailKeys(item);

  return (
    <article aria-label={`${eyebrow}: ${item.display_title}`} className={styles.nextUp}>
      <header className={styles.nextUpHeader}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        {anchor ? <CountdownChip now={now} target={anchor} /> : null}
      </header>

      {anchor ? (
        <div className={styles.nextUpTime}>
          <strong>{clock(anchor)}</strong>
          <span>{anchorLabel(item)} · {dayLabel(anchor, now)}</span>
        </div>
      ) : null}

      <div className={styles.nextUpWhat}>
        <TravelIcon type={item.type} />
        <div>
          <h2>{item.display_title}</h2>
          <p>{timelineLocation(item)}</p>
        </div>
      </div>

      {item.reference_code ? (
        <div className={styles.nextUpReference}>
          <span>Booking reference</span>
          <strong>{item.reference_code}</strong>
        </div>
      ) : null}

      {missing.length ? (
        <div className={styles.hintRow}>
          {missing.map((what) => <MissingHint key={what} what={what} />)}
        </div>
      ) : null}

      <div className={styles.nextUpActions}>
        {item.primary_ticket_url ? (
          <LinkButton href={item.primary_ticket_url} icon={Ticket} rel="noreferrer" target="_blank">Ticket</LinkButton>
        ) : item.primary_ticket_attachment ? (
          <LinkButton href={`/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/?inline=true`} icon={Download} target="_blank">Ticket</LinkButton>
        ) : null}
        <MapAction source={mapSource} />
        {directionsUrl ? (
          <LinkButton href={directionsUrl} icon={Navigation} rel="noreferrer" target="_blank" variant="secondary">Directions</LinkButton>
        ) : null}
        <LinkButton href={`/trips/${tripId}/timeline/${item.id}`} variant="tertiary">Details <ArrowRight aria-hidden="true" size={15} /></LinkButton>
      </div>
    </article>
  );
}

/** The slim form for the globe: where you are, and what is next, in one line. */
export function NowBarText({ city, item }: { city: string | null; item: TimelineItem | null }) {
  const anchor = item ? timelineAnchor(item) : null;
  return (
    <>
      {city ? <strong>In {city}</strong> : <strong>On your trip</strong>}
      <span aria-hidden="true">·</span>
      <span className={styles.nowBarNext}>
        {item ? <>Next: {item.display_title}{anchor ? ` ${clock(anchor)}` : ""}</> : "Nothing else planned"}
      </span>
    </>
  );
}
