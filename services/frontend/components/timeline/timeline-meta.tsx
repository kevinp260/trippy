"use client";

import type { LucideIcon } from "lucide-react";
import {
  Ban,
  BedDouble,
  BellRing,
  Bus,
  CalendarDays,
  Check,
  Circle,
  Clock3,
  CreditCard,
  Footprints,
  HelpCircle,
  Plane,
  Route,
  TrainFront,
  UtensilsCrossed,
} from "lucide-react";

import type {
  TimelineItemType,
  TimelineLocationCertainty,
  TimelinePaymentStatus,
  TimelineStatus,
} from "../../types";

export const orderedTimelineTypes: TimelineItemType[] = [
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

export const knownLocationTimelineTypes: readonly TimelineItemType[] = [
  "hotel",
  "event",
  "activity",
  "restaurant",
];

export const routeTimelineTypes: readonly TimelineItemType[] = [
  "flight",
  "train",
  "bus",
];

export const unknownTransferTimelineTypes: readonly TimelineItemType[] = [
  "transport",
];

export function timelineLocationCategory(type: TimelineItemType): TimelineLocationCertainty {
  if (knownLocationTimelineTypes.includes(type)) {
    return "known_location";
  }
  if (routeTimelineTypes.includes(type)) {
    return "route";
  }
  if (unknownTransferTimelineTypes.includes(type)) {
    return "unknown_transfer";
  }
  return "non_location";
}

export const timelineTypeIcons: Record<TimelineItemType, LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  hotel: BedDouble,
  event: CalendarDays,
  activity: Footprints,
  restaurant: UtensilsCrossed,
  transport: Route,
  reminder: BellRing,
  custom: Circle,
};

export const timelineTypeLabels: Record<TimelineItemType, string> = {
  flight: "Flight",
  train: "Train",
  bus: "Bus",
  hotel: "Stay",
  event: "Event",
  activity: "Activity",
  restaurant: "Meal",
  transport: "Transfer",
  reminder: "Reminder",
  custom: "Custom",
};

export const timelineStatusIcons: Record<TimelineStatus, LucideIcon> = {
  planned: Clock3,
  booked: Check,
  completed: Check,
  cancelled: Ban,
};

export const timelineStatusLabels: Record<TimelineStatus, string> = {
  planned: "Planned",
  booked: "Booked",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const timelinePaymentStatusIcons: Record<TimelinePaymentStatus, LucideIcon> = {
  unknown: HelpCircle,
  unpaid: CreditCard,
  partial: Clock3,
  paid: Check,
};

export const timelinePaymentStatusLabels: Record<TimelinePaymentStatus, string> = {
  unknown: "Unknown",
  unpaid: "Unpaid",
  partial: "Partial",
  paid: "Paid",
};
