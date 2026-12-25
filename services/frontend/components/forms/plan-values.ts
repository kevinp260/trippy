import { formatDateTime, utcToZonedInput, zonedInputToUtc } from "../../lib/formatters";
import type {
  TimelinePlanFormInitialPlacements,
  TimelinePlanFormInitialPlaces,
  TimelinePlanFormInitialValues,
} from "../../lib/quick-add-templates";
import type { ReadPlan } from "../../lib/read-plan";
import { buildPrimaryTimelineAction } from "../../lib/timeline-action-language";
import type {
  TimelineItem,
  TimelineItemType,
  TimelineOccurrencePlacement,
  TimelinePlacementMode,
  TimelinePlan,
  TravelLeg,
  TripPlace,
  TripPlaceCategory,
} from "../../types";
import { draftFromTripPlace, emptyEndpointDraft, endpointReference, type EndpointPlaceDraft } from "./place-draft";

/**
 * What a plan looks like while somebody is filling it in, and the two ways
 * across: from a saved plan or a few words to a draft, and from a draft to what
 * the server takes. The form and the typed line both save through here.
 */

export const TRAVEL_TYPES: readonly TimelineItemType[] = ["flight", "train", "bus"];

export type PlanFormValues = {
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

export type LegValues = {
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

export type LegTextField = Exclude<
  keyof LegValues,
  "client_id" | "sequence" | "origin_place" | "destination_place"
>;

export type PlacementValues = {
  mode: TimelinePlacementMode;
  anchor_item: string;
  search: string;
};

export type PlacementTarget = {
  key: string;
  occurrence_kind: TimelineOccurrencePlacement["occurrence_kind"];
  sequence: number;
  title: string;
  exactAt: string;
  occurrenceId: string | null;
};

/** Everything the form holds. */
export type PlanDraft = {
  values: PlanFormValues;
  legs: LegValues[];
  place: EndpointPlaceDraft;
  origin: EndpointPlaceDraft;
  destination: EndpointPlaceDraft;
  placements: Record<string, PlacementValues>;
};

/** A ticket to attach once the plan is saved: a file, a link, or both. */
export type TicketDraft = { file: File | null; url: string };

let nextLegClientId = 0;

function createLegClientId() {
  nextLegClientId += 1;
  return `leg-${nextLegClientId}`;
}

/** A saved plan as the form edits it. Its times read as they are in its own zone. */
function planToValues(plan: TimelinePlan): PlanFormValues {
  const at = (value: string | null | undefined) => utcToZonedInput(value, plan.timezone);
  return {
    type: plan.type,
    title_override: plan.title_override ?? "",
    description: plan.description ?? "",
    start_at: at(plan.start_at),
    end_at: at(plan.end_at),
    be_there_at: at(plan.be_there_at),
    check_in_opens_at: at(plan.check_in_opens_at),
    check_in_until_at: at(plan.check_in_until_at),
    check_out_by_at: at(plan.check_out_by_at),
    timezone: plan.timezone ?? "",
    location_name: plan.location_name ?? "",
    address: plan.address ?? "",
    maps_url: plan.maps_url ?? "",
    origin_name: plan.origin_name ?? "",
    destination_name: plan.destination_name ?? "",
    provider_name: plan.provider_name ?? "",
    reference_code: plan.reference_code ?? "",
    cost_amount: plan.cost_amount ?? "",
    cost_currency: plan.cost_currency ?? "",
    payment_status: plan.payment_status ?? "unknown",
    status: plan.status ?? "planned",
    manual_order: String(plan.manual_order),
    origin_item_id: plan.origin_item ?? "",
    destination_item_id: plan.destination_item ?? "",
  };
}

const BLANK: PlanFormValues = {
  type: "custom", title_override: "", description: "", start_at: "", end_at: "", be_there_at: "", check_in_opens_at: "", check_in_until_at: "",
  check_out_by_at: "", timezone: "", location_name: "", address: "", maps_url: "", origin_name: "", destination_name: "", provider_name: "",
  reference_code: "", cost_amount: "", cost_currency: "", payment_status: "unknown", status: "planned", manual_order: "", origin_item_id: "",
  destination_item_id: "",
};

export function placementKey(occurrenceKind: TimelineOccurrencePlacement["occurrence_kind"], sequence: number) {
  return `${occurrenceKind}:${sequence}`;
}

export function blankLeg(sequence: number, source?: Partial<LegValues>): LegValues {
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

export function resequenceLegs(legs: LegValues[]) {
  return legs.map((leg, index) => ({ ...leg, sequence: index }));
}

function legToValues(
  leg: TravelLeg,
  index: number,
  zoneForPlaceId: (placeId: string | null | undefined) => string | null,
  planZone: string | null,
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
    depart_at: utcToZonedInput(leg.depart_at, zoneForPlaceId(leg.origin_place) ?? planZone),
    arrive_at: utcToZonedInput(leg.arrive_at, zoneForPlaceId(leg.destination_place) ?? planZone),
    be_there_at: utcToZonedInput(leg.be_there_at, zoneForPlaceId(leg.origin_place) ?? planZone),
    depart_location_name: leg.depart_location_name ?? "",
    arrive_location_name: leg.arrive_location_name ?? "",
    maps_url: leg.maps_url ?? "",
    provider_name: leg.provider_name ?? "",
    reference_code: leg.reference_code ?? "",
    timezone: leg.timezone ?? "",
  };
}

function nullable(value: string) {
  return value.trim() ? value : null;
}

export function placeCategoryForType(type: TimelineItemType): TripPlaceCategory {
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

export function placementTargets(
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
          title: "Departure",
          exactAt: leg.be_there_at || leg.depart_at,
          occurrenceId: occurrenceIdFor(plan, "departure", departureSequence),
        },
        {
          key: placementKey("arrival", arrivalSequence),
          occurrence_kind: "arrival",
          sequence: arrivalSequence,
          title: "Arrival",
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
        title: "Check in",
        exactAt: values.start_at,
        occurrenceId: occurrenceIdFor(plan, "check_in", 0),
      },
      {
        key: placementKey("check_out", 1),
        occurrence_kind: "check_out",
        sequence: 1,
        title: "Check out",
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
      title: "Where it goes",
      exactAt: exactPlanTime(values),
      occurrenceId: occurrenceIdFor(plan, occurrenceKind, 0),
    },
  ];
}

export function buildCandidateMeta(item: TimelineItem) {
  const action = buildPrimaryTimelineAction(item, formatDateTime);
  return action ? `${action.label} ${action.value}` : formatDateTime(item.be_there_at || item.start_at || item.end_at || item.display_anchor_at);
}


/** The place a person means by a name, if the trip has it. */
function placeByName(name: string, tripPlaces: readonly TripPlace[]) {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return emptyEndpointDraft();
  const names = (entry: TripPlace) => [entry.label, entry.place.name].filter(Boolean).map((value) => (value as string).toLowerCase());
  const match = tripPlaces.find((entry) => names(entry).includes(wanted))
    // "Casa Lucio" for "Casa Lucio, Madrid", but not "Bar" for every bar.
    ?? (wanted.length >= 5 ? tripPlaces.find((entry) => names(entry).some((value) => value.startsWith(wanted))) : undefined);
  return match ? draftFromTripPlace(match) : emptyEndpointDraft({ name: name.trim() });
}

const stamp = (date: string | null, time: string | null) => (date && time ? `${date}T${time}` : "");

/** An end before its start is on the next day: 23:30 to 01:00. */
function readEnd({ date, endDate, time, endTime }: ReadPlan) {
  const day = endDate ?? date;
  if (!day || !endTime) return "";
  if (endDate || !time || endTime > time) return stamp(day, endTime);
  return stamp(new Date(Date.parse(`${day}T00:00:00Z`) + 86400000).toISOString().slice(0, 10), endTime);
}

/** What the form starts from: a saved plan, or a kind with whatever is known. */
export function startDraft({ plan, type, values: preset, places, placements, read, currency, tripPlaces }: {
  plan?: TimelinePlan | null;
  type?: TimelineItemType;
  values?: TimelinePlanFormInitialValues;
  places?: TimelinePlanFormInitialPlaces;
  placements?: TimelinePlanFormInitialPlacements;
  read?: ReadPlan | null;
  currency?: string | null;
  tripPlaces: readonly TripPlace[];
}): PlanDraft {
  if (plan) {
    const zoneOf = (id: string | null | undefined) => tripPlaces.find((entry) => entry.place.id === id)?.place.timezone || null;
    const chosen = (id: string | null, name: string | null) => emptyEndpointDraft({
      placeId: id ?? "", saveAsPlace: Boolean(id), name: name ?? "", mapsUrl: plan.maps_url ?? "",
    });
    return {
      values: planToValues(plan),
      legs: plan.legs.length ? resequenceLegs(plan.legs.map((leg, index) => legToValues(leg, index, zoneOf, plan.timezone ?? null))) : [blankLeg(0)],
      place: { ...chosen(plan.place, plan.location_name), address: plan.address ?? "" },
      origin: chosen(plan.origin_place, plan.origin_name),
      destination: chosen(plan.destination_place, plan.destination_name),
      placements: Object.fromEntries(plan.placements.map((placement) => [placementKey(placement.occurrence_kind, placement.sequence), {
        mode: placement.mode, anchor_item: placement.anchor_item ?? "", search: placement.anchor_item_title ?? "",
      }])),
    };
  }

  const kind = type ?? read?.type ?? preset?.type ?? "custom";
  const saved = (id: string | undefined, name: string | undefined) => {
    const match = id ? tripPlaces.find((entry) => entry.place.id === id) : undefined;
    return match ? draftFromTripPlace(match) : placeByName(name ?? "", tripPlaces);
  };
  const origin = read?.from ? placeByName(read.from, tripPlaces) : saved(places?.origin, preset?.origin_name);
  const destination = read?.to ? placeByName(read.to, tripPlaces) : saved(places?.destination, preset?.destination_name);
  const place = placeByName(read?.where ?? "", tripPlaces);
  const start = read ? stamp(read.date, read.time) : preset?.start_at ?? "";
  const end = read ? readEnd(read) : "";
  const travels = TRAVEL_TYPES.includes(kind);
  return {
    values: {
      ...BLANK,
      ...Object.fromEntries(Object.entries(preset ?? {}).filter(([, value]) => value !== undefined)),
      type: kind,
      // A flight or a stay is named after its places, which reads better than
      // the words it was typed with.
      title_override: read && !travels && kind !== "hotel" ? read.title : "",
      description: read?.notes ?? "",
      start_at: travels ? "" : start,
      end_at: travels ? "" : end,
      location_name: place.name,
      address: place.address,
      maps_url: place.mapsUrl,
      origin_name: travels ? "" : origin.localityName || origin.name,
      destination_name: travels ? "" : destination.localityName || destination.name,
      provider_name: travels ? "" : read?.provider ?? "",
      reference_code: travels ? "" : read?.reference ?? "",
      cost_amount: read?.cost ?? "",
      cost_currency: read?.currency || currency || "",
    },
    legs: [{
      ...blankLeg(0, travels ? { origin_place: origin, destination_place: destination, depart_location_name: origin.name, arrive_location_name: destination.name } : undefined),
      depart_at: travels ? start : "",
      arrive_at: travels ? end : "",
      provider_name: read?.provider ?? "",
      reference_code: travels ? read?.reference ?? "" : "",
    }],
    place,
    origin: travels ? emptyEndpointDraft() : origin,
    destination: travels ? emptyEndpointDraft() : destination,
    placements: {
      ...(kind === "hotel" && placements?.checkIn ? { [placementKey("check_in", 0)]: placements.checkIn } : {}),
      ...(kind === "hotel" && placements?.checkOut ? { [placementKey("check_out", 1)]: placements.checkOut } : {}),
    },
  };
}

/**
 * A draft as the server takes it.
 *
 * The times of a new plan are the times on the clocks where it happens: at its
 * place, else where the trip is. They used to be read on the clock of whoever
 * typed them, so a dinner in Tokyo planned from home moved by eight hours on
 * arrival. A plan saved before that has no zone of its own and keeps reading
 * as it did, unless one is chosen for it.
 */
export function planPayload(draft: PlanDraft, { plan, tripTimezone, zoneOf, hasTicket = false }: {
  plan?: TimelinePlan | null;
  tripTimezone?: string | null;
  zoneOf: (draft: EndpointPlaceDraft) => string | null;
  /** A ticket comes with it. */
  hasTicket?: boolean;
}): Record<string, unknown> {
  const { values, legs, place, origin, destination, placements } = draft;
  const travels = TRAVEL_TYPES.includes(values.type);
  const isStay = values.type === "hotel";
  const placeZone = travels ? null : values.type === "transport" ? zoneOf(origin) : zoneOf(place);
  const zone = values.timezone || (plan ? null : placeZone || tripTimezone || null);
  const at = (value: string) => zonedInputToUtc(value, zone);
  const category = placeCategoryForType(values.type);
  // Something with a reference or a ticket has been booked.
  const isBooked = !plan && values.status === "planned"
    && Boolean(hasTicket || values.reference_code.trim() || (travels && legs.some((leg) => leg.reference_code.trim())));

  const payload: Record<string, unknown> = {
    type: values.type,
    title_override: nullable(values.title_override),
    description: nullable(values.description),
    start_at: at(values.start_at),
    end_at: at(values.end_at),
    be_there_at: at(values.be_there_at),
    check_in_opens_at: isStay ? at(values.check_in_opens_at) : null,
    check_in_until_at: isStay ? at(values.check_in_until_at) : null,
    check_out_by_at: isStay ? at(values.check_out_by_at) : null,
    timezone: zone,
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
    status: isBooked ? "booked" : values.status,
    location_ref: endpointReference(place, category),
    origin_ref: endpointReference(origin, category),
    destination_ref: endpointReference(destination, category),
    placements: placementTargets(values, legs, plan).map((target) => {
      const placement = placements[target.key];
      return {
        occurrence_kind: target.occurrence_kind,
        sequence: target.sequence,
        mode: placement?.mode ?? "auto",
        anchor_item: placement && placement.mode !== "auto" ? nullable(placement.anchor_item) : null,
      };
    }),
  };
  if (values.manual_order.trim()) payload.manual_order = Number(values.manual_order);
  if (travels) payload.legs = legs.map((leg, index) => buildLegPayload(leg, index, values.type, (end) => zoneOf(end) ?? zone));
  return payload;
}
