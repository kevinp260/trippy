"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useAuth } from "../layout/auth-provider";
import type { CompressionId } from "../../lib/media-images";
import { tooLarge, uploadProblem } from "../../lib/upload-problem";
import type { MediaAsset } from "../../types";

/**
 * Uploads that outlive the dialog that started them, and the page they started on.
 *
 * Uploading used to hold the modal open and disable its own cancel button until
 * the request came back. For a photo that is a moment; for a 30MB video it is
 * minutes of staring at a dialog that cannot be dismissed. Nothing about an
 * upload needs the person who started it to keep watching, so this runs them
 * out here and the page shows placeholders instead.
 *
 * Mounted above the router in `app/providers.tsx` so navigating away does not
 * unmount the work. A queue owned by the memories page would die the moment
 * somebody clicked through to their timeline, which is exactly what a person
 * does after starting ten uploads.
 */

export type QueuedUpload = {
  id: string;
  tripId: string;
  /** What is actually sent — a re-encoded variant, or the original file. */
  file: File;
  /** The name to show while it uploads, and to report a failure against. */
  displayName: string;
  sourceFilename: string;
  compression: CompressionId;
  title: string;
  place: string;
  /** When the file says it was taken, as an ISO instant, or null. */
  capturedAt: string | null;
  bytes: number;
  status: "waiting" | "uploading" | "failed";
  error: string | null;
  /** False when sending it again would end the same way. */
  canRetry: boolean;
};

export type UploadRequest = Omit<QueuedUpload, "id" | "status" | "error" | "canRetry">;

type UploadQueueValue = {
  /** Everything still in flight or failed, across every trip. */
  items: QueuedUpload[];
  /** How many are in flight anywhere, for the app chrome. */
  activeCount: number;
  enqueue: (requests: UploadRequest[]) => void;
  retry: (id: string) => void;
  dismiss: (id: string) => void;
  /**
   * Assets the queue has successfully created, newest first, so a page that
   * mounted after the upload finished still learns about them.
   */
  completed: MediaAsset[];
  acknowledge: (ids: string[]) => void;
};

const UploadQueueContext = createContext<UploadQueueValue | null>(null);

let nextId = 0;

export function UploadQueueProvider({ children }: { children: React.ReactNode }) {
  const { authorizedRequest } = useAuth();
  const [items, setItems] = useState<QueuedUpload[]>([]);
  const [completed, setCompleted] = useState<MediaAsset[]>([]);
  // The upload loop reads this rather than `items`, so starting a new batch
  // while one is running does not restart the loop or re-send anything.
  const running = useRef(false);
  const itemsRef = useRef<QueuedUpload[]>([]);
  itemsRef.current = items;

  const send = useCallback(async (item: QueuedUpload) => {
    const payload = new FormData();
    payload.set("file", item.file);
    payload.set("source_filename", item.sourceFilename);
    payload.set("compression", item.compression);
    if (item.title.trim()) payload.set("title", item.title.trim());
    if (item.place) payload.set("place", item.place);
    if (item.capturedAt) payload.set("captured_at", item.capturedAt);
    return authorizedRequest<MediaAsset>(`/trips/${item.tripId}/media/`, {
      method: "POST",
      body: payload,
    });
  }, [authorizedRequest]);

  // One at a time, deliberately. `handleAuthenticatedProxy` buffers each request
  // body whole in the Next process so it can replay it after a token refresh,
  // so ten concurrent videos would be ten whole videos in memory at once.
  const drain = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    try {
      // Ids already picked up in this pass. `itemsRef` only refreshes on
      // render, so between marking an item uploading and awaiting the request
      // it can still read as waiting — and the same file would be sent twice.
      // A retry sets the status back and starts a fresh pass with a fresh set.
      const attempted = new Set<string>();
      for (;;) {
        const next = itemsRef.current.find(
          (item) => item.status === "waiting" && !attempted.has(item.id),
        );
        if (!next) break;
        attempted.add(next.id);

        setItems((current) => current.map((item) =>
          item.id === next.id ? { ...item, status: "uploading", error: null } : item
        ));

        try {
          const created = await send(next);
          setCompleted((current) => [created, ...current]);
          setItems((current) => current.filter((item) => item.id !== next.id));
        } catch (uploadError) {
          // The File is still held, so retrying costs nothing and the person
          // does not have to find the photo again.
          const message = uploadProblem(uploadError, next.bytes);
          setItems((current) => current.map((item) =>
            item.id === next.id ? { ...item, status: "failed", error: message } : item
          ));
        }
      }
    } finally {
      running.current = false;
    }
  }, [send]);

  const enqueue = useCallback((requests: UploadRequest[]) => {
    if (requests.length === 0) return;
    const queued: QueuedUpload[] = requests.map((request) => {
      const error = tooLarge(request.bytes);
      return { ...request, id: `upload-${nextId++}`, status: error ? "failed" : "waiting", error, canRetry: !error };
    });
    setItems((current) => [...current, ...queued]);
  }, []);

  const retry = useCallback((id: string) => {
    setItems((current) => current.map((item) =>
      item.id === id ? { ...item, status: "waiting", error: null } : item
    ));
  }, []);

  const dismiss = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const acknowledge = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const taken = new Set(ids);
    setCompleted((current) => current.filter((asset) => !taken.has(asset.id)));
  }, []);

  // Starts the loop whenever something is waiting, including after a retry.
  useEffect(() => {
    if (items.some((item) => item.status === "waiting")) {
      void drain();
    }
  }, [items, drain]);

  const activeCount = items.filter((item) => item.status !== "failed").length;

  // Closing the tab is the one exit this cannot survive: the request dies with
  // the page and the File goes with it.
  useEffect(() => {
    if (activeCount === 0) return undefined;
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [activeCount]);

  const value = useMemo<UploadQueueValue>(() => ({
    items,
    activeCount,
    enqueue,
    retry,
    dismiss,
    completed,
    acknowledge,
  }), [items, activeCount, enqueue, retry, dismiss, completed, acknowledge]);

  return <UploadQueueContext.Provider value={value}>{children}</UploadQueueContext.Provider>;
}

export function useUploadQueue() {
  const context = useContext(UploadQueueContext);
  if (!context) {
    throw new Error("useUploadQueue must be used within an UploadQueueProvider.");
  }
  return context;
}
