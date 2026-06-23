"use client";

import { ArrowDown, ArrowUp, Check, Plus, RotateCcw, Search, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { formatDateTime, formatDateTimeInput, parseDateTimeInput } from "../../lib/formatters";
import type { CanonicalKnownPlace } from "../../lib/known-places";
import type {
  TimelinePlanFormContextHints,
  TimelinePlanFormInitialPlacements,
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
  TravelLeg,
} from "../../types";
import { useAuth } from "../layout/auth-provider";
import {
  orderedTimelineTypes,
  timelinePaymentStatusIcons,
  timelinePaymentStatusLabels,
  timelineStatusIcons,
  timelineStatusLabels,
  timelineTypeIcons,
  timelineTypeLabels,
} from "../timeline/timeline-meta";
import { FormMessage } from "../ui/form-message";
import {
  DateTimeInput,
  Field,
  SearchInput,
  SelectInput,
  TextInput,
  TextareaInput,
} from "./field-controls";
import { TimezoneField } from "./timezone-field";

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

type PlacementValues = {
  mode: TimelinePlacementMode;
  anchor_item: string;
  search: string;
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
    ...initialValues,
  };
}

function placementValueFor(
  plan: TimelinePlan | null | undefined,
  occurrenceKind: TimelineOccurrencePlacement["occurrence_kind"],
  initialPlacement?: TimelinePlanFormInitialPlacements[keyof TimelinePlanFormInitialPlacements],
) {
  const placement = plan?.placements.find((entry) => entry.occurrence_kind === occurrenceKind);
  return {
    mode: placement?.mode ?? initialPlacement?.mode ?? "auto",
    anchor_item: placement?.anchor_item ?? initialPlacement?.anchor_item ?? "",
    search: placement?.anchor_item_title ?? initialPlacement?.search ?? "",
  } satisfies PlacementValues;
}

function legToValues(leg: TravelLeg, index: number): LegValues {
  return {
    client_id: leg.id ?? createLegClientId(),
    sequence: leg.sequence ?? index,
    origin_name: leg.origin_name ?? "",
    destination_name: leg.destination_name ?? "",
    depart_at: formatDateTimeInput(leg.depart_at),
    arrive_at: formatDateTimeInput(leg.arrive_at),
    be_there_at: formatDateTimeInput(leg.be_there_at),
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

function resequenceLegs(legs: LegValues[]) {
  return legs.map((leg, index) => ({ ...leg, sequence: index }));
}

function nullable(value: string) {
  return value.trim() ? value : null;
}

function buildLegPayload(leg: LegValues, index: number) {
  return {
    sequence: index,
    origin_name: nullable(leg.origin_name),
    destination_name: nullable(leg.destination_name),
    depart_at: parseDateTimeInput(leg.depart_at),
    arrive_at: parseDateTimeInput(leg.arrive_at),
    be_there_at: parseDateTimeInput(leg.be_there_at),
    depart_location_name: nullable(leg.depart_location_name),
    arrive_location_name: nullable(leg.arrive_location_name),
    maps_url: nullable(leg.maps_url),
    provider_name: nullable(leg.provider_name),
    reference_code: nullable(leg.reference_code),
    timezone: nullable(leg.timezone),
  };
}

function buildCandidateMeta(item: TimelineItem) {
  const action = buildPrimaryTimelineAction(item, formatDateTime);
  return action ? `${action.label} ${action.value}` : formatDateTime(item.be_there_at || item.start_at || item.end_at);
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
    <div className="placement-anchor-picker">
      <Field
        label={label}
        helpText={selectedCandidate ? undefined : "Search within this trip."}
        fullWidth
      >
        {selectedCandidate ? (
          <div className="placement-selected-anchor">
            <div>
              <strong>{selectedCandidate.display_title || selectedCandidate.title}</strong>
              <span>{buildCandidateMeta(selectedCandidate)}</span>
            </div>
            <button
              className="button button-secondary placement-clear-button"
              type="button"
              onClick={() => onChange({ ...value, anchor_item: "", search: "" })}
            >
              <X size={14} />
              Clear
            </button>
          </div>
        ) : (
          <SearchInput
            placeholder="Search timeline items"
            value={value.search}
            onChange={(event) =>
              onChange({
                ...value,
                search: event.target.value,
                anchor_item: event.target.value ? value.anchor_item : "",
              })
            }
          />
        )}
      </Field>
      {selectedCandidate ? null : (
        <div className="placement-anchor-results">
          {filteredCandidates.map((item) => (
            <button
              className={`placement-anchor-option ${value.anchor_item === item.id ? "is-selected" : ""}`}
              key={item.id}
              type="button"
              onClick={() =>
                onChange({
                  ...value,
                  anchor_item: item.id,
                  search: item.display_title || item.title,
                })
              }
            >
              <strong>{item.display_title || item.title}</strong>
              <span>{buildCandidateMeta(item)}</span>
            </button>
          ))}
          {!filteredCandidates.length ? (
            <div className="placement-anchor-empty">
              No matching timeline items yet.
            </div>
          ) : null}
        </div>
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
    <div className="plan-section-subgroup">
      <div className="hotel-placement-heading">
        <h3>{title}</h3>
        {helperText ? <p>{helperText}</p> : null}
      </div>
      <Field label="Placement" fullWidth>
        <SelectInput
          ariaLabel={`${title} placement`}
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

function PlanSectionCard({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="field-full plan-section-card">
      <div className="section-heading compact plan-section-heading">
        <div>
          <h2>{title}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className="plan-section-actions">{actions}</div> : null}
      </div>
      <div className="form-grid compact-grid">{children}</div>
    </section>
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
    <div className="plan-section-status-row field-full">
      <Field label="Status">
        <SelectInput
          ariaLabel={`${item.occurrence_kind} status`}
          options={STATUS_OPTIONS}
          value={item.status}
          onValueChange={(value) => void onChange(value as TimelineStatus)}
        />
      </Field>
      <button
        className={`button button-secondary plan-section-status-button ${item.status === "completed" ? "is-complete" : ""}`}
        disabled={saving}
        onClick={() => void onChange(item.status === "completed" ? "planned" : "completed")}
        type="button"
      >
        <Check size={16} />
        {saving
          ? "Saving..."
          : item.status === "completed"
            ? "Mark as open"
            : item.occurrence_kind === "check_in"
              ? "Mark check-in done"
              : "Mark check-out done"}
      </button>
    </div>
  );
}

export function TimelinePlanForm({
  plan,
  tripId,
  tripTimezone,
  submitLabel,
  footerAction,
  initialValues,
  initialPlacements,
  contextHints,
  resetKey,
  knownPlaces = [],
  onOccurrenceStatusChange,
  onDirtyChange,
  onSubmit,
}: {
  plan?: TimelinePlan | null;
  tripId?: string;
  tripTimezone?: string | null;
  submitLabel: string;
  footerAction?: React.ReactNode;
  initialValues?: TimelinePlanFormInitialValues;
  initialPlacements?: TimelinePlanFormInitialPlacements;
  contextHints?: TimelinePlanFormContextHints;
  resetKey?: string | number;
  knownPlaces?: CanonicalKnownPlace[];
  onOccurrenceStatusChange?: (itemId: string, status: TimelineStatus) => Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { authorizedRequest } = useAuth();
  const [values, setValues] = useState<PlanFormValues>(() => planToValues(plan, tripTimezone, initialValues));
  const [legs, setLegs] = useState<LegValues[]>(() =>
    plan?.legs.length ? resequenceLegs(plan.legs.map(legToValues)) : [blankLeg(0)],
  );
  const [checkInPlacement, setCheckInPlacement] = useState<PlacementValues>(() =>
    placementValueFor(plan, "check_in", initialPlacements?.checkIn),
  );
  const [checkOutPlacement, setCheckOutPlacement] = useState<PlacementValues>(() =>
    placementValueFor(plan, "check_out", initialPlacements?.checkOut),
  );
  const [placementCandidates, setPlacementCandidates] = useState<TimelineItem[]>([]);
  const [placementLoading, setPlacementLoading] = useState(false);
  const [timezoneInherited, setTimezoneInherited] = useState(Boolean(!plan?.timezone && tripTimezone));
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
  const showSharedMaps = !isTravel && !isReminder && !isStay;
  const showSharedProviderReference = !isTravel && !isReminder && !isStay;
  const showSharedAddress = !isTravel && !isReminder && !isStay;
  const showSharedLocation = !isTravel && !isTransport;
  const showCostDetails = !isReminder;
  const checkInOccurrence =
    plan?.timeline_items.find((item) => item.occurrence_kind === "check_in") ?? null;
  const checkInOccurrenceId =
    checkInOccurrence?.id ?? null;
  const checkOutOccurrence =
    plan?.timeline_items.find((item) => item.occurrence_kind === "check_out") ?? null;
  const checkOutOccurrenceId =
    checkOutOccurrence?.id ?? null;
  const knownPlaceIdLookup = useMemo(() => {
    const lookup = new Map<string, string>();

    knownPlaces.forEach((place) => {
      lookup.set(place.id, place.id);
      place.itemIds.forEach((itemId) => lookup.set(itemId, place.id));
    });

    return lookup;
  }, [knownPlaces]);
  const knownPlaceSelectOptions = useMemo(
    () => [
      { value: "", label: "Choose a known place" },
      ...knownPlaces.map((place) => ({ value: place.id, label: place.label })),
    ],
    [knownPlaces],
  );

  useEffect(() => {
    setValues(planToValues(plan, tripTimezone, initialValues));
    setLegs(plan?.legs.length ? resequenceLegs(plan.legs.map(legToValues)) : [blankLeg(0)]);
    setCheckInPlacement(placementValueFor(plan, "check_in", initialPlacements?.checkIn));
    setCheckOutPlacement(placementValueFor(plan, "check_out", initialPlacements?.checkOut));
    setTimezoneInherited(Boolean(!plan?.timezone && tripTimezone));
    setDirty(false);
  }, [initialPlacements?.checkIn, initialPlacements?.checkOut, initialValues, plan, resetKey, tripTimezone]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    setValues((current) => {
      const nextOrigin = current.origin_item_id
        ? (knownPlaceIdLookup.get(current.origin_item_id) ?? current.origin_item_id)
        : "";
      const nextDestination = current.destination_item_id
        ? (knownPlaceIdLookup.get(current.destination_item_id) ?? current.destination_item_id)
        : "";

      if (nextOrigin === current.origin_item_id && nextDestination === current.destination_item_id) {
        return current;
      }

      return {
        ...current,
        origin_item_id: nextOrigin,
        destination_item_id: nextDestination,
      };
    });
  }, [knownPlaceIdLookup]);

  useEffect(() => {
    if (!tripId || !isStay) {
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
  }, [authorizedRequest, isStay, plan?.id, tripId]);

  function updateField(key: keyof PlanFormValues, value: string) {
    setDirty(true);
    setValues((current) => ({ ...current, [key]: value }));
  }

  function updateKnownPlace(kind: "origin" | "destination", placeId: string) {
    const selectedPlace = knownPlaces.find((place) => place.id === placeId);
    setDirty(true);
    setValues((current) => ({
      ...current,
      [`${kind}_item_id`]: placeId,
      [`${kind}_name`]: selectedPlace?.locationName ?? current[`${kind}_name` as "origin_name" | "destination_name"],
    }));
  }

  function updateLeg(index: number, key: keyof LegValues, value: string) {
    setDirty(true);
    setLegs((current) =>
      current.map((leg, legIndex) => (legIndex === index ? { ...leg, [key]: value } : leg)),
    );
  }

  function addReturnLeg() {
    setDirty(true);
    const lastLeg = legs[legs.length - 1];
    setLegs((current) =>
      resequenceLegs([
        ...current,
        blankLeg(current.length, {
          origin_name: lastLeg?.destination_name,
          destination_name: lastLeg?.origin_name,
          depart_location_name: lastLeg?.arrive_location_name,
          arrive_location_name: lastLeg?.depart_location_name,
          provider_name: lastLeg?.provider_name,
          reference_code: lastLeg?.reference_code,
          timezone: lastLeg?.timezone,
        }),
      ]),
    );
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

  const checkInPlacementCandidates = useMemo(
    () =>
      placementCandidates.filter(
        (item) => item.id !== checkInOccurrenceId && item.plan !== plan?.id,
      ),
    [checkInOccurrenceId, placementCandidates, plan?.id],
  );

  const checkOutPlacementCandidates = useMemo(
    () =>
      placementCandidates.filter((item) => {
        if (item.id === checkOutOccurrenceId) {
          return false;
        }
        if (item.plan !== plan?.id) {
          return true;
        }
        return item.occurrence_kind === "check_in";
      }),
    [checkOutOccurrenceId, placementCandidates, plan?.id],
  );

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
        placements: isStay
          ? [
              {
                occurrence_kind: "check_in",
                sequence: 0,
                mode: checkInPlacement.mode,
                anchor_item:
                  checkInPlacement.mode === "auto"
                    ? null
                    : nullable(checkInPlacement.anchor_item),
              },
              {
                occurrence_kind: "check_out",
                sequence: 1,
                mode: checkOutPlacement.mode,
                anchor_item:
                  checkOutPlacement.mode === "auto"
                    ? null
                    : nullable(checkOutPlacement.anchor_item),
              },
            ]
          : [],
      };

      if (values.manual_order.trim()) {
        payload.manual_order = Number(values.manual_order);
      }
      if (isTravel) {
        payload.legs = legs.map(buildLegPayload);
      }

      await onSubmit(payload);
      setDirty(false);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save this plan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="surface-card form-card timeline-plan-form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <Field label="Type">
          <SelectInput
            ariaLabel="Type"
            options={ITEM_TYPES.map((type) => {
              const Icon = timelineTypeIcons[type];
              return {
                value: type,
                label: timelineTypeLabels[type],
                icon: <Icon size={16} strokeWidth={1.85} />,
              };
            })}
            value={values.type}
            onValueChange={(value) => updateField("type", value as TimelineItemType)}
          />
        </Field>
        <Field label="Custom title">
          <TextInput
            placeholder="Leave blank to use the smart title"
            value={values.title_override}
            onChange={(event) => updateField("title_override", event.target.value)}
          />
        </Field>

        {isTravel ? (
          <div className="field-full plan-leg-list">
            <div className="form-section-intro">
              <strong>Leg details</strong>
              <p>Route, provider, and reference live inside each leg. Shared notes, payment, and status stay below.</p>
            </div>
            {legs.map((leg, index) => (
              <section className="plan-leg-card" key={leg.client_id}>
                <div className="section-heading compact">
                  <h2>Leg {index + 1}</h2>
                  <div className="plan-leg-card-actions">
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Move leg ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => moveLeg(index, "up")}
                    >
                      <ArrowUp size={16} />
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Move leg ${index + 1} down`}
                      disabled={index === legs.length - 1}
                      onClick={() => moveLeg(index, "down")}
                    >
                      <ArrowDown size={16} />
                    </button>
                    {legs.length > 1 ? (
                      <button
                        className="icon-button"
                        type="button"
                        aria-label={`Delete leg ${index + 1}`}
                        onClick={() => {
                          setDirty(true);
                          setLegs((current) =>
                            resequenceLegs(current.filter((_, legIndex) => legIndex !== index)),
                          );
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div className="form-grid compact-grid">
                  <Field label="From">
                    <TextInput
                      value={leg.origin_name}
                      onChange={(event) => updateLeg(index, "origin_name", event.target.value)}
                    />
                  </Field>
                  <Field label="To">
                    <TextInput
                      value={leg.destination_name}
                      onChange={(event) => updateLeg(index, "destination_name", event.target.value)}
                    />
                  </Field>
                  <Field label="Be there at">
                    <DateTimeInput
                      value={leg.be_there_at}
                      onChange={(value) => updateLeg(index, "be_there_at", value)}
                    />
                  </Field>
                  <Field label="Departs at">
                    <DateTimeInput
                      value={leg.depart_at}
                      onChange={(value) => updateLeg(index, "depart_at", value)}
                    />
                  </Field>
                  <Field label="Arrives at">
                    <DateTimeInput
                      value={leg.arrive_at}
                      onChange={(value) => updateLeg(index, "arrive_at", value)}
                    />
                  </Field>
                  <Field label="Departure place">
                    <TextInput
                      value={leg.depart_location_name}
                      onChange={(event) =>
                        updateLeg(index, "depart_location_name", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Arrival place">
                    <TextInput
                      value={leg.arrive_location_name}
                      onChange={(event) =>
                        updateLeg(index, "arrive_location_name", event.target.value)
                      }
                    />
                  </Field>
                  <Field label="Maps URL">
                    <TextInput
                      value={leg.maps_url}
                      onChange={(event) => updateLeg(index, "maps_url", event.target.value)}
                    />
                  </Field>
                  <div className="field-pair-row field-full">
                    <Field label="Provider">
                      <TextInput
                        value={leg.provider_name}
                        onChange={(event) => updateLeg(index, "provider_name", event.target.value)}
                      />
                    </Field>
                    <Field label="Reference code">
                      <TextInput
                        value={leg.reference_code}
                        onChange={(event) => updateLeg(index, "reference_code", event.target.value)}
                      />
                    </Field>
                  </div>
                </div>
              </section>
            ))}
            <div className="form-actions inline-actions">
              <button
                className="button button-secondary"
                type="button"
                onClick={() => {
                  setDirty(true);
                  setLegs((current) => resequenceLegs([...current, blankLeg(current.length)]));
                }}
              >
                <Plus size={16} />
                Add leg
              </button>
              <button className="button button-secondary" type="button" onClick={addReturnLeg}>
                <RotateCcw size={16} />
                Add return leg
              </button>
            </div>
          </div>
        ) : null}

        {isStay ? (
          <>
            <PlanSectionCard
              title="Stay details"
              description="Shared place and booking info for both check-in and check-out."
            >
              <Field label="Stay name">
                <TextInput
                  value={values.location_name}
                  onChange={(event) => updateField("location_name", event.target.value)}
                />
              </Field>
              <Field label="Maps URL">
                <TextInput
                  value={values.maps_url}
                  onChange={(event) => updateField("maps_url", event.target.value)}
                />
              </Field>
              <div className="field-pair-row field-full">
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
              </div>
              <Field fullWidth label="Address">
                <TextareaInput
                  rows={3}
                  value={values.address}
                  onChange={(event) => updateField("address", event.target.value)}
                />
              </Field>
            </PlanSectionCard>
            <PlanSectionCard
              title="Check-in"
              description="Timing and arrival context for the start of the stay."
            >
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
              <Field
                label="Planned check-in"
                helpText={
                  values.start_at
                    ? "Exact time controls chronology."
                    : "Use placement to keep this stay in the right spot."
                }
              >
                <DateTimeInput value={values.start_at} onChange={(value) => updateField("start_at", value)} />
              </Field>
              <Field label="Be there at">
                <DateTimeInput
                  value={values.be_there_at}
                  onChange={(value) => updateField("be_there_at", value)}
                />
              </Field>
              <Field label="Check-in opens at">
                <DateTimeInput
                  value={values.check_in_opens_at}
                  onChange={(value) => updateField("check_in_opens_at", value)}
                />
              </Field>
              <Field label="Check-in until">
                <DateTimeInput
                  value={values.check_in_until_at}
                  onChange={(value) => updateField("check_in_until_at", value)}
                />
              </Field>
              <div className="field-full">
                <PlacementSection
                  title="Check-in placement"
                  placement={checkInPlacement}
                  onPlacementChange={(nextValue) => {
                    setDirty(true);
                    setCheckInPlacement(nextValue);
                  }}
                  candidates={checkInPlacementCandidates}
                  helperText={
                    values.start_at
                      ? "Exact time controls chronology."
                      : contextHints?.checkInPlacement ?? "Use placement to keep this stay in the right spot."
                  }
                />
              </div>
            </PlanSectionCard>
            <PlanSectionCard
              title="Check-out"
              description="Timing and departure context for leaving the stay."
            >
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
              <Field
                label="Planned check-out"
                helpText={
                  values.end_at
                    ? "Exact time controls chronology."
                    : "Use placement to keep this stay in the right spot."
                }
              >
                <DateTimeInput value={values.end_at} onChange={(value) => updateField("end_at", value)} />
              </Field>
              <Field label="Check-out by">
                <DateTimeInput
                  value={values.check_out_by_at}
                  onChange={(value) => updateField("check_out_by_at", value)}
                />
              </Field>
              <div className="field-full">
                <PlacementSection
                  title="Check-out placement"
                  placement={checkOutPlacement}
                  onPlacementChange={(nextValue) => {
                    setDirty(true);
                    setCheckOutPlacement(nextValue);
                  }}
                  candidates={checkOutPlacementCandidates}
                  helperText={
                    values.end_at
                      ? "Exact time controls chronology."
                      : contextHints?.checkOutPlacement ?? "Use placement to keep this stay in the right spot."
                  }
                />
              </div>
            </PlanSectionCard>
            {placementLoading ? (
              <div className="field-full placement-loading-note">
                <Search size={14} />
                Loading trip items for placement...
              </div>
            ) : null}
          </>
        ) : null}

        {isSimple ? (
          <>
            {isTransferLike ? (
              <>
                <Field label="From" helpText={contextHints?.transportFrom}>
                  <SelectInput
                    ariaLabel="From"
                    options={knownPlaceSelectOptions}
                    value={values.origin_item_id}
                    onValueChange={(value) => updateKnownPlace("origin", value)}
                  />
                </Field>
                <Field label="To" helpText={contextHints?.transportTo}>
                  <SelectInput
                    ariaLabel="To"
                    options={knownPlaceSelectOptions}
                    value={values.destination_item_id}
                    onValueChange={(value) => updateKnownPlace("destination", value)}
                  />
                </Field>
                <Field label="Custom from">
                  <TextInput
                    value={values.origin_name}
                    onChange={(event) => updateField("origin_name", event.target.value)}
                  />
                </Field>
                <Field label="Custom to">
                  <TextInput
                    value={values.destination_name}
                    onChange={(event) => updateField("destination_name", event.target.value)}
                  />
                </Field>
              </>
            ) : null}
            <Field label={isReminder ? "Due at" : "Start at"}>
              <DateTimeInput value={values.start_at} onChange={(value) => updateField("start_at", value)} />
            </Field>
            {!isReminder ? (
              <Field label="End at">
                <DateTimeInput value={values.end_at} onChange={(value) => updateField("end_at", value)} />
              </Field>
            ) : null}
            {!isReminder ? (
              <Field label="Be there at">
                <DateTimeInput
                  value={values.be_there_at}
                  onChange={(value) => updateField("be_there_at", value)}
                />
              </Field>
            ) : null}
            {showSharedLocation ? (
              <Field label={values.type === "restaurant" ? "Place" : "Location"}>
                <TextInput
                  value={values.location_name}
                  onChange={(event) => updateField("location_name", event.target.value)}
                />
              </Field>
            ) : null}
            {showSharedMaps ? (
              <Field label="Maps URL">
                <TextInput
                  value={values.maps_url}
                  onChange={(event) => updateField("maps_url", event.target.value)}
                />
              </Field>
            ) : null}
          </>
        ) : null}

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
        {showSharedProviderReference ? (
          <div className="field-pair-row field-full">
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
          </div>
        ) : null}
        {showCostDetails ? (
          <div className="field-pair-row field-full">
            <Field label="Cost amount">
              <TextInput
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
          </div>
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
        {!isStay ? (
          <Field label="Status">
            <SelectInput
              ariaLabel="Status"
              options={STATUS_OPTIONS}
              value={values.status}
              onValueChange={(value) => updateField("status", value)}
            />
          </Field>
        ) : null}
        <Field label="Manual order">
          <TextInput
            type="number"
            value={values.manual_order}
            onChange={(event) => updateField("manual_order", event.target.value)}
            placeholder="Auto"
          />
        </Field>
        {showSharedAddress ? (
          <Field fullWidth label="Address">
            <TextareaInput
              rows={3}
              value={values.address}
              onChange={(event) => updateField("address", event.target.value)}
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
      </div>
      {error ? <FormMessage>{error}</FormMessage> : null}
      <div className={`form-actions plan-form-actions ${footerAction ? "with-secondary-action" : ""}`}>
        {footerAction ? <div className="plan-form-secondary-action">{footerAction}</div> : null}
        <button className="button button-primary" disabled={submitting} type="submit">
          {submitting ? "Saving..." : submitLabel}
        </button>
      </div>
    </form>
  );
}
