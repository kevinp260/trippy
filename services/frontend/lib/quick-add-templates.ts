import { formatDateTime } from "./formatters";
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

export function buildQuickAddPreset(
  template: QuickAddTemplate,
  overview: TripOverviewResponse | null,
): {
  initialValues: TimelinePlanFormInitialValues;
  initialPlacements?: TimelinePlanFormInitialPlacements;
  contextHints?: TimelinePlanFormContextHints;
} {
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
