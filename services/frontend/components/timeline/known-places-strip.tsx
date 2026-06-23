"use client";

import { ExternalLink, MapPinned } from "lucide-react";

import type { TimelineItem, TimelineItemType } from "../../types";
import { timelineTypeIcons, timelineTypeLabels } from "./timeline-meta";

type KnownPlaceType = Extract<TimelineItemType, "hotel" | "event" | "activity" | "restaurant" | "custom">;

type KnownPlaceEntry = TimelineItem & { type: KnownPlaceType };

const knownPlaceGroups: Array<{ type: KnownPlaceType; heading: string }> = [
  { type: "hotel", heading: "Stays" },
  { type: "event", heading: "Events" },
  { type: "restaurant", heading: "Meals" },
  { type: "activity", heading: "Activities" },
  { type: "custom", heading: "Other places" },
];

function isKnownPlace(item: TimelineItem): item is TimelineItem & { type: KnownPlaceType } {
  if (["hotel", "event", "activity", "restaurant"].includes(item.type)) {
    return true;
  }

  return item.type === "custom" && Boolean(item.location_name || item.maps_url);
}

function getKnownPlaceKey(item: KnownPlaceEntry) {
  return item.plan ?? item.id;
}

function preferKnownPlaceRepresentative(current: KnownPlaceEntry, candidate: KnownPlaceEntry) {
  if (current.type !== candidate.type) {
    return current;
  }

  if (current.type === "hotel") {
    if (candidate.occurrence_kind === "check_in" && current.occurrence_kind !== "check_in") {
      return candidate;
    }
    if (current.occurrence_kind === "check_in" && candidate.occurrence_kind !== "check_in") {
      return current;
    }
  }

  return candidate.sequence < current.sequence ? candidate : current;
}

function buildKnownPlaceTitle(item: KnownPlaceEntry) {
  if (item.type === "hotel" && item.location_name) {
    return item.location_name;
  }

  return item.display_title || item.title;
}

function buildKnownPlaceMeta(item: KnownPlaceEntry, typeLabel: string, title: string) {
  if (!item.location_name || item.location_name === title) {
    return typeLabel;
  }

  return `${typeLabel} · ${item.location_name}`;
}

export function KnownPlacesStrip({
  items,
  onSelectItem,
}: {
  items: TimelineItem[];
  onSelectItem: (itemId: string) => void;
}) {
  const knownPlaces = items
    .filter(isKnownPlace)
    .reduce<KnownPlaceEntry[]>((entries, item) => {
      const existingIndex = entries.findIndex((entry) => getKnownPlaceKey(entry) === getKnownPlaceKey(item));
      if (existingIndex === -1) {
        entries.push(item);
        return entries;
      }

      entries[existingIndex] = preferKnownPlaceRepresentative(entries[existingIndex], item);
      return entries;
    }, []);

  if (!knownPlaces.length) {
    return null;
  }

  return (
    <section className="surface-card known-places-strip" aria-labelledby="known-places-heading">
      <div className="known-places-header">
        <div>
          <p className="eyebrow">Quick access</p>
          <h2 id="known-places-heading">Known places</h2>
        </div>
        <p>Jump to stays, events, meals, and activities with saved places.</p>
      </div>

      <div className="known-places-groups">
        {knownPlaceGroups.map((group) => {
          const groupItems = knownPlaces.filter((item) => item.type === group.type);
          if (!groupItems.length) {
            return null;
          }

          return (
            <section className="known-place-group" aria-label={group.heading} key={group.type}>
              <h3>{group.heading}</h3>
              <div className="known-place-cards">
                {groupItems.map((item) => {
                  const Icon = timelineTypeIcons[item.type];
                  const typeLabel = timelineTypeLabels[item.type];
                  const title = buildKnownPlaceTitle(item);
                  const meta = buildKnownPlaceMeta(item, typeLabel, title);

                  return (
                    <article className="known-place-card" key={item.id}>
                      <button
                        className="known-place-main"
                        onClick={() => onSelectItem(item.id)}
                        type="button"
                      >
                        <span className={`known-place-icon timeline-type-${item.type}`} aria-hidden="true">
                          <Icon size={16} />
                        </span>
                        <span className="known-place-copy">
                          <span className="known-place-title">{title}</span>
                          <span className="known-place-meta">{meta}</span>
                        </span>
                      </button>
                      {item.maps_url ? (
                        <a
                          aria-label={`Open map for ${title}`}
                          className="known-place-map"
                          href={item.maps_url}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <MapPinned size={15} />
                          <span>Map</span>
                          <ExternalLink size={12} />
                        </a>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </section>
  );
}
