import { DISPLAY_LOCALE, formatDateTime } from "./formatters";
import type { TimelineItem } from "../types";

const timelineTimeFormatter = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
  hour: "numeric",
  minute: "2-digit",
});

type TimelineActionSource = {
  type: TimelineItem["type"];
  be_there_at?: TimelineItem["be_there_at"] | null;
  start_at?: TimelineItem["start_at"] | null;
  end_at?: TimelineItem["end_at"] | null;
  check_in_opens_at?: TimelineItem["check_in_opens_at"] | null;
  check_in_until_at?: TimelineItem["check_in_until_at"] | null;
  check_out_by_at?: TimelineItem["check_out_by_at"] | null;
  occurrence_kind?: TimelineItem["occurrence_kind"] | null;
  timezone?: TimelineItem["timezone"] | null;
};

export type TimelineActionTone = "warning" | "accent" | "neutral";

export type TimelineActionRow = {
  label: string;
  value: string;
  tone: TimelineActionTone;
  toneClass: string;
  timestamp: string;
  /**
   * The zone `value` was formatted in, so callers comparing two rows compare
   * the times a traveller actually reads. A flight's two ends sit in two zones,
   * and a span that crosses midnight only crosses it in one of them.
   */
  timeZone?: string | null;
};

function toneClassName(tone: TimelineActionTone) {
  if (tone === "warning") {
    return "warning-tone";
  }
  if (tone === "accent") {
    return "accent";
  }
  return "";
}

function buildRow(
  label: string,
  timestamp: string | null | undefined,
  tone: TimelineActionTone,
  formatValue: (value: string) => string,
) {
  if (!timestamp) {
    return null;
  }

  return {
    label,
    value: formatValue(timestamp),
    tone,
    toneClass: toneClassName(tone),
    timestamp,
  } satisfies TimelineActionRow;
}

function buildGenericRows(
  item: TimelineActionSource,
  formatValue: (value: string) => string,
) {
  return [
    buildRow("Be there", item.be_there_at, "warning", formatValue),
    buildRow("Starts at", item.start_at, "accent", formatValue),
    buildRow("Ends at", item.end_at, "neutral", formatValue),
  ];
}

export function buildTimelineActionRows(
  item: TimelineActionSource,
  formatValue: (value: string) => string = (value) => timelineTimeFormatter.format(new Date(value)),
) {
  const occurrenceKind = item.occurrence_kind ?? "legacy";

  let rows: Array<TimelineActionRow | null>;

  switch (occurrenceKind) {
    case "departure":
      rows = [
        buildRow("Be there", item.be_there_at, "warning", formatValue),
        buildRow("Departs", item.start_at, "accent", formatValue),
      ];
      break;
    case "arrival":
      rows = [
        buildRow(
          item.type === "flight" ? "Lands" : "Arrives",
          item.start_at,
          "neutral",
          formatValue,
        ),
      ];
      break;
    case "check_in":
      if (item.start_at) {
        rows = [
          buildRow("Check in by", item.be_there_at, "warning", formatValue),
          buildRow("Check in", item.start_at, "accent", formatValue),
        ];
      } else if (item.be_there_at) {
        rows = [buildRow("Be there", item.be_there_at, "warning", formatValue)];
      } else {
        rows = [
          buildRow("Check-in opens", item.check_in_opens_at, "neutral", formatValue),
          buildRow("Check-in until", item.check_in_until_at, "warning", formatValue),
        ];
      }
      break;
    case "check_out":
      rows = item.start_at
        ? [buildRow("Check out", item.start_at, "neutral", formatValue)]
        : [buildRow("Check-out by", item.check_out_by_at, "warning", formatValue)];
      break;
    case "transfer":
      rows = [
        buildRow("Ready by", item.be_there_at, "warning", formatValue),
        buildRow("Leaves", item.start_at, "accent", formatValue),
        buildRow("Arrives", item.end_at, "neutral", formatValue),
      ];
      break;
    case "reminder":
      rows = [buildRow("Due", item.start_at, "warning", formatValue)];
      break;
    case "event":
      if (item.type === "restaurant") {
        rows = [
          buildRow("Arrive by", item.be_there_at, "warning", formatValue),
          buildRow("Table at", item.start_at, "accent", formatValue),
          buildRow("Ends", item.end_at, "neutral", formatValue),
        ];
      } else {
        rows = [
          buildRow("Be there", item.be_there_at, "warning", formatValue),
          buildRow("Starts", item.start_at, "accent", formatValue),
          buildRow("Ends", item.end_at, "neutral", formatValue),
        ];
      }
      break;
    case "placeholder":
      rows = [];
      break;
    case "legacy":
    default:
      rows = buildGenericRows(item, formatValue);
      break;
  }

  return (rows.filter(Boolean) as TimelineActionRow[]).map(
    (row) => ({ ...row, timeZone: item.timezone ?? null }),
  );
}

export function buildPrimaryTimelineAction(
  item: TimelineActionSource,
  formatValue?: (value: string) => string,
) {
  return buildTimelineActionRows(item, formatValue)[0] ?? null;
}

export function buildTimelineWindowNote(
  item: TimelineActionSource,
  formatValue: (value: string) => string = (value) => formatDateTime(value),
) {
  if (item.occurrence_kind === "check_in") {
    if (item.check_in_opens_at && item.check_in_until_at) {
      return `Check-in open ${formatValue(item.check_in_opens_at)} to ${formatValue(item.check_in_until_at)}`;
    }
    if (item.check_in_opens_at) {
      return `Check-in opens ${formatValue(item.check_in_opens_at)}`;
    }
    if (item.check_in_until_at) {
      return `Check-in until ${formatValue(item.check_in_until_at)}`;
    }
  }

  if (item.occurrence_kind === "check_out" && item.check_out_by_at) {
    return `Check-out by ${formatValue(item.check_out_by_at)}`;
  }

  return null;
}
