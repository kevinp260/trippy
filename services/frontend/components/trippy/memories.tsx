"use client";

import { ArrowRight, Camera, Check, ChevronLeft, CircleAlert, ChevronRight, Clock3, Download, Grid2X2, ImageIcon, List, MapPin, Maximize2, Pencil, Repeat2, Trash2, Undo2, Upload, UserRound, Video, X } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { GlobeResponse, GlobeTrip, MediaAsset, PaginatedResponse, StorageQuotaError, TimelineItem, TimelineResponse, Trip, TripMapDataResponse, TripStorage } from "../../types";
import { formatLocalDateInput, parseDateInputPreservingTime } from "../../lib/formatters";
import { buildUploadVariants, formatBytes, type CompressionId, type UploadVariant } from "../../lib/media-images";
import { captureInstant, readCaptureTime } from "../../lib/media-metadata";
import { DateInput, Field, SelectInput, TextInput, type SelectOption } from "../forms/field-controls";
import { ApiError } from "../../lib/api/client";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { useUploadQueue } from "../upload/upload-queue-provider";
import { ConfirmDialog } from "./confirm-dialog";
import styles from "./styles.module.css";
import { tripDateRange, tripStatus } from "./data";
import { groupByDay, memoryDayLabel, placeSummary, suggestPlace, tripTime } from "./memory-days";
import { formatRequestError, PageHeading, RequestSurface } from "./common";
import { Badge, Button, Shell } from "./ui";
import type { PageAction } from "./ui";

/**
 * How full this trip is, and where the file being added would land.
 *
 * The pending segment is the point of the whole thing: "4.2 MB" means nothing
 * on its own, and "1.2 GB of 2 GB" still leaves the person doing arithmetic.
 * Showing the upload sitting on the end of the bar answers the actual question,
 * which is whether it fits.
 */
function StorageMeter({ storage, pendingBytes }: { storage: TripStorage; pendingBytes: number }) {
  const { allowance_bytes: allowance, used_bytes: used } = storage.trip;
  const usedShare = allowance ? Math.min(100, (used / allowance) * 100) : 0;
  const pendingShare = allowance ? Math.min(100 - usedShare, (pendingBytes / allowance) * 100) : 0;
  // The account ceiling only earns space on screen when it is the binding one:
  // saying "and also 41 GB of 100 GB" is noise until it is the reason.
  const accountBinds = storage.account.remaining_bytes < storage.trip.remaining_bytes;

  return (
    <div className={styles.storageMeter}>
      <div className={styles.storageMeterHead}>
        <strong>{`${formatBytes(used)} of ${formatBytes(allowance)}`}</strong>
        <span>{storage.is_over ? "Over the limit" : `${formatBytes(storage.remaining_bytes)} left`}</span>
      </div>
      <div
        aria-label="Trip storage used"
        aria-valuemax={allowance}
        aria-valuenow={used}
        aria-valuemin={0}
        className={styles.storageMeterTrack}
        role="progressbar"
      >
        <span className={styles.storageMeterUsed} style={{ width: `${usedShare}%` }} />
        {pendingShare > 0 ? (
          <span className={styles.storageMeterPending} style={{ width: `${pendingShare}%` }} />
        ) : null}
      </div>
      {accountBinds ? (
        <small>{`Across all your trips: ${formatBytes(storage.account.used_bytes)} of ${formatBytes(storage.account.allowance_bytes)}.`}</small>
      ) : null}
    </div>
  );
}

/**
 * The three ways this file can be stored, priced in real bytes.
 *
 * Laid out as one row of tiles rather than three stacked rows: the sizes are
 * the comparison being made, and side by side they can be read at a glance
 * instead of scanned down a list. Only the selected option explains itself,
 * on a single line beneath — repeating all three descriptions tripled the
 * height of the dialog to say things nobody reads twice.
 *
 * Percentages were tempting and would have been a lie: how far a photo
 * compresses depends on the photo. An option that will not fit stays visible
 * but disabled, so a short list still shows why it is short.
 */
function CompressionChoice({
  variants,
  value,
  onChange,
  remainingBytes,
}: {
  variants: UploadVariant[];
  value: CompressionId;
  onChange: (value: CompressionId) => void;
  remainingBytes: number | null;
}) {
  const selected = variants.find((variant) => variant.id === value);

  return (
    <fieldset className={styles.compressionChoice}>
      <legend>Store this as</legend>
      <div className={styles.compressionOptions}>
        {variants.map((variant) => {
          const fits = remainingBytes === null || variant.bytes <= remainingBytes;
          return (
            <label data-fits={fits} key={variant.id}>
              <input
                checked={value === variant.id}
                disabled={!fits}
                name="compression"
                onChange={() => onChange(variant.id)}
                type="radio"
                value={variant.id}
              />
              <strong>{variant.label}</strong>
              <span>{fits ? formatBytes(variant.bytes) : "Too large"}</span>
            </label>
          );
        })}
      </div>
      <p className={styles.compressionNote}>
        {selected ? `${selected.detail} ` : ""}
        Only the version you pick is kept.
      </p>
    </fieldset>
  );
}

function MediaViewer({
  item,
  itemCount,
  itemIndex,
  onClose,
  onMove,
  timeZone,
}: {
  item: MediaAsset;
  itemCount: number;
  itemIndex: number;
  onClose: () => void;
  onMove: (offset: -1 | 1) => void;
  timeZone: string;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const mediaUrl = `/api/proxy/media/${item.id}/download/`;
  const label = memoryLabel(item);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === "ArrowLeft" && itemIndex > 0) {
        event.preventDefault();
        onMove(-1);
        return;
      }
      if (event.key === "ArrowRight" && itemIndex < itemCount - 1) {
        event.preventDefault();
        onMove(1);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [itemCount, itemIndex, onClose, onMove]);

  return (
    <div
      aria-labelledby="memory-viewer-title"
      aria-modal="true"
      className={styles.mediaViewerOverlay}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      role="dialog"
    >
      <div className={styles.mediaViewer} ref={dialogRef}>
        <header className={styles.mediaViewerHeader}>
          <div>
            <h2 id="memory-viewer-title">{label}</h2>
            <span>{itemIndex + 1} of {itemCount}</span>
          </div>
          <div className={styles.mediaViewerActions}>
            {/* A plain link, so the browser handles saving. The `download=1`
                flag reaches the API through the proxy and flips the response
                to an attachment; without it the same URL renders inline above. */}
            <a
              aria-label={`Download ${label}`}
              className={styles.mediaViewerDownload}
              href={`${mediaUrl}?download=1`}
            >
              <Download aria-hidden="true" size={18} />
              <span>Download</span>
            </a>
            <button aria-label="Close media viewer" onClick={onClose} ref={closeButtonRef} type="button">
              <X aria-hidden="true" size={20} />
            </button>
          </div>
        </header>

        <div className={styles.mediaViewerStage}>
          {item.media_type === "video" ? (
            <video aria-label={label} controls key={item.id} playsInline preload="metadata" src={mediaUrl} />
          ) : (
            <img
              alt={label}
              height={item.height ?? undefined}
              key={item.id}
              src={mediaUrl}
              width={item.width ?? undefined}
            />
          )}
          {itemCount > 1 ? (
            <div className={styles.mediaViewerNavigation}>
              <button aria-label="Previous media" disabled={itemIndex === 0} onClick={() => onMove(-1)} type="button">
                <ChevronLeft aria-hidden="true" size={24} />
              </button>
              <button aria-label="Next media" disabled={itemIndex === itemCount - 1} onClick={() => onMove(1)} type="button">
                <ChevronRight aria-hidden="true" size={24} />
              </button>
            </div>
          ) : null}
        </div>

        <footer className={styles.mediaViewerCaption}>
          <MapPin aria-hidden="true" size={14} />
          <span>{item.place_name || "No place"}</span>
          <span aria-hidden="true">·</span>
          <MemoryWhen item={item} timeZone={timeZone} withDay />
        </footer>
      </div>
    </div>
  );
}

/**
 * What a memory is called on screen: the title someone gave it, else where it
 * was taken. The filename ("IMG_0412.jpg") says nothing about the trip; it is
 * kept, and shown in the edit dialog.
 */
function memoryLabel(item: MediaAsset) {
  return item.title || item.place_name || (item.media_type === "video" ? "Video" : "Photo");
}

function itemCount(count: number) {
  return count === 1 ? "1 item" : `${count} items`;
}

/** When a memory was taken, on the trip's clock; or when it was added, if the file did not say. */
function MemoryWhen({ item, timeZone, withDay = false }: { item: MediaAsset; timeZone: string; withDay?: boolean }) {
  if (!item.captured_at) {
    return <time dateTime={item.created_at}>Added {new Date(item.created_at).toLocaleDateString()}</time>;
  }
  const time = tripTime(item.captured_at, timeZone);
  const day = withDay
    ? new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(item.captured_at))
    : null;
  return <time dateTime={item.captured_at}>{day ? `${day}, ${time}` : time}</time>;
}

/**
 * A file waiting in the tray, before anything is sent.
 *
 * Every field is per file. Ten photos from one afternoon often share a place,
 * but not always, and a tray that decides that for you is a tray you have to
 * undo afterwards.
 */
type StagedUpload = {
  id: string;
  file: File;
  title: string;
  place: string;
  /** From the file's own metadata: undefined while reading, null if it has none. */
  capturedAt: string | null | undefined;
  /** The place of the timeline item running when it was taken. */
  suggestedPlace: string | null;
  /** True when `place` came from confirming the day's suggestions. */
  placeFromTimeline: boolean;
  /** Null until the encoder has worked out the options for this file. */
  variants: UploadVariant[] | null;
  compression: CompressionId;
};

/** Enough to empty a camera roll from one outing without holding the browser. */
const MAX_BATCH = 10;

let stagedId = 0;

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
  const [view, setView] = useState<"grid" | "list">("grid");
  const [staged, setStaged] = useState<StagedUpload[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [overflowNote, setOverflowNote] = useState<string | null>(null);
  const [storage, setStorage] = useState<TripStorage | null>(null);
  const [editingMedia, setEditingMedia] = useState<MediaAsset | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPlace, setEditPlace] = useState("");
  const [editCapturedAt, setEditCapturedAt] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [viewerMediaId, setViewerMediaId] = useState<string | null>(null);
  const [tripSwitcherOpen, setTripSwitcherOpen] = useState(false);
  const uploadInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const loadRequest = useRef(0);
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
        authorizedRequest<PaginatedResponse<MediaAsset>>(`/trips/${tripId}/media/?page_size=100`),
        authorizedRequest<GlobeResponse>("/trips/globe/"),
        // Only to suggest where photos were taken; a failure costs suggestions,
        // not the page.
        authorizedRequest<TimelineResponse>(`/trips/${tripId}/timeline/`).catch(() => null),
      ]);
      void refreshStorage();
      if (requestId !== loadRequest.current) return;
      setTrip(tripResponse);
      setMapData(mapResponse);
      setMedia(mediaResponse.results);
      setTrips(tripsResponse.trips);
      setTimeline(timelineResponse?.items ?? []);
    } catch (loadError) {
      if (requestId !== loadRequest.current) return;
      setError(formatRequestError(loadError, "Unable to load trip memories."));
    } finally {
      if (requestId === loadRequest.current) setLoading(false);
    }
  }, [authorizedRequest, refreshStorage, tripId]);

  useEffect(() => {
    setTrip(null);
    setMapData(null);
    setTimeline([]);
    setMedia([]);
    setSelectedPlace("all");
    setViewerMediaId(null);
    setEditingMedia(null);
    setPendingDelete(null);
    setTripSwitcherOpen(false);
    setStaged([]);
    setUploadError(null);
    setOverflowNote(null);
    if (uploadInput.current) uploadInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
  }, [tripId]);

  useEffect(() => {
    if (!ready || !isAuthenticated) return;
    void loadMemories();
  }, [isAuthenticated, loadMemories, ready, reloadKey]);

  const hasProcessingMedia = media.some((item) => item.processing_status === "pending" || item.processing_status === "processing");
  useEffect(() => {
    if (!hasProcessingMedia || !ready || !isAuthenticated) return;
    const interval = window.setInterval(() => {
      void authorizedRequest<PaginatedResponse<MediaAsset>>(`/trips/${tripId}/media/?page_size=100`)
        .then((response) => setMedia(response.results))
        .catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(interval);
  }, [authorizedRequest, hasProcessingMedia, isAuthenticated, ready, tripId]);

  const filteredMedia = useMemo(
    () => selectedPlace === "all" ? media : media.filter((item) => item.place === selectedPlace),
    [media, selectedPlace],
  );
  // The upload form and the edit form offer the same list, so it is built once.
  const placeOptions = useMemo<SelectOption[]>(
    () => [
      { value: "", label: "Unassigned" },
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
    () => mediaDays.flatMap((day) => day.items).filter((item) => item.processing_status === "ready"),
    [mediaDays],
  );
  const viewerIndex = viewerMediaId ? viewerItems.findIndex((item) => item.id === viewerMediaId) : -1;
  const viewerMedia = viewerIndex >= 0 ? viewerItems[viewerIndex] : null;
  const canEdit = trip ? trip.access_role !== "reader" : false;
  // Anyone besides the owner. Who added a memory is only worth saying when more
  // than one person could have.
  const isShared = (trip?.collaborator_count ?? 0) > 0;

  useEffect(() => {
    if (viewerMediaId && viewerIndex < 0) setViewerMediaId(null);
  }, [viewerIndex, viewerMediaId]);

  useEffect(() => {
    if (!tripSwitcherOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setTripSwitcherOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [tripSwitcherOpen]);

  const closeViewer = useCallback(() => setViewerMediaId(null), []);
  const moveViewer = useCallback((offset: -1 | 1) => {
    setViewerMediaId((currentId) => {
      const currentIndex = viewerItems.findIndex((item) => item.id === currentId);
      const nextItem = viewerItems[currentIndex + offset];
      return nextItem?.id ?? currentId;
    });
  }, [viewerItems]);

  /**
   * The best quality that will actually fit.
   *
   * Original is the default: compression is one-way, and the version that keeps
   * everything is the one to land on when there is room for it. Choosing to
   * lose detail should be a decision, not something that already happened.
   *
   * When it does not fit, landing on it anyway means a disabled button and an
   * error to read before discovering the smaller options were there all along —
   * so fall to the largest one that does fit. If nothing fits, stay on Original:
   * the error then describes a real dead end rather than pointing at an option
   * that would not have helped either.
   */
  function defaultCompression(options: UploadVariant[], remaining: number | null): CompressionId {
    const preferred = options.find((option) => option.id === "original") ?? options[0];
    if (remaining === null || !preferred) return preferred?.id ?? "original";
    if (preferred.bytes <= remaining) return preferred.id;

    const fitting = options
      .filter((option) => option.bytes <= remaining)
      .sort((a, b) => b.bytes - a.bytes)[0];
    return fitting?.id ?? preferred.id;
  }

  function clearInputs() {
    // Without this, choosing the same file again fires no change event and the
    // tray never reopens.
    if (uploadInput.current) uploadInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
  }

  function cancelUpload() {
    setStaged([]);
    setUploadError(null);
    setOverflowNote(null);
    clearInputs();
  }

  /** The server's own sentence when an upload will not fit, or null. */
  function quotaMessage(error: unknown) {
    return error instanceof ApiError && error.code === "storage_quota_exceeded"
      ? error.message
      : null;
  }

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(event.target.files ?? []);
    setUploadError(null);
    if (picked.length === 0) return;

    // A cap rather than a refusal: taking the first ten and saying so beats
    // rejecting the whole selection and making somebody pick again.
    const taken = picked.slice(0, MAX_BATCH);
    setOverflowNote(
      picked.length > MAX_BATCH
        ? `${picked.length} files chosen. The first ${MAX_BATCH} are here; add the rest afterwards.`
        : null,
    );

    const rows: StagedUpload[] = taken.map((file) => ({
      id: `staged-${stagedId++}`,
      file,
      title: "",
      place: "",
      capturedAt: undefined,
      suggestedPlace: null,
      placeFromTimeline: false,
      variants: null,
      compression: "original",
    }));
    setStaged((current) => [...current, ...rows]);

    // When each was taken, from the file, and what the timeline says was
    // happening then. Nothing is applied until the day is confirmed.
    rows.forEach((row) => {
      void readCaptureTime(row.file).then((capture) => {
        const capturedAt = capture ? captureInstant(capture, timeZone) : null;
        const suggestedPlace = capturedAt ? suggestPlace(capturedAt, timeline, tripPlaceIds) : null;
        setStaged((current) => current.map((item) => item.id === row.id ? { ...item, capturedAt, suggestedPlace } : item));
      });
    });

    // Encoding every option up front is what lets each row show what it costs
    // against the space left, rather than asking anybody to guess. Videos come
    // back with one option and no choice to make.
    const remaining = storage?.remaining_bytes ?? null;
    rows.forEach((row) => {
      void buildUploadVariants(row.file).then((options) => {
        setStaged((current) => current.map((item) => item.id === row.id
          ? { ...item, variants: options, compression: defaultCompression(options, remaining) }
          : item));
      });
    });
    clearInputs();
  }

  function updateStaged(id: string, patch: Partial<StagedUpload>) {
    setStaged((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
  }

  /**
   * One confirm for a day: every file from it that has a suggestion and no
   * place chosen by hand takes the suggested place. A place picked by hand is
   * never overwritten.
   */
  function applyDayPlaces(ids: readonly string[], use: boolean) {
    setStaged((current) => current.map((item) => {
      if (!ids.includes(item.id) || !item.suggestedPlace) return item;
      if (use && !item.place) return { ...item, place: item.suggestedPlace, placeFromTimeline: true };
      if (!use && item.placeFromTimeline) return { ...item, place: "", placeFromTimeline: false };
      return item;
    }));
  }

  function removeStaged(id: string) {
    setStaged((current) => current.filter((item) => item.id !== id));
  }

  function variantFor(item: StagedUpload) {
    return item.variants?.find((option) => option.id === item.compression)
      ?? item.variants?.[0]
      ?? null;
  }

  const remainingBytes = storage?.remaining_bytes ?? null;
  const stagedReady = staged.every((item) => item.variants !== null);
  const stagedBytes = staged.reduce((total, item) => total + (variantFor(item)?.bytes ?? 0), 0);
  // Checked against the batch, not each file: ten photos that each fit
  // individually can still overrun the allowance together.
  const wouldNotFit = remainingBytes !== null && stagedBytes > remainingBytes;

  function submitBatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (staged.length === 0 || !stagedReady || wouldNotFit) return;

    enqueue(staged.map((item) => {
      const variant = variantFor(item);
      return {
        tripId,
        file: variant?.file ?? item.file,
        displayName: item.title.trim() || item.file.name,
        sourceFilename: item.file.name,
        compression: variant?.id ?? "original",
        title: item.title,
        place: item.place,
        capturedAt: item.capturedAt ?? null,
        bytes: variant?.bytes ?? item.file.size,
      };
    }));

    // Closed at once. The queue owns these now, and the grid shows them.
    cancelUpload();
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
      setUploadError(formatRequestError(saveError, "Unable to update media details."));
    } finally {
      setSavingEdit(false);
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
      setUploadError(formatRequestError(deleteError, "Unable to delete media."));
    } finally {
      setDeleting(false);
    }
  }

  function switchTrip(nextTripId: string) {
    if (!nextTripId || nextTripId === tripId) return;
    setTripSwitcherOpen(false);
    window.dispatchEvent(new Event("trippy:navigation-start"));
    router.push(`/trips/${nextTripId}/memories`);
  }

  /**
   * Declared as data so one list serves both placements: words in the heading
   * on a wide screen, an icon in the bar on a phone. "Create recap" was here,
   * disabled; it comes back when recaps exist.
   */
  const memoryActions: PageAction[] = [
    {
      id: "change-trip",
      label: "Change trip",
      icon: Repeat2,
      onClick: () => setTripSwitcherOpen(true),
      disabled: trips.length < 2,
      primary: true,
    },
  ];

  return (
    <AuthGuard>
      <Shell busy={loading} currentTrip={trip}>
        {trip ? (
          <PageHeading
            eyebrow={trip.title}
            pageActions={memoryActions}
            subtitle={trip.title}
            title="Memories"
          />
        ) : null}

        {!loading && error ? (
          <RequestSurface error={error} noun="memories" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!loading && !error && trip && mapData ? (
          <section className={styles.memoryWorkspace}>
            <aside className={styles.locationRail}>
              <div className={styles.locationRailHeading}><span className={styles.eyebrow}>Locations</span><Badge>{placesWithMedia.length}</Badge></div>
              <button className={selectedPlace === "all" ? styles.locationActive : ""} onClick={() => setSelectedPlace("all")} type="button">
                <span className={`${styles.locationThumb} ${styles.actualLocationThumb}`}><ImageIcon aria-hidden="true" size={18} /></span>
                <span><strong>All memories</strong><small>{itemCount(media.length)}</small></span>
              </button>
              {placesWithMedia.map(({ tripPlace, count }) => {
                return (
                  <button className={selectedPlace === tripPlace.place.id ? styles.locationActive : ""} key={tripPlace.id} onClick={() => setSelectedPlace(tripPlace.place.id)} type="button">
                    <span className={`${styles.locationThumb} ${styles.actualLocationThumb}`}><MapPin aria-hidden="true" size={18} /></span>
                    <span><strong>{tripPlace.label || tripPlace.place.name}</strong><small>{itemCount(count)}</small></span>
                  </button>
                );
              })}
            </aside>

            <div className={styles.memoryMain}>
              {canEdit ? (
                <div className={styles.mediaUploadForm}>
                  <div className={styles.captureActions}>
                    <button onClick={() => cameraInput.current?.click()} type="button"><span><Camera aria-hidden="true" size={20} /></span><strong>Take photo</strong><small>Use device camera</small><ArrowRight aria-hidden="true" size={17} /></button>
                    <button onClick={() => uploadInput.current?.click()} type="button"><span><Upload aria-hidden="true" size={20} /></span><strong>Upload media</strong><small>Photos and videos, up to 10</small><ArrowRight aria-hidden="true" size={17} /></button>
                  </div>
                  <input accept="image/*" capture="environment" className={styles.hiddenFileInput} onChange={selectFiles} ref={cameraInput} type="file" />
                  {/* Extensions as well as MIME types: the browser reports
                      application/octet-stream for plenty of ordinary videos,
                      and on a type-only accept list those files are greyed out
                      in the picker before anybody can choose them. */}
                  <input accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,.jpg,.jpeg,.png,.webp,.mp4,.m4v,.mov,.webm" className={styles.hiddenFileInput} multiple onChange={selectFiles} ref={uploadInput} type="file" />
                  {staged.length === 0 && uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
                </div>
              ) : null}

              <div className={styles.galleryToolbar}>
                <div><h2>{selectedPlace === "all" ? "All memories" : mapData.places.find((item) => item.place.id === selectedPlace)?.label || "Saved place"}</h2><span>{itemCount(filteredMedia.length)}</span></div>
                <div aria-label="Gallery view" className={styles.viewSwitch} role="group">
                  <button aria-label="Grid view" aria-pressed={view === "grid"} className={view === "grid" ? styles.viewActive : ""} onClick={() => setView("grid")} type="button"><Grid2X2 aria-hidden="true" size={17} /></button>
                  <button aria-label="List view" aria-pressed={view === "list"} className={view === "list" ? styles.viewActive : ""} onClick={() => setView("list")} type="button"><List aria-hidden="true" size={18} /></button>
                </div>
              </div>

              {filteredMedia.length || pendingUploads.length ? (
                <div className={styles.memoryDays}>
                {pendingUploads.length ? (
                <div className={`${styles.gallery} ${view === "list" ? styles.galleryList : ""}`}>
                  {/* Ahead of the real ones, because they are the newest thing
                      the person did. These are the whole point of not blocking
                      the tray: the upload is visibly happening somewhere rather
                      than holding a dialog open. */}
                  {pendingUploads.map((item) => (
                    <article className={`${styles.memoryCard} ${styles.pendingCard}`} key={item.id}>
                      <div className={`${styles.memoryImage} ${styles.realMediaPreview}`}>
                        <div className={styles.mediaProcessingState}>
                          {item.status === "failed" ? (
                            <>
                              <CircleAlert aria-hidden="true" size={28} />
                              <strong>Not uploaded</strong>
                              <small>{item.error}</small>
                            </>
                          ) : (
                            <>
                              <Upload aria-hidden="true" size={28} />
                              <strong>{item.status === "uploading" ? "Uploading" : "Waiting"}</strong>
                              <small>It will appear here when it lands.</small>
                            </>
                          )}
                        </div>
                      </div>
                      <div className={styles.memoryCopy}>
                        <strong>{item.displayName}</strong>
                        <span>{formatBytes(item.bytes)}</span>
                        {item.status === "failed" ? (
                          <div className={styles.mediaCardActions}>
                            {/* The browser still holds the File, so this costs
                                nothing and nobody has to find the photo again. */}
                            <Button compact icon={Repeat2} onClick={() => retry(item.id)} variant="secondary">Retry</Button>
                            <Button compact onClick={() => dismiss(item.id)} variant="secondary">Discard</Button>
                          </div>
                        ) : null}
                      </div>
                    </article>
                  ))}
                </div>
                ) : null}
                {mediaDays.map((day) => {
                  // The day's confirm: memories here with no place whose time
                  // falls inside something on the timeline.
                  const assignments = canEdit && day.key
                    ? day.items.flatMap((item) => {
                      const place = !item.place && item.captured_at ? suggestPlace(item.captured_at, timeline, tripPlaceIds) : null;
                      return place ? [{ id: item.id, place }] : [];
                    })
                    : [];
                  const dayKey = day.key ?? "undated";
                  return (
                  <section aria-labelledby={`memory-day-${dayKey}`} className={styles.memoryDay} key={dayKey}>
                    <header className={styles.memoryDayHeading}>
                      <h3 id={`memory-day-${dayKey}`}>{day.key ? memoryDayLabel(day.key, trip) : "No date"}</h3>
                      <span>{itemCount(day.items.length)}</span>
                    </header>
                    {assignments.length ? (
                      <p className={styles.memoryDaySuggestion}>
                        <MapPin aria-hidden="true" size={15} />
                        <span>From your timeline: <strong>{placeSummary(assignments.map((entry) => entry.place), placeName)}</strong></span>
                        <Button disabled={taggingDay !== null} icon={Check} onClick={() => void tagDay(dayKey, assignments)} variant="secondary">
                          {taggingDay === dayKey ? "Tagging" : `Tag ${assignments.length}`}
                        </Button>
                      </p>
                    ) : null}
                    {!day.key ? <p className={styles.memoryDayNote}>These files did not say when they were taken. Set a date with the edit button.</p> : null}
                <div className={`${styles.gallery} ${view === "list" ? styles.galleryList : ""}`}>
                  {day.items.map((item) => {
                    const mediaUrl = `/api/proxy/media/${item.id}/download/`;
                    return (
                      <article className={styles.memoryCard} key={item.id}>
                        <div className={`${styles.memoryImage} ${styles.realMediaPreview}`}>
                          {item.processing_status !== "ready" ? (
                            <div className={styles.mediaProcessingState}>
                              <ImageIcon aria-hidden="true" size={28} />
                              <strong>{item.processing_status === "failed" ? "Processing failed" : "Optimizing image"}</strong>
                              <small>{item.processing_status === "failed" ? item.processing_error : "This will appear automatically when ready."}</small>
                            </div>
                          ) : (
                            <button
                              aria-haspopup="dialog"
                              aria-label={`View ${memoryLabel(item)}`}
                              className={styles.mediaPreviewButton}
                              onClick={() => setViewerMediaId(item.id)}
                              type="button"
                            >
                              {item.media_type === "video" ? (
                                <video aria-hidden="true" muted playsInline preload="metadata" src={mediaUrl} tabIndex={-1} />
                              ) : (
                                <img alt="" loading="lazy" src={mediaUrl} />
                              )}
                              <span className={styles.mediaExpandHint}><Maximize2 aria-hidden="true" size={16} /></span>
                            </button>
                          )}
                          <span className={styles.mediaPill}>{item.media_type === "video" ? <Video aria-hidden="true" size={13} /> : <ImageIcon aria-hidden="true" size={13} />}{item.media_type}</span>
                        </div>
                        <div className={styles.memoryCopy}>
                          <strong>{memoryLabel(item)}</strong>
                          {/* Place and time. The place is the heading when
                              there is no title, so it is not said twice. */}
                          <span>
                            {item.title || !item.place_name ? <><MapPin aria-hidden="true" size={13} />{item.place_name || "No place"}<span aria-hidden="true"> · </span></> : <Clock3 aria-hidden="true" size={13} />}
                            <MemoryWhen item={item} timeZone={timeZone} />
                          </span>
                          {/* Only where it tells anybody something. On a trip
                              nobody else can see, every memory is yours and the
                              line would repeat your own name down the page.
                              Absent, rather than guessed at, on memories that
                              predate the field. */}
                          {isShared && item.uploaded_by_name ? (
                            <span><UserRound aria-hidden="true" size={13} />Added by {item.uploaded_by_name}</span>
                          ) : null}
                          {canEdit ? <div className={styles.mediaCardActions}><button aria-label={`Edit ${memoryLabel(item)}`} className={styles.mediaEdit} onClick={() => openEdit(item)} type="button"><Pencil aria-hidden="true" size={15} /></button><button aria-label={`Delete ${memoryLabel(item)}`} className={styles.mediaDelete} onClick={() => setPendingDelete(item)} type="button"><Trash2 aria-hidden="true" size={15} /></button></div> : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
                  </section>
                  );
                })}
                </div>
              ) : <RequestSurface noun="memories for this place" state="empty" />}
            </div>
          </section>
        ) : null}

        {tripSwitcherOpen && trip ? (
          <div aria-labelledby="memory-trip-switcher-title" aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <div className={`${styles.v2Modal} ${styles.memoryTripDialog}`}>
              <div className={styles.memoryTripDialogHeader}>
                <div>
                  <span className={styles.eyebrow}>Memories</span>
                  <h2 id="memory-trip-switcher-title">Change trip</h2>
                </div>
                <Button onClick={() => setTripSwitcherOpen(false)} type="button" variant="secondary">Cancel</Button>
              </div>
              <div className={styles.memoryTripOptions}>
                {trips.map((availableTrip) => {
                  const isCurrentTrip = availableTrip.id === tripId;
                  return (
                    <button
                      aria-current={isCurrentTrip ? "page" : undefined}
                      className={isCurrentTrip ? styles.memoryTripOptionCurrent : ""}
                      disabled={isCurrentTrip}
                      key={availableTrip.id}
                      onClick={() => switchTrip(availableTrip.id)}
                      type="button"
                    >
                      <span>
                        <strong>{availableTrip.title}</strong>
                        <small>{tripDateRange(availableTrip)} · {tripStatus(availableTrip)}</small>
                      </span>
                      {isCurrentTrip ? <span className={styles.memoryTripCurrent}><Check aria-hidden="true" size={15} />Selected</span> : <ArrowRight aria-hidden="true" size={17} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : null}

        {staged.length > 0 ? (
          <div aria-label="Add to memories" aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <form className={`${styles.v2Modal} ${styles.mediaUploadModal}`} onSubmit={submitBatch}>
              <h2>{staged.length === 1 ? "Add to memories" : `Add ${staged.length} to memories`}</h2>
              {overflowNote ? <p className={styles.uploadPreparing}>{overflowNote}</p> : null}

              {staged.some((item) => item.capturedAt === undefined) ? (
                <p className={styles.uploadPreparing}>Reading when each one was taken…</p>
              ) : null}

              {/* By day, because that is how a camera roll is uploaded and how
                  places were planned: one confirm per day takes every
                  suggestion from the timeline, and each file can still be set
                  by hand below it. Lists, not divs: `.v2Modal > div` lays out
                  the button row and would turn these into a sideways row. */}
              <ol className={styles.uploadDays}>
                {groupByDay(staged, (item) => item.capturedAt ?? null, timeZone).map((day) => {
                  const ids = day.items.map((item) => item.id);
                  const suggested = day.items.filter((item) => item.suggestedPlace);
                  const applied = suggested.length > 0 && suggested.every((item) => item.placeFromTimeline || (item.place && item.place !== item.suggestedPlace));
                  const usable = suggested.filter((item) => !item.place || item.placeFromTimeline);
                  return (
                    <li className={styles.uploadDay} key={day.key ?? "undated"}>
                      <div className={styles.uploadDayHeading}>
                        <strong>{day.key && trip ? memoryDayLabel(day.key, trip) : "No date in these files"}</strong>
                        <span>{day.items.length === 1 ? "1 file" : `${day.items.length} files`}</span>
                      </div>
                      {usable.length ? (
                        <p className={styles.uploadDaySuggestion}>
                          <MapPin aria-hidden="true" size={15} />
                          <span>
                            {applied ? "Tagged from your timeline: " : "From your timeline: "}
                            <strong>{placeSummary(usable.map((item) => item.suggestedPlace as string), placeName)}</strong>
                          </span>
                          {applied ? (
                            <Button icon={Undo2} onClick={() => applyDayPlaces(ids, false)} variant="secondary">Undo</Button>
                          ) : (
                            <Button icon={Check} onClick={() => applyDayPlaces(ids, true)} variant="secondary">Use these places</Button>
                          )}
                        </p>
                      ) : null}
                      {day.key === null && day.items.every((item) => item.capturedAt !== undefined) ? (
                        <p className={styles.uploadPreparing}>You can set a date after uploading.</p>
                      ) : null}

                      <ul className={styles.uploadTray}>
                        {day.items.map((item) => {
                          const variant = variantFor(item);
                          return (
                            <li className={styles.uploadRow} key={item.id}>
                              <p className={styles.uploadFileLine}>
                                <strong>{item.file.name}</strong>
                                <span>
                                  {item.capturedAt ? `${tripTime(item.capturedAt, timeZone)} · ` : null}
                                  {variant ? formatBytes(variant.bytes) : formatBytes(item.file.size)}
                                </span>
                              </p>

                              <Field label="Title">
                                <TextInput
                                  onChange={(event) => updateStaged(item.id, { title: event.target.value })}
                                  placeholder="Optional"
                                  value={item.title}
                                />
                              </Field>
                              <Field label="Place">
                                <SelectInput
                                  ariaLabel={`Place for ${item.file.name}`}
                                  options={placeOptions}
                                  value={item.place}
                                  onValueChange={(value) => updateStaged(item.id, { place: value, placeFromTimeline: false })}
                                />
                              </Field>

                              {item.variants === null ? (
                                <p className={styles.uploadPreparing}>Working out the size options…</p>
                              ) : null}
                              {/* Videos come back with one option, so there is nothing
                                  to choose and the control does not appear. */}
                              {item.variants && item.variants.length > 1 ? (
                                <CompressionChoice
                                  onChange={(value) => updateStaged(item.id, { compression: value })}
                                  remainingBytes={remainingBytes}
                                  value={item.compression}
                                  variants={item.variants}
                                />
                              ) : null}

                              <button
                                aria-label={`Remove ${item.file.name}`}
                                className={styles.uploadRowRemove}
                                onClick={() => removeStaged(item.id)}
                                type="button"
                              >
                                <X aria-hidden="true" size={15} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                })}
              </ol>

              {storage ? <StorageMeter storage={storage} pendingBytes={stagedBytes} /> : null}

              {wouldNotFit ? (
                <p className={styles.formError}>
                  {`These need ${formatBytes(stagedBytes)} together and only ${formatBytes(remainingBytes ?? 0)} is left. Remove some, pick smaller versions, or raise the limit.`}
                </p>
              ) : null}
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}

              <div>
                <Button onClick={cancelUpload} type="button" variant="secondary">Cancel</Button>
                <Button disabled={!stagedReady || wouldNotFit} icon={Upload} type="submit">
                  {staged.length === 1 ? "Add memory" : `Add ${staged.length} memories`}
                </Button>
              </div>
            </form>
          </div>
        ) : null}

        {editingMedia && mapData ? (
          <div aria-label={`Edit ${editingMedia.title || editingMedia.original_filename}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <form className={styles.v2Modal} onSubmit={saveMediaDetails}>
              <h2>Edit media details</h2>
              <Field label="Title">
                <TextInput onChange={(event) => setEditTitle(event.target.value)} value={editTitle} />
              </Field>
              <Field label="Place">
                <SelectInput ariaLabel="Place" options={placeOptions} value={editPlace} onValueChange={setEditPlace} />
              </Field>
              <Field label="Captured at">
                <DateInput onChange={setEditCapturedAt} value={editCapturedAt} />
              </Field>
              <p>File: {editingMedia.original_filename}. The file cannot be replaced; delete this item and upload a new one if it needs to change.</p>
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
              <div><Button disabled={savingEdit} onClick={() => setEditingMedia(null)} type="button" variant="secondary">Cancel</Button><Button disabled={savingEdit} type="submit">{savingEdit ? "Saving" : "Save details"}</Button></div>
            </form>
          </div>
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

        {viewerMedia ? (
          <MediaViewer
            item={viewerMedia}
            itemCount={viewerItems.length}
            itemIndex={viewerIndex}
            onClose={closeViewer}
            onMove={moveViewer}
            timeZone={timeZone}
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
