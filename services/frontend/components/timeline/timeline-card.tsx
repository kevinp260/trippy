"use client";

import Link from "next/link";
import {
  Ban,
  Check,
  Clock3,
  ExternalLink,
  GripVertical,
  MapPinned,
  Ticket,
} from "lucide-react";
import { useState } from "react";

import type { TimelineItem, TimelineStatus } from "../../types";
import { timelineTypeIcons, timelineTypeLabels } from "./timeline-meta";

const dateFormatter = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en", {
  hour: "numeric",
  minute: "2-digit",
});

function statusTone(status: TimelineStatus) {
  if (status === "completed") {
    return "success";
  }
  if (status === "cancelled") {
    return "danger";
  }
  if (status === "booked") {
    return "accent";
  }
  return "neutral";
}

function statusIcon(status: TimelineStatus) {
  if (status === "completed" || status === "booked") {
    return Check;
  }
  if (status === "cancelled") {
    return Ban;
  }
  return Clock3;
}

function timelineTimeToneClass(label: string | null) {
  if (label === "Be there") {
    return "warning-tone";
  }
  if (label === "Starts at") {
    return "accent";
  }
  return "";
}

export function TimelineCard({
  item,
  tripId,
  showTripTitle = false,
  draggable = false,
  highlighted = false,
  past = false,
}: {
  item: TimelineItem;
  tripId?: string;
  showTripTitle?: boolean;
  draggable?: boolean;
  highlighted?: boolean;
  past?: boolean;
}) {
  const ItemIcon = timelineTypeIcons[item.type];
  const itemTypeLabel = timelineTypeLabels[item.type] ?? "Timeline item";
  const StatusIcon = statusIcon(item.status);
  const [typeTooltipOpen, setTypeTooltipOpen] = useState(false);
  const ticketUrl = item.links.find((entry) => entry.link_type === "ticket")?.url;
  const detailsHref = `/trips/${tripId ?? item.trip}/timeline/${item.id}`;
  const tripHref = `/trips/${item.trip}`;
  const actualDateTime = item.start_at || item.end_at;
  const primaryDateTime = item.be_there_at || actualDateTime;
  const dateLabel = primaryDateTime ? dateFormatter.format(new Date(primaryDateTime)) : "Open";
  const beThereTime = item.be_there_at ? timeFormatter.format(new Date(item.be_there_at)) : null;
  const startTime = item.start_at ? timeFormatter.format(new Date(item.start_at)) : null;
  const endTime = item.end_at ? timeFormatter.format(new Date(item.end_at)) : null;
  const hasTimelineTimes = Boolean(beThereTime || startTime || endTime);
  const primaryTimeLabel = beThereTime ? "Be there" : startTime ? "Starts at" : endTime ? "Ends at" : null;
  const primaryTimeValue = beThereTime ?? startTime ?? endTime;
  const secondaryTimeLabel = beThereTime ? (startTime ? "Starts at" : endTime ? "Ends at" : null) : startTime && endTime ? "Ends at" : null;
  const secondaryTimeValue = beThereTime ? (startTime ?? endTime) : startTime && endTime ? endTime : null;
  const tertiaryTimeLabel = beThereTime && startTime && endTime ? "Ends at" : null;
  const tertiaryTimeValue = beThereTime && startTime && endTime ? endTime : null;
  const timelineTimes = [
    primaryTimeLabel && primaryTimeValue
      ? { label: primaryTimeLabel, value: primaryTimeValue, toneClass: timelineTimeToneClass(primaryTimeLabel) }
      : null,
    secondaryTimeLabel && secondaryTimeValue
      ? { label: secondaryTimeLabel, value: secondaryTimeValue, toneClass: timelineTimeToneClass(secondaryTimeLabel) }
      : null,
    tertiaryTimeLabel && tertiaryTimeValue
      ? { label: tertiaryTimeLabel, value: tertiaryTimeValue, toneClass: timelineTimeToneClass(tertiaryTimeLabel) }
      : null,
  ].filter(Boolean) as Array<{ label: string; value: string; toneClass: string }>;
  const mapTarget = item.maps_url
    ? item.maps_url
    : item.location_name
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`
      : null;

  return (
    <article className={`timeline-card ${highlighted ? "is-highlighted" : ""} ${past ? "is-past" : ""}`}>
      <div className="timeline-rail">
        <div className="timeline-marker-date">{dateLabel}</div>
        <button
          aria-label={itemTypeLabel}
          className="timeline-marker-dot timeline-marker-button"
          type="button"
          onBlur={() => setTypeTooltipOpen(false)}
          onClick={() => setTypeTooltipOpen((current) => !current)}
          onFocus={() => setTypeTooltipOpen(true)}
          onMouseEnter={() => setTypeTooltipOpen(true)}
          onMouseLeave={() => setTypeTooltipOpen(false)}
        >
          <ItemIcon size={16} />
          <span
            className={`timeline-marker-tooltip ${typeTooltipOpen ? "is-visible" : ""}`}
            role="tooltip"
          >
            {itemTypeLabel}
          </span>
        </button>
        <div className="timeline-marker-times">
          {hasTimelineTimes ? (
            timelineTimes.map((time) => (
              <div className={`timeline-marker-time ${time.toneClass}`} key={`${item.id}-${time.label}`}>
                <span className={`timeline-marker-time-label ${time.toneClass}`}>{time.label}</span>
                <span className={`timeline-marker-time-value ${time.toneClass}`}>{time.value}</span>
              </div>
            ))
          ) : (
            <div className="timeline-marker-time timeline-marker-time-empty">TBD</div>
          )}
        </div>
      </div>

      <div className="timeline-card-body">
        <div className="timeline-card-top">
          <div className="timeline-card-copy">
            <div className="timeline-title-row">
              <h3>{item.title}</h3>
              <span className={`timeline-status-icon tone-${statusTone(item.status)}`} title={item.status}>
                <StatusIcon size={15} />
              </span>
            </div>
            {showTripTitle ? (
              <Link className="timeline-context-link" href={tripHref}>
                {item.trip_title}
              </Link>
            ) : null}
          </div>
          <div className="timeline-card-actions compact">
            {ticketUrl ? (
              <a
                aria-label="Open ticket"
                className="timeline-icon-action"
                href={ticketUrl}
                rel="noreferrer"
                target="_blank"
                title="Ticket"
              >
                <Ticket size={16} />
              </a>
            ) : null}
            <Link aria-label="Open details" className="timeline-icon-action muted" href={detailsHref} title="Details">
              <ExternalLink size={16} />
            </Link>
            {draggable ? (
              <span className="drag-handle compact" title="Drag to reorder">
                <GripVertical size={16} />
              </span>
            ) : null}
          </div>
        </div>

        <div className="timeline-card-bottom">
          {mapTarget ? (
            <a className="timeline-location-button" href={mapTarget} rel="noreferrer" target="_blank">
              <MapPinned size={15} />
              <span>{item.location_name || "Open map"}</span>
            </a>
          ) : null}
          {item.checklist_open_count ? (
            <span className="timeline-inline-meta">{item.checklist_open_count} open</span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
