"use client";

import { CloudOff, Ticket as TicketIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import { formatRequestError } from "../../lib/request-error";
import { sheetHref } from "../../lib/sheet-url";
import type { GlobeResponse, GlobeTrip, TimelineItem, TripOverviewResponse } from "../../types";
import { Button, CopyIcon, IconLink, Note, Notice, PlanList, PlanRow, Section, SkeletonList, TypeTile } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { RequestSurface } from "./common";
import { offlineTrips, timelineAnchor } from "./data";
import { timelineItemTitle } from "./plan-data";

type Coming = { id: string; planId: string | null; type: TimelineItem["type"]; title: string; at: string | null; zone: string | null; reference: string | null; ticket: string | null };
export type TicketGroup = { tripId: string; title: string; tickets: Coming[] };

/** What was there an hour ago may still be asked for at a door. */
const STILL_ASKED = 60 * 60 * 1000;

function ticketsOf({ trip, items }: TripOverviewResponse, now: number): Coming[] {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    const ticket = item.primary_ticket_url ?? (item.primary_ticket_attachment ? `/api/proxy/attachments/${item.primary_ticket_attachment.id}/download/` : null);
    const at = timelineAnchor(item);
    const over = item.end_at || item.start_at || at;
    if ((!ticket && !item.reference_code) || (over && new Date(over).getTime() + STILL_ASKED < now)) return [];
    // A stay is two moments and one booking. So is each end of a flight.
    const key = `${item.plan ?? item.id} ${item.reference_code ?? ""}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{
      id: item.id,
      planId: item.plan ?? null,
      type: item.type,
      title: item.type === "hotel" ? item.plan_title || item.location_name || timelineItemTitle(item) : timelineItemTitle(item),
      at,
      zone: item.timezone || trip.timezone,
      reference: item.reference_code,
      ticket,
    }];
  });
}

/** Whether a kept booking holds the words typed: its name or its reference. */
export function matches(ticket: Coming, query: string) {
  const wanted = query.trim().toLowerCase();
  const plain = (value: string) => value.toLowerCase().replace(/[\s.-]/g, "");
  return ticket.title.toLowerCase().includes(wanted) || Boolean(ticket.reference && plain(ticket.reference).includes(plain(wanted)));
}

/**
 * The coming tickets and references of the trip that is on and the next one.
 * Those two are kept on the device, so this also works without a connection.
 */
export function useComingTickets() {
  const { authorizedRequest, isAuthenticated } = useAuth();
  const [groups, setGroups] = useState<TicketGroup[]>([]);
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [ready, setReady] = useState(false);
  // "You have no tickets" and "we could not look" are different answers, and
  // the first is the wrong one to give at a gate.
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let cancelled = false;
    setReady(false);
    setError(null);
    void (async () => {
      const globe = await authorizedRequest<GlobeResponse>("/trips/globe/");
      let missed: unknown = null;
      const found = await Promise.all(offlineTrips(globe.trips).map(async (trip) => {
        const overview = await authorizedRequest<TripOverviewResponse>(`/trips/${trip.id}/overview/`).catch((loadError: unknown) => {
          missed = loadError ?? new Error();
          return null;
        });
        return { tripId: trip.id, title: trip.title, tickets: overview ? ticketsOf(overview, Date.now()) : [] };
      }));
      if (cancelled) return;
      setTrips(globe.trips);
      setGroups(found);
      if (missed) setError(formatRequestError(missed, "Unable to load your tickets."));
    })()
      .catch((loadError) => { if (!cancelled) setError(formatRequestError(loadError, "Unable to load your tickets.")); })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [attempt, authorizedRequest, isAuthenticated]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const ticketOf = useCallback(
    (planId: string | null) => (planId ? groups.flatMap((group) => group.tickets).find((ticket) => ticket.planId === planId)?.ticket ?? null : null),
    [groups],
  );
  return { groups, ticketOf, ready, error, retry, trips };
}

function dayOf({ at, zone }: Coming) {
  if (!at) return "";
  return new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", timeZone: zone || undefined }).format(new Date(at));
}

/** What somebody looks for in a hurry, before a letter is typed. */
export function ComingTickets({ groups, ready, error, onRetry }: {
  groups: TicketGroup[];
  ready: boolean;
  /** Why some or all of them are not here. */
  error?: string | null;
  onRetry?: () => void;
}) {
  const shown = groups.filter((group) => group.tickets.length);
  if (!shown.length && ready && error) return <RequestSurface error={error} noun="your tickets" onRetry={onRetry} state="error" />;
  if (!shown.length) return ready ? <Note>Tickets and references of coming plans show here, ready to open or copy.</Note> : <SkeletonList groups={1} rows={3} />;
  return (
    <>
      {error ? (
        <Notice action={<Button compact onClick={onRetry} variant="quiet">Try again</Button>} icon={CloudOff} role="status">Some tickets did not load.</Notice>
      ) : null}
      {shown.map((group, index) => (
        <Section key={group.tripId} note={index ? undefined : group.title} title={index ? group.title : "Tickets and references"}>
          <PlanList apart>
            {group.tickets.map((ticket) => (
              <PlanRow
                href={sheetHref(`/trips/${group.tripId}`, { item: ticket.id })}
                key={ticket.id}
                meta={ticket.reference ?? "Ticket"}
                tile={<TypeTile type={ticket.type} />}
                time={dayOf(ticket)}
                title={ticket.title}
                trailing={ticket.ticket
                  ? <IconLink href={ticket.ticket} icon={TicketIcon} label={`Ticket, ${ticket.title}`} newTab />
                  : ticket.reference ? <CopyIcon label={`Copy ${ticket.reference}`} value={ticket.reference} /> : null}
              />
            ))}
          </PlanList>
        </Section>
      ))}
    </>
  );
}
