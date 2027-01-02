"use client";

import { CloudOff, ImageIcon, ImageOff, RotateCw, Upload, Wallpaper } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { mediaTile } from "../../lib/media-url";
import type { MediaAsset, Trip } from "../../types";
import { Button, FormMessage, LinkButton, LoadingBar, Mosaic, Note, Sheet, StatePanel, useToast, type MenuAction } from "../kit";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "./common";
import { memoryLabel } from "./media-viewer";
import { groupByDay, loadMemories, recentMemories } from "./memory-days";

/** What can stand for a trip. A video plays, so it cannot. */
const canBeCover = (item: MediaAsset) => item.media_type === "photo" && item.processing_status === "ready";

/**
 * Sets a trip's cover, or hands the choice back to Trippy with null. Says what
 * went wrong, or nothing when it worked: the sheet and the viewer each have
 * their own place for that.
 */
function useSetCover(tripId: string | undefined, onSaved: (trip: Trip) => void) {
  const { authorizedRequest } = useAuth();
  const toast = useToast();
  return useCallback(async (photoId: string | null) => {
    try {
      onSaved(await authorizedRequest<Trip>(`/trips/${tripId}/`, { method: "PATCH", body: JSON.stringify({ cover_media: photoId }) }));
      toast(photoId ? "Cover changed" : "Trippy chooses the cover again");
      return null;
    } catch (error) {
      return formatRequestError(error, "Unable to change the cover.");
    }
  }, [authorizedRequest, onSaved, toast, tripId]);
}

/** The cover, among the things that can be done with an open photo. */
export function useCoverAction(trip: Trip | null, onSaved: (trip: Trip) => void) {
  const setCover = useSetCover(trip?.id, onSaved);
  const toast = useToast();
  return (item: MediaAsset): MenuAction[] => {
    if (!trip || trip.access_role === "reader" || !canBeCover(item)) return [];
    const set = (photoId: string | null) => () => void setCover(photoId).then((problem) => { if (problem) toast(problem); });
    return [trip.cover_media === item.id
      ? { id: "cover", label: "Stop using as cover", icon: ImageOff, onClick: set(null) }
      : { id: "cover", label: "Use as trip cover", icon: Wallpaper, onClick: set(item.id) }];
  };
}

/** The trip's photos in the order they were taken. One tap makes one the cover. */
export function CoverSheet({ trip, onBack, onClose, onSaved }: {
  trip: Trip;
  onBack: () => void;
  onClose: () => void;
  onSaved: (trip: Trip) => void;
}) {
  const { authorizedRequest } = useAuth();
  const setCover = useSetCover(trip.id, onSaved);
  const [media, setMedia] = useState(() => recentMemories(trip.id));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** What was tapped, until it is saved. Null is Trippy's own choice. */
  const [saving, setSaving] = useState<{ photoId: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    loadMemories(authorizedRequest, trip.id)
      .then((all) => { if (!cancelled) setMedia(all); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt, authorizedRequest, trip.id]);

  const photos = useMemo(
    () => media && groupByDay(media.filter(canBeCover), (item) => item.captured_at, trip.timezone).flatMap((day) => day.items),
    [media, trip.timezone],
  );
  const chosen = saving ? saving.photoId : trip.cover_media;

  async function choose(photoId: string | null) {
    if (saving) return;
    setSaving({ photoId });
    setError(null);
    const problem = await setCover(photoId);
    if (!problem) {
      onClose();
      return;
    }
    setSaving(null);
    setError(problem);
  }

  return (
    <Sheet
      footer={trip.cover_media ? (
        <>
          {error ? <FormMessage>{error}</FormMessage> : null}
          <Button disabled={saving !== null} onClick={() => void choose(null)} variant="secondary" wide>Let Trippy choose</Button>
        </>
      ) : error ? <FormMessage>{error}</FormMessage> : null}
      onBack={onBack}
      onClose={onClose}
      title="Cover photo"
    >
      {photos?.length ? (
        <>
          <Note>{trip.collaborator_count ? "Everyone on this trip sees the one you pick." : "Shown on the trip and in your list of trips."}</Note>
          <Mosaic
            even
            items={photos.map((item) => ({
              id: item.id,
              label: memoryLabel(item),
              ...mediaTile(item, false),
              chosen: item.id === chosen,
              onOpen: () => void choose(item.id),
            }))}
          />
        </>
      ) : photos ? (
        <StatePanel action={<LinkButton href={`/trips/${trip.id}/memories`} icon={Upload}>Add photos</LinkButton>} icon={ImageIcon} title="No photos yet">
          Add the ones you took, then pick the cover here.
        </StatePanel>
      ) : failed ? (
        <StatePanel action={<Button icon={RotateCw} onClick={() => setAttempt((count) => count + 1)} variant="secondary">Try again</Button>} icon={CloudOff} title="The photos did not load" />
      ) : <LoadingBar label="Getting the photos" />}
    </Sheet>
  );
}
