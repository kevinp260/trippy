"use client";

import { ArrowDown, ArrowUp, Check, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { formatDateTime, formatDateTimeInput, parseDateTimeInput, utcToZonedInput, zonedInputToUtc } from "../../lib/formatters";
import type {
  TimelinePlanFormContextHints,
  TimelinePlanFormInitialPlacements,
  TimelinePlanFormInitialPlaces,
  TimelinePlanFormInitialValues,
} from "../../lib/quick-add-templates";
import { buildPrimaryTimelineAction } from "../../lib/timeline-action-language";
import type {
  TimelineItem,
  TimelineItemType,
  TimelineOccurrencePlacement,
  TimelinePlacementMode,
  TimelinePlan,
  TimelineResponse,
  TimelineStatus,
  TripPlace,
  TripPlaceCategory,
  TravelLeg,
} from "../../types";
import { useAuth } from "../layout/auth-provider";
import {
  timelinePaymentStatusIcons,
  timelinePaymentStatusLabels,
  timelineStatusIcons,
  timelineStatusLabels,
  timelineTypeLabels,
} from "../timeline/timeline-meta";
import { TimezoneField } from "./timezone-field";
import {
  draftFromTripPlace,
  emptyEndpointDraft,
  endpointReference,
  PlaceEndpointField,
  type EndpointPlaceDraft,
} from "./place-endpoint-field";
import {
  Button, cx, DateTimeInput, Disclosure, Field, FieldGrid, FileButton, FormMessage, FormPart, FormStack, IconButton, Line, Lines, Menu, Note, QuickFill, SearchInput, SelectInput, TextareaInput, TextInput, TypeTile, ValueSuggestions,
} from "../kit";
import styles from "./forms.module.css";

const ITEM_TYPES: TimelineItemType[] = [
  "flight",
  "train",
  "bus",
  "hotel",
  "event",
  "activity",
  "restaurant",
  "transport",
  "reminder",
  "custom",
];

const TRAVEL_TYPES: TimelineItemType[] = ["flight", "train", "bus"];
const TRANSFER_LIKE_TYPES: TimelineItemType[] = ["transport"];
const STATUS_OPTIONS = (["planned", "booked", "completed", "cancelled"] as const).map((status) => {
  const Icon = timelineStatusIcons[status];
  return {
    value: status,
    label: timelineStatusLabels[status],
    icon: <Icon size={16} strokeWidth={1.85} />,
  };
});

const PLACEMENT_OPTIONS: Array<{ value: TimelinePlacementMode; label: string }> = [
  { value: "auto", label: "Auto" },
  { value: "pin_after", label: "Pin after item" },
  { value: "pin_before", label: "Pin before item" },
];

const BE_THERE_OFFSETS = [
  { label: "15m", minutes: 15 },
  { label: "30m", minutes: 30 },
  { label: "45m", minutes: 45 },
  { label: "1h", minutes: 60 },
  { label: "2h", minutes: 120 },
];

type PlanFormValues = {
  type: TimelineItemType;
  title_override: string;
  description: string;
  start_at: string;
  end_at: string;
  be_there_at: string;
  check_in_opens_at: string;
  check_in_until_at: string;
  check_out_by_at: string;
  timezone: string;
  location_name: string;
  address: string;
  maps_url: string;
  origin_name: string;
  destination_name: string;
  provider_name: string;
  reference_code: string;
  cost_amount: string;
  cost_currency: string;
  payment_status: string;
  status: string;
  manual_order: string;
  origin_item_id: string;
  destination_item_id: string;
};

type LegValues = {
  client_id: string;
  sequence: number;
  origin_name: string;
  destination_name: string;
  origin_place: EndpointPlaceDraft;
  destination_place: EndpointPlaceDraft;
  depart_at: string;
  arrive_at: string;
  be_there_at: string;
  depart_location_name: string;
  arrive_location_name: string;
  maps_url: string;
  provider_name: string;
  reference_code: string;
  timezone: string;
};

type LegTextField = Exclude<
  keyof LegValues,
  "client_id" | "sequence" | "origin_place" | "destination_place"
>;

type PlacementValues = {
  mode: TimelinePlacementMode;
  anchor_item: string;
  search: string;
};

type PlacementTarget = {
  key: string;
  occurrence_kind: TimelineOccurrencePlacement["occurrence_kind"];
  sequence: number;
  title: string;
  helperText: string;
  exactAt: string;
  occurrenceId: string | null;
};

let nextLegClientId = 0;

function createLegClientId() {
  nextLegClientId += 1;
  return `leg-${nextLegClientId}`;
}

function planToValues(
  plan?: TimelinePlan | null,
  tripTimezone?: string | null,
  initialValues?: TimelinePlanFormInitialValues,
): PlanFormValues {
  return {
    type: plan?.type ?? "flight",
    title_override: plan?.title_override ?? "",
    description: plan?.description ?? "",
    start_at: formatDateTimeInput(plan?.start_at),
    end_at: formatDateTimeInput(plan?.end_at),
    be_there_at: formatDateTimeInput(plan?.be_there_at),
    check_in_opens_at: formatDateTimeInput(plan?.check_in_opens_at),
    check_in_until_at: formatDateTimeInput(plan?.check_in_until_at),
    check_out_by_at: formatDateTimeInput(plan?.check_out_by_at),
    timezone: plan?.timezone ?? tripTimezone ?? "",
    location_name: plan?.location_name ?? "",
    address: plan?.address ?? "",
    maps_url: plan?.maps_url ?? "",
    origin_name: plan?.origin_name ?? "",
    destination_name: plan?.destination_name ?? "",
    provider_name: plan?.provider_name ?? "",
    reference_code: plan?.reference_code ?? "",
    cost_amount: plan?.cost_amount ?? "",
    cost_currency: plan?.cost_currency ?? "",
    payment_status: plan?.payment_status ?? "unknown",
    status: plan?.status ?? "planned",
    manual_order: plan ? String(plan.manual_order) : "",
    origin_item_id: plan?.origin_item ?? "",
    destination_item_id: plan?.destination_item ?? "",
    // Only the presets actually given: an undefined would blank a default.
    ...Object.fromEntries(
      Object.entries(initialValues ?? {}).filter(([, value]) => value !== undefined),
    ),
  };
}

function placementValueFor(
  plan: TimelinePlan | null | undefined,
  occurrenceKind: TimelineOccurrencePlacement["occurrence_kind"],
  initialPlacement?: TimelinePlanFormInitialPlacements[keyof TimelinePlanFormInitialPlacements],
  sequence = 0,
) {
  const placement = plan?.placements.find((entry) => entry.occurrence_kind === occurrenceKind && entry.sequence === sequence);
  return {
    mode: placement?.mode ?? initialPlacement?.mode ?? "auto",
    anchor_item: placement?.anchor_item ?? initialPlacement?.anchor_item ?? "",
    search: placement?.anchor_item_title ?? initialPlacement?.search ?? "",
  } satisfies PlacementValues;
}

function placementKey(occurrenceKind: TimelineOccurrencePlacement["occurrence_kind"], sequence: number) {
  return `${occurrenceKind}:${sequence}`;
}

function initialPlacementValues(
  plan: TimelinePlan | null | undefined,
  initialPlacements?: TimelinePlanFormInitialPlacements,
) {
  const values: Record<string, PlacementValues> = {};
  plan?.placements.forEach((placement) => {
    values[placementKey(placement.occurrence_kind, placement.sequence)] = {
      mode: placement.mode,
      anchor_item: placement.anchor_item ?? "",
      search: placement.anchor_item_title ?? "",
    };
  });
  if (initialPlacements?.checkIn) {
    values[placementKey("check_in", 0)] = placementValueFor(plan, "check_in", initialPlacements.checkIn, 0);
  }
  if (initialPlacements?.checkOut) {
    values[placementKey("check_out", 1)] = placementValueFor(plan, "check_out", initialPlacements.checkOut, 1);
  }
  return values;
}

function legToValues(
  leg: TravelLeg,
  index: number,
  zoneForPlaceId: (placeId: string | null | undefined) => string | null,
): LegValues {
  return {
    client_id: leg.id ?? createLegClientId(),
    sequence: leg.sequence ?? index,
    origin_name: leg.origin_name ?? "",
    destination_name: leg.destination_name ?? "",
    origin_place: emptyEndpointDraft({
      placeId: leg.origin_place ?? "",
      saveAsPlace: Boolean(leg.origin_place),
      name: leg.depart_location_name ?? leg.origin_name ?? "",
      mapsUrl: leg.maps_url ?? "",
    }),
    destination_place: emptyEndpointDraft({
      placeId: leg.destination_place ?? "",
      saveAsPlace: Boolean(leg.destination_place),
      name: leg.arrive_location_name ?? leg.destination_name ?? "",
      mapsUrl: leg.maps_url ?? "",
    }),
    depart_at: utcToZonedInput(leg.depart_at, zoneForPlaceId(leg.origin_place)),
    arrive_at: utcToZonedInput(leg.arrive_at, zoneForPlaceId(leg.destination_place)),
    be_there_at: utcToZonedInput(leg.be_there_at, zoneForPlaceId(leg.origin_place)),
    depart_location_name: leg.depart_location_name ?? "",
    arrive_location_name: leg.arrive_location_name ?? "",
    maps_url: leg.maps_url ?? "",
    provider_name: leg.provider_name ?? "",
    reference_code: leg.reference_code ?? "",
    timezone: leg.timezone ?? "",
  };
}

function blankLeg(sequence: number, source?: Partial<LegValues>): LegValues {
  return {
    client_id: createLegClientId(),
    sequence,
    origin_name: source?.origin_name ?? "",
    destination_name: source?.destination_name ?? "",
    origin_place: source?.origin_place ?? emptyEndpointDraft(),
    destination_place: source?.destination_place ?? emptyEndpointDraft(),
    depart_at: "",
    arrive_at: "",
    be_there_at: "",
    depart_location_name: source?.depart_location_name ?? "",
    arrive_location_name: source?.arrive_location_name ?? "",
    maps_url: source?.maps_url ?? "",
    provider_name: source?.provider_name ?? "",
    reference_code: source?.reference_code ?? "",
    timezone: source?.timezone ?? "",
  };
}

/**
 * Values used on legs before this one, for the suggestion chips.
 *
 * Earlier legs only, deliberately. A four-leg booking is usually two tickets,
 * so by leg 3 the first ticket's carrier is still on offer and the person can
 * pick the right one; nothing is applied for them, because the form cannot know
 * which legs pair up.
 *
 * Callers put the booking's own provider and reference ahead of these. Those
 * live on the plan, under "Booking and status", and are the values a return
 * ticket most often repeats — offering only the legs missed the common case.
 */
function earlierLegValues(
  legs: LegValues[],
  index: number,
  field: "provider_name" | "reference_code",
) {
  return legs.slice(0, index).map((leg) => leg[field]);
}

function resequenceLegs(legs: LegValues[]) {
  return legs.map((leg, index) => ({ ...leg, sequence: index }));
}

/** The `YYYY-MM-DD` part of a `YYYY-MM-DDTHH:mm` value, or null. */
function datePart(value: string | null | undefined) {
  return value && value.length >= 10 ? value.slice(0, 10) : null;
}

/** A `YYYY-MM-DD` date moved by whole days, without crossing a time zone. */
function addDays(dateKey: string | null | undefined, days: number) {
  if (!dateKey) return null;
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return null;
  const moved = new Date(Date.UTC(year, month - 1, day + days));
  return moved.toISOString().slice(0, 10);
}

/** A ticket to attach once the plan is saved: a file, a link, or both. */
export type TicketDraft = { file: File | null; url: string };

function nullable(value: string) {
  return value.trim() ? value : null;
}

function formatLocalDateTimeInput(date: Date) {
  const pad = (value: number) => value.toString().padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function shiftDateTimeInput(value: string, minutes: number) {
  const [datePart, timePart] = value.split("T");
  if (!datePart || !timePart) return "";
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const date = new Date(year, month - 1, day, hour, minute + minutes);
  if (Number.isNaN(date.getTime())) return "";
  return formatLocalDateTimeInput(date);
}

function placeCategoryForType(type: TimelineItemType): TripPlaceCategory {
  if (type === "flight") return "airport";
  if (type === "train" || type === "bus") return "station";
  if (type === "hotel") return "hotel";
  if (type === "restaurant") return "restaurant";
  if (type === "activity") return "activity";
  if (type === "event") return "venue";
  return "other";
}

/**
 * The city label for one end of a leg.
 *
 * The form used to carry editable "city and route label" overrides, which meant
 * a leg could name a city its selected place disagreed with. Places are now the
 * only source: a saved place resolves server-side, so `null` lets the backend
 * derive the label from it. A typed endpoint has no place to derive from, so
 * its own name is sent and the leg still gets a title.
 */
function legEndpointLabel(endpoint: EndpointPlaceDraft) {
  if (endpoint.placeId) {
    return null;
  }
  return nullable(endpoint.localityName || endpoint.name);
}

/**
 * A leg's times belong to the places at either end, not to the browser.
 *
 * Typing 13:40 for an Istanbul arrival used to store 13:40 in whatever zone the
 * person filling the form was sitting in, so the instant was wrong by the
 * difference between the two zones and the flight's duration came out wrong
 * with it. Each time is now read against its own end's zone, falling back to
 * the old behaviour when the place has none.
 */
function buildLegPayload(
  leg: LegValues,
  index: number,
  type: TimelineItemType,
  zoneFor: (draft: EndpointPlaceDraft) => string | null,
) {
  const originZone = zoneFor(leg.origin_place);
  const destinationZone = zoneFor(leg.destination_place);
  return {
    sequence: index,
    origin_name: legEndpointLabel(leg.origin_place),
    destination_name: legEndpointLabel(leg.destination_place),
    depart_at: zonedInputToUtc(leg.depart_at, originZone),
    arrive_at: zonedInputToUtc(leg.arrive_at, destinationZone),
    be_there_at: zonedInputToUtc(leg.be_there_at, originZone),
    depart_location_name: nullable(leg.depart_location_name),
    arrive_location_name: nullable(leg.arrive_location_name),
    maps_url: nullable(leg.maps_url),
    provider_name: nullable(leg.provider_name),
    reference_code: nullable(leg.reference_code),
    timezone: nullable(leg.timezone),
    origin_ref: endpointReference(leg.origin_place, placeCategoryForType(type)),
    destination_ref: endpointReference(leg.destination_place, placeCategoryForType(type)),
  };
}

function singleOccurrenceKind(type: TimelineItemType): TimelineOccurrencePlacement["occurrence_kind"] {
  if (type === "transport") return "transfer";
  if (type === "reminder") return "reminder";
  return "event";
}

function exactPlanTime(values: PlanFormValues) {
  return values.be_there_at || values.start_at || values.end_at;
}

function occurrenceIdFor(
  plan: TimelinePlan | null | undefined,
  occurrenceKind: TimelineOccurrencePlacement["occurrence_kind"],
  sequence: number,
) {
  return plan?.timeline_items.find((item) => item.occurrence_kind === occurrenceKind && item.sequence === sequence)?.id ?? null;
}

function buildPlacementTargets(
  values: PlanFormValues,
  legs: LegValues[],
  plan: TimelinePlan | null | undefined,
): PlacementTarget[] {
  if (TRAVEL_TYPES.includes(values.type)) {
    return legs.flatMap((leg, index) => {
      const departureSequence = index * 2;
      const arrivalSequence = departureSequence + 1;
      return [
        {
          key: placementKey("departure", departureSequence),
          occurrence_kind: "departure",
          sequence: departureSequence,
          title: "Departure placement",
          helperText: leg.depart_at || leg.be_there_at
            ? "Exact time controls chronology."
            : "Use placement when the departure belongs near a known timeline item.",
          exactAt: leg.be_there_at || leg.depart_at,
          occurrenceId: occurrenceIdFor(plan, "departure", departureSequence),
        },
        {
          key: placementKey("arrival", arrivalSequence),
          occurrence_kind: "arrival",
          sequence: arrivalSequence,
          title: "Arrival placement",
          helperText: leg.arrive_at
            ? "Exact time controls chronology."
            : "Use placement when the arrival belongs near a known timeline item.",
          exactAt: leg.arrive_at,
          occurrenceId: occurrenceIdFor(plan, "arrival", arrivalSequence),
        },
      ];
    });
  }

  if (values.type === "hotel") {
    return [
      {
        key: placementKey("check_in", 0),
        occurrence_kind: "check_in",
        sequence: 0,
        title: "Check-in placement",
        helperText: values.start_at
          ? "Exact time controls chronology."
          : "Use placement to keep this stay in the right spot.",
        exactAt: values.start_at,
        occurrenceId: occurrenceIdFor(plan, "check_in", 0),
      },
      {
        key: placementKey("check_out", 1),
        occurrence_kind: "check_out",
        sequence: 1,
        title: "Check-out placement",
        helperText: values.end_at
          ? "Exact time controls chronology."
          : "Use placement to keep this stay in the right spot.",
        exactAt: values.end_at,
        occurrenceId: occurrenceIdFor(plan, "check_out", 1),
      },
    ];
  }

  const occurrenceKind = singleOccurrenceKind(values.type);
  return [
    {
      key: placementKey(occurrenceKind, 0),
      occurrence_kind: occurrenceKind,
      sequence: 0,
      title: "Timeline placement",
      helperText: exactPlanTime(values)
        ? "Exact time controls chronology."
        : "Use placement when this item belongs near a known timeline item.",
      exactAt: exactPlanTime(values),
      occurrenceId: occurrenceIdFor(plan, occurrenceKind, 0),
    },
  ];
}

function buildCandidateMeta(item: TimelineItem) {
  const action = buildPrimaryTimelineAction(item, formatDateTime);
  return action ? `${action.label} ${action.value}` : formatDateTime(item.be_there_at || item.start_at || item.end_at || item.display_anchor_at);
}

function PlacementAnchorPicker({
  candidates,
  label,
  value,
  onChange,
}: {
  candidates: TimelineItem[];
  label: string;
  value: PlacementValues;
  onChange: (nextValue: PlacementValues) => void;
}) {
  const normalizedQuery = value.search.trim().toLowerCase();
  const filteredCandidates = useMemo(() => {
    if (!normalizedQuery) {
      return candidates.slice(0, 8);
    }

    return candidates.filter((item) => {
      const haystack = [
        item.display_title,
        item.title,
        item.location_name,
        item.plan_title,
        buildCandidateMeta(item),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [candidates, normalizedQuery]);

  const selectedCandidate =
    candidates.find((item) => item.id === value.anchor_item) ?? null;

  return (
    <div className={cx(styles.full, styles.stacked)}>
      {selectedCandidate ? (
        <Lines>
          <Line
            leading={<TypeTile type={selectedCandidate.type} />}
            meta={buildCandidateMeta(selectedCandidate)}
            title={selectedCandidate.display_title || selectedCandidate.title}
            trailing={<IconButton icon={X} label="Clear" onClick={() => onChange({ ...value, anchor_item: "", search: "" })} />}
          />
        </Lines>
      ) : (
        <>
          <Field label={label}>
            <SearchInput
              placeholder="Search this trip"
              value={value.search}
              onChange={(event) =>
                onChange({
                  ...value,
                  search: event.target.value,
                  anchor_item: event.target.value ? value.anchor_item : "",
                })
              }
            />
          </Field>
          <Lines>
            {filteredCandidates.map((item) => (
              <Line
                key={item.id}
                leading={<TypeTile type={item.type} />}
                meta={buildCandidateMeta(item)}
                onOpen={() => onChange({ ...value, anchor_item: item.id, search: item.display_title || item.title })}
                title={item.display_title || item.title}
              />
            ))}
          </Lines>
          {!filteredCandidates.length ? <Note>Nothing on the plan matches yet.</Note> : null}
        </>
      )}
    </div>
  );
}

function PlacementSection({
  title,
  helperText,
  placement,
  onPlacementChange,
  candidates,
}: {
  title: string;
  helperText?: string;
  placement: PlacementValues;
  onPlacementChange: (nextValue: PlacementValues) => void;
  candidates: TimelineItem[];
}) {
  return (
    <div className={styles.stacked}>
      {/* One label, then the control, then the help — the heading and its
          paragraph used to push the select three lines down the page. `Field`
          renders helpText after its children, which is where it belongs. */}
      <Field fullWidth helpText={helperText} label={title}>
        <SelectInput
          ariaLabel={title}
          options={PLACEMENT_OPTIONS}
          value={placement.mode}
          onValueChange={(nextMode) =>
            onPlacementChange({
              mode: nextMode as TimelinePlacementMode,
              anchor_item: nextMode === "auto" ? "" : placement.anchor_item,
              search: nextMode === "auto" ? "" : placement.search,
            })
          }
        />
      </Field>
      {placement.mode !== "auto" ? (
        <PlacementAnchorPicker
          candidates={candidates}
          label="Anchor item"
          value={placement}
          onChange={onPlacementChange}
        />
      ) : null}
    </div>
  );
}

function StayOccurrenceStatusControls({
  item,
  saving,
  onChange,
}: {
  item: TimelineItem | null;
  saving: boolean;
  onChange: (status: TimelineStatus) => Promise<void>;
}) {
  if (!item) {
    return null;
  }

  return (
    <>
      <Field label="Status">
        <SelectInput
          options={STATUS_OPTIONS}
          value={item.status}
          onValueChange={(value) => void onChange(value as TimelineStatus)}
        />
      </Field>
      <div className={styles.full}>
        <Button
          disabled={saving}
          icon={Check}
          onClick={() => void onChange(item.status === "completed" ? "planned" : "completed")}
          variant="secondary"
        >
          {saving
            ? "Saving"
            : item.status === "completed"
              ? "Mark as open"
              : item.occurrence_kind === "check_in"
                ? "Mark check-in done"
                : "Mark check-out done"}
        </Button>
      </div>
    </>
  );
}

function TimelineTypePicker({
  value,
  onChange,
}: {
  value: TimelineItemType;
  onChange: (value: TimelineItemType) => void;
}) {
  return (
    <Field label="Type">
      <SelectInput
        options={ITEM_TYPES.map((type) => ({ value: type, label: timelineTypeLabels[type], icon: <TypeTile size="small" type={type} /> }))}
        value={value}
        onValueChange={(next) => onChange(next as TimelineItemType)}
      />
    </Field>
  );
}

function TitleOverrideControl({
  type,
  value,
  onChange,
}: {
  type: TimelineItemType;
  value: string;
  onChange: (value: string) => void;
}) {
  const directTitle = type === "custom" || type === "reminder" || type === "event";

  if (directTitle) {
    return (
      <Field fullWidth label="Title">
        <TextInput
          required
          placeholder={type === "reminder" ? "e.g. Check visa documents" : type === "event" ? "e.g. Prado museum visit" : "Name this item"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
    );
  }

  return null;
}

function BeThereDateTimeField({
  label = "Be there at",
  anchorLabel = "before",
  value,
  anchorValue,
  defaultDate,
  onChange,
}: {
  label?: string;
  anchorLabel?: string;
  value: string;
  anchorValue: string;
  defaultDate?: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <div className={styles.stacked}>
      <Field group label={label}>
        <DateTimeInput defaultDate={datePart(anchorValue) ?? defaultDate} value={value} onChange={onChange} />
      </Field>
      <QuickFill
        label={anchorLabel}
        options={BE_THERE_OFFSETS.map((offset) => ({
          key: String(offset.minutes),
          label: offset.label,
          disabled: !anchorValue,
          onPress: () => {
            const nextValue = shiftDateTimeInput(anchorValue, -offset.minutes);
            if (nextValue) onChange(nextValue);
          },
        }))}
      />
    </div>
  );
}

/**
 * A transfer end as the form starts it.
 *
 * An existing plan keeps what it saved. A new one can be handed a saved place
 * (filling a gap between two items passes the places at both ends) or, failing
 * that, a typed name, so the From/To fields show what will be submitted rather
 * than sitting empty while a hidden name goes along with the save.
 */
function initialEndpointDraft(
  plan: TimelinePlan | null | undefined,
  side: "origin" | "destination",
  initialPlaces: TimelinePlanFormInitialPlaces | undefined,
  initialValues: TimelinePlanFormInitialValues | undefined,
  tripPlaces: TripPlace[],
) {
  if (plan) {
    const placeId = side === "origin" ? plan.origin_place : plan.destination_place;
    return emptyEndpointDraft({
      placeId: placeId ?? "",
      saveAsPlace: Boolean(placeId),
      name: (side === "origin" ? plan.origin_name : plan.destination_name) ?? "",
      mapsUrl: plan.maps_url ?? "",
    });
  }
  const presetId = initialPlaces?.[side];
  const match = presetId ? tripPlaces.find((entry) => entry.place.id === presetId) : undefined;
  if (match) return draftFromTripPlace(match);
  return emptyEndpointDraft({
    name: (side === "origin" ? initialValues?.origin_name : initialValues?.destination_name) ?? "",
  });
}

export function TimelinePlanForm({
  plan,
  tripId,
  tripTimezone,
  submitLabel,
  footerAction,
  initialValues,
  initialPlacements,
  initialPlaces,
  contextHints,
  resetKey,
  defaultDate,
  defaultCurrency,
  tripPlaces = [],
  onOccurrenceStatusChange,
  onDirtyChange,
  embedded = false,
  onSubmit,
}: {
  plan?: TimelinePlan | null;
  tripId?: string;
  tripTimezone?: string | null;
  submitLabel: string;
  footerAction?: React.ReactNode;
  initialValues?: TimelinePlanFormInitialValues;
  initialPlacements?: TimelinePlanFormInitialPlacements;
  initialPlaces?: TimelinePlanFormInitialPlaces;
  contextHints?: TimelinePlanFormContextHints;
  resetKey?: string | number;
  /**
   * The day a new item most likely falls on (`YYYY-MM-DD`): the day or gap it
   * was started from, else the trip's current or first day. It fills the date
   * half of each time field; nothing is saved until a time is typed.
   */
  defaultDate?: string | null;
  /** The trip's currency, for a new plan's cost. */
  defaultCurrency?: string | null;
  knownPlaces?: unknown;
  tripPlaces?: TripPlace[];
  onOccurrenceStatusChange?: (itemId: string, status: TimelineStatus) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  embedded?: boolean;
  /** `ticket` is attached to the plan by the caller once the plan is saved. */
  onSubmit: (payload: Record<string, unknown>, extras: { ticket: TicketDraft }) => Promise<void>;
}) {
  const { authorizedRequest } = useAuth();

  /**
   * The zone a saved place sits in, derived server-side from its coordinates.
   *
   * Both directions of a leg's times go through this: the form reads a stored
   * instant as a wall clock here, and writes it back from the same zone. They
   * have to agree, or opening a flight and saving it unchanged would move every
   * time on it. A place without coordinates returns null, which leaves the old
   * browser-local behaviour in place rather than guessing.
   */
  const zoneForPlaceId = useCallback((placeId: string | null | undefined) => {
    if (!placeId) return null;
    return tripPlaces.find((entry) => entry.place.id === placeId)?.place.timezone || null;
  }, [tripPlaces]);

  const initialWithDefaults = useMemo(
    () => (plan || !defaultCurrency ? initialValues : { cost_currency: defaultCurrency, ...initialValues }),
    [defaultCurrency, initialValues, plan],
  );
  const [values, setValues] = useState<PlanFormValues>(() => planToValues(plan, tripTimezone, initialWithDefaults));
  // A new travel plan started from a gap begins its first leg at the gap's two
  // ends, so switching "Plan transfer" to a flight keeps the places.
  const firstLegFromContext = useCallback(() => blankLeg(0, plan ? undefined : {
    origin_place: initialEndpointDraft(null, "origin", initialPlaces, undefined, tripPlaces),
    destination_place: initialEndpointDraft(null, "destination", initialPlaces, undefined, tripPlaces),
  }), [initialPlaces, plan, tripPlaces]);
  const [legs, setLegs] = useState<LegValues[]>(() =>
    plan?.legs.length ? resequenceLegs(plan.legs.map((leg, index) => legToValues(leg, index, zoneForPlaceId))) : [firstLegFromContext()],
  );
  const [locationPlace, setLocationPlace] = useState<EndpointPlaceDraft>(() =>
    emptyEndpointDraft({
      placeId: plan?.place ?? "",
      saveAsPlace: Boolean(plan?.place),
      name: plan?.location_name ?? "",
      address: plan?.address ?? "",
      mapsUrl: plan?.maps_url ?? "",
    }),
  );
  const [originPlace, setOriginPlace] = useState<EndpointPlaceDraft>(() =>
    initialEndpointDraft(plan, "origin", initialPlaces, initialValues, tripPlaces),
  );
  const [destinationPlace, setDestinationPlace] = useState<EndpointPlaceDraft>(() =>
    initialEndpointDraft(plan, "destination", initialPlaces, initialValues, tripPlaces),
  );
  const [placementValues, setPlacementValues] = useState<Record<string, PlacementValues>>(() =>
    initialPlacementValues(plan, initialPlacements),
  );
  const [placementCandidates, setPlacementCandidates] = useState<TimelineItem[]>([]);
  const [placementLoading, setPlacementLoading] = useState(false);
  const [timezoneInherited, setTimezoneInherited] = useState(Boolean(!plan?.timezone && tripTimezone));
  // Places added through the endpoint dialog are not in `tripPlaces`, which the
  // page fetched before this form mounted. Holding them here means a place
  // added on one leg is searchable on the next without waiting for a refetch.
  const [addedPlaces, setAddedPlaces] = useState<TripPlace[]>([]);
  const availablePlaces = useMemo(
    () => [...tripPlaces, ...addedPlaces.filter(
      (added) => !tripPlaces.some((existing) => existing.place.id === added.place.id),
    )],
    [addedPlaces, tripPlaces],
  );
  // The zone a saved place sits in, derived server-side from its coordinates.
  // Null for a typed endpoint or a place without coordinates, which leaves the
  // time read as before rather than guessing.
  const zoneForEndpoint = useCallback((draft: EndpointPlaceDraft) => {
    if (!draft.placeId) return null;
    const match = availablePlaces.find((entry) => entry.place.id === draft.placeId);
    return match?.place.timezone || zoneForPlaceId(draft.placeId);
  }, [availablePlaces, zoneForPlaceId]);

  const registerPlace = useCallback((place: TripPlace) => {
    setAddedPlaces((current) => (
      current.some((entry) => entry.place.id === place.place.id) ? current : [...current, place]
    ));
  }, []);

  const [ticket, setTicket] = useState<TicketDraft>({ file: null, url: "" });
  // Placements a person asked to see while the moment still has no time.
  const [revealedPlacements, setRevealedPlacements] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusSavingId, setStatusSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isTravel = TRAVEL_TYPES.includes(values.type);
  const isStay = values.type === "hotel";
  const isReminder = values.type === "reminder";
  const isTransport = values.type === "transport";
  const isTransferLike = TRANSFER_LIKE_TYPES.includes(values.type);
  const isSimple = !isTravel && !isStay;
  const showSharedLocation = !isTravel && !isTransport;
  const showCostDetails = !isReminder;
  const showBookingReference = !isReminder && !isTravel;
  const showTimelineStatus = !isStay;
  // Date halves for each time field: the context's day, then whatever the
  // nearest earlier time on the form already says.
  const startDay = datePart(values.start_at) ?? defaultDate ?? null;
  const stayCheckOutDay = datePart(values.end_at) ?? addDays(startDay, 1);
  const legDay = (index: number): string | null => {
    if (index === 0) return datePart(legs[0]?.depart_at) ?? defaultDate ?? null;
    return datePart(legs[index]?.depart_at) ?? datePart(legs[index - 1]?.arrive_at) ?? legDay(index - 1);
  };
  // Open when editing a plan that already has any of these, so nothing saved
  // is hidden behind a closed section.
  const moreDetailsHaveValues = Boolean(
    plan && (
      plan.cost_amount
      || plan.description
      || (plan.payment_status && plan.payment_status !== "unknown")
      // Only where the status field lives here: a stay's is on its two moments.
      || (showTimelineStatus && plan.status && plan.status !== "planned")
      || plan.timezone
      || plan.manual_order
    ),
  );
  const checkInOccurrence =
    plan?.timeline_items.find((item) => item.occurrence_kind === "check_in") ?? null;
  const checkOutOccurrence =
    plan?.timeline_items.find((item) => item.occurrence_kind === "check_out") ?? null;
  const placementTargets = useMemo(
    () => buildPlacementTargets(values, legs, plan),
    [legs, plan, values],
  );
  const checkInPlacementTarget = placementTargets.find(
    (target) => target.occurrence_kind === "check_in",
  );
  const checkOutPlacementTarget = placementTargets.find(
    (target) => target.occurrence_kind === "check_out",
  );
  useEffect(() => {
    setValues(planToValues(plan, tripTimezone, initialWithDefaults));
    setLegs(plan?.legs.length ? resequenceLegs(plan.legs.map((leg, index) => legToValues(leg, index, zoneForPlaceId))) : [firstLegFromContext()]);
    setLocationPlace(emptyEndpointDraft({
      placeId: plan?.place ?? "",
      saveAsPlace: Boolean(plan?.place),
      name: plan?.location_name ?? "",
      address: plan?.address ?? "",
      mapsUrl: plan?.maps_url ?? "",
    }));
    setOriginPlace(initialEndpointDraft(plan, "origin", initialPlaces, initialValues, tripPlaces));
    setDestinationPlace(initialEndpointDraft(plan, "destination", initialPlaces, initialValues, tripPlaces));
    setPlacementValues(initialPlacementValues(plan, initialPlacements));
    setTimezoneInherited(Boolean(!plan?.timezone && tripTimezone));
    setDirty(false);
    // tripPlaces is left out on purpose: it defaults to a fresh [] each render,
    // and a refetched place list must not wipe what someone is typing.
  }, [initialPlacements, initialPlaces, initialWithDefaults, plan, resetKey, tripTimezone]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!tripId || !placementTargets.length) {
      setPlacementCandidates([]);
      return;
    }

    let cancelled = false;

    async function loadPlacementCandidates() {
      setPlacementLoading(true);
      try {
        const response = await authorizedRequest<TimelineResponse>(`/trips/${tripId}/timeline/`);
        if (!cancelled) {
          setPlacementCandidates(response.items);
        }
      } catch {
        if (!cancelled) {
          setPlacementCandidates([]);
        }
      } finally {
        if (!cancelled) {
          setPlacementLoading(false);
        }
      }
    }

    void loadPlacementCandidates();
    return () => {
      cancelled = true;
    };
  }, [authorizedRequest, placementTargets.length, plan?.id, tripId]);

  function updateField(key: keyof PlanFormValues, value: string) {
    setDirty(true);
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateLeg(index: number, key: LegTextField, value: string) {
    setDirty(true);
    setLegs((current) =>
      current.map((leg, legIndex) => (legIndex === index ? { ...leg, [key]: value } : leg)),
    );
  }

  function updateLegPlace(index: number, key: "origin_place" | "destination_place", value: EndpointPlaceDraft) {
    setDirty(true);
    setLegs((current) => current.map((leg, legIndex) => {
      if (legIndex !== index) return leg;
      // No longer copies the locality into origin_name/destination_name: the
      // label is derived from the place at save time instead, so the two can
      // never drift apart.
      return {
        ...leg,
        [key]: value,
        [key === "origin_place" ? "depart_location_name" : "arrive_location_name"]: value.name,
        maps_url: value.mapsUrl || leg.maps_url,
      };
    }));
  }

  function moveLeg(index: number, direction: "up" | "down") {
    setDirty(true);
    setLegs((current) => {
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= current.length) {
        return current;
      }

      const next = [...current];
      const [movedLeg] = next.splice(index, 1);
      next.splice(targetIndex, 0, movedLeg);
      return resequenceLegs(next);
    });
  }

  async function updateOccurrenceStatus(itemId: string, status: TimelineStatus) {
    if (!onOccurrenceStatusChange) {
      return;
    }

    setStatusSavingId(itemId);
    try {
      await onOccurrenceStatusChange(itemId, status);
    } finally {
      setStatusSavingId(null);
    }
  }

  function placementForTarget(target: PlacementTarget) {
    return placementValues[target.key] ?? {
      mode: "auto",
      anchor_item: "",
      search: "",
    };
  }

  function updatePlacement(target: PlacementTarget, nextValue: PlacementValues) {
    setDirty(true);
    setPlacementValues((current) => ({ ...current, [target.key]: nextValue }));
  }

  function placementCandidatesForTarget(target: PlacementTarget) {
    return placementCandidates.filter((item) => {
      if (item.id === target.occurrenceId) {
        return false;
      }
      if (item.plan !== plan?.id) {
        return true;
      }
      return target.occurrence_kind === "check_out" && item.occurrence_kind === "check_in";
    });
  }

  function renderPlacementTarget(target: PlacementTarget, helperText?: string) {
    // A moment with a time is ordered by it; placement only matters without one.
    if (target.exactAt) {
      return null;
    }
    const placement = placementForTarget(target);
    // Nothing placed yet: one small button rather than a whole picker on every
    // new item. A saved placement always shows, so it can be changed.
    if (placement.mode === "auto" && !revealedPlacements[target.key]) {
      return (
        <div className={styles.full} key={target.key}>
          <Button
            icon={Plus}
            onClick={() => setRevealedPlacements((current) => ({ ...current, [target.key]: true }))}
            variant="quiet"
          >
            No time yet? Place it near another item
          </Button>
        </div>
      );
    }
    return (
      <div className={styles.full} key={target.key}>
        <PlacementSection
          title={target.title}
          placement={placementForTarget(target)}
          onPlacementChange={(nextValue) => updatePlacement(target, nextValue)}
          candidates={placementCandidatesForTarget(target)}
          helperText={helperText ?? target.helperText}
        />
      </div>
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const payload: Record<string, unknown> = {
        type: values.type,
        title_override: nullable(values.title_override),
        description: nullable(values.description),
        start_at: parseDateTimeInput(values.start_at),
        end_at: parseDateTimeInput(values.end_at),
        be_there_at: parseDateTimeInput(values.be_there_at),
        check_in_opens_at: isStay ? parseDateTimeInput(values.check_in_opens_at) : null,
        check_in_until_at: isStay ? parseDateTimeInput(values.check_in_until_at) : null,
        check_out_by_at: isStay ? parseDateTimeInput(values.check_out_by_at) : null,
        timezone: values.timezone && !timezoneInherited ? values.timezone : null,
        location_name: nullable(values.location_name),
        address: nullable(values.address),
        maps_url: nullable(values.maps_url),
        origin_item: nullable(values.origin_item_id),
        destination_item: nullable(values.destination_item_id),
        origin_name: nullable(values.origin_name),
        destination_name: nullable(values.destination_name),
        provider_name: nullable(values.provider_name),
        reference_code: nullable(values.reference_code),
        cost_amount: nullable(values.cost_amount),
        cost_currency: nullable(values.cost_currency),
        payment_status: values.payment_status,
        status: values.status,
        location_ref: endpointReference(locationPlace, placeCategoryForType(values.type)),
        origin_ref: endpointReference(originPlace, placeCategoryForType(values.type)),
        destination_ref: endpointReference(destinationPlace, placeCategoryForType(values.type)),
        placements: placementTargets.map((target) => {
          const placement = placementForTarget(target);
          return {
            occurrence_kind: target.occurrence_kind,
            sequence: target.sequence,
            mode: placement.mode,
            anchor_item:
              placement.mode === "auto" ? null : nullable(placement.anchor_item),
          };
        }),
      };

      if (values.manual_order.trim()) {
        payload.manual_order = Number(values.manual_order);
      }
      if (isTravel) {
        payload.legs = legs.map((leg, index) => buildLegPayload(leg, index, values.type, zoneForEndpoint));
      }

      await onSubmit(payload, { ticket });
      setTicket({ file: null, url: "" });
      setDirty(false);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save this plan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <FormStack onSubmit={handleSubmit}>
        <FormPart title="Type and name">
          <TimelineTypePicker value={values.type} onChange={(value) => updateField("type", value)} />
          <TitleOverrideControl
            type={values.type}
            value={values.title_override}
            onChange={(value) => updateField("title_override", value)}
          />
        </FormPart>

        {isTravel ? (
          <FormPart
            title="Route legs"
            description="Add connected legs that share this booking, reference, payment, and cost. Return trips from a different provider or booking should be a separate item."
          >
            {legs.map((leg, index) => (
              <FormPart minor
                actions={
                  legs.length > 1 ? (
                    <Menu
                      actions={[
                        { id: "up", label: "Move up", icon: ArrowUp, disabled: index === 0, onClick: () => moveLeg(index, "up") },
                        { id: "down", label: "Move down", icon: ArrowDown, disabled: index === legs.length - 1, onClick: () => moveLeg(index, "down") },
                        {
                          id: "delete",
                          label: "Delete this leg",
                          icon: Trash2,
                          danger: true,
                          onClick: () => {
                            setDirty(true);
                            setLegs((current) =>
                              resequenceLegs(current.filter((_, legIndex) => legIndex !== index)),
                            );
                          },
                        },
                      ]}
                      label={`Leg ${index + 1}: move or delete`}
                    />
                  ) : null
                }
                key={leg.client_id}
                title={`Leg ${index + 1}`}
              >
                {tripId ? (
                  <PlaceEndpointField
                    label="Departure"
                    onChange={(value) => updateLegPlace(index, "origin_place", value)}
                    tripId={tripId}
                    tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace}
                    value={leg.origin_place}
                  />
                ) : null}
                <BeThereDateTimeField
                  anchorLabel="before departure"
                  anchorValue={leg.depart_at}
                  defaultDate={legDay(index)}
                  value={leg.be_there_at}
                  onChange={(value) => updateLeg(index, "be_there_at", value)}
                />
                <Field group label="Departs at">
                  <DateTimeInput
                    defaultDate={legDay(index)}
                    value={leg.depart_at}
                    onChange={(value) => updateLeg(index, "depart_at", value)}
                  />
                </Field>
                <Field group label="Arrives at">
                  <DateTimeInput
                    defaultDate={legDay(index)}
                    value={leg.arrive_at}
                    onChange={(value) => updateLeg(index, "arrive_at", value)}
                  />
                </Field>
                {placementTargets
                  .filter((target) => target.sequence === index * 2)
                  .map((target) => renderPlacementTarget(target))}
                {tripId ? (
                  <PlaceEndpointField
                    label="Arrival"
                    onChange={(value) => updateLegPlace(index, "destination_place", value)}
                    tripId={tripId}
                    tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace}
                    value={leg.destination_place}
                  />
                ) : null}
                {/* Each placement sits under the thing it places. */}
                {placementTargets
                  .filter((target) => target.sequence === index * 2 + 1)
                  .map((target) => renderPlacementTarget(target))}
                {/* Secondary under the brandbook's timeline hierarchy: the
                    route and its timing come first, the ticket identifies it. */}
                <div className={styles.stacked}>
                  <Field label="Provider">
                    <TextInput
                      value={leg.provider_name}
                      onChange={(event) => updateLeg(index, "provider_name", event.target.value)}
                    />
                  </Field>
                  <ValueSuggestions
                    suggestions={[values.provider_name, ...earlierLegValues(legs, index, "provider_name")]}
                    value={leg.provider_name}
                    onSelect={(next) => updateLeg(index, "provider_name", next)}
                  />
                </div>
                <div className={styles.stacked}>
                  <Field label="Reference code">
                    <TextInput
                      value={leg.reference_code}
                      onChange={(event) => updateLeg(index, "reference_code", event.target.value)}
                    />
                  </Field>
                  <ValueSuggestions
                    suggestions={[values.reference_code, ...earlierLegValues(legs, index, "reference_code")]}
                    value={leg.reference_code}
                    onSelect={(next) => updateLeg(index, "reference_code", next)}
                  />
                </div>
              </FormPart>
            ))}
            <div className={styles.full}>
              <Button
                icon={Plus}
                onClick={() => {
                  setDirty(true);
                  setLegs((current) => resequenceLegs([...current, blankLeg(current.length)]));
                }}
                variant="secondary"
              >
                Add a connecting leg
              </Button>
            </div>
          </FormPart>
        ) : null}

        {isStay ? (
          <FormPart
            title="Stay"
            description="The exact hotel or lodging place is reused by both check-in and check-out moments."
          >
            <FormPart minor title="Place">
              {tripId ? (
                <PlaceEndpointField
                  label="Stay location"
                  onChange={(value) => {
                    setDirty(true);
                    setLocationPlace(value);
                    setValues((current) => ({
                      ...current,
                      location_name: value.name,
                      address: value.address,
                      maps_url: value.mapsUrl,
                    }));
                  }}
                  tripId={tripId}
                  tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace}
                  value={locationPlace}
                />
              ) : null}
            </FormPart>
            <FormPart minor title="Check-in" description="Arrival timing and placement for the start of the stay.">
              <StayOccurrenceStatusControls
                item={checkInOccurrence}
                onChange={async (status) => {
                  if (!checkInOccurrence) {
                    return;
                  }
                  await updateOccurrenceStatus(checkInOccurrence.id, status);
                }}
                saving={statusSavingId === checkInOccurrence?.id}
              />
              <Field group
                label="Planned check-in"
                helpText={
                  values.start_at
                    ? "Exact time controls chronology."
                    : "Use placement to keep this stay in the right spot."
                }
              >
                <DateTimeInput defaultDate={startDay} value={values.start_at} onChange={(value) => updateField("start_at", value)} />
              </Field>
              <BeThereDateTimeField
                anchorLabel="before check-in"
                anchorValue={values.start_at}
                defaultDate={startDay}
                value={values.be_there_at}
                onChange={(value) => updateField("be_there_at", value)}
              />
              <Field group label="Check-in opens at">
                <DateTimeInput
                  defaultDate={startDay}
                  value={values.check_in_opens_at}
                  onChange={(value) => updateField("check_in_opens_at", value)}
                />
              </Field>
              <Field group label="Check-in until">
                <DateTimeInput
                  defaultDate={startDay}
                  value={values.check_in_until_at}
                  onChange={(value) => updateField("check_in_until_at", value)}
                />
              </Field>
              {checkInPlacementTarget
                ? renderPlacementTarget(
                  checkInPlacementTarget,
                  contextHints?.checkInPlacement ?? checkInPlacementTarget.helperText,
                )
                : null}
            </FormPart>
            <FormPart minor title="Check-out" description="Departure timing and placement for leaving the stay.">
              <StayOccurrenceStatusControls
                item={checkOutOccurrence}
                onChange={async (status) => {
                  if (!checkOutOccurrence) {
                    return;
                  }
                  await updateOccurrenceStatus(checkOutOccurrence.id, status);
                }}
                saving={statusSavingId === checkOutOccurrence?.id}
              />
              <Field group
                label="Planned check-out"
                helpText={
                  values.end_at
                    ? "Exact time controls chronology."
                    : "Use placement to keep this stay in the right spot."
                }
              >
                <DateTimeInput defaultDate={stayCheckOutDay} value={values.end_at} onChange={(value) => updateField("end_at", value)} />
              </Field>
              <Field group label="Check-out by">
                <DateTimeInput
                  defaultDate={stayCheckOutDay}
                  value={values.check_out_by_at}
                  onChange={(value) => updateField("check_out_by_at", value)}
                />
              </Field>
              {checkOutPlacementTarget
                ? renderPlacementTarget(
                  checkOutPlacementTarget,
                  contextHints?.checkOutPlacement ?? checkOutPlacementTarget.helperText,
                )
                : null}
            </FormPart>
            {placementLoading ? (
              <Note>Loading the plan.</Note>
            ) : null}
          </FormPart>
        ) : null}

        {isSimple ? (
          <FormPart
            title={isTransferLike ? "Transfer details" : isReminder ? "Reminder details" : "Place and timing"}
            description={
              isTransferLike
                ? "Pick the exact endpoints when known; unresolved labels can stay flexible."
                : isReminder
                  ? "Keep reminders lightweight with only the timing you need."
                  : "Use one exact place for this item, then add timing and useful access details."
            }
          >
            {isTransferLike ? (
              <>
                {tripId ? <PlaceEndpointField label="From" onChange={(value) => {
                  setDirty(true);
                  setOriginPlace(value);
                  setValues((current) => ({ ...current, origin_name: value.localityName || value.name, maps_url: value.mapsUrl || current.maps_url }));
                }} tripId={tripId} tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace} value={originPlace} /> : null}
                {tripId ? <PlaceEndpointField label="To" onChange={(value) => {
                  setDirty(true);
                  setDestinationPlace(value);
                  setValues((current) => ({ ...current, destination_name: value.localityName || value.name, maps_url: value.mapsUrl || current.maps_url }));
                }} tripId={tripId} tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace} value={destinationPlace} /> : null}
              </>
            ) : null}
            <Field group label={isReminder ? "Due at" : "Start at"}>
              <DateTimeInput defaultDate={startDay} value={values.start_at} onChange={(value) => updateField("start_at", value)} />
            </Field>
            {!isReminder ? (
              <Field group label="End at">
                <DateTimeInput defaultDate={startDay} value={values.end_at} onChange={(value) => updateField("end_at", value)} />
              </Field>
            ) : null}
            {!isReminder ? (
              <BeThereDateTimeField
                anchorLabel={isTransport ? "before pickup" : "before start"}
                anchorValue={values.start_at}
                defaultDate={startDay}
                value={values.be_there_at}
                onChange={(value) => updateField("be_there_at", value)}
              />
            ) : null}
            {showSharedLocation ? (
              tripId ? <PlaceEndpointField
                label={values.type === "restaurant" ? "Place" : "Location"}
                onChange={(value) => {
                  setDirty(true);
                  setLocationPlace(value);
                  setValues((current) => ({ ...current, location_name: value.name, address: value.address, maps_url: value.mapsUrl }));
                }}
                tripId={tripId}
                tripPlaces={availablePlaces}
                    onPlaceCreated={registerPlace}
                value={locationPlace}
              /> : null
            ) : null}
            {placementTargets.map((target) => renderPlacementTarget(target))}
          </FormPart>
        ) : null}

        {/* What identifies the booking, kept in view: provider, reference and
            the ticket itself. Everything else waits under More details. */}
        {!isReminder ? (
          <FormPart title="Booking">
            {showBookingReference ? (
              <>
                <Field label="Provider">
                  <TextInput
                    value={values.provider_name}
                    onChange={(event) => updateField("provider_name", event.target.value)}
                  />
                </Field>
                <Field label="Reference code">
                  <TextInput
                    value={values.reference_code}
                    onChange={(event) => updateField("reference_code", event.target.value)}
                  />
                </Field>
              </>
            ) : null}
                          <Field
                group
                helpText={ticket.file ? `${ticket.file.name} will be attached when you save.` : "PDF or image. Attached when you save."}
                label="Ticket file"
              >
                <FileButton
                  accept=".pdf,.png,.jpg,.jpeg,.webp"
                  icon={Paperclip}
                  onChange={(event) => {
                    setDirty(true);
                    setTicket((current) => ({ ...current, file: event.target.files?.[0] ?? null }));
                  }}
                >
                  {ticket.file ? ticket.file.name : "Choose a file"}
                </FileButton>
              </Field>
              <Field label="Ticket link">
                <TextInput
                  inputMode="url"
                  placeholder="https://"
                  type="url"
                  value={ticket.url}
                  onChange={(event) => {
                    setDirty(true);
                    setTicket((current) => ({ ...current, url: event.target.value }));
                  }}
                />
              </Field>
          </FormPart>
        ) : null}

        <Disclosure
          open={moreDetailsHaveValues || undefined}
          summary={[showCostDetails ? "Cost" : null, showCostDetails ? "payment" : null, showTimelineStatus ? "status" : null, "notes", "time zone"].filter(Boolean).join(", ")}
          title="More details"
        >
          <FieldGrid>
            {showCostDetails ? (
              <>
                <Field label="Cost amount">
                  <TextInput
                    inputMode="decimal"
                    value={values.cost_amount}
                    onChange={(event) => updateField("cost_amount", event.target.value)}
                  />
                </Field>
                <Field label="Cost currency">
                  <TextInput
                    value={values.cost_currency}
                    onChange={(event) => updateField("cost_currency", event.target.value.toUpperCase())}
                  />
                </Field>
              </>
            ) : null}
            {showCostDetails ? (
              <Field label="Payment status">
                <SelectInput
                  ariaLabel="Payment status"
                  options={(["unknown", "unpaid", "partial", "paid"] as const).map((status) => {
                    const Icon = timelinePaymentStatusIcons[status];
                    return {
                      value: status,
                      label: timelinePaymentStatusLabels[status],
                      icon: <Icon size={16} strokeWidth={1.85} />,
                    };
                  })}
                  value={values.payment_status}
                  onValueChange={(value) => updateField("payment_status", value)}
                />
              </Field>
            ) : null}
            {showTimelineStatus ? (
              <Field label="Status">
                <SelectInput
                  ariaLabel="Status"
                  options={STATUS_OPTIONS}
                  value={values.status}
                  onValueChange={(value) => updateField("status", value)}
                />
              </Field>
            ) : null}
            <Field fullWidth label="Notes">
              <TextareaInput
                rows={4}
                value={values.description}
                onChange={(event) => updateField("description", event.target.value)}
              />
            </Field>
            <TimezoneField
              value={values.timezone}
              onChange={(value) => {
                updateField("timezone", value || tripTimezone || "");
                setTimezoneInherited(!value && Boolean(tripTimezone));
              }}
              helpText={
                timezoneInherited && tripTimezone
                  ? "Inheriting the trip timezone."
                  : "Use the local timezone shown on the ticket."
              }
            />
            <Field label="Manual order">
              <TextInput
                type="number"
                value={values.manual_order}
                onChange={(event) => updateField("manual_order", event.target.value)}
                placeholder="Auto"
              />
            </Field>
          </FieldGrid>
        </Disclosure>
      {error ? <FormMessage>{error}</FormMessage> : null}
      <Button disabled={submitting} type="submit" wide>{submitting ? "Saving" : submitLabel}</Button>
      {footerAction}
    </FormStack>
  );
}
