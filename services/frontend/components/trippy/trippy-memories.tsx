"use client";

import { ArrowRight, Camera, Grid2X2, ImageIcon, List, MapPin, Pencil, Sparkles, Trash2, Upload, Video } from "lucide-react";
import type { ChangeEvent, FormEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { MediaAsset, PaginatedResponse, Trip, TripMapDataResponse } from "../../types";
import { formatDateTimeInput, parseDateTimeInput } from "../../lib/formatters";
import { prepareMediaUpload } from "../../lib/media-images";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import styles from "./trippy-prototypes.module.css";
import { formatRequestError, TrippyPageHeading, TrippyRequestSurface } from "./trippy-integrated-common";
import { TrippyBadge, TrippyButton, TrippyShell } from "./trippy-ui";

export function TrippyMemories({ tripId }: { tripId: string }) {
  const { authorizedRequest, isAuthenticated, ready } = useAuth();
  const [trip, setTrip] = useState<Trip | null>(null);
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
  const uploadInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);

  const loadMemories = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [tripResponse, mapResponse, mediaResponse] = await Promise.all([
        authorizedRequest<Trip>(`/trips/${tripId}/`),
        authorizedRequest<TripMapDataResponse>(`/trips/${tripId}/map-data/`),
        authorizedRequest<PaginatedResponse<MediaAsset>>(`/trips/${tripId}/media/?page_size=100`),
      ]);
      setTrip(tripResponse);
      setMapData(mapResponse);
      setMedia(mediaResponse.results);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load trip memories."));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, tripId]);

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
  const canEdit = trip ? trip.access_role !== "reader" : false;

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

  return (
    <AuthGuard>
      <TrippyShell currentTrip={trip}>
        {trip ? (
          <TrippyPageHeading
            actions={<TrippyButton disabled icon={Sparkles}>Create recap</TrippyButton>}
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
                          ) : item.media_type === "video" ? (
                            <video aria-label={item.title || item.original_filename} controls preload="metadata" src={mediaUrl} />
                          ) : (
                            <img alt={item.title || item.original_filename} loading="lazy" src={mediaUrl} />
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
      </TrippyShell>
    </AuthGuard>
  );
}
