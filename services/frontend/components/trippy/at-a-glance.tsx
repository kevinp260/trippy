"use client";

import { BellRing, Check, Copy, Download, Navigation, Ticket } from "lucide-react";
import { useState } from "react";

import { DISPLAY_LOCALE, zoneAbbreviation } from "../../lib/formatters";
import type { TimelineItem, TimelinePlan } from "../../types";
import { MapAction, resolveMapSource } from "./common";
import { BookingStatus, MissingHint, PaymentStatus } from "./cues";
import { missingDetailKeys } from "./data";
import { buildExternalDirectionsUrl } from "./maps/map-data";
import { TravelIcon } from "./travel-components";
import styles from "./item-page.module.css";
import { LinkButton } from "./ui";

/** One time on the card, read in the zone where it happens. */
type Moment = { label: string; value: string; timeZone: string | null; place?: string | null };

/** A row of the card: one moment, or two joined by an arrow (a leg, a stay). */
type MomentRow = { from: Moment; to?: Moment; note?: string | null };

function clock(value: string, timeZone: string | null) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { hour: "2-digit", minute: "2-digit", timeZone: timeZone || undefined }).format(new Date(value));
}

function day(value: string, timeZone: string | null) {
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", month: "short", timeZone: timeZone || undefined }).format(new Date(value));
}

/** "2h 30m" between two instants; null if either is missing or out of order. */
function duration(from: string, to: string) {
  const minutes = Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return `${days} night${days === 1 ? "" : "s"}`;
  return [hours ? `${hours}h` : null, rest ? `${rest}m` : null].filter(Boolean).join(" ");
}

/**
 * The moments to show, by kind of plan. Each is read in the zone of the
 * occurrence it belongs to, which the server derives from that end's place, so
 * a flight's two ends show their own local times.
 */
function buildRows(item: TimelineItem, plan: TimelinePlan | null, placeName: (id: string | null | undefined) => string | null): MomentRow[] {
  const occurrence = (kind: string, sequence: number) =>
    plan?.timeline_items.find((entry) => entry.occurrence_kind === kind && entry.sequence === sequence) ?? null;

  if (plan && ["flight", "train", "bus"].includes(plan.type) && plan.legs.length) {
    return plan.legs.flatMap((leg, index) => {
      const departure = occurrence("departure", index * 2);
      const arrival = occurrence("arrival", index * 2 + 1);
      const fromZone = departure?.timezone ?? leg.timezone ?? null;
      const toZone = arrival?.timezone ?? leg.timezone ?? null;
      const fromPlace = placeName(leg.origin_place) || leg.depart_location_name || leg.origin_name;
      const toPlace = placeName(leg.destination_place) || leg.arrive_location_name || leg.destination_name;
      const rows: MomentRow[] = [];
      if (leg.be_there_at) rows.push({ from: { label: "Be there by", value: leg.be_there_at, timeZone: fromZone, place: fromPlace } });
      if (leg.depart_at || leg.arrive_at) {
        rows.push({
          from: { label: "Departs", value: leg.depart_at ?? "", timeZone: fromZone, place: fromPlace },
          to: { label: "Arrives", value: leg.arrive_at ?? "", timeZone: toZone, place: toPlace },
          note: leg.depart_at && leg.arrive_at ? duration(leg.depart_at, leg.arrive_at) : null,
        });
      }
      return rows;
    });
  }

  if (plan?.type === "hotel") {
    const checkIn = occurrence("check_in", 0);
    const checkOut = occurrence("check_out", 1);
    // A stay's moments only carry a zone when their place has one; the plan's
    // or the trip's zone is where it happens otherwise.
    const zone = checkIn?.timezone ?? checkOut?.timezone ?? plan.timezone ?? item.trip_timezone ?? null;
    const rows: MomentRow[] = [];
    const inAt = plan.start_at ?? plan.check_in_opens_at;
    const outAt = plan.end_at ?? plan.check_out_by_at;
    if (inAt || outAt) {
      rows.push({
        from: { label: "Check in", value: inAt ?? "", timeZone: zone },
        to: { label: "Check out", value: outAt ?? "", timeZone: zone },
        note: inAt && outAt ? duration(inAt, outAt) : null,
      });
    }
    const windows = [
      plan.check_in_opens_at ? `check-in opens ${clock(plan.check_in_opens_at, zone)}` : null,
      plan.check_in_until_at ? `until ${clock(plan.check_in_until_at, zone)}` : null,
      plan.check_out_by_at ? `check out by ${clock(plan.check_out_by_at, zone)}` : null,
    ].filter(Boolean);
    if (windows.length && rows[0]) rows[0].note = [rows[0].note, windows.join(", ")].filter(Boolean).join(" · ");
    return rows;
  }

  const source = plan ?? item;
  const zone = item.timezone ?? plan?.timezone ?? item.trip_timezone ?? null;
  const rows: MomentRow[] = [];
  if (source.be_there_at) rows.push({ from: { label: "Be there by", value: source.be_there_at, timeZone: zone } });
  if (source.start_at && source.end_at) {
    rows.push({
      from: { label: item.type === "transport" ? "Pickup" : "Starts", value: source.start_at, timeZone: zone },
      to: { label: "Ends", value: source.end_at, timeZone: zone },
      note: duration(source.start_at, source.end_at),
    });
  } else if (source.start_at || source.end_at) {
    const value = (source.start_at ?? source.end_at) as string;
    rows.push({ from: { label: item.type === "reminder" ? "Due" : source.start_at ? "Starts" : "Ends", value, timeZone: zone } });
  }
  return rows;
}

function MomentCell({ moment }: { moment: Moment }) {
  if (!moment.value) {
    return (
      <div className={styles.moment}>
        <span className={styles.momentLabel}>{moment.label}</span>
        <strong className={styles.momentOpen}>Time open</strong>
        {moment.place ? <span className={styles.momentPlace}>{moment.place}</span> : null}
      </div>
    );
  }
  const zone = zoneAbbreviation(moment.value, moment.timeZone);
  return (
    <div className={styles.moment}>
      <span className={styles.momentLabel}>{moment.label}</span>
      <strong className={styles.momentTime}>{clock(moment.value, moment.timeZone)}</strong>
      <span className={styles.momentDay}>{day(moment.value, moment.timeZone)}{zone ? ` · ${zone}` : ""}</span>
      {moment.place ? <span className={styles.momentPlace}>{moment.place}</span> : null}
    </div>
  );
}

/** Copies the reference, falling back to selecting it where the clipboard is refused. */
function CopyReference({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      aria-label={copied ? "Reference copied" : `Copy reference ${value}`}
      className={styles.copyButton}
      onClick={async (event) => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          const target = (event.currentTarget.parentElement?.querySelector("strong") ?? null) as HTMLElement | null;
          if (target) window.getSelection()?.selectAllChildren(target);
        }
      }}
      type="button"
    >
      {copied ? <Check aria-hidden="true" size={16} /> : <Copy aria-hidden="true" size={16} />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

/**
 * The item page's first card: everything needed to use this booking, once.
 *
 * Replaces Quick access, the timing card, the travel legs card and the
 * "Open quickly" side card, which between them showed the same times up to
 * three times and a flight's arrival only further down the page.
 */
export function AtAGlance({
  item,
  plan,
  placeName,
  ticketUrl,
  canRemind,
}: {
  item: TimelineItem;
  plan: TimelinePlan | null;
  placeName: (id: string | null | undefined) => string | null;
  ticketUrl: string | null;
  canRemind: boolean;
}) {
  const source = plan ?? item;
  const rows = buildRows(item, plan, placeName);
  const isTravel = ["flight", "train", "bus"].includes(source.type);
  const reference = source.reference_code || (plan?.legs.find((leg) => leg.reference_code)?.reference_code ?? null);
  const place = isTravel
    ? null
    : source.type === "transport"
      ? [placeName(source.origin_place) || source.origin_name, placeName(source.destination_place) || source.destination_name].filter(Boolean).join(" → ")
      : placeName(source.place) || source.location_name;
  const address = !isTravel && source.address && source.address !== place ? source.address : null;
  const mapSource = resolveMapSource(plan, item);
  const hasCoordinates = item.latitude !== null && item.longitude !== null && Number.isFinite(Number(item.latitude)) && Number.isFinite(Number(item.longitude));
  const directionsUrl = source.type !== "transport" && hasCoordinates
    ? buildExternalDirectionsUrl(process.env.NEXT_PUBLIC_GOOGLE_MAPS_EXTERNAL_URL, [Number(item.longitude), Number(item.latitude)])
    : null;
  const missing = missingDetailKeys(item);
  // One accent per card (docs/DESIGN.md "Cues"): an unsettled payment is the
  // thing to act on, so it keeps its colour and the booking state goes quiet.
  const paymentNeedsAction = source.payment_status === "unpaid" || source.payment_status === "partial";

  return (
    <section aria-label="At a glance" className={styles.glance}>
      <header className={styles.glanceHeader}>
        <TravelIcon type={source.type} />
        <div className={styles.chipRow}>
          <BookingStatus quiet={paymentNeedsAction} status={item.status} />
          <PaymentStatus status={source.payment_status} />
          {missing.map((what) => <MissingHint key={what} what={what} />)}
        </div>
      </header>

      {rows.length ? (
        <div className={styles.momentRows}>
          {rows.map((row, index) => (
            <div className={styles.momentRow} key={`${row.from.label}-${index}`}>
              <MomentCell moment={row.from} />
              {row.to ? (
                <>
                  <span aria-hidden="true" className={styles.momentArrow}>→</span>
                  <MomentCell moment={row.to} />
                </>
              ) : null}
              {row.note ? <span className={styles.momentNote}>{row.note}</span> : null}
            </div>
          ))}
        </div>
      ) : (
        <p className={styles.glanceEmpty}>No time set yet.</p>
      )}

      {place || address ? (
        <div className={styles.glancePlace}>
          {place ? <strong>{place}</strong> : null}
          {address ? <span>{address}</span> : null}
        </div>
      ) : null}

      {reference ? (
        <div className={styles.reference}>
          <div>
            <span>Booking reference</span>
            <strong>{reference}</strong>
          </div>
          <CopyReference value={reference} />
        </div>
      ) : null}

      <div className={styles.glanceActions}>
        {ticketUrl ? (
          <LinkButton href={ticketUrl} icon={Ticket} rel="noreferrer" target="_blank">Ticket</LinkButton>
        ) : item.primary_ticket_attachment ? (
          <LinkButton href={`/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/?inline=true`} icon={Download} target="_blank">Ticket</LinkButton>
        ) : null}
        <MapAction source={mapSource} />
        {directionsUrl ? (
          <LinkButton href={directionsUrl} icon={Navigation} rel="noreferrer" target="_blank" variant="secondary">Directions</LinkButton>
        ) : null}
        {canRemind ? <LinkButton href="#reminder" icon={BellRing} variant="tertiary">Remind me</LinkButton> : null}
      </div>
    </section>
  );
}
