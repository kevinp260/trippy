"use client";

import { Camera, Check, CircleAlert, ImageIcon, ImagePlus, MapPin, Pencil, RotateCw, Trash2, Upload, X } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { GlobeResponse, GlobeTrip, MediaAsset, TimelineItem, TimelineResponse, Trip, TripMapDataResponse, TripStorage } from "../../types";
import { formatLocalDateInput, parseDateInputPreservingTime } from "../../lib/formatters";
import { formatBytes, prepareUpload, type CompressionId } from "../../lib/media-images";
import { captureInstant, readCaptureTime } from "../../lib/media-metadata";
import { isPreparing, mediaTile } from "../../lib/media-url";
import { recentAnswer } from "../../lib/recent-answers";
import { videoPicture } from "../../lib/video-poster";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { PageHeading } from "../layout/page-heading";
import { Shell } from "../layout/shell";
import { useUploadQueue } from "../upload/upload-queue-provider";
import {
  Button, Chips, ConfirmDialog, DateInput, Field, FormMessage, IconButton, Line, Lines, Mosaic, Note, Notice, Section, SelectInput, Sheet, StatePanel, TextInput,
  type SelectOption,
} from "../kit";
import { formatRequestError, RequestSurface } from "./common";
import { tripStatus } from "./data";
import { MemoriesLoading, MemoriesWaiting } from "./loading";
import { MediaViewer, memoryLabel } from "./media-viewer";
import styles from "./memories.module.css";
import { groupByDay, loadMemories as loadTripMemories, recentMemories, memoryCount, memoryDayId, memoryDayLabel, placeSummary, suggestPlace } from "./memory-days";
import { PhotoSizeSheet, readPhotoSize } from "./photo-size";
import { useCoverAction } from "./trip-cover";
import { dayCities, planDays, planNights } from "./plan-data";

/** Ready, or never going to be: either way it can be opened. */
const isSettled = (item: MediaAsset) => item.processing_status === "ready" || item.processing_status === "failed";

export function Memories({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const { enqueue, items: queuedUploads, completed, acknowledge, retry, dismiss } = useUploadQueue();
  const pendingUploads = useMemo(
    () => queuedUploads.filter((item) => item.tripId === tripId),
    [queuedUploads, tripId],
  );
  const [trip, setTrip] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [taggingDay, setTaggingDay] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPlace, setSelectedPlace] = useState("all");
  const [choosingPlace, setChoosingPlace] = useState(false);
  /** Picked, and waiting for the one question about size. */
  const [asking, setAsking] = useState<File[] | null>(null);
  /** Picked, and still being read here. */
  const [preparing, setPreparing] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [storage, setStorage] = useState<TripStorage | null>(null);
  const [editingMedia, setEditingMedia] = useState<MediaAsset | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPlace, setEditPlace] = useState("");
  const [editCapturedAt, setEditCapturedAt] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewerMediaId, setViewerMediaId] = useState<string | null>(null);
  const uploadInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const chipRow = useRef<HTMLDivElement>(null);
  const loadRequest = useRef(0);
  const pictured = useRef(new Set<string>());
  // Whether this trip's memories are on the screen, for a refresh that fails.
  const onScreen = useRef(false);
  onScreen.current = trip?.id === tripId && mapData !== null;
  const refreshStorageRef = useRef<(() => Promise<void>) | null>(null);

  // Uploads that finished while this page was mounted, or before it was. The
  // queue holds them until somebody claims them, so navigating back to a trip
  // mid-batch still shows what landed in the meantime.
  useEffect(() => {
    const mine = completed.filter((asset) => asset.trip === tripId);
    if (mine.length === 0) return;
    setMedia((current) => {
      const known = new Set(current.map((asset) => asset.id));
      return [...mine.filter((asset) => !known.has(asset.id)), ...current];
    });
    acknowledge(mine.map((asset) => asset.id));
    void refreshStorageRef.current?.();
  }, [completed, tripId, acknowledge]);

  const refreshStorage = useCallback(async () => {
    try {
      setStorage(await authorizedRequest<TripStorage>(`/trips/${tripId}/storage/`));
    } catch {
      // A missing bar is better than a wrong one: uploads are refused by the
      // server regardless of what is drawn here.
      setStorage(null);
    }
  }, [authorizedRequest, tripId]);
  refreshStorageRef.current = refreshStorage;

  const loadMemories = useCallback(async () => {
    const requestId = ++loadRequest.current;
    setLoading(true);
    setError(null);
    try {
      const [tripResponse, mapResponse, mediaResponse, tripsResponse, timelineResponse] = await Promise.all([
        authorizedRequest<Trip>(`/trips/${tripId}/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`),
        loadTripMemories(authorizedRequest, tripId),
        authorizedRequest<GlobeResponse>("/trips/globe/"),
        // Only to suggest where photos were taken; a failure costs suggestions,
        // not the page.
        authorizedRequest<TimelineResponse>(`/trips/${tripId}/timeline/`).catch(() => null),
      ]);
      void refreshStorage();
      if (requestId !== loadRequest.current) return;
      setTrip(tripResponse);
      setMapData(mapResponse);
      setMedia(mediaResponse);
      setTrips(tripsResponse.trips);
      setTimeline(timelineResponse?.items ?? []);
    } catch (loadError) {
      if (requestId !== loadRequest.current) return;
      const message = formatRequestError(loadError, "Unable to load trip memories.");
      if (onScreen.current) setUploadError(`Not refreshed. ${message}`);
      else setError(message);
    } finally {
      if (requestId === loadRequest.current) setLoading(false);
    }
  }, [authorizedRequest, refreshStorage, tripId]);

  useEffect(() => {
    // What it showed a moment ago, if it was open then. It is asked again anyway.
    const recentTrip = recentAnswer<Trip>(`/trips/${tripId}/`);
    const recentMedia = recentMemories(tripId);
    setTrip(recentMedia && recentTrip);
    setMapData(recentAnswer<TripMapDataResponse>(`/trips/${tripId}/map-data/`));
    setTimeline(recentAnswer<TimelineResponse>(`/trips/${tripId}/timeline/`)?.items ?? []);
    setMedia(recentMedia ?? []);
    setTrips(recentAnswer<GlobeResponse>("/trips/globe/")?.trips ?? []);
    setSelectedPlace("all");
    setViewerMediaId(null);
    setEditingMedia(null);
    setPendingDelete(null);
    setAsking(null);
    setPreparing(0);
    setUploadError(null);
  }, [tripId]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadMemories();
  }, [isAuthenticated, loadMemories, ready, reloadKey]);

  const hasProcessingMedia = media.some((item) => item.processing_status === "pending" || item.processing_status === "processing" || isPreparing(item));
  useEffect(() => {
    if (!hasProcessingMedia || !ready || !isAuthenticated) return;
    const interval = window.setInterval(() => {
      void loadTripMemories(authorizedRequest, tripId)
        .then(setMedia)
        .catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(interval);
  }, [authorizedRequest, hasProcessingMedia, isAuthenticated, ready, tripId]);

  const filteredMedia = useMemo(
    () => selectedPlace === "all" ? media : media.filter((item) => item.place === selectedPlace),
    [media, selectedPlace],
  );
  const placeOptions = useMemo<SelectOption[]>(
    () => [
      { value: "", label: "No place" },
      ...(mapData?.places ?? []).map((tripPlace) => ({
        value: tripPlace.place.id,
        label: tripPlace.label || tripPlace.place.name,
      })),
    ],
    [mapData],
  );
  const tripPlaceIds = useMemo(
    () => new Set((mapData?.places ?? []).map((tripPlace) => tripPlace.place.id)),
    [mapData],
  );
  const placeName = useCallback(
    (id: string) => {
      const tripPlace = mapData?.places.find((entry) => entry.place.id === id);
      return tripPlace ? tripPlace.label || tripPlace.place.name : "Saved place";
    },
    [mapData],
  );
  // The rail lists where there are memories, not every place on the trip.
  const placesWithMedia = useMemo(
    () => (mapData?.places ?? [])
      .map((tripPlace) => ({ tripPlace, count: media.filter((item) => item.place === tripPlace.place.id).length }))
      .filter((entry) => entry.count > 0),
    [mapData, media],
  );
  const timeZone = trip?.timezone ?? "UTC";
  const mediaDays = useMemo(
    () => groupByDay(filteredMedia, (item) => item.captured_at, timeZone),
    [filteredMedia, timeZone],
  );
  // The viewer steps through memories in the order the page shows them.
  const viewerItems = useMemo(
    () => mediaDays.flatMap((day) => day.items).filter(isSettled),
    [mediaDays],
  );
  const viewerIndex = viewerMediaId ? viewerItems.findIndex((item) => item.id === viewerMediaId) : -1;
  const viewerMedia = viewerIndex >= 0 ? viewerItems[viewerIndex] : null;
  const canEdit = trip ? trip.access_role !== "reader" : false;
  // Anyone besides the owner. Who added a memory is only worth saying when more
  // than one person could have.
  const isShared = (trip?.collaborator_count ?? 0) > 0;

  const cities = useMemo(() => dayCities(
    planDays(timeline, trip?.start_date ?? null, trip?.end_date ?? null).days,
    planNights(timeline),
    (placeId) => mapData?.places.find((entry) => entry.place.id === placeId)?.place.effective_locality_name ?? null,
  ), [mapData, timeline, trip]);
  const failed = pendingUploads.filter((item) => item.status === "failed");
  const sending = pendingUploads.filter((item) => item.status !== "failed");
  const onTheirWay = sending.length + preparing;
  // Trips that have begun, or that already hold something, newest first.
  const chips = useMemo(
    () => trips
      .filter((entry) => entry.id === tripId || entry.media_count || ["Current", "Completed"].includes(tripStatus(entry)))
      .sort((a, b) => (b.start_date ?? "").localeCompare(a.start_date ?? "")),
    [tripId, trips],
  );

  useEffect(() => {
    const chosen = chipRow.current?.querySelector<HTMLElement>("[aria-pressed='true']");
    const row = chosen?.parentElement;
    if (chosen && row) row.scrollLeft = chosen.offsetLeft - row.offsetLeft - 16;
  }, [chips]);

  // The trip's page leads to one day: #day-2026-10-10.
  const shown = Boolean(trip && mapData);
  useEffect(() => {
    if (!shown || !window.location.hash.startsWith("#day-")) return;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, [shown]);

  useEffect(() => {
    if (viewerMediaId && viewerIndex < 0) setViewerMediaId(null);
  }, [viewerIndex, viewerMediaId]);

  const coverAction = useCoverAction(trip, setTrip);
  const closeViewer = useCallback(() => setViewerMediaId(null), []);
  const moveViewer = useCallback((offset: -1 | 1) => {
    setViewerMediaId((currentId) => {
      const currentIndex = viewerItems.findIndex((item) => item.id === currentId);
      const nextItem = viewerItems[currentIndex + offset];
      return nextItem?.id ?? currentId;
    });
  }, [viewerItems]);

  /** Where files wait while the size is asked for the first time. */
  function pickFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    // Without this, choosing the same file again fires no change event.
    event.target.value = "";
    if (!files.length) return;
    const size = readPhotoSize();
    const total = files.reduce((sum, file) => sum + file.size, 0);
    // Only the size kept as it is can be checked before anything is encoded.
    const fits = !storage || size !== "original" || total <= storage.remaining_bytes;
    if (size && (fits || files.every((file) => file.type.startsWith("video/")))) void add(files, size);
    else setAsking(files);
  }

  /**
   * Straight to the queue, one at a time: a day of photos encoded at once
   * would hold the browser. The day and the place sort themselves out after.
   */
  async function add(files: readonly File[], size: CompressionId) {
    setAsking(null);
    setPreparing((count) => count + files.length);
    for (const file of files) {
      // The date is in the file as it was picked. A smaller copy has none.
      const [capture, variant] = await Promise.all([readCaptureTime(file).catch(() => null), prepareUpload(file, size)]);
      enqueue([{
        tripId,
        file: variant.file,
        displayName: file.name,
        sourceFilename: file.name,
        compression: variant.id,
        title: "",
        place: "",
        capturedAt: capture ? captureInstant(capture, timeZone) : null,
        bytes: variant.bytes,
      }]);
      setPreparing((count) => count - 1);
    }
  }

  function openEdit(item: MediaAsset) {
    setEditingMedia(item);
    setEditTitle(item.title);
    setEditPlace(item.place ?? "");
    setEditCapturedAt(formatLocalDateInput(item.captured_at));
    setUploadError(null);
  }

  async function saveMediaDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editingMedia) return;
    setSavingEdit(true);
    setUploadError(null);
    try {
      const updated = await authorizedRequest<MediaAsset>(`/media/${editingMedia.id}/`, {
        method: "PATCH",
        body: JSON.stringify({
          title: editTitle.trim(),
          place: editPlace || null,
          // The day is all this form edits; the time on the record rides along.
          captured_at: parseDateInputPreservingTime(editCapturedAt, editingMedia.captured_at),
        }),
      });
      setMedia((current) => current.map((item) => item.id === updated.id ? updated : item));
      setEditingMedia(null);
    } catch (saveError) {
      setUploadError(formatRequestError(saveError, "Unable to save these details."));
    } finally {
      setSavingEdit(false);
    }
  }

  /** The first to see a video draw makes its picture, so that nobody has to load it for the grid again. */
  async function keepPicture(item: MediaAsset, clip: HTMLVideoElement) {
    if (pictured.current.has(item.id)) return;
    pictured.current.add(item.id);
    try {
      const picture = await videoPicture(clip);
      if (!picture) return;
      const payload = new FormData();
      payload.set("poster", picture, "poster.jpg");
      await authorizedRequest(`/media/${item.id}/poster/`, { method: "POST", body: payload });
    } catch {
      // The video shows itself, as it did. The next visit tries again.
    }
  }

  /** The grid's per-day confirm, for memories already uploaded without a place. */
  async function tagDay(dayKey: string, assignments: readonly { id: string; place: string }[]) {
    setTaggingDay(dayKey);
    setUploadError(null);
    try {
      for (const { id, place } of assignments) {
        const updated = await authorizedRequest<MediaAsset>(`/media/${id}/`, {
          method: "PATCH",
          body: JSON.stringify({ place }),
        });
        setMedia((current) => current.map((item) => item.id === updated.id ? updated : item));
      }
    } catch (tagError) {
      setUploadError(formatRequestError(tagError, "Unable to tag these memories."));
    } finally {
      setTaggingDay(null);
    }
  }

  async function deleteMedia() {
    if (!pendingDelete) return;
    setDeleting(true);
    setUploadError(null);
    try {
      await authorizedRequest(`/media/${pendingDelete.id}/`, { method: "DELETE" });
      setMedia((current) => current.filter((item) => item.id !== pendingDelete.id));
      setPendingDelete(null);
      // Deleting is how someone gets under their limit, so the bar has to move.
      void refreshStorage();
    } catch (deleteError) {
      setUploadError(formatRequestError(deleteError, "Unable to delete this one."));
    } finally {
      setDeleting(false);
    }
  }

  function openTrip(nextTripId: string) {
    if (nextTripId === tripId) return;
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(`/trips/${nextTripId}/memories`);
  }

  return (
    <AuthGuard waiting={<MemoriesLoading />}>
      <Shell busy={loading} currentTrip={trip}>
        <PageHeading eyebrow={chips.length > 1 ? undefined : trip?.title} title="Memories">
          {canEdit ? (
            <>
              <IconButton icon={Camera} label="Take a photo" onClick={() => cameraInput.current?.click()} />
              <Button compact icon={ImagePlus} onClick={() => uploadInput.current?.click()} title="Add photos">Add photos</Button>
            </>
          ) : null}
        </PageHeading>
        <input accept="image/*" capture="environment" hidden onChange={pickFiles} ref={cameraInput} type="file" />
        {/* Extensions as well as types: browsers report octet-stream for plenty
            of ordinary videos, and a list of types alone greys them out. */}
        <input accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.m4v,.mov,.webm" hidden multiple onChange={pickFiles} ref={uploadInput} type="file" />

        {chips.length > 1 ? (
          <div className={styles.trips} ref={chipRow}>
            <Chips label="Trip" onChange={openTrip} options={chips.map((entry) => ({ value: entry.id, label: entry.title }))} value={tripId} />
          </div>
        ) : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="memories" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {loading && !(trip && mapData) ? <MemoriesWaiting /> : null}

        {!error && trip && mapData ? (
          <div className={styles.page}>
            {uploadError && !editingMedia && !pendingDelete ? <FormMessage>{uploadError}</FormMessage> : null}

            {placesWithMedia.length > 1 || selectedPlace !== "all" ? (
              <div className={styles.filter}>
                <Button icon={MapPin} onClick={() => setChoosingPlace(true)} variant="quiet">{selectedPlace === "all" ? "All places" : placeName(selectedPlace)}</Button>
                {selectedPlace !== "all" ? <IconButton icon={X} label="Show all places" onClick={() => setSelectedPlace("all")} tone="ghost" /> : null}
              </div>
            ) : null}

            {/* Ahead of the rest, because it is the newest thing the person did. */}
            {pendingUploads.length || preparing ? (
              <Section
                note={[
                  onTheirWay > 1 ? `${onTheirWay} to go` : null,
                  onTheirWay && failed.length ? `${failed.length} not added` : null,
                ].filter(Boolean).join(", ") || undefined}
                title={onTheirWay ? "On their way" : "Not added"}
              >
                <Lines>
                  {[...failed, ...sending.slice(0, 3)].map((item) => (
                    <Line
                      icon={item.status === "failed" ? CircleAlert : Upload}
                      key={item.id}
                      meta={item.status === "failed" ? item.error : `${formatBytes(item.bytes)} · ${item.status === "uploading" ? "Uploading" : "Waiting"}`}
                      title={item.displayName}
                      trailing={item.status === "failed" ? (
                        /* The browser still holds the file, so nobody has to
                           find it again. */
                        <>
                          {item.canRetry ? <IconButton icon={RotateCw} label={`Try ${item.displayName} again`} onClick={() => retry(item.id)} /> : null}
                          <IconButton icon={X} label={`Remove ${item.displayName} from the list`} onClick={() => dismiss(item.id)} />
                        </>
                      ) : null}
                    />
                  ))}
                </Lines>
                {onTheirWay ? <Note>You can leave this page. Keep Trippy open until they are in.</Note> : null}
              </Section>
            ) : null}

            {mediaDays.map((day) => {
              // The day's one question: photos with no place, taken while
              // something on the plan was going on.
              const assignments = canEdit && day.key
                ? day.items.flatMap((item) => {
                  const place = !item.place && item.captured_at ? suggestPlace(item.captured_at, timeline, tripPlaceIds) : null;
                  return place ? [{ id: item.id, place }] : [];
                })
                : [];
              const dayKey = day.key ?? "undated";
              const city = day.key ? cities.get(day.key) : null;
              return (
                <Section
                  id={memoryDayId(dayKey)}
                  key={dayKey}
                  note={[city, memoryCount(day.items)].filter(Boolean).join(", ")}
                  title={day.key ? memoryDayLabel(day.key) : "No date"}
                >
                  {assignments.length ? (
                    <Notice
                      action={(
                        <Button disabled={taggingDay !== null} icon={Check} onClick={() => void tagDay(dayKey, assignments)} variant="quiet">
                          {taggingDay === dayKey ? "Saving" : "Yes"}
                        </Button>
                      )}
                      icon={MapPin}
                    >
                      Taken at <strong>{placeSummary(assignments.map((entry) => entry.place), placeName)}</strong>?
                    </Notice>
                  ) : null}
                  {!day.key && canEdit ? <Note>These files did not say when they were taken. Open one to set its date.</Note> : null}
                  <div className={styles.edge}>
                    <Mosaic
                      items={day.items.map((item) => ({
                        id: item.id,
                        label: memoryLabel(item),
                        ...(item.processing_status === "ready" && !isPreparing(item) ? mediaTile(item, day.items.length === 1) : { video: item.media_type === "video" }),
                        onClip: canEdit ? (clip) => void keepPicture(item, clip) : undefined,
                        onOpen: isSettled(item) ? () => setViewerMediaId(item.id) : undefined,
                        children: item.processing_status === "failed" ? <><CircleAlert aria-hidden="true" size={22} />Could not be prepared</> : <><ImageIcon aria-hidden="true" size={22} />Getting ready</>,
                      }))}
                    />
                  </div>
                </Section>
              );
            })}

            {!filteredMedia.length && !pendingUploads.length && !preparing ? (
              <StatePanel icon={ImageIcon} title="No memories yet">
                {canEdit ? "Add photos and videos from this trip. They sort themselves by day." : "Photos and videos from this trip will show here."}
              </StatePanel>
            ) : null}
          </div>
        ) : null}

        {asking ? <PhotoSizeSheet files={asking} onChosen={(size) => void add(asking, size)} onClose={() => setAsking(null)} storage={storage} /> : null}

        {choosingPlace ? (
          <Sheet onClose={() => setChoosingPlace(false)} title="Show photos from">
            <Lines>
              {[{ id: "all", label: "All places", count: media.length }, ...placesWithMedia.map(({ tripPlace, count }) => ({ id: tripPlace.place.id, label: tripPlace.label || tripPlace.place.name, count }))].map(({ id, label, count }) => (
                <Line
                  icon={id === "all" ? ImageIcon : MapPin}
                  key={id}
                  meta={`${count} ${count === 1 ? "memory" : "memories"}`}
                  onOpen={() => {
                    setSelectedPlace(id);
                    setChoosingPlace(false);
                  }}
                  title={label}
                  trailing={id === selectedPlace ? <Check aria-hidden="true" size={20} /> : null}
                />
              ))}
            </Lines>
          </Sheet>
        ) : null}

        {editingMedia && mapData ? (
          <Sheet
            footer={<Button disabled={savingEdit} type="submit" wide>{savingEdit ? "Saving" : "Save"}</Button>}
            onClose={() => setEditingMedia(null)}
            onSubmit={saveMediaDetails}
            title="Edit details"
          >
            <Field label="Title">
              <TextInput onChange={(event) => setEditTitle(event.target.value)} value={editTitle} />
            </Field>
            <Field label="Place">
              <SelectInput options={placeOptions} value={editPlace} onValueChange={setEditPlace} />
            </Field>
            <Field group label="Taken on">
              <DateInput onChange={setEditCapturedAt} value={editCapturedAt} />
            </Field>
            <Note>File: {editingMedia.original_filename}. To change the file itself, delete this one and add the new one.</Note>
            {uploadError ? <FormMessage>{uploadError}</FormMessage> : null}
          </Sheet>
        ) : null}

        {pendingDelete ? (
          <ConfirmDialog
            body={`${pendingDelete.title || pendingDelete.original_filename} and its stored file will be removed permanently.`}
            busy={deleting}
            busyLabel="Deleting"
            confirmIcon={Trash2}
            confirmLabel="Delete"
            error={uploadError}
            onCancel={() => setPendingDelete(null)}
            onConfirm={() => void deleteMedia()}
            title="Delete this memory?"
          />
        ) : null}

        {/* It steps aside for its own sheets, and is back when they close. */}
        {viewerMedia && !editingMedia && !pendingDelete ? (
          <MediaViewer
            actions={canEdit ? [
              ...coverAction(viewerMedia),
              { id: "edit", label: "Edit details", icon: Pencil, onClick: () => openEdit(viewerMedia) },
              { id: "delete", label: "Delete", icon: Trash2, danger: true, onClick: () => { setUploadError(null); setPendingDelete(viewerMedia); } },
            ] : []}
            item={viewerMedia}
            itemCount={viewerItems.length}
            itemIndex={viewerIndex}
            onClose={closeViewer}
            onMove={moveViewer}
            showAuthor={isShared}
            timeZone={timeZone}
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
