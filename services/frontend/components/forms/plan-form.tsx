"use client";

import { ArrowDown, ArrowUp, Check, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";

import { formatRequestError } from "../../lib/request-error";
import type { TimelineItem, TimelineItemType, TimelinePlacementMode, TimelinePlan, TimelineResponse, TimelineStatus, TripPlace } from "../../types";
import { useAuth } from "../layout/auth-provider";
import {
  timelinePaymentStatusIcons,
  timelinePaymentStatusLabels,
  timelineStatusIcons,
  timelineStatusLabels,
  timelineTypeLabels,
} from "../timeline/timeline-meta";
import {
  Button, DateTimeInput, Disclosure, Field, FieldGrid, FileButton, FormMessage, FormPart, FormStack, IconButton, Line, Lines, Menu, Note, QuickFill, SearchInput,
  SelectInput, TextareaInput, TextInput, TypeTile, ValueSuggestions,
} from "../kit";
import type { EndpointPlaceDraft } from "./place-draft";
import { PlaceField } from "./place-field";
import {
  blankLeg, buildCandidateMeta, placementTargets, planPayload, resequenceLegs, TRAVEL_TYPES, type LegTextField, type LegValues, type PlacementTarget,
  type PlacementValues, type PlanDraft, type PlanFormValues, type TicketDraft,
} from "./plan-values";
import { TimezoneField } from "./timezone-field";
import styles from "./forms.module.css";

const ITEM_TYPES: TimelineItemType[] = ["flight", "train", "bus", "hotel", "restaurant", "event", "activity", "transport", "reminder", "custom"];

const STATUS_OPTIONS = (["planned", "booked", "completed", "cancelled"] as const).map((status) => {
  const Icon = timelineStatusIcons[status];
  return { value: status, label: timelineStatusLabels[status], icon: <Icon size={16} strokeWidth={1.85} /> };
});

const PAYMENT_OPTIONS = (["unknown", "unpaid", "partial", "paid"] as const).map((status) => {
  const Icon = timelinePaymentStatusIcons[status];
  return { value: status, label: timelinePaymentStatusLabels[status], icon: <Icon size={16} strokeWidth={1.85} /> };
});

const PLACEMENT_OPTIONS: Array<{ value: TimelinePlacementMode; label: string }> = [
  { value: "auto", label: "Anywhere" },
  { value: "pin_after", label: "Right after something" },
  { value: "pin_before", label: "Right before something" },
];

/** What the words on the form are for each kind. */
const WORDS: Record<TimelineItemType, { where?: string; from?: string; to?: string; start: string; end: string; company: string; title?: string; another?: string }> = {
  flight: { from: "From", to: "To", start: "Departs", end: "Arrives", company: "Airline or flight number", another: "Add a connecting flight" },
  train: { from: "From", to: "To", start: "Departs", end: "Arrives", company: "Train or company", another: "Add a connecting train" },
  bus: { from: "From", to: "To", start: "Departs", end: "Arrives", company: "Company", another: "Add a connecting bus" },
  transport: { from: "From", to: "To", start: "Pick-up", end: "Arrives", company: "Company" },
  hotel: { where: "Where", start: "Check in", end: "Check out", company: "Booked with" },
  restaurant: { where: "Where", start: "When", end: "Until", company: "Booked with" },
  event: { where: "Where", start: "Starts", end: "Ends", company: "Booked with", title: "e.g. Flamenco at Las Tablas" },
  activity: { where: "Where", start: "When", end: "Until", company: "Booked with" },
  reminder: { where: "Where", start: "When", end: "Until", company: "Company", title: "e.g. Check in online" },
  custom: { where: "Where", start: "When", end: "Until", company: "Company", title: "e.g. Pick up the rental car" },
};

/** The `YYYY-MM-DD` part of a `YYYY-MM-DDTHH:mm` value, or null. */
const datePart = (value: string | null | undefined) => (value && value.length >= 10 ? value.slice(0, 10) : null);

/** Wall clock arithmetic: no zone is crossed, so none is involved. */
const asTime = (value: string) => Date.parse(`${value}:00Z`);
const shift = (value: string, minutes: number) => (value ? new Date(asTime(value) + minutes * 60000).toISOString().slice(0, 16) : "");
const nextDay = (day: string | null) => (day ? shift(`${day}T00:00`, 1440).slice(0, 10) : null);

/**
 * When to be there, as one tap: an hour and a half before. Another time opens
 * the two boxes.
 */
function BeThereField({ value, before, options, defaultDate, onChange }: {
  value: string;
  /** The moment it counts back from. */
  before: string;
  options: number[];
  defaultDate?: string | null;
  onChange: (value: string) => void;
}) {
  const [other, setOther] = useState(false);
  const minutes = value && before ? Math.round((asTime(before) - asTime(value)) / 60000) : null;
  const known = minutes !== null && options.includes(minutes);
  const custom = other || Boolean(value && !known);
  const words = (option: number) => (option < 60 ? `${option} min` : option % 60 ? `${Math.floor(option / 60)}h ${option % 60}m` : `${option / 60}h`);
  return (
    <Field fullWidth group helpText={known && !other ? `Be there at ${value.slice(11)}` : before ? undefined : "Set the time above first. Then this counts back from it."} label="Be there before">
      <QuickFill
        options={[
          ...options.map((option) => ({
            key: String(option),
            label: words(option),
            disabled: !before,
            chosen: !other && option === minutes,
            onPress: () => { setOther(false); onChange(!other && option === minutes ? "" : shift(before, -option)); },
          })),
          { key: "other", label: "Other", chosen: custom, onPress: () => { if (custom) onChange(""); setOther(!custom); } },
        ]}
      />
      {custom ? <DateTimeInput defaultDate={datePart(before) ?? defaultDate} onChange={onChange} value={value} /> : null}
    </Field>
  );
}

/** Where a moment without a time goes on the plan: next to something that has one. */
function PlacementField({ label, placement, candidates, onChange }: {
  label: string;
  placement: PlacementValues;
  candidates: TimelineItem[];
  onChange: (next: PlacementValues) => void;
}) {
  const query = placement.search.trim().toLowerCase();
  const chosen = candidates.find((item) => item.id === placement.anchor_item) ?? null;
  const shown = useMemo(() => (query
    ? candidates.filter((item) => [item.display_title, item.title, item.location_name, item.plan_title].filter(Boolean).join(" ").toLowerCase().includes(query))
    : candidates
  ).slice(0, 6), [candidates, query]);

  return (
    <div className={styles.stacked}>
      <Field fullWidth helpText="Used until it has a time." label={label}>
        <SelectInput
          ariaLabel={label}
          onValueChange={(mode) => onChange(mode === "auto" ? { mode, anchor_item: "", search: "" } : { ...placement, mode: mode as TimelinePlacementMode })}
          options={PLACEMENT_OPTIONS}
          value={placement.mode}
        />
      </Field>
      {placement.mode === "auto" ? null : chosen ? (
        <Lines>
          <Line
            leading={<TypeTile type={chosen.type} />}
            meta={buildCandidateMeta(chosen)}
            title={chosen.display_title || chosen.title}
            trailing={<IconButton icon={X} label="Choose another" onClick={() => onChange({ ...placement, anchor_item: "", search: "" })} />}
          />
        </Lines>
      ) : (
        <>
          <SearchInput aria-label="Search the plan" onChange={(event) => onChange({ ...placement, search: event.target.value })} placeholder="Search the plan" value={placement.search} />
          <Lines>
            {shown.map((item) => (
              <Line
                key={item.id}
                leading={<TypeTile type={item.type} />}
                meta={buildCandidateMeta(item)}
                onOpen={() => onChange({ ...placement, anchor_item: item.id, search: item.display_title || item.title })}
                title={item.display_title || item.title}
              />
            ))}
          </Lines>
          {shown.length ? null : <Note>Nothing on the plan matches.</Note>}
        </>
      )}
    </div>
  );
}

/** A stay is two moments, and each is planned, booked or done by itself. */
function MomentStatus({ label, item, saving, onChange }: {
  label: string;
  item: TimelineItem | null;
  saving: boolean;
  onChange: (id: string, status: TimelineStatus) => void;
}) {
  if (!item) return null;
  return (
    <Field label={label}>
      <SelectInput ariaLabel={label} disabled={saving} onValueChange={(status) => onChange(item.id, status as TimelineStatus)} options={STATUS_OPTIONS} value={item.status} />
    </Field>
  );
}

/** Values used on legs before this one. Earlier only: see `ValueSuggestions`. */
const earlier = (legs: LegValues[], index: number, field: "provider_name" | "reference_code") => legs.slice(0, index).map((leg) => leg[field]);

/**
 * A plan's fields: where, when, reference and ticket. Everything else is one
 * More, open by itself only when a saved plan has something in it.
 *
 * The button that saves is not here. It sits in the foot of the sheet, in view
 * whatever has been scrolled, and belongs to this form through `id`.
 */
export function PlanForm({ id, plan, start, tripId, tripPlaces, tripTimezone, defaultDate, ticket: startTicket, children, onOccurrenceStatusChange, onBusyChange, onDirtyChange, onSubmit }: {
  id: string;
  plan?: TimelinePlan | null;
  /** What it opens with. Read once: a refetch must not wipe what is typed. */
  start: PlanDraft;
  tripId: string;
  tripPlaces: TripPlace[];
  tripTimezone?: string | null;
  /** The day a new plan most likely falls on. Fills the date half of a time only. */
  defaultDate?: string | null;
  ticket?: TicketDraft;
  /** After the fields: deleting, on a saved plan. */
  children?: ReactNode;
  onOccurrenceStatusChange?: (itemId: string, status: TimelineStatus) => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
  onDirtyChange?: (dirty: boolean) => void;
  /** `ticket` is attached by the caller once the plan is saved. */
  onSubmit: (payload: Record<string, unknown>, extras: { ticket: TicketDraft }) => Promise<void>;
}) {
  const { authorizedRequest } = useAuth();
  const [draft, setDraft] = useState(start);
  const [ticket, setTicket] = useState<TicketDraft>(startTicket ?? { file: null, url: "" });
  // Places added from here are not in the list the page fetched before.
  const [addedPlaces, setAddedPlaces] = useState<TripPlace[]>([]);
  const [candidates, setCandidates] = useState<TimelineItem[]>([]);
  const [statusSaving, setStatusSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const { values, legs, place, origin, destination, placements } = draft;

  const places = useMemo(
    () => [...tripPlaces, ...addedPlaces.filter((added) => !tripPlaces.some((entry) => entry.place.id === added.place.id))],
    [addedPlaces, tripPlaces],
  );
  const addPlace = useCallback((added: TripPlace) => setAddedPlaces((current) => [...current, added]), []);
  const zoneOf = useCallback(
    (end: EndpointPlaceDraft) => (end.placeId ? places.find((entry) => entry.place.id === end.placeId)?.place.timezone || null : null),
    [places],
  );

  const words = WORDS[values.type];
  const travels = TRAVEL_TYPES.includes(values.type);
  const isStay = values.type === "hotel";
  const isRide = values.type === "transport";
  const isReminder = values.type === "reminder";
  // Settled when the form opens, so a field does not jump while it is filled in.
  const [hadTitle] = useState(Boolean(start.values.title_override));
  const [hadEnd] = useState(Boolean(start.values.end_at));
  const titleShown = Boolean(words.title) || hadTitle;
  const endShown = isStay || isRide || hadEnd;

  const targets = useMemo(() => placementTargets(values, legs, plan), [legs, plan, values]);
  const loose = targets.filter((target) => !target.exactAt);
  const isLoose = loose.length > 0;

  useEffect(() => {
    if (!isLoose) return undefined;
    let cancelled = false;
    void authorizedRequest<TimelineResponse>(`/trips/${tripId}/timeline/`)
      .then((response) => { if (!cancelled) setCandidates(response.items); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [authorizedRequest, isLoose, tripId]);

  // The button is at the foot of the sheet, so what went wrong comes to it.
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ block: "center" }); }, [error]);

  function change(next: (current: PlanDraft) => PlanDraft) {
    onDirtyChange?.(true);
    setDraft(next);
  }
  const set = (patch: Partial<PlanFormValues>) => change((current) => ({ ...current, values: { ...current.values, ...patch } }));
  const setLegs = (next: (current: LegValues[]) => LegValues[]) => change((current) => ({ ...current, legs: resequenceLegs(next(current.legs)) }));
  const setLeg = (index: number, patch: Partial<Record<LegTextField, string>> & Partial<LegValues>) => setLegs((current) => (
    current.map((leg, position) => (position === index ? { ...leg, ...patch } : leg))
  ));
  // The names shown on the plan come from the place when it is saved, so a leg
  // never keeps a city its place disagrees with.
  const setLegPlace = (index: number, side: "origin" | "destination", value: EndpointPlaceDraft) => setLeg(index, {
    [`${side}_place`]: value,
    [side === "origin" ? "depart_location_name" : "arrive_location_name"]: value.name,
    ...(value.mapsUrl ? { maps_url: value.mapsUrl } : {}),
  });
  const setPlacement = (target: PlacementTarget, next: PlacementValues) => change((current) => ({ ...current, placements: { ...current.placements, [target.key]: next } }));

  function setPlace(value: EndpointPlaceDraft) {
    change((current) => ({ ...current, place: value, values: { ...current.values, location_name: value.name, address: value.address, maps_url: value.mapsUrl } }));
  }
  const setEnd = (side: "origin" | "destination", value: EndpointPlaceDraft) => change((current) => ({
    ...current,
    [side]: value,
    values: { ...current.values, [`${side}_name`]: value.localityName || value.name, maps_url: value.mapsUrl || current.values.maps_url },
  }));

  const startDay = datePart(values.start_at) ?? defaultDate ?? null;
  const legDay = (index: number): string | null => {
    if (index === 0) return datePart(legs[0]?.depart_at) ?? defaultDate ?? null;
    return datePart(legs[index]?.depart_at) ?? datePart(legs[index - 1]?.arrive_at) ?? legDay(index - 1);
  };

  const moment = (kind: "check_in" | "check_out") => plan?.timeline_items.find((item) => item.occurrence_kind === kind) ?? null;
  const placed = loose.some((target) => (placements[target.key]?.mode ?? "auto") !== "auto");
  const moreOpen = Boolean(plan && (
    values.cost_amount || values.description || values.payment_status !== "unknown" || (values.provider_name && !travels) || (!travels && values.be_there_at)
    || (!isStay && values.status !== "planned") || values.check_in_opens_at || values.check_in_until_at || values.check_out_by_at || placed
  ));
  const [openedMore] = useState(moreOpen);

  async function changeStatus(itemId: string, status: TimelineStatus) {
    setStatusSaving(true);
    try {
      await onOccurrenceStatusChange?.(itemId, status);
    } finally {
      setStatusSaving(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onBusyChange?.(true);
    setError(null);
    try {
      await onSubmit(planPayload(draft, { plan, tripTimezone, zoneOf, hasTicket: Boolean(ticket.file || ticket.url.trim()) }), { ticket });
      onDirtyChange?.(false);
    } catch (submitError) {
      setError(formatRequestError(submitError, "Unable to save this."));
    } finally {
      onBusyChange?.(false);
    }
  }

  const placeProps = { tripId, tripPlaces: places, onPlaceCreated: addPlace };
  const reference = (value: string, onChange: (value: string) => void) => (
    <Field label="Booking reference">
      <TextInput autoCapitalize="characters" autoComplete="off" onChange={(event) => onChange(event.target.value)} value={value} />
    </Field>
  );
  const company = (value: string, onChange: (value: string) => void) => (
    <Field label={words.company}>
      <TextInput autoComplete="off" onChange={(event) => onChange(event.target.value)} value={value} />
    </Field>
  );

  return (
    <FormStack id={id} onSubmit={submit}>
      {titleShown ? (
        <Field fullWidth label={isReminder ? "What to remember" : "Name"}>
          <TextInput onChange={(event) => set({ title_override: event.target.value })} placeholder={words.title} required={Boolean(words.title)} value={values.title_override} />
        </Field>
      ) : null}

      {travels ? legs.map((leg, index) => {
        const fields = (
          <>
            <PlaceField {...placeProps} label="From" onChange={(value) => setLegPlace(index, "origin", value)} value={leg.origin_place} />
            <PlaceField {...placeProps} label="To" onChange={(value) => setLegPlace(index, "destination", value)} value={leg.destination_place} />
            <Field group label={words.start}>
              <DateTimeInput defaultDate={legDay(index)} onChange={(value) => setLeg(index, { depart_at: value })} value={leg.depart_at} />
            </Field>
            <Field group helpText="On the clock there" label={words.end}>
              <DateTimeInput defaultDate={legDay(index)} onChange={(value) => setLeg(index, { arrive_at: value })} value={leg.arrive_at} />
            </Field>
            <BeThereField
              before={leg.depart_at}
              defaultDate={legDay(index)}
              onChange={(value) => setLeg(index, { be_there_at: value })}
              options={values.type === "flight" ? [60, 90, 120, 180] : [15, 30, 45, 60]}
              value={leg.be_there_at}
            />
            <div className={styles.stacked}>
              {reference(leg.reference_code, (value) => setLeg(index, { reference_code: value }))}
              <ValueSuggestions
                onSelect={(value) => setLeg(index, { reference_code: value })}
                suggestions={[values.reference_code, ...earlier(legs, index, "reference_code")]}
                value={leg.reference_code}
              />
            </div>
            <div className={styles.stacked}>
              {company(leg.provider_name, (value) => setLeg(index, { provider_name: value }))}
              <ValueSuggestions
                onSelect={(value) => setLeg(index, { provider_name: value })}
                suggestions={[values.provider_name, ...earlier(legs, index, "provider_name")]}
                value={leg.provider_name}
              />
            </div>
          </>
        );
        if (legs.length === 1) return <FieldGrid key={leg.client_id}>{fields}</FieldGrid>;
        const name = `${timelineTypeLabels[values.type]} ${index + 1}`;
        const move = (by: number) => setLegs((current) => {
          const next = [...current];
          next.splice(index + by, 0, ...next.splice(index, 1));
          return next;
        });
        return (
          <FormPart
            actions={(
              <Menu
                actions={[
                  { id: "up", label: "Move up", icon: ArrowUp, disabled: index === 0, onClick: () => move(-1) },
                  { id: "down", label: "Move down", icon: ArrowDown, disabled: index === legs.length - 1, onClick: () => move(1) },
                  { id: "delete", label: `Remove ${name.toLowerCase()}`, icon: Trash2, danger: true, onClick: () => setLegs((current) => current.filter((_, position) => position !== index)) },
                ]}
                label={`${name}: move or remove`}
                tone="ghost"
              />
            )}
            key={leg.client_id}
            title={name}
          >
            {fields}
          </FormPart>
        );
      }) : (
        <FieldGrid>
          {isRide ? (
            <>
              <PlaceField {...placeProps} label="From" onChange={(value) => setEnd("origin", value)} value={origin} />
              <PlaceField {...placeProps} label="To" onChange={(value) => setEnd("destination", value)} value={destination} />
            </>
          ) : isReminder ? null : <PlaceField {...placeProps} label={words.where ?? "Where"} onChange={setPlace} value={place} />}
          <Field group label={words.start}>
            <DateTimeInput defaultDate={startDay} onChange={(value) => set({ start_at: value })} value={values.start_at} />
          </Field>
          {endShown ? (
            <Field group label={words.end}>
              <DateTimeInput defaultDate={datePart(values.end_at) ?? (isStay ? nextDay(startDay) : startDay)} onChange={(value) => set({ end_at: value })} value={values.end_at} />
            </Field>
          ) : null}
          {isReminder ? null : reference(values.reference_code, (value) => set({ reference_code: value }))}
        </FieldGrid>
      )}
      {travels ? (
        <div>
          <Button icon={Plus} onClick={() => setLegs((current) => [...current, blankLeg(current.length)])} variant="quiet">{words.another}</Button>
        </div>
      ) : null}

      {isReminder ? null : (
        <Field group helpText={ticket.file ? "Attached when you save." : undefined} label="Ticket">
          <FileButton
            accept=".pdf,.png,.jpg,.jpeg,.webp"
            icon={ticket.file ? Check : Paperclip}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              onDirtyChange?.(true);
              setTicket((current) => ({ ...current, file }));
            }}
          >
            {ticket.file ? ticket.file.name : "File or photo"}
          </FileButton>
        </Field>
      )}

      <Disclosure open={openedMore || undefined} summary={isReminder ? "Notes, status, time zone" : "Cost, notes, status"} title="More">
        <FieldGrid>
          {endShown || travels || isReminder ? null : (
            <Field group label={words.end}>
              <DateTimeInput defaultDate={startDay} onChange={(value) => set({ end_at: value })} value={values.end_at} />
            </Field>
          )}
          {travels || isReminder || isStay ? null : (
            <BeThereField before={values.start_at} defaultDate={startDay} onChange={(value) => set({ be_there_at: value })} options={[15, 30, 45, 60]} value={values.be_there_at} />
          )}
          {isStay ? (
            <>
              <Field group label="Arrive by">
                <DateTimeInput defaultDate={startDay} onChange={(value) => set({ be_there_at: value })} value={values.be_there_at} />
              </Field>
              <Field group label="Check-in opens">
                <DateTimeInput defaultDate={startDay} onChange={(value) => set({ check_in_opens_at: value })} value={values.check_in_opens_at} />
              </Field>
              <Field group label="Check-in closes">
                <DateTimeInput defaultDate={startDay} onChange={(value) => set({ check_in_until_at: value })} value={values.check_in_until_at} />
              </Field>
              <Field group label="Check out no later than">
                <DateTimeInput defaultDate={datePart(values.end_at) ?? nextDay(startDay)} onChange={(value) => set({ check_out_by_at: value })} value={values.check_out_by_at} />
              </Field>
              <MomentStatus item={moment("check_in")} label="Check-in is" onChange={changeStatus} saving={statusSaving} />
              <MomentStatus item={moment("check_out")} label="Check-out is" onChange={changeStatus} saving={statusSaving} />
            </>
          ) : null}
          {isReminder ? null : (
            <>
              <Field label="Cost">
                <TextInput inputMode="decimal" onChange={(event) => set({ cost_amount: event.target.value })} value={values.cost_amount} />
              </Field>
              <Field label="Currency">
                <TextInput autoCapitalize="characters" maxLength={3} onChange={(event) => set({ cost_currency: event.target.value.toUpperCase() })} value={values.cost_currency} />
              </Field>
              <Field label="Payment">
                <SelectInput ariaLabel="Payment" onValueChange={(value) => set({ payment_status: value })} options={PAYMENT_OPTIONS} value={values.payment_status} />
              </Field>
            </>
          )}
          {isStay ? null : (
            <Field label="Status">
              <SelectInput ariaLabel="Status" onValueChange={(value) => set({ status: value })} options={STATUS_OPTIONS} value={values.status} />
            </Field>
          )}
          {travels || isReminder ? null : company(values.provider_name, (value) => set({ provider_name: value }))}
          {isReminder ? null : (
            <Field label="Ticket link">
              <TextInput
                inputMode="url"
                onChange={(event) => { onDirtyChange?.(true); setTicket((current) => ({ ...current, url: event.target.value })); }}
                placeholder="https://"
                type="url"
                value={ticket.url}
              />
            </Field>
          )}
          <Field fullWidth label="Notes">
            <TextareaInput onChange={(event) => set({ description: event.target.value })} rows={4} value={values.description} />
          </Field>
          {titleShown || travels ? null : (
            <Field helpText="Otherwise it is named after the place." label="Name">
              <TextInput onChange={(event) => set({ title_override: event.target.value })} value={values.title_override} />
            </Field>
          )}
          {isReminder ? <PlaceField {...placeProps} label="Where" onChange={setPlace} value={place} /> : null}
          {loose.map((target) => (
            <PlacementField
              candidates={candidates.filter((item) => item.id !== target.occurrenceId && (item.plan !== plan?.id || (target.occurrence_kind === "check_out" && item.occurrence_kind === "check_in")))}
              key={target.key}
              label={targets.length > 1 ? `${target.title}: place on the plan` : "Place on the plan"}
              onChange={(next) => setPlacement(target, next)}
              placement={placements[target.key] ?? { mode: "auto", anchor_item: "", search: "" }}
            />
          ))}
          {plan ? (
            <Field label="Kind">
              <SelectInput
                ariaLabel="Kind"
                onValueChange={(value) => set({ type: value as TimelineItemType })}
                options={ITEM_TYPES.map((type) => ({ value: type, label: timelineTypeLabels[type], icon: <TypeTile size="small" type={type} /> }))}
                value={values.type}
              />
            </Field>
          ) : null}
          <TimezoneField
            helpText={values.timezone ? "The times above are on the clock there." : plan ? "The times above are on your own clock." : "Taken from the place, else from the trip."}
            onChange={(value) => set({ timezone: value })}
            placeholder={plan ? "Yours" : "From the place"}
            value={values.timezone}
          />
          {plan ? (
            <Field helpText="Sorts plans that share a time." label="Order">
              <TextInput inputMode="numeric" onChange={(event) => set({ manual_order: event.target.value.replace(/[^\d-]/g, "") })} value={values.manual_order} />
            </Field>
          ) : null}
        </FieldGrid>
      </Disclosure>
      {error ? <div ref={errorRef}><FormMessage>{error}</FormMessage></div> : null}
      {children}
    </FormStack>
  );
}
