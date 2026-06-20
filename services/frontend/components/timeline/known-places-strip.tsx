"use client";

import { ExternalLink, MapPinned } from "lucide-react";

import type { TimelineItem, TimelineItemType } from "../../types";
import { timelineTypeIcons, timelineTypeLabels } from "./timeline-meta";

type KnownPlaceType = Extract<TimelineItemType, "hotel" | "event" | "activity" | "restaurant" | "custom">;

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

export function KnownPlacesStrip({
  items,
  onSelectItem,
}: {
  items: TimelineItem[];
  onSelectItem: (itemId: string) => void;
}) {
  const knownPlaces = items.filter(isKnownPlace);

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
                  const title = item.display_title || item.title;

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
                          <span className="known-place-meta">
                            {typeLabel}
                            {item.location_name ? ` · ${item.location_name}` : ""}
                          </span>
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
