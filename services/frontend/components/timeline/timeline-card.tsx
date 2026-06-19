"use client";

import Link from "next/link";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  ExternalLink,
  GripVertical,
  MapPinned,
  Ticket,
} from "lucide-react";
import { useState } from "react";

import type { TimelineItem, TimelineStatus } from "../../types";
import { buildTimelineActionRows, buildTimelineWindowNote } from "../../lib/timeline-action-language";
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

function normalizeText(value: string | null | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function buildSecondaryMeta(item: TimelineItem, includeTripTitle: boolean) {
  const titleText = normalizeText(item.display_title || item.title);
  const values: Array<{ key: string; kind: "text" | "trip"; value: string }> = [];

  if (includeTripTitle && item.trip_title) {
    values.push({ key: "trip", kind: "trip", value: item.trip_title });
  }

  if (item.location_name && !titleText.includes(normalizeText(item.location_name))) {
    values.push({ key: "location", kind: "text", value: item.location_name });
  }

  if (item.provider_name && !titleText.includes(normalizeText(item.provider_name))) {
    values.push({ key: "provider", kind: "text", value: item.provider_name });
  }

  if (item.reference_code) {
    values.push({ key: "reference", kind: "text", value: item.reference_code });
  }

  return values;
}

function buildExpandedDetails(item: TimelineItem) {
  const details: Array<{ key: string; label: string; value: string }> = [];

  if (item.provider_name) {
    details.push({ key: "provider", label: "Provider", value: item.provider_name });
  }

  if (item.reference_code) {
    details.push({ key: "reference", label: "Reference", value: item.reference_code });
  }

  if (item.address) {
    details.push({ key: "address", label: "Address", value: item.address });
  }

  if (item.description) {
    details.push({ key: "notes", label: "Notes", value: item.description });
  }

  return details;
}

type LinkedTravelRole = "departure" | "arrival" | null;

export function TimelineCard({
  item,
  tripId,
  showTripTitle = false,
  draggable = false,
  highlighted = false,
  past = false,
  linkedToNext = false,
  linkedTravelRole = null,
  expanded = false,
  onToggleExpand,
}: {
  item: TimelineItem;
  tripId?: string;
  showTripTitle?: boolean;
  draggable?: boolean;
  highlighted?: boolean;
  past?: boolean;
  linkedToNext?: boolean;
  linkedTravelRole?: LinkedTravelRole;
  expanded?: boolean;
  onToggleExpand?: () => void;
}) {
  const ItemIcon = timelineTypeIcons[item.type];
  const itemTypeLabel = timelineTypeLabels[item.type] ?? "Timeline item";
  const StatusIcon = statusIcon(item.status);
  const [typeTooltipOpen, setTypeTooltipOpen] = useState(false);
  const ticketUrl = item.primary_ticket_url ?? item.links.find((entry) => entry.link_type === "ticket")?.url;
  const ticketAttachment = item.primary_ticket_attachment;
  const detailsHref = `/trips/${tripId ?? item.trip}/timeline/${item.id}`;
  const tripHref = `/trips/${item.trip}`;
  const actualDateTime = item.start_at || item.end_at;
  const timelineTimes = buildTimelineActionRows(item, (value) => timeFormatter.format(new Date(value)));
  const primaryDateTime = item.be_there_at || actualDateTime || timelineTimes[0]?.timestamp;
  const dateLabel = primaryDateTime ? dateFormatter.format(new Date(primaryDateTime)) : "Open";
  const hasTimelineTimes = timelineTimes.length > 0;
  const hotelWindowNote =
    item.occurrence_kind === "check_out"
      ? null
      : buildTimelineWindowNote(item, (value) => timeFormatter.format(new Date(value)));
  const mapTarget = item.maps_url
    ? item.maps_url
    : item.location_name
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location_name)}`
      : null;
  const secondaryMeta = buildSecondaryMeta(item, showTripTitle).filter((entry) =>
    linkedTravelRole === "arrival" ? entry.key === "trip" || entry.key === "location" : true,
  );
  const showTicketAction = linkedTravelRole !== "arrival" && Boolean(ticketUrl || ticketAttachment);
  const showMapAction = linkedTravelRole !== "arrival" ? Boolean(mapTarget) : Boolean(mapTarget);
  const showDetailsAction = linkedTravelRole !== "arrival";
  const expandedDetails = buildExpandedDetails(item);
  const checklistPreview = item.checklist_items.slice(0, 3);
  const hiddenChecklistCount = Math.max(item.checklist_items.length - checklistPreview.length, 0);
  const hasExpandableDetails = Boolean(expandedDetails.length || checklistPreview.length);

  return (
    <article
      className={`timeline-card timeline-type-${item.type} ${highlighted ? "is-highlighted" : ""} ${past ? "is-past" : ""} ${linkedToNext ? "is-linked-to-next" : ""} ${linkedTravelRole ? `is-linked-travel-${linkedTravelRole}` : ""}`}
    >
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
              <h3>{item.display_title || item.title}</h3>
              <span className={`timeline-status-icon tone-${statusTone(item.status)}`} title={item.status}>
                <StatusIcon size={15} />
              </span>
            </div>
            {secondaryMeta.length ? (
              <div className="timeline-meta-line">
                {secondaryMeta.map((entry, index) => (
                  <span className="timeline-meta-fragment" key={`${item.id}-${entry.key}`}>
                    {index > 0 ? <span className="timeline-meta-separator">·</span> : null}
                    {entry.kind === "trip" ? (
                      <Link className="timeline-context-link inline" href={tripHref}>
                        {entry.value}
                      </Link>
                    ) : (
                      <span className="timeline-secondary-meta">{entry.value}</span>
                    )}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <div className="timeline-card-actions compact">
            {showTicketAction && ticketUrl ? (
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
            ) : showTicketAction && ticketAttachment ? (
              <a
                aria-label="Open ticket"
                className="timeline-icon-action"
                href={`/api/proxy/attachments/${ticketAttachment.id}/download/?inline=true`}
                rel="noreferrer"
                target="_blank"
                title="Ticket"
              >
                <Ticket size={16} />
              </a>
            ) : null}
            {showMapAction && mapTarget ? (
              <a
                aria-label="Open map"
                className="timeline-icon-action"
                href={mapTarget}
                rel="noreferrer"
                target="_blank"
                title="Map"
              >
                <MapPinned size={16} />
              </a>
            ) : null}
            {showDetailsAction ? (
              <Link aria-label="Open details" className="timeline-icon-action muted" href={detailsHref} title="Details">
                <ExternalLink size={16} />
              </Link>
            ) : null}
            {draggable ? (
              <span className="drag-handle compact" title="Drag to reorder">
                <GripVertical size={16} />
              </span>
            ) : null}
          </div>
        </div>

        {hotelWindowNote || item.checklist_open_count ? (
          <div className="timeline-card-bottom">
            {hotelWindowNote ? <span className="timeline-inline-meta">{hotelWindowNote}</span> : null}
            {item.checklist_open_count ? (
              <span className="timeline-inline-meta">{item.checklist_open_count} open</span>
            ) : null}
            {hasExpandableDetails ? (
              <button
                aria-expanded={expanded}
                className="timeline-expand-button"
                onClick={() => onToggleExpand?.()}
                type="button"
              >
                {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                {expanded ? "Less details" : "More details"}
              </button>
            ) : null}
          </div>
        ) : null}
        {!hotelWindowNote && !item.checklist_open_count && hasExpandableDetails ? (
          <div className="timeline-card-bottom timeline-card-bottom-details-only">
            <button
              aria-expanded={expanded}
              className="timeline-expand-button"
              onClick={() => onToggleExpand?.()}
              type="button"
            >
              {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              {expanded ? "Less details" : "More details"}
            </button>
          </div>
        ) : null}
        {expanded && hasExpandableDetails ? (
          <div className="timeline-expand-panel">
            {expandedDetails.length ? (
              <div className="timeline-expand-grid">
                {expandedDetails.map((detail) => (
                  <div
                    className={`timeline-expand-item ${detail.key === "address" || detail.key === "notes" ? "is-full" : ""}`}
                    key={`${item.id}-${detail.key}`}
                  >
                    <span className="timeline-expand-label">{detail.label}</span>
                    <p className="timeline-expand-value">{detail.value}</p>
                  </div>
                ))}
              </div>
            ) : null}
            {checklistPreview.length ? (
              <div className="timeline-checklist-preview">
                <span className="timeline-expand-label">Checklist</span>
                <div className="timeline-checklist-items">
                  {checklistPreview.map((entry) => (
                    <div
                      className={`timeline-checklist-item ${entry.is_done ? "is-done" : ""}`}
                      key={entry.id}
                    >
                      <span className="timeline-checklist-marker">{entry.is_done ? <Check size={12} /> : null}</span>
                      <span>{entry.text}</span>
                    </div>
                  ))}
                </div>
                {hiddenChecklistCount ? (
                  <span className="timeline-inline-meta">+{hiddenChecklistCount} more in details</span>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
