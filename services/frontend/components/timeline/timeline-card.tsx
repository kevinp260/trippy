"use client";

import Link from "next/link";
import {
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Download,
  ExternalLink,
  GripVertical,
  Link2,
  MapPinned,
  Paperclip,
  Ticket,
  X,
} from "lucide-react";
import { useState } from "react";

import { useAuth } from "../layout/auth-provider";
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
  onItemPatched,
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
  onItemPatched?: (item: TimelineItem) => void;
}) {
  const { authorizedRequest } = useAuth();
  const ItemIcon = timelineTypeIcons[item.type];
  const itemTypeLabel = timelineTypeLabels[item.type] ?? "Timeline item";
  const StatusIcon = statusIcon(item.status);
  const [typeTooltipOpen, setTypeTooltipOpen] = useState(false);
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const availableLinks = [
    ...item.links.map((entry) => ({ ...entry, sourceLabel: "This moment" })),
    ...item.plan_links.map((entry) => ({ ...entry, sourceLabel: "Whole booking" })),
  ];
  const availableAttachments = [
    ...item.attachments.map((entry) => ({ ...entry, sourceLabel: "This moment" })),
    ...item.plan_attachments.map((entry) => ({ ...entry, sourceLabel: "Whole booking" })),
  ];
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
  const isLinkedArrival = linkedTravelRole === "arrival";
  const isStayOccurrence =
    item.type === "hotel"
    && (item.occurrence_kind === "check_in" || item.occurrence_kind === "check_out");
  const canToggleStatus = isStayOccurrence && item.trip_access_role !== "reader";
  const secondaryMeta = isLinkedArrival ? [] : buildSecondaryMeta(item, showTripTitle);
  const showMediaAction = !isLinkedArrival && Boolean(availableLinks.length || availableAttachments.length);
  const showMapAction = !linkedTravelRole && item.location_category !== "route" && Boolean(mapTarget);
  const showDetailsAction = !isLinkedArrival;
  const hasTopActions = Boolean(showMediaAction || showMapAction || showDetailsAction || draggable);
  const expandedDetails = buildExpandedDetails(item);
  const checklistPreview = item.checklist_items.slice(0, 3);
  const hiddenChecklistCount = Math.max(item.checklist_items.length - checklistPreview.length, 0);
  const hasExpandableDetails = !isLinkedArrival && Boolean(expandedDetails.length || checklistPreview.length);
  const statusToggleLabel =
    item.status === "completed"
      ? item.occurrence_kind === "check_in"
        ? "Check-in done"
        : "Check-out done"
      : item.occurrence_kind === "check_in"
        ? "Mark check-in done"
        : "Mark check-out done";

  async function toggleOccurrenceStatus() {
    if (!canToggleStatus || statusSaving) {
      return;
    }

    setStatusSaving(true);
    try {
      const updated = await authorizedRequest<TimelineItem>(`/timeline-items/${item.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          status: item.status === "completed" ? "planned" : "completed",
        }),
      });
      onItemPatched?.(updated);
    } finally {
      setStatusSaving(false);
    }
  }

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
              {!isLinkedArrival ? (
                <span className={`timeline-status-icon tone-${statusTone(item.status)}`} title={item.status}>
                  <StatusIcon size={15} />
                </span>
              ) : null}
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
          {hasTopActions ? (
            <div className="timeline-card-actions compact">
              {showMediaAction ? (
                <button
                  aria-label="Open links and files"
                  className="timeline-icon-action"
                  onClick={() => setMediaDialogOpen(true)}
                  title="Links and files"
                  type="button"
                >
                  <Ticket size={16} />
                </button>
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
          ) : null}
        </div>

        {hotelWindowNote || item.checklist_open_count || canToggleStatus ? (
          <div className="timeline-card-bottom">
            {hotelWindowNote ? <span className="timeline-inline-meta">{hotelWindowNote}</span> : null}
            {item.checklist_open_count ? (
              <span className="timeline-inline-meta">{item.checklist_open_count} open</span>
            ) : null}
            {canToggleStatus ? (
              <button
                className={`timeline-status-toggle ${item.status === "completed" ? "is-complete" : ""}`}
                disabled={statusSaving}
                onClick={() => void toggleOccurrenceStatus()}
                type="button"
              >
                <Check size={14} />
                {statusSaving ? "Saving..." : statusToggleLabel}
              </button>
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
        {!hotelWindowNote && !item.checklist_open_count && !canToggleStatus && hasExpandableDetails ? (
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
      {mediaDialogOpen ? (
        <div
          aria-label="Links and files"
          aria-modal="true"
          className="confirm-modal-overlay timeline-media-overlay"
          onClick={() => setMediaDialogOpen(false)}
          role="dialog"
        >
          <div
            className="confirm-modal-card surface-card timeline-media-card"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="timeline-media-header">
              <div>
                <h3>Links and files</h3>
                <p>
                  {availableLinks.length} link{availableLinks.length === 1 ? "" : "s"} and {availableAttachments.length} file{availableAttachments.length === 1 ? "" : "s"} for this item.
                </p>
              </div>
              <button
                aria-label="Close links and files"
                className="icon-button"
                onClick={() => setMediaDialogOpen(false)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>
            {availableLinks.length ? (
              <section className="timeline-media-section">
                <h4>Links</h4>
                <div className="timeline-media-list">
                  {availableLinks.map((entry) => (
                    <a
                      className="timeline-media-item"
                      href={entry.url}
                      key={`link-${entry.id}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <span className="timeline-media-icon">
                        <Link2 size={16} />
                      </span>
                      <span className="timeline-media-copy">
                        <strong>{entry.label}</strong>
                        <span>{entry.link_type.replaceAll("_", " ")} · {entry.sourceLabel}</span>
                      </span>
                      <ExternalLink size={14} />
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
            {availableAttachments.length ? (
              <section className="timeline-media-section">
                <h4>Files</h4>
                <div className="timeline-media-list">
                  {availableAttachments.map((entry) => (
                    <a
                      className="timeline-media-item"
                      href={`/api/proxy/attachments/${entry.id}/download/?inline=true`}
                      key={`attachment-${entry.id}`}
                      rel="noreferrer"
                      target="_blank"
                    >
                      <span className="timeline-media-icon">
                        <Paperclip size={16} />
                      </span>
                      <span className="timeline-media-copy">
                        <strong>{entry.original_filename}</strong>
                        <span>{entry.attachment_type.replaceAll("_", " ")} · {entry.sourceLabel}</span>
                      </span>
                      <Download size={14} />
                    </a>
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        </div>
      ) : null}
    </article>
  );
}
