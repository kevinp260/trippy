"use client";

import { ArrowRight, Navigation, Ticket } from "lucide-react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { TimelineItem } from "../../types";
import { MapAction, resolveMapSource } from "./common";
import { localDateKey, missingDetailKeys, timelineAnchor, timelineLocation } from "./data";
import { buildExternalDirectionsUrl } from "./maps/map-data";
import { calendarDay } from "./plan-data";
import styles from "./plan-screens.module.css";
import { CopyReference, countdownText, LinkButton, MissingHint, Pass } from "../kit";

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
function dayLabel(value: string, now: number, timeZone: string | null) {
  const key = calendarDay(value, timeZone);
  const today = localDateKey(new Date(now));
  const tomorrow = localDateKey(new Date(now + 86_400_000));
  if (key === today) return "Today";
  if (key === tomorrow) return "Tomorrow";
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: timeZone || undefined }).format(new Date(value));
}

/** A time as it reads where it happens; without a zone, where the reader is. */
export function clock(value: string, timeZone?: string | null) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit", timeZone: timeZone || undefined }).format(new Date(value));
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
  const countdown = anchor ? countdownText(new Date(anchor).getTime(), now) : null;
  const ticketHref = item.primary_ticket_url
    ?? (item.primary_ticket_attachment ? `/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/?inline=true` : null);

  return (
    <Pass
      label={`${eyebrow}: ${item.display_title}`}
      place={missing.includes("place") ? undefined : timelineLocation(item)}
      time={anchor ? clock(anchor, item.timezone) : null}
      title={item.display_title}
      when={(
        <>
          {eyebrow}{countdown ? <time dateTime={anchor ?? undefined}>{countdown}</time> : null}
          {anchor ? <small>{anchorLabel(item)} · {dayLabel(anchor, now, item.timezone)}</small> : null}
        </>
      )}
    >
      {item.reference_code ? <CopyReference value={item.reference_code} /> : null}
      {missing.length ? <div className={styles.hints}>{missing.map((what) => <MissingHint key={what} what={what} />)}</div> : null}
      {ticketHref ? <LinkButton href={ticketHref} icon={Ticket} rel="noreferrer" target="_blank">Ticket</LinkButton> : null}
      <MapAction source={mapSource} />
      {directionsUrl ? <LinkButton href={directionsUrl} icon={Navigation} rel="noreferrer" target="_blank" variant="secondary">Directions</LinkButton> : null}
      <LinkButton href={`/trips/${tripId}/timeline/${item.id}`} icon={ArrowRight} variant="secondary">Details</LinkButton>
    </Pass>
  );
}
