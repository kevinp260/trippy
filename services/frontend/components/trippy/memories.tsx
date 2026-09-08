"use client";

import { ArrowRight, Camera, Check, ChevronLeft, ChevronRight, Download, Grid2X2, ImageIcon, List, MapPin, Maximize2, Pencil, Repeat2, Sparkles, Trash2, Upload, UserRound, Video, X } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { GlobeResponse, GlobeTrip, MediaAsset, PaginatedResponse, StorageQuotaError, Trip, TripMapDataResponse, TripStorage } from "../../types";
import { formatLocalDateInput, parseDateInputPreservingTime } from "../../lib/formatters";
import { buildUploadVariants, formatBytes, type CompressionId, type UploadVariant } from "../../lib/media-images";
import { DateInput, Field, SelectInput, TextInput, type SelectOption } from "../forms/field-controls";
import { ApiError } from "../../lib/api/client";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./styles.module.css";
import { tripDateRange, tripStatus } from "./data";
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
}: {
  item: MediaAsset;
  itemCount: number;
  itemIndex: number;
  onClose: () => void;
  onMove: (offset: -1 | 1) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const mediaUrl = `/api/proxy/media/${item.id}/download/`;
  const label = item.title || item.original_filename;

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
          <span>{item.place_name || "Unassigned"}</span>
          <span aria-hidden="true">·</span>
          <time dateTime={item.captured_at || item.created_at}>{new Date(item.captured_at || item.created_at).toLocaleDateString()}</time>
        </footer>
      </div>
    </div>
  );
}

export function Memories({ tripId }: { tripId: string }) {
  const router = useRouter();
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
  const [trips, setTrips] = useState<GlobeTrip[]>([]);
  const [mapData, setMapData] = useState<TripMapDataResponse | null>(null);
  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPlace, setSelectedPlace] = useState("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [title, setTitle] = useState("");
  const [uploadPlace, setUploadPlace] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState<"idle" | "preparing" | "uploading">("idle");
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [variants, setVariants] = useState<UploadVariant[] | null>(null);
  const [compression, setCompression] = useState<CompressionId>("original");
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

  const refreshStorage = useCallback(async () => {
    try {
      setStorage(await authorizedRequest<TripStorage>(`/trips/${tripId}/storage/`));
    } catch {
      // A missing bar is better than a wrong one: uploads are refused by the
      // server regardless of what is drawn here.
      setStorage(null);
    }
  }, [authorizedRequest, tripId]);

  const loadMemories = useCallback(async () => {
    const requestId = ++loadRequest.current;
    setLoading(true);
    setError(null);
    try {
      const [tripResponse, mapResponse, mediaResponse, tripsResponse] = await Promise.all([
        authorizedRequest<Trip>(`/trips/${tripId}/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`),
        authorizedRequest<PaginatedResponse<MediaAsset>>(`/trips/${tripId}/media/?page_size=100`),
        authorizedRequest<GlobeResponse>("/trips/globe/"),
      ]);
      void refreshStorage();
      if (requestId !== loadRequest.current) return;
      setTrip(tripResponse);
      setMapData(mapResponse);
      setMedia(mediaResponse.results);
      setTrips(tripsResponse.trips);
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
    setMedia([]);
    setSelectedPlace("all");
    setViewerMediaId(null);
    setEditingMedia(null);
    setPendingDelete(null);
    setTripSwitcherOpen(false);
    setTitle("");
    setUploadPlace("");
    setFile(null);
    setUploadError(null);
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
  const viewerItems = useMemo(
    () => filteredMedia.filter((item) => item.processing_status === "ready"),
    [filteredMedia],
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

  function cancelUpload() {
    setFile(null);
    setVariants(null);
    setTitle("");
    setUploadError(null);
    // Without this, choosing the same file again fires no change event and the
    // dialog never reopens.
    if (uploadInput.current) uploadInput.current.value = "";
    if (cameraInput.current) cameraInput.current.value = "";
  }

  /** The server's own sentence when an upload will not fit, or null. */
  function quotaMessage(error: unknown) {
    return error instanceof ApiError && error.code === "storage_quota_exceeded"
      ? error.message
      : null;
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    setFile(picked);
    setUploadError(null);
    setVariants(null);
    if (!picked) return;

    // Encode every option now, so the form can show what each one costs
    // against the space left rather than asking people to guess.
    setUploadStage("preparing");
    void buildUploadVariants(picked)
      .then((options) => {
        setVariants(options);
        setCompression(defaultCompression(options, storage?.remaining_bytes ?? null));
      })
      .finally(() => setUploadStage("idle"));
  }

  const selectedVariant = variants?.find((option) => option.id === compression) ?? variants?.[0] ?? null;
  const remainingBytes = storage?.remaining_bytes ?? null;
  const wouldNotFit = selectedVariant !== null
    && remainingBytes !== null
    && selectedVariant.bytes > remainingBytes;

  async function uploadMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setUploadError("Choose a photo or video first.");
      return;
    }
    const chosen = selectedVariant;
    if (!chosen) {
      setUploadError("Still preparing this file. Try again in a moment.");
      return;
    }
    setUploading(true);
    setUploadStage("uploading");
    setUploadError(null);
    try {
      const payload = new FormData();
      payload.set("file", chosen.file);
      payload.set("source_filename", file.name);
      payload.set("compression", chosen.id);
      if (title.trim()) payload.set("title", title.trim());
      if (uploadPlace) payload.set("place", uploadPlace);
      const created = await authorizedRequest<MediaAsset>(`/trips/${tripId}/media/`, {
        method: "POST",
        body: payload,
      });
      setMedia((current) => [created, ...current]);
      setTitle("");
      setFile(null);
      setVariants(null);
      if (uploadInput.current) uploadInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
      void refreshStorage();
    } catch (saveError) {
      setUploadError(quotaMessage(saveError) ?? formatRequestError(saveError, "Unable to upload media."));
      // The server is the authority on space, and it just disagreed with what
      // the bar was showing. Re-read rather than leave a stale number up.
      void refreshStorage();
    } finally {
      setUploading(false);
      setUploadStage("idle");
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
      setUploadError(formatRequestError(saveError, "Unable to update media details."));
    } finally {
      setSavingEdit(false);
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
   * on a wide screen, and on a phone an icon in the bar for Change trip with
   * Create recap behind the overflow, where it keeps its label.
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
    { id: "create-recap", label: "Create recap", icon: Sparkles, disabled: true },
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
              <div className={styles.locationRailHeading}><span className={styles.eyebrow}>Locations</span><Badge>{mapData.places.length}</Badge></div>
              <button className={selectedPlace === "all" ? styles.locationActive : ""} onClick={() => setSelectedPlace("all")} type="button">
                <span className={`${styles.locationThumb} ${styles.actualLocationThumb}`}><ImageIcon aria-hidden="true" size={18} /></span>
                <span><strong>All memories</strong><small>{media.length} items</small></span>
              </button>
              {mapData.places.map((tripPlace) => {
                const count = media.filter((item) => item.place === tripPlace.place.id).length;
                return (
                  <button className={selectedPlace === tripPlace.place.id ? styles.locationActive : ""} key={tripPlace.id} onClick={() => setSelectedPlace(tripPlace.place.id)} type="button">
                    <span className={`${styles.locationThumb} ${styles.actualLocationThumb}`}><MapPin aria-hidden="true" size={18} /></span>
                    <span><strong>{tripPlace.label || tripPlace.place.name}</strong><small>{count} items</small></span>
                  </button>
                );
              })}
            </aside>

            <div className={styles.memoryMain}>
              {canEdit ? (
                <div className={styles.mediaUploadForm}>
                  <div className={styles.captureActions}>
                    <button onClick={() => cameraInput.current?.click()} type="button"><span><Camera aria-hidden="true" size={20} /></span><strong>Take photo</strong><small>Use device camera</small><ArrowRight aria-hidden="true" size={17} /></button>
                    <button onClick={() => uploadInput.current?.click()} type="button"><span><Upload aria-hidden="true" size={20} /></span><strong>Upload media</strong><small>Photos and videos</small><ArrowRight aria-hidden="true" size={17} /></button>
                  </div>
                  <input accept="image/*" capture="environment" className={styles.hiddenFileInput} onChange={selectFile} ref={cameraInput} type="file" />
                  <input accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" className={styles.hiddenFileInput} onChange={selectFile} ref={uploadInput} type="file" />
                  {!file && uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
                </div>
              ) : null}

              <div className={styles.galleryToolbar}>
                <div><h2>{selectedPlace === "all" ? "All memories" : mapData.places.find((item) => item.place.id === selectedPlace)?.label || "Saved place"}</h2><span>{filteredMedia.length} items</span></div>
                <div aria-label="Gallery view" className={styles.viewSwitch} role="group">
                  <button aria-label="Grid view" aria-pressed={view === "grid"} className={view === "grid" ? styles.viewActive : ""} onClick={() => setView("grid")} type="button"><Grid2X2 aria-hidden="true" size={17} /></button>
                  <button aria-label="List view" aria-pressed={view === "list"} className={view === "list" ? styles.viewActive : ""} onClick={() => setView("list")} type="button"><List aria-hidden="true" size={18} /></button>
                </div>
              </div>

              {filteredMedia.length ? (
                <div className={`${styles.gallery} ${view === "list" ? styles.galleryList : ""}`}>
                  {filteredMedia.map((item) => {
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
                              aria-label={`View ${item.title || item.original_filename}`}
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
                          <strong>{item.title || item.original_filename}</strong>
                          <span><MapPin aria-hidden="true" size={13} />{item.place_name || "Unassigned"} · {new Date(item.captured_at || item.created_at).toLocaleDateString()}</span>
                          {/* Only where it tells anybody something. On a trip
                              nobody else can see, every memory is yours and the
                              line would repeat your own name down the page.
                              Absent, rather than guessed at, on memories that
                              predate the field. */}
                          {isShared && item.uploaded_by_name ? (
                            <span><UserRound aria-hidden="true" size={13} />Added by {item.uploaded_by_name}</span>
                          ) : null}
                          {canEdit ? <div className={styles.mediaCardActions}><button aria-label={`Edit ${item.title || item.original_filename}`} className={styles.mediaEdit} onClick={() => openEdit(item)} type="button"><Pencil aria-hidden="true" size={15} /></button><button aria-label={`Delete ${item.title || item.original_filename}`} className={styles.mediaDelete} onClick={() => setPendingDelete(item)} type="button"><Trash2 aria-hidden="true" size={15} /></button></div> : null}
                        </div>
                      </article>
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

        {file ? (
          <div aria-label={`Add ${file.name}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <form className={`${styles.v2Modal} ${styles.mediaUploadModal}`} onSubmit={uploadMedia}>
              <h2>Add to memories</h2>
              <p className={styles.uploadFileLine}>
                <strong>{file.name}</strong>
                <span>{formatBytes(file.size)}</span>
              </p>

              {/* The app's own field primitives, the same ones the trip item
                  form uses. A bare <label><input> here rendered a raw browser
                  input beside its label while the Place row underneath — which
                  gets its shell from SelectInput — looked like the rest of the
                  app. */}
              <Field label="Title">
                <TextInput
                  autoFocus
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="Optional"
                  value={title}
                />
              </Field>
              <Field label="Place">
                <SelectInput ariaLabel="Place" options={placeOptions} value={uploadPlace} onValueChange={setUploadPlace} />
              </Field>

              {uploadStage === "preparing" ? (
                <p className={styles.uploadPreparing}>Working out the size options…</p>
              ) : null}
              {variants && variants.length > 1 ? (
                <CompressionChoice
                  onChange={setCompression}
                  remainingBytes={remainingBytes}
                  value={compression}
                  variants={variants}
                />
              ) : null}
              {storage ? <StorageMeter storage={storage} pendingBytes={selectedVariant?.bytes ?? 0} /> : null}

              {wouldNotFit && selectedVariant ? (
                <p className={styles.formError}>
                  {`This needs ${formatBytes(selectedVariant.bytes)} and only ${formatBytes(remainingBytes ?? 0)} is left. Pick a smaller version, delete some memories, or raise the limit.`}
                </p>
              ) : null}
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}

              <div>
                <Button disabled={uploading} onClick={cancelUpload} type="button" variant="secondary">Cancel</Button>
                <Button disabled={uploading || !selectedVariant || wouldNotFit} icon={Upload} type="submit">
                  {uploadStage === "uploading" ? "Uploading" : "Add memory"}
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
              <p>The image file cannot be replaced. Delete this item and upload a new image if the file needs to change.</p>
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
              <div><Button disabled={savingEdit} onClick={() => setEditingMedia(null)} type="button" variant="secondary">Cancel</Button><Button disabled={savingEdit} type="submit">{savingEdit ? "Saving" : "Save details"}</Button></div>
            </form>
          </div>
        ) : null}

        {pendingDelete ? (
          <div aria-label={`Delete ${pendingDelete.title || pendingDelete.original_filename}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <div className={styles.v2ConfirmDialog}>
              <h2>Delete this media item?</h2>
              <p>{pendingDelete.title || pendingDelete.original_filename} and its stored file will be removed permanently.</p>
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
              <div className={styles.headingActions}><Button disabled={deleting} onClick={() => setPendingDelete(null)} variant="secondary">Cancel</Button><Button disabled={deleting} icon={Trash2} onClick={() => void deleteMedia()} variant="danger">{deleting ? "Deleting" : "Delete"}</Button></div>
            </div>
          </div>
        ) : null}

        {viewerMedia ? (
          <MediaViewer
            item={viewerMedia}
            itemCount={viewerItems.length}
            itemIndex={viewerIndex}
            onClose={closeViewer}
            onMove={moveViewer}
          />
        ) : null}
      </Shell>
    </AuthGuard>
  );
}
