import { formatDateTime, formatDateTimeInput } from "./formatters";
import type {
  TimelineItem,
  TimelineItemType,
  TimelineOccurrencePlacement,
  TripOverviewResponse,
} from "../types";

export type QuickAddTemplate =
  | "scratch"
  | "flight"
  | "train"
  | "bus"
  | "hotel"
  | "transport"
  | "activity"
  | "restaurant"
  | "event"
  | "reminder";

export type TimelinePlanFormInitialValues = {
  type?: TimelineItemType;
  origin_name?: string;
  destination_name?: string;
  /** A `datetime-local` value in the browser's zone, as the form edits it. */
  start_at?: string;
  origin_item_id?: string;
  destination_item_id?: string;
};

/** Saved places (by place id) to preselect in the endpoint fields. */
export type TimelinePlanFormInitialPlaces = {
  origin?: string;
  destination?: string;
};

/** The two timeline items a gap sits between, from the trip page's gap row. */
export type QuickAddGap = {
  afterId: string;
  beforeId: string | null;
};

export type TimelinePlanFormInitialPlacementValue = {
  mode: TimelineOccurrencePlacement["mode"];
  anchor_item: string;
  search: string;
};

export type TimelinePlanFormInitialPlacements = {
  checkIn?: TimelinePlanFormInitialPlacementValue;
  checkOut?: TimelinePlanFormInitialPlacementValue;
};

export type TimelinePlanFormContextHints = {
  transportFrom?: string;
  transportTo?: string;
  checkInPlacement?: string;
  checkOutPlacement?: string;
};

type TemplateContext = {
  previousItem: TimelineItem | null;
  nextItem: TimelineItem | null;
  previousLocationItem: TimelineItem | null;
  nextLocationItem: TimelineItem | null;
};

export const QUICK_ADD_TEMPLATES: Array<{
  value: QuickAddTemplate;
  label: string;
}> = [
  { value: "flight", label: "Flight" },
  { value: "train", label: "Train" },
  { value: "bus", label: "Bus" },
  { value: "hotel", label: "Stay" },
  { value: "transport", label: "Transfer" },
  { value: "activity", label: "Activity" },
  { value: "restaurant", label: "Meal" },
  { value: "event", label: "Event" },
  { value: "reminder", label: "Reminder" },
  { value: "scratch", label: "Custom" },
];

function displayTitle(item: TimelineItem) {
  return item.display_title || item.title;
}

function bestLocation(item: TimelineItem) {
  return item.destination_name || item.origin_name || item.location_name || null;
}

function isUsableItem(item: TimelineItem | null) {
  return Boolean(item);
}

function isUsableLocationItem(item: TimelineItem | null) {
  return Boolean(item && bestLocation(item));
}

function findPrevious(
  items: TimelineItem[],
  startIndex: number,
  predicate: (item: TimelineItem) => boolean,
) {
  for (let index = startIndex; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return items[index];
    }
  }
  return null;
}

function findNext(
  items: TimelineItem[],
  startIndex: number,
  predicate: (item: TimelineItem) => boolean,
) {
  for (let index = startIndex; index < items.length; index += 1) {
    if (predicate(items[index])) {
      return items[index];
    }
  }
  return null;
}

function buildTemplateContext(overview: TripOverviewResponse | null): TemplateContext {
  const items = overview?.items ?? [];
  if (!items.length) {
    return {
      previousItem: null,
      nextItem: null,
      previousLocationItem: null,
      nextLocationItem: null,
    };
  }

  const nextUpcomingId = overview?.summary?.next_upcoming_item?.id ?? null;
  const nextUpcomingIndex = nextUpcomingId ? items.findIndex((item) => item.id === nextUpcomingId) : -1;

  if (nextUpcomingIndex >= 0) {
    return {
      previousItem: findPrevious(items, nextUpcomingIndex - 1, () => true),
      nextItem: items[nextUpcomingIndex],
      previousLocationItem: findPrevious(items, nextUpcomingIndex - 1, (item) => isUsableLocationItem(item)),
      nextLocationItem: findNext(items, nextUpcomingIndex, (item) => isUsableLocationItem(item)),
    };
  }

  return {
    previousItem: findPrevious(items, items.length - 1, (item) => isUsableItem(item)),
    nextItem: null,
    previousLocationItem: findPrevious(items, items.length - 1, (item) => isUsableLocationItem(item)),
    nextLocationItem: null,
  };
}

function placementValueFor(item: TimelineItem | null): TimelinePlanFormInitialPlacementValue | undefined {
  if (!item) {
    return undefined;
  }

  return {
    mode: "pin_after",
    anchor_item: item.id,
    search: displayTitle(item),
  };
}

function placementValueBefore(item: TimelineItem | null): TimelinePlanFormInitialPlacementValue | undefined {
  if (!item) {
    return undefined;
  }

  return {
    mode: "pin_before",
    anchor_item: item.id,
    search: displayTitle(item),
  };
}

/** Where an item leaves you: the far end of a ride, else its own place. */
function endPlaceId(item: TimelineItem) {
  return item.destination_place || item.place || null;
}

/** Where an item starts from: the near end of a ride, else its own place. */
function startPlaceId(item: TimelineItem) {
  return item.origin_place || item.place || null;
}

/**
 * The gap's start, read the way the backend measures it: the earlier item's
 * end, else its start or be-there time.
 */
function gapStart(item: TimelineItem) {
  return item.end_at || item.start_at || item.be_there_at || null;
}

/**
 * A preset for filling a gap between two timeline items.
 *
 * The gap row used to open the form with only a type, so planning the ride
 * from the airport to the hotel meant typing both places and the time again.
 * A transfer gets both ends, linked to the two items; an activity gets the
 * time the gap opens. Neither is pinned: the form stays fully editable.
 */
function buildGapPreset(
  template: "transport" | "activity",
  overview: TripOverviewResponse | null,
  gap: QuickAddGap,
): ReturnType<typeof buildQuickAddPreset> | null {
  const items = overview?.items ?? [];
  const after = items.find((item) => item.id === gap.afterId);
  if (!after) return null;
  const before = gap.beforeId ? items.find((item) => item.id === gap.beforeId) ?? null : null;
  const start = gapStart(after);
  const startValue = start ? formatDateTimeInput(start) : undefined;

  if (template === "activity") {
    return {
      initialValues: { type: "activity", start_at: startValue },
    };
  }

  const fromValue = bestLocation(after) ?? "";
  const toValue = before ? bestLocation(before) ?? "" : "";
  return {
    initialValues: {
      type: "transport",
      start_at: startValue,
      origin_name: fromValue,
      destination_name: toValue,
      origin_item_id: after.id,
      destination_item_id: before?.id,
    },
    initialPlaces: {
      origin: endPlaceId(after) ?? undefined,
      destination: before ? startPlaceId(before) ?? undefined : undefined,
    },
  };
}

export function buildQuickAddPreset(
  template: QuickAddTemplate,
  overview: TripOverviewResponse | null,
  gap?: QuickAddGap | null,
): {
  initialValues: TimelinePlanFormInitialValues;
  initialPlacements?: TimelinePlanFormInitialPlacements;
  initialPlaces?: TimelinePlanFormInitialPlaces;
  contextHints?: TimelinePlanFormContextHints;
} {
  if (gap && (template === "transport" || template === "activity")) {
    const preset = buildGapPreset(template, overview, gap);
    if (preset) return preset;
  }
  const context = buildTemplateContext(overview);

  if (template === "scratch") {
    return {
      initialValues: { type: "custom" },
    };
  }

  if (template === "flight" || template === "train" || template === "bus" || template === "event" || template === "activity" || template === "restaurant" || template === "reminder") {
    return {
      initialValues: { type: template },
    };
  }

  if (template === "hotel") {
    return {
      initialValues: { type: "hotel" },
      initialPlacements: {
        checkIn: placementValueFor(context.previousItem),
        checkOut: placementValueBefore(context.nextItem),
      },
      contextHints: {
        checkInPlacement: context.previousItem
          ? `Pinned after ${displayTitle(context.previousItem)}`
          : undefined,
        checkOutPlacement: context.nextItem
          ? `Pinned before ${displayTitle(context.nextItem)}`
          : undefined,
      },
    };
  }

  if (template === "transport") {
    const fromValue = context.previousLocationItem ? bestLocation(context.previousLocationItem) ?? "" : "";
    const toValue = context.nextLocationItem ? bestLocation(context.nextLocationItem) ?? "" : "";

    return {
      initialValues: {
        type: "transport",
        origin_name: fromValue,
        destination_name: toValue,
      },
      contextHints: {
        transportFrom: fromValue ? `Suggested from nearby timeline items.` : undefined,
        transportTo: toValue ? `Suggested from nearby timeline items.` : undefined,
      },
    };
  }

  return {
    initialValues: {},
  };
}

export function buildQuickAddSummary(overview: TripOverviewResponse | null) {
  const nextItem = overview?.summary?.next_upcoming_item;
  if (!nextItem) {
    return null;
  }

  return {
    label: nextItem.title,
    detail: nextItem.be_there_at || nextItem.start_at || nextItem.end_at
      ? formatDateTime(nextItem.be_there_at || nextItem.start_at || nextItem.end_at)
      : "Time still open",
  };
}
