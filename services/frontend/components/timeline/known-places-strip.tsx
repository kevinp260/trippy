"use client";

import { ExternalLink, MapPinned } from "lucide-react";

import { buildCanonicalKnownPlaces } from "../../lib/known-places";
import type { TimelineItem, TimelineItemType } from "../../types";
import { timelineTypeIcons, timelineTypeLabels } from "./timeline-meta";

const knownPlaceGroups: Array<{
  heading: string;
  matches: (type: TimelineItemType) => boolean;
  key: string;
}> = [
  { key: "hotel", heading: "Stays", matches: (type) => type === "hotel" },
  { key: "event", heading: "Events", matches: (type) => type === "event" },
  { key: "restaurant", heading: "Meals", matches: (type) => type === "restaurant" },
  { key: "activity", heading: "Activities", matches: (type) => type === "activity" },
  { key: "custom", heading: "Other places", matches: (type) => type === "custom" },
  { key: "travel", heading: "Route places", matches: (type) => ["flight", "train", "bus"].includes(type) },
];

export function KnownPlacesStrip({
  items,
  onSelectItem,
}: {
  items: TimelineItem[];
  onSelectItem: (itemId: string) => void;
}) {
  const knownPlaces = buildCanonicalKnownPlaces(items);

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
        <p>Jump to the places already pinned into this trip.</p>
      </div>

      <div className="known-places-groups">
        {knownPlaceGroups.map((group) => {
          const groupItems = knownPlaces.filter((item) => group.matches(item.type));
          if (!groupItems.length) {
            return null;
          }

          return (
            <section className="known-place-group" aria-label={group.heading} key={group.key}>
              <h3>{group.heading}</h3>
              <div className="known-place-cards">
                {groupItems.map((place) => {
                  const Icon = timelineTypeIcons[place.type];
                  const typeLabel = timelineTypeLabels[place.type];

                  return (
                    <article className="known-place-card" key={place.id}>
                      <button
                        className="known-place-main"
                        onClick={() => onSelectItem(place.id)}
                        type="button"
                      >
                        <span className={`known-place-icon timeline-type-${place.type}`} aria-hidden="true">
                          <Icon size={16} />
                        </span>
                        <span className="known-place-copy">
                          <span className="known-place-title">{place.label}</span>
                          <span className="known-place-meta">{typeLabel}</span>
                        </span>
                      </button>
                      {place.mapsUrl ? (
                        <a
                          aria-label={`Open map for ${place.label}`}
                          className="known-place-map"
                          href={place.mapsUrl}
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
