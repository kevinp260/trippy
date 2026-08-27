"use client";

import { ArrowRight, Camera, Check, ChevronLeft, ChevronRight, Grid2X2, ImageIcon, List, MapPin, Maximize2, Pencil, Repeat2, Sparkles, Trash2, Upload, Video, X } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import type { GlobeResponse, GlobeTrip, MediaAsset, PaginatedResponse, Trip, TripMapDataResponse } from "../../types";
import { formatDateTimeInput, parseDateTimeInput } from "../../lib/formatters";
import { prepareMediaUpload } from "../../lib/media-images";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./trippy-prototypes.module.css";
import { tripDateRange, tripStatus } from "./trippy-data";
import { formatRequestError, TrippyPageHeading, TrippyRequestSurface } from "./trippy-integrated-common";
import { TrippyBadge, TrippyButton, TrippyShell } from "./trippy-ui";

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
          <button aria-label="Close media viewer" onClick={onClose} ref={closeButtonRef} type="button">
            <X aria-hidden="true" size={20} />
          </button>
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

export function TrippyMemories({ tripId }: { tripId: string }) {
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
  }, [authorizedRequest, tripId]);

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
  const viewerItems = useMemo(
    () => filteredMedia.filter((item) => item.processing_status === "ready"),
    [filteredMedia],
  );
  const viewerIndex = viewerMediaId ? viewerItems.findIndex((item) => item.id === viewerMediaId) : -1;
  const viewerMedia = viewerIndex >= 0 ? viewerItems[viewerIndex] : null;
  const canEdit = trip ? trip.access_role !== "reader" : false;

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

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    setFile(event.target.files?.[0] ?? null);
    setUploadError(null);
  }

  async function uploadMedia(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setUploadError("Choose a photo or video first.");
      return;
    }
    setUploading(true);
    setUploadStage(file.type.startsWith("image/") ? "preparing" : "uploading");
    setUploadError(null);
    try {
      const prepared = await prepareMediaUpload(file);
      setUploadStage("uploading");
      const payload = new FormData();
      payload.set("file", prepared.file);
      payload.set("source_filename", prepared.sourceFilename);
      if (title.trim()) payload.set("title", title.trim());
      if (uploadPlace) payload.set("place", uploadPlace);
      const created = await authorizedRequest<MediaAsset>(`/trips/${tripId}/media/`, {
        method: "POST",
        body: payload,
      });
      setMedia((current) => [created, ...current]);
      setTitle("");
      setFile(null);
      if (uploadInput.current) uploadInput.current.value = "";
      if (cameraInput.current) cameraInput.current.value = "";
    } catch (saveError) {
      setUploadError(formatRequestError(saveError, "Unable to upload media."));
    } finally {
      setUploading(false);
      setUploadStage("idle");
    }
  }

  function openEdit(item: MediaAsset) {
    setEditingMedia(item);
    setEditTitle(item.title);
    setEditPlace(item.place ?? "");
    setEditCapturedAt(formatDateTimeInput(item.captured_at));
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
          captured_at: parseDateTimeInput(editCapturedAt),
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

  return (
    <AuthGuard>
      <TrippyShell currentTrip={trip}>
        {trip ? (
          <TrippyPageHeading
            actions={(
              <>
                <TrippyButton disabled={trips.length < 2} icon={Repeat2} onClick={() => setTripSwitcherOpen(true)} variant="secondary">Change trip</TrippyButton>
                <TrippyButton disabled icon={Sparkles}>Create recap</TrippyButton>
              </>
            )}
            copy={`${media.length} ${media.length === 1 ? "item" : "items"} saved to this trip.`}
            eyebrow={trip.title}
            title="Memories"
          />
        ) : null}

        {loading ? <TrippyRequestSurface noun="memories" state="loading" /> : null}
        {!loading && error ? (
          <TrippyRequestSurface error={error} noun="memories" onRetry={() => setReloadKey((value) => value + 1)} state="error" />
        ) : null}

        {!loading && !error && trip && mapData ? (
          <section className={styles.memoryWorkspace}>
            <aside className={styles.locationRail}>
              <div className={styles.locationRailHeading}><span className={styles.eyebrow}>Locations</span><TrippyBadge>{mapData.places.length}</TrippyBadge></div>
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
                <form className={styles.mediaUploadForm} onSubmit={uploadMedia}>
                  <div className={styles.captureActions}>
                    <button onClick={() => cameraInput.current?.click()} type="button"><span><Camera aria-hidden="true" size={20} /></span><strong>Take photo</strong><small>Use device camera</small><ArrowRight aria-hidden="true" size={17} /></button>
                    <button onClick={() => uploadInput.current?.click()} type="button"><span><Upload aria-hidden="true" size={20} /></span><strong>Upload media</strong><small>Photos and videos</small><ArrowRight aria-hidden="true" size={17} /></button>
                  </div>
                  <input accept="image/*" capture="environment" className={styles.hiddenFileInput} onChange={selectFile} ref={cameraInput} type="file" />
                  <input accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm" className={styles.hiddenFileInput} onChange={selectFile} ref={uploadInput} type="file" />
                  <div className={styles.mediaUploadFields}>
                    <label><span>Selected file</span><strong>{file?.name || "None"}</strong></label>
                    <label><span>Title</span><input onChange={(event) => setTitle(event.target.value)} value={title} /></label>
                    <label><span>Place</span><select onChange={(event) => setUploadPlace(event.target.value)} value={uploadPlace}><option value="">Unassigned</option>{mapData.places.map((tripPlace) => <option key={tripPlace.id} value={tripPlace.place.id}>{tripPlace.label || tripPlace.place.name}</option>)}</select></label>
                    <TrippyButton disabled={uploading || !file} icon={Upload} type="submit">{uploadStage === "preparing" ? "Preparing image" : uploadStage === "uploading" ? "Uploading" : "Save media"}</TrippyButton>
                  </div>
                  {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
                </form>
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
                          {canEdit ? <div className={styles.mediaCardActions}><button aria-label={`Edit ${item.title || item.original_filename}`} className={styles.mediaEdit} onClick={() => openEdit(item)} type="button"><Pencil aria-hidden="true" size={15} /></button><button aria-label={`Delete ${item.title || item.original_filename}`} className={styles.mediaDelete} onClick={() => setPendingDelete(item)} type="button"><Trash2 aria-hidden="true" size={15} /></button></div> : null}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : <TrippyRequestSurface noun="memories for this place" state="empty" />}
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
                <TrippyButton onClick={() => setTripSwitcherOpen(false)} type="button" variant="secondary">Cancel</TrippyButton>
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

        {editingMedia && mapData ? (
          <div aria-label={`Edit ${editingMedia.title || editingMedia.original_filename}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <form className={`${styles.v2Modal} ${styles.mediaEditModal}`} onSubmit={saveMediaDetails}>
              <h2>Edit media details</h2>
              <label><span>Title</span><input onChange={(event) => setEditTitle(event.target.value)} value={editTitle} /></label>
              <label><span>Place</span><select onChange={(event) => setEditPlace(event.target.value)} value={editPlace}><option value="">Unassigned</option>{mapData.places.map((tripPlace) => <option key={tripPlace.id} value={tripPlace.place.id}>{tripPlace.label || tripPlace.place.name}</option>)}</select></label>
              <label><span>Captured at</span><input onChange={(event) => setEditCapturedAt(event.target.value)} type="datetime-local" value={editCapturedAt} /></label>
              <p>The image file cannot be replaced. Delete this item and upload a new image if the file needs to change.</p>
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
              <div><TrippyButton disabled={savingEdit} onClick={() => setEditingMedia(null)} type="button" variant="secondary">Cancel</TrippyButton><TrippyButton disabled={savingEdit} type="submit">{savingEdit ? "Saving" : "Save details"}</TrippyButton></div>
            </form>
          </div>
        ) : null}

        {pendingDelete ? (
          <div aria-label={`Delete ${pendingDelete.title || pendingDelete.original_filename}`} aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
            <div className={styles.v2ConfirmDialog}>
              <h2>Delete this media item?</h2>
              <p>{pendingDelete.title || pendingDelete.original_filename} and its stored file will be removed permanently.</p>
              {uploadError ? <p className={styles.formError}>{uploadError}</p> : null}
              <div className={styles.headingActions}><TrippyButton disabled={deleting} onClick={() => setPendingDelete(null)} variant="secondary">Cancel</TrippyButton><TrippyButton disabled={deleting} icon={Trash2} onClick={() => void deleteMedia()} variant="danger">{deleting ? "Deleting" : "Delete"}</TrippyButton></div>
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
      </TrippyShell>
    </AuthGuard>
  );
}
