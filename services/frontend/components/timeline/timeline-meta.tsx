"use client";

import type { LucideIcon } from "lucide-react";
import {
  Ban,
  BedDouble,
  BellRing,
  Bus,
  CalendarDays,
  CarFront,
  Check,
  Circle,
  Clock3,
  CreditCard,
  Footprints,
  HelpCircle,
  Plane,
  TrainFront,
  UtensilsCrossed,
} from "lucide-react";

import type { TimelineItemType, TimelinePaymentStatus, TimelineStatus } from "../../types";

export const timelineTypeIcons: Record<TimelineItemType, LucideIcon> = {
  flight: Plane,
  train: TrainFront,
  bus: Bus,
  hotel: BedDouble,
  event: CalendarDays,
  activity: Footprints,
  restaurant: UtensilsCrossed,
  transport: CarFront,
  reminder: BellRing,
  custom: Circle,
};

export const timelineTypeLabels: Record<TimelineItemType, string> = {
  flight: "Flight",
  train: "Train",
  bus: "Bus",
  hotel: "Hotel",
  event: "Event",
  activity: "Activity",
  restaurant: "Restaurant",
  transport: "Transport",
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
