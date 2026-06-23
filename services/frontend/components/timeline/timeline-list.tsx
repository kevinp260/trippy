import { useEffect, useState } from "react";

import type { TimelineItem } from "../../types";
import { EmptyState } from "../ui/empty-state";
import { TimelineCard } from "./timeline-card";
import { TravelConnector } from "./travel-connector";
import { buildLinkedTravelPair } from "./travel-pairs";
import { TimelineGap } from "./timeline-gap";

export function TimelineList({
  tripId,
  items,
  canCreate = true,
  draggable = false,
  reorderSaving = false,
  showTripTitle = false,
  onReorder,
  emptyStateDescription = "Start by adding your first flight, train, hotel, or event.",
  highlightedItemId = null,
  enableTravelPairs = false,
  onItemPatched,
}: {
  tripId?: string;
  items: TimelineItem[];
  canCreate?: boolean;
  draggable?: boolean;
  reorderSaving?: boolean;
  showTripTitle?: boolean;
  onReorder?: (nextIds: string[]) => Promise<boolean> | boolean;
  emptyStateDescription?: string;
  highlightedItemId?: string | null;
  enableTravelPairs?: boolean;
  onItemPatched?: (item: TimelineItem) => void;
}) {
  const [displayItems, setDisplayItems] = useState(items);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const allowReorder = draggable && Boolean(onReorder);
  const renderedItems = displayItems;

  useEffect(() => {
    setDisplayItems(items);
    setExpandedItemId((current) => (items.some((item) => item.id === current) ? current : null));
  }, [items]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  if (!items.length) {
    return (
      <EmptyState
        title="No timeline items yet"
        description={emptyStateDescription}
        actionLabel={canCreate && tripId ? "Add timeline item" : undefined}
        actionHref={canCreate && tripId ? `/trips/${tripId}/timeline/new` : undefined}
      />
    );
  }

  async function moveItem(fromId: string, toId: string) {
    if (!allowReorder || !onReorder || fromId === toId) {
      return;
    }

    const fromIndex = displayItems.findIndex((item) => item.id === fromId);
    const toIndex = displayItems.findIndex((item) => item.id === toId);
    if (fromIndex < 0 || toIndex < 0) {
      return;
    }

    const nextItems = [...displayItems];
    const [movedItem] = nextItems.splice(fromIndex, 1);
    nextItems.splice(toIndex, 0, movedItem);
    setDisplayItems(nextItems);
    const accepted = await onReorder(nextItems.map((item) => item.id));
    if (accepted === false) {
      setDisplayItems(items);
    }
  }

  const nextItemIndex = renderedItems.findIndex((item) => {
    const anchor = item.be_there_at || item.start_at || item.end_at;
    return anchor ? new Date(anchor).getTime() > now : false;
  });

  function isPastItem(item: TimelineItem) {
    const anchor = item.end_at || item.start_at || item.be_there_at;
    return anchor ? new Date(anchor).getTime() < now : false;
  }

  function handleItemPatched(updatedItem: TimelineItem) {
    setDisplayItems((current) =>
      current.map((entry) => (entry.id === updatedItem.id ? updatedItem : entry)),
    );
    onItemPatched?.(updatedItem);
  }

  return (
    <div className="timeline-list">
      {renderedItems.map((item, index) => (
        (() => {
          const linkedTravelWithPrevious =
            enableTravelPairs && index > 0
              ? buildLinkedTravelPair(renderedItems[index - 1], item)
              : null;
          const linkedTravelPair =
            enableTravelPairs && index < renderedItems.length - 1
              ? buildLinkedTravelPair(item, renderedItems[index + 1])
              : null;
          const linkedTravelRole = linkedTravelWithPrevious
            ? "arrival"
            : linkedTravelPair
              ? "departure"
              : null;
          const listItemClasses = [
            "timeline-list-item",
            allowReorder ? "draggable" : "",
            linkedTravelRole === "arrival" ? "is-linked-travel-arrival-item" : "",
            linkedTravelRole === "departure" ? "is-linked-travel-departure-item" : "",
          ]
            .filter(Boolean)
            .join(" ");

          return (
            <div
              className={listItemClasses}
              draggable={allowReorder && !reorderSaving}
              id={`timeline-item-${item.id}`}
              key={item.id}
              onDragEnd={() => setDraggingId(null)}
              onDragOver={(event) => {
                if (!allowReorder || reorderSaving || !draggingId) {
                  return;
                }
                event.preventDefault();
              }}
              onDragStart={() => setDraggingId(item.id)}
              onDrop={(event) => {
                event.preventDefault();
                if (!draggingId || reorderSaving) {
                  return;
                }
                void moveItem(draggingId, item.id);
                setDraggingId(null);
              }}
            >
              {nextItemIndex === index ? <div className="timeline-now-marker">Now</div> : null}
              <TimelineCard
                draggable={allowReorder}
                expanded={expandedItemId === item.id}
                highlighted={highlightedItemId === item.id}
                item={item}
                linkedToNext={Boolean(linkedTravelPair)}
                linkedTravelRole={linkedTravelRole}
                onItemPatched={handleItemPatched}
                onToggleExpand={() =>
                  setExpandedItemId((current) => (current === item.id ? null : item.id))
                }
                past={isPastItem(item)}
                showTripTitle={showTripTitle}
                tripId={tripId}
              />
              {!allowReorder && linkedTravelPair ? (
                <TravelConnector text={linkedTravelPair.durationText} />
              ) : null}
              {!allowReorder && !linkedTravelPair && item.gap_after ? (
                <TimelineGap label={item.gap_after.label} text={item.gap_after.text} />
              ) : null}
            </div>
          );
        })()
      ))}
      {nextItemIndex === -1 ? <div className="timeline-now-marker timeline-now-marker-tail">Now</div> : null}
    </div>
  );
}
