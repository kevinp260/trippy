"use client";

import { Camera, Check, Luggage, Paperclip, Sparkles } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ClipboardEvent } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import { announcePlanChange } from "../../lib/plan-changed";
import { buildQuickAddPreset, QUICK_ADD_TEMPLATES, type QuickAddGap, type QuickAddTemplate } from "../../lib/quick-add-templates";
import { readPlan, type ReadPlan } from "../../lib/read-plan";
import { backFromSheet, closeSheet, openSheet, replaceSheet, sheetHref } from "../../lib/sheet-url";
import type { GlobeResponse, GlobeTrip, TimelinePlan, TripOverviewResponse, TripPlace } from "../../types";
import { attachTicket } from "../forms/attach-ticket";
import { NewTripForm } from "../forms/new-trip-form";
import type { EndpointPlaceDraft } from "../forms/place-draft";
import { PlanForm } from "../forms/plan-form";
import { planPayload, startDraft, type TicketDraft } from "../forms/plan-values";
import {
  Button, Control, DateTimeInput, Field, FileButton, FormMessage, KindGrid, Line, Lines, Note, SelectInput, Sheet, TypeTile, useToast,
} from "../kit";
import { useAuth } from "../layout/auth-provider";
import styles from "./add-sheet.module.css";
import { formatRequestError } from "./common";
import { chooseCurrentTrip, formatDayHeading, timelineAnchor, tripStatus } from "./data";
import { calendarDay } from "./plan-data";

const PLAN_FORM = "add-plan";
const TRIP_FORM = "add-trip";
const NO_TICKET: TicketDraft = { file: null, url: "" };

const kindType = (kind: QuickAddTemplate) => (kind === "scratch" ? "custom" as const : kind);
const kindLabel = (kind: string) => QUICK_ADD_TEMPLATES.find((entry) => entry.value === kind)?.label ?? "Plan";

/** One of each sort, on days this trip has. */
function examples(day: (offset: number) => string) {
  return [`Dinner at 21:00 ${day(1)}`, `Flight to Rome ${day(3)} 9:40 AZ77KQ`, `Taxi to the airport ${day(3)} 14:30`];
}

/** What was understood of the typed line, to be confirmed before it is saved. */
function Understood({ read, busy, onWhen, onAdd, onDetails, fallbackDay }: {
  read: ReadPlan;
  busy: boolean;
  fallbackDay: string | null;
  onWhen: (value: string) => void;
  onAdd: () => void;
  onDetails: () => void;
}) {
  const when = read.date && read.time ? `${read.date}T${read.time}` : "";
  const day = read.date ? formatDayHeading(read.date) : null;
  // Short, so the button stays on one line.
  const shortDay = read.date ? new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${read.date}T00:00:00Z`)) : null;
  const route = read.from || read.to ? [read.from || "?", read.to || "?"].join(" to ") : null;
  const hours = read.type === "hotel" && read.endDate
    ? `${day}, until ${formatDayHeading(read.endDate)}`
    : [day, read.time ? `${read.time}${read.endTime ? ` to ${read.endTime}` : ""}` : null].filter(Boolean).join(", ");
  const rest = [read.provider, read.reference, read.cost ? `${read.cost} ${read.currency}`.trim() : null].filter(Boolean).join(" · ");
  return (
    <div className={styles.understood}>
      <div className={styles.made}>
        <TypeTile size="large" type={read.type} />
        <div>
          <strong>{route && read.type !== "transport" ? `${kindLabel(read.type)}, ${route}` : read.title}</strong>
          <span>{hours || "No day yet"}</span>
          {rest ? <span>{rest}</span> : null}
        </div>
      </div>
      {read.usualHours ? <Note>Check-in at 15:00{read.endDate ? " and check-out at 11:00" : ""} is a guess. Change it if yours differs.</Note> : null}
      {when ? null : (
        <Field group helpText="Without a time it waits under No day yet." label="When">
          <DateTimeInput defaultDate={read.date ?? fallbackDay} onChange={onWhen} value="" />
        </Field>
      )}
      <div className={styles.answers}>
        <Button disabled={busy} icon={Check} onClick={onAdd}>{busy ? "Adding" : shortDay && when ? `Add to ${shortDay}` : "Add to the trip"}</Button>
        <Button disabled={busy} onClick={onDetails} variant="secondary">Details</Button>
      </div>
    </div>
  );
}

/**
 * Adding, from anywhere. A line that takes whatever is typed or pasted, the
 * kinds for those who would rather fill in a form, a ticket, photos, a trip.
 */
export function AddSheet({ tripId, kind, date, after, before }: {
  /** The trip on the page behind, if there is one. */
  tripId?: string;
  kind?: string | null;
  date?: string | null;
  after?: string | null;
  before?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const { authorizedRequest } = useAuth();
  const [trips, setTrips] = useState<GlobeTrip[] | null>(null);
  const [chosenTrip, setChosenTrip] = useState<string | null>(null);
  const [overview, setOverview] = useState<TripOverviewResponse | null>(null);
  const [places, setPlaces] = useState<TripPlace[]>([]);
  const [text, setText] = useState("");
  const [when, setWhen] = useState("");
  // The line, once somebody asks for its details: the form starts from it.
  const [asked, setAsked] = useState<ReadPlan | null>(null);
  const [ticket, setTicket] = useState<TicketDraft>(NO_TICKET);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void authorizedRequest<GlobeResponse>("/trips/globe/")
      .then((response) => { if (!cancelled) setTrips(response.trips.filter((entry) => entry.access_role !== "reader")); })
      .catch(() => { if (!cancelled) setTrips([]); });
    return () => { cancelled = true; };
  }, [authorizedRequest]);

  const trip = useMemo(() => (trips
    ? trips.find((entry) => entry.id === (chosenTrip ?? tripId)) ?? chooseCurrentTrip(trips.filter((entry) => tripStatus(entry) !== "Completed"))
    : null), [chosenTrip, tripId, trips]);
  const id = trip?.id ?? null;

  useEffect(() => {
    if (!id) return undefined;
    let cancelled = false;
    setOverview(null);
    Promise.all([authorizedRequest<TripOverviewResponse>(`/trips/${id}/overview/`), authorizedRequest<TripPlace[]>(`/trips/${id}/places/`)])
      .then(([nextOverview, nextPlaces]) => {
        if (cancelled) return;
        setPlaces(nextPlaces);
        setOverview(nextOverview);
      })
      .catch((loadError) => { if (!cancelled) setError(formatRequestError(loadError, "Unable to load this trip.")); });
    return () => { cancelled = true; };
  }, [authorizedRequest, id]);

  const about = overview?.trip ?? null;
  const zone = about?.timezone ?? null;
  const today = calendarDay(new Date().toISOString(), zone);
  const isCurrent = trip ? tripStatus(trip) === "Current" : false;
  // A gap belongs to the trip it was opened on.
  const gap = useMemo<QuickAddGap | null>(() => (after && id === tripId ? { afterId: after, beforeId: before ?? null } : null), [after, before, id, tripId]);
  const gapStart = overview?.items.find((item) => item.id === gap?.afterId);
  const gapEnd = overview?.items.find((item) => item.id === gap?.beforeId);
  const gapDay = gapStart ? calendarDay(gapStart.end_at || timelineAnchor(gapStart) || new Date().toISOString(), gapStart.timezone || zone) : null;
  /** The day somebody pressed, or is living. */
  const day = (date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null) ?? gapDay ?? (isCurrent ? today : null);
  /** The day to offer when nobody said one. */
  const likelyDay = day ?? about?.start_date ?? null;

  const read = useMemo(() => {
    const plan = readPlan(text, { today, start: about?.start_date, end: about?.end_date, day });
    return plan && when ? { ...plan, date: when.slice(0, 10), time: when.slice(11) } : plan;
  }, [about?.end_date, about?.start_date, day, text, today, when]);

  const exampleDay = useCallback((offset: number) => {
    const from = about?.start_date && about.start_date > today ? about.start_date : today;
    return new Intl.DateTimeFormat("en", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.parse(`${from}T00:00:00Z`) + offset * 86400000));
  }, [about?.start_date, today]);

  const template = QUICK_ADD_TEMPLATES.find((entry) => entry.value === kind)?.value ?? null;
  const start = useMemo(() => {
    if (!template || !overview) return null;
    const preset = buildQuickAddPreset(template, overview, gap);
    const fromLine = asked && asked.type === kindType(template) ? asked : null;
    return startDraft({
      type: kindType(template),
      values: fromLine ? undefined : preset.initialValues,
      places: fromLine ? undefined : preset.initialPlaces,
      placements: preset.initialPlacements,
      read: fromLine,
      currency: overview.trip.currency,
      tripPlaces: places,
    });
  }, [asked, gap, overview, places, template]);

  async function create(payload: Record<string, unknown>, extras: { ticket: TicketDraft }) {
    if (!id) return;
    const plan = await authorizedRequest<TimelinePlan>(`/trips/${id}/plans/`, { method: "POST", body: JSON.stringify(payload) });
    // The plan exists from here on. A ticket that does not attach is said on
    // the plan itself, never by keeping the form up to be saved twice.
    const attached = await attachTicket(authorizedRequest, plan.id, extras.ticket);
    const item = plan.timeline_items[0];
    const anchor = item ? timelineAnchor(item) : null;
    const on = anchor ? calendarDay(anchor, item?.timezone) : null;
    toast(on ? `Added to ${formatDayHeading(on)}` : "Added");
    const inView = id === tripId && (pathname === "/today" || pathname === `/trips/${id}`);
    if (!inView) {
      router.push(item ? sheetHref(`/trips/${id}`, { item: item.id, notice: attached ? undefined : "ticket-failed" }) : `/trips/${id}`);
      return;
    }
    announcePlanChange({ tripId: id, day: on });
    if (item && !attached) replaceSheet({ item: item.id, notice: "ticket-failed" });
    else closeSheet();
  }

  async function addLine() {
    if (!read || !overview) return;
    setBusy(true);
    setError(null);
    const zoneOf = (end: EndpointPlaceDraft) => (end.placeId ? places.find((entry) => entry.place.id === end.placeId)?.place.timezone || null : null);
    try {
      const draft = startDraft({ read, currency: overview.trip.currency, tripPlaces: places });
      await create(planPayload(draft, { tripTimezone: zone, zoneOf, hasTicket: Boolean(ticket.file) }), { ticket });
    } catch (addError) {
      setError(formatRequestError(addError, "Unable to add this."));
    } finally {
      setBusy(false);
    }
  }

  const step = (next: string) => openSheet({ open: "add", kind: next, date: date ?? undefined, after: after ?? undefined, before: before ?? undefined });
  const title = kind === "trip" ? "Where to?" : template ? kindLabel(template) : "Add";
  // A link can open a step by itself, and then there is nothing behind it.
  const back = kind ? () => { setError(null); setDirty(false); backFromSheet(); } : undefined;

  if (kind === "trip") {
    return (
      <Sheet footer={<Button disabled={busy} form={TRIP_FORM} type="submit" wide>{busy ? "Creating" : "Create trip"}</Button>} onBack={back} onClose={closeSheet} title={title}>
        <NewTripForm
          id={TRIP_FORM}
          onBusyChange={setBusy}
          onCreated={(created) => { toast(`${created.title} is ready`); router.push(`/trips/${created.id}`); }}
        />
      </Sheet>
    );
  }

  if (template) {
    const name = (item: typeof gapStart) => (item ? item.display_title || item.title : null);
    return (
      <Sheet
        footer={<Button disabled={busy || !start} form={PLAN_FORM} type="submit" wide>{busy ? "Adding" : "Add to the trip"}</Button>}
        leading={<TypeTile type={kindType(template)} />}
        locked={dirty}
        onBack={back}
        onClose={closeSheet}
        title={title}
      >
        {error ? <FormMessage>{error}</FormMessage> : null}
        {gapStart ? <Note>After {name(gapStart)}{gapEnd ? `, before ${name(gapEnd)}` : ""}</Note> : trip ? <Note>{trip.title}</Note> : null}
        {start && id ? (
          <PlanForm
            defaultDate={asked?.date ?? likelyDay}
            id={PLAN_FORM}
            key={`${id} ${template}`}
            onBusyChange={setBusy}
            onDirtyChange={setDirty}
            onSubmit={create}
            start={start}
            ticket={ticket}
            tripId={id}
            tripPlaces={places}
            tripTimezone={zone}
          />
        ) : null}
      </Sheet>
    );
  }

  return (
    <Sheet locked={Boolean(text.trim())} onClose={closeSheet} title={title}>
      {trip ? (
        <>
          <Control className={styles.line} icon={<Sparkles aria-hidden="true" size={20} />}>
            <input
              aria-label="Type or paste what to add"
              autoComplete="off"
              enterKeyHint="done"
              onChange={(event) => { setText(event.target.value); setWhen(""); setError(null); }}
              onKeyDown={(event) => { if (event.key === "Enter" && read?.time && !busy) void addLine(); }}
              onPaste={(event: ClipboardEvent<HTMLInputElement>) => {
                // A field drops line ends, which would run a mail's words together.
                const pasted = event.clipboardData.getData("text");
                if (!pasted.includes("\n")) return;
                event.preventDefault();
                setText(`${text} ${pasted}`.replace(/\s*\n\s*/g, ", ").trim());
                setWhen("");
              }}
              placeholder="Type it or paste it"
              value={text}
            />
          </Control>
          {error ? <FormMessage>{error}</FormMessage> : null}
          {read && overview ? (
            <Understood
              busy={busy}
              fallbackDay={likelyDay}
              onAdd={() => void addLine()}
              onDetails={() => { setAsked(read); step(read.type === "custom" ? "scratch" : read.type); }}
              onWhen={setWhen}
              read={read}
            />
          ) : (
            <div className={styles.examples}>
              <Note>For example</Note>
              {examples(exampleDay).map((example) => <button key={example} onClick={() => setText(example)} type="button">{example}</button>)}
            </div>
          )}
          <Note>{ticket.file ? `${ticket.file.name} is attached. What is it for?` : "Or start from a kind"}</Note>
          <KindGrid
            label="What are you adding?"
            onChoose={(next) => { setAsked(null); step(next); }}
            options={QUICK_ADD_TEMPLATES.map(({ value, label }) => ({ value, label, tile: <TypeTile type={kindType(value)} /> }))}
          />
          <FileButton
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            icon={Paperclip}
            onChange={(event) => { const file = event.target.files?.[0]; if (file) setTicket({ file, url: "" }); }}
            wide
          >
            {ticket.file ? "Choose another ticket" : "Start from a ticket"}
          </FileButton>
        </>
      ) : null}
      {trips ? (
        <Lines>
          {trip ? <Line icon={Camera} meta="They file themselves by day" title="Photos" to={`/trips/${trip.id}/memories`} /> : null}
          <Line deeper icon={Luggage} meta="Where and when is enough" onOpen={() => step("trip")} title="New trip" />
        </Lines>
      ) : null}
      {trip && trips && trips.length > 1 ? (
        <Field label="Adding to">
          <SelectInput ariaLabel="Adding to" onValueChange={setChosenTrip} options={trips.map((entry) => ({ value: entry.id, label: entry.title }))} value={trip.id} />
        </Field>
      ) : null}
    </Sheet>
  );
}
