"use client";

import { ArrowRight, MapPin, Navigation, Ticket } from "lucide-react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { TimelineItem } from "../../types";
import { resolveMapSource } from "./common";
import { localDateKey, missingDetailKeys, timelineAnchor, timelineLocation } from "./data";
import { buildExternalDirectionsUrl } from "./maps/map-data";
import { calendarDay } from "./plan-data";
import styles from "./plan-screens.module.css";
import { Button, CopyReference, countdownText, LinkButton, MissingHint, Pass } from "../kit";

/** What the big time on the card means, in the traveller's words. Nothing where the title says it. */
function anchorLabel(item: TimelineItem) {
  if (item.be_there_at) return "Be there by";
  if (item.occurrence_kind === "departure") return "Departs";
  if (item.occurrence_kind === "arrival") return "Arrives";
  return null;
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
  now,
  onOpen,
  eyebrow = "Next",
}: {
  item: TimelineItem;
  now: number;
  onOpen: () => void;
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

  const wayThere = directionsUrl ?? mapSource?.directions_url ?? mapSource?.maps_url ?? null;
  // "Check out · Hostal Plaza Mayor" has named the place, so its street is the news.
  const location = missing.includes("place") ? null : timelineLocation(item);
  const place = location && item.display_title.includes(location) ? item.address : location;

  return (
    <Pass
      label={`${eyebrow}: ${item.display_title}`}
      onOpen={onOpen}
      place={place || undefined}
      time={anchor ? clock(anchor, item.timezone) : null}
      title={item.display_title}
      when={(
        <>
          <span>{eyebrow}{countdown ? <>, <time dateTime={anchor ?? undefined}>{countdown}</time></> : null}</span>
          {anchor ? <small>{[anchorLabel(item), dayLabel(anchor, now, item.timezone)].filter(Boolean).join(" · ")}</small> : null}
        </>
      )}
    >
      {missing.length ? <div className={styles.hints}>{missing.map((what) => <MissingHint key={what} what={what} />)}</div> : null}
      {wayThere ? (
        <LinkButton href={wayThere} icon={directionsUrl || mapSource?.directions_url ? Navigation : MapPin} rel="noreferrer" target="_blank">
          {directionsUrl || mapSource?.directions_url ? "Directions" : "Map"}
        </LinkButton>
      ) : null}
      {ticketHref ? <LinkButton href={ticketHref} icon={Ticket} rel="noreferrer" target="_blank" variant={wayThere ? "secondary" : "primary"}>Ticket</LinkButton> : null}
      {item.reference_code && !ticketHref ? <CopyReference compact value={item.reference_code} /> : null}
      {!wayThere && !ticketHref && !item.reference_code ? <Button icon={ArrowRight} onClick={onOpen} variant="secondary">Details</Button> : null}
    </Pass>
  );
}
