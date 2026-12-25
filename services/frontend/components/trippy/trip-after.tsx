"use client";

import { ImageIcon, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { DISPLAY_LOCALE } from "../../lib/formatters";
import type { MediaAsset, PaginatedResponse, TimelineItem, Trip } from "../../types";
import { LinkButton, Mosaic, Section, Stat, StatePanel, Stats } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { daysUntil } from "./data";
import { MediaViewer, memoryLabel } from "./media-viewer";
import { groupByDay } from "./memory-days";
import styles from "./plan-screens.module.css";

/** The pictures of a finished trip. Null until they are known, or while it is not finished. */
export function useTripPhotos(trip: Trip | null, finished: boolean) {
  const { authorizedRequest } = useAuth();
  const [photos, setPhotos] = useState<MediaAsset[] | null>(null);
  const id = trip?.id;

  useEffect(() => {
    setPhotos(null);
    if (!id || !finished) return undefined;
    let cancelled = false;
    void authorizedRequest<PaginatedResponse<MediaAsset>>(`/trips/${id}/media/?page_size=100`)
      .then((response) => { if (!cancelled) setPhotos(response.results.filter((item) => item.processing_status === "ready")); })
      // Without a connection the plan still opens, only without its pictures.
      .catch(() => { if (!cancelled) setPhotos([]); });
    return () => { cancelled = true; };
  }, [authorizedRequest, finished, id]);

  const cover = useMemo(() => {
    const pictures = (photos ?? []).filter((item) => item.media_type === "photo");
    const wide = pictures.find((item) => (item.width ?? 0) >= (item.height ?? 1));
    const chosen = wide ?? pictures[0];
    return trip?.cover_image ?? (chosen ? `/api/proxy/media/${chosen.id}/download/` : null);
  }, [photos, trip?.cover_image]);

  return { photos, cover };
}

/** What the plans came to, when all of them were in the trip's own currency. */
function spent(items: readonly TimelineItem[], currency: string) {
  const plans = new Map(items.filter((item) => item.cost_amount && item.status !== "cancelled").map((item) => [item.plan ?? item.id, item]));
  const costs = [...plans.values()];
  if (!costs.length || costs.some((item) => (item.cost_currency || currency) !== currency)) return null;
  const total = costs.reduce((sum, item) => sum + Number(item.cost_amount), 0);
  try {
    return new Intl.NumberFormat(DISPLAY_LOCALE, { style: "currency", currency, maximumFractionDigits: 0 }).format(total);
  } catch {
    // A currency the browser does not know, typed by hand.
    return `${Math.round(total)} ${currency}`;
  }
}

/** A finished trip: what it came to, then its days in pictures. */
export function TripAfter({ trip, items, photos, cities, cityOf, canEdit }: {
  trip: Trip;
  items: readonly TimelineItem[];
  photos: MediaAsset[] | null;
  cities: number;
  cityOf: (day: string) => string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(null);
  const days = useMemo(() => groupByDay(photos ?? [], (item) => item.captured_at, trip.timezone), [photos, trip.timezone]);
  const ordered = useMemo(() => days.flatMap((day) => day.items), [days]);
  const index = ordered.findIndex((item) => item.id === openId);
  const length = trip.start_date && trip.end_date ? daysUntil(trip.end_date, trip.start_date) + 1 : null;
  const cost = spent(items, trip.currency);
  const memories = `/trips/${trip.id}/memories`;

  return (
    <>
      <Stats>
        {length ? <Stat label={length === 1 ? "day" : "days"} value={length} /> : null}
        {cities ? <Stat label={cities === 1 ? "city" : "cities"} value={cities} /> : null}
        {photos?.length ? <Stat label={photos.length === 1 ? "photo" : "photos"} value={photos.length} /> : null}
        {cost ? <Stat label="booked" value={cost} /> : null}
      </Stats>
      {photos && !photos.length ? (
        <StatePanel action={canEdit ? <LinkButton href={memories} icon={Upload}>Add photos</LinkButton> : null} icon={ImageIcon} title="No photos yet">
          Add the ones you took. They sort themselves by day.
        </StatePanel>
      ) : null}
      {days.map((day) => (
        <Section
          key={day.key ?? "undated"}
          note={[day.key ? cityOf(day.key) : null, `${day.items.length} ${day.items.length === 1 ? "photo" : "photos"}`].filter(Boolean).join(", ")}
          title={day.key ? new Intl.DateTimeFormat(DISPLAY_LOCALE, { weekday: "short", day: "numeric", month: "short" }).format(new Date(`${day.key}T12:00:00`)) : "No date"}
        >
          <div className={styles.edge}>
            <Mosaic
              items={day.items.map((item) => ({
                id: item.id,
                label: memoryLabel(item),
                src: `/api/proxy/media/${item.id}/download/`,
                video: item.media_type === "video",
                onOpen: () => setOpenId(item.id),
              }))}
              limit={5}
              onMore={() => router.push(memories)}
            />
          </div>
        </Section>
      ))}
      {index >= 0 ? (
        <MediaViewer
          item={ordered[index]}
          itemCount={ordered.length}
          itemIndex={index}
          onClose={() => setOpenId(null)}
          onMove={(offset) => setOpenId(ordered[index + offset]?.id ?? null)}
          timeZone={trip.timezone}
        />
      ) : null}
    </>
  );
}
