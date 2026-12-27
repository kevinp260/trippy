"use client";

import { ChevronLeft, ChevronRight, Download, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Dialog, Modal, ModalOverlay } from "react-aria-components";

import { mediaUrl, type MediaSize } from "../../lib/media-url";
import type { MediaAsset } from "../../types";
import { Button, IconButton, LoadingBar, Menu, useDownload, type MenuAction } from "../kit";
import styles from "./media-viewer.module.css";
import { tripTime } from "./memory-days";

/**
 * What a memory is called on screen: the title someone gave it, else where it
 * was taken. The filename ("IMG_0412.jpg") says nothing about the trip; it is
 * kept, and shown in the edit dialog.
 */
export function memoryLabel(item: MediaAsset) {
  return item.title || item.place_name || (item.media_type === "video" ? "Video" : "Photo");
}

/** When a memory was taken, on the trip's clock; or when it was added, if the file did not say. */
export function MemoryWhen({ item, timeZone, withDay = false }: { item: MediaAsset; timeZone: string; withDay?: boolean }) {
  if (!item.captured_at) {
    return <time dateTime={item.created_at}>Added {new Date(item.created_at).toLocaleDateString()}</time>;
  }
  const time = tripTime(item.captured_at, timeZone);
  const day = withDay
    ? new Intl.DateTimeFormat(undefined, { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(item.captured_at))
    : null;
  return <time dateTime={item.captured_at}>{day ? `${day}, ${time}` : time}</time>;
}

/** How far a finger goes sideways before it means the next one. */
const SWIPE = 48;

/** What stands on the stage until the file is in, and when it does not come. */
function Coming({ what, over, progress, failed, done, onRetry }: { what: "photo" | "video"; /** A small one is showing already, so it stands below. */ over: boolean; progress?: number | null; failed: string | null; done: boolean; onRetry: () => void }) {
  return (
    <div className={styles.coming} data-done={(!failed && done) || undefined} data-over={over || undefined}>
      <div>
        {failed ? (
          <>
            <p role="alert">{failed}</p>
            <Button icon={RotateCw} onClick={onRetry} variant="secondary">Try again</Button>
          </>
        ) : <LoadingBar done={done} label={done ? undefined : `Getting the ${what}`} value={progress} />}
      </div>
    </div>
  );
}

function FullVideo({ item, label }: { item: MediaAsset; label: string }) {
  const src = mediaUrl(item);
  const picture = item.copies.includes("small") ? mediaUrl(item, "small") : undefined;
  const [state, setState] = useState<"loading" | "ready" | "failed" | "unplayable">("loading");
  const [attempt, setAttempt] = useState(0);
  const ref = useRef<HTMLVideoElement>(null);
  const settle = () => setState((current) => (current === "loading" ? "ready" : current));

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    element.src = src;
    return () => {
      // Without this the browser goes on fetching a video nobody is watching.
      element.removeAttribute("src");
      element.load();
    };
  }, [src, attempt]);

  return (
    <>
      {picture && state !== "ready" ? <img alt="" data-ready src={picture} style={photoSize(item)} /> : null}
      <video
        aria-label={label}
        controls
        data-ready={state === "ready" || undefined}
        onError={(event) => {
          if (!event.currentTarget.getAttribute("src")) return;
          setState(event.currentTarget.error?.code === MediaError.MEDIA_ERR_NETWORK ? "failed" : "unplayable");
        }}
        onLoadedData={settle}
        onSuspend={settle}
        playsInline
        poster={picture}
        preload="metadata"
        ref={ref}
      />
      <Coming
        done={state === "ready"}
        failed={state === "failed" ? "The video did not load." : state === "unplayable" ? "This browser could not play the video. You can download it at the top." : null}
        onRetry={() => { setState("loading"); setAttempt((count) => count + 1); }}
        over={Boolean(picture)}
        what="video"
      />
    </>
  );
}

/** As large as the stage, never larger than the photo itself. */
function photoSize(item: MediaAsset) {
  return { maxWidth: item.width ?? undefined, maxHeight: item.height ?? undefined };
}

/** What `screen` has on its longest side. */
const SCREEN_PIXELS = 1600;

/** Whether this window shows more of a photo than its copy for a phone holds. */
function outgrowsCopy(item: MediaAsset) {
  if (!item.width || !item.height) return false;
  const fit = Math.min(window.innerWidth / item.width, window.innerHeight / item.height, 1);
  return Math.max(item.width, item.height) * fit * window.devicePixelRatio > SCREEN_PIXELS * 1.3;
}

/** The file itself, over its copy, once somebody looks closer. The copy stays if it does not come. */
function Closer({ item }: { item: MediaAsset }) {
  const file = useDownload(mediaUrl(item));
  const [drawn, setDrawn] = useState(false);
  return file.src ? <img alt="" data-ready={drawn || undefined} onLoad={() => setDrawn(true)} src={file.src} style={photoSize(item)} /> : null;
}

function FullPhoto({ item, label }: { item: MediaAsset; label: string }) {
  const [size] = useState<MediaSize | undefined>(() => (item.copies.includes("screen") && !outgrowsCopy(item) ? "screen" : undefined));
  const file = useDownload(mediaUrl(item, size));
  const [drawn, setDrawn] = useState(false);
  const [closer, setCloser] = useState(false);
  const small = item.copies.includes("small");

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!size || !viewport) return undefined;
    const look = () => { if (viewport.scale > 1.4) setCloser(true); };
    viewport.addEventListener("resize", look);
    return () => viewport.removeEventListener("resize", look);
  }, [size]);

  return (
    <>
      {small && !drawn ? <img alt="" data-ready src={mediaUrl(item, "small")} style={photoSize(item)} /> : null}
      {file.src ? <img alt={label} data-ready={drawn || undefined} onLoad={() => setDrawn(true)} src={file.src} style={photoSize(item)} /> : null}
      {closer && drawn ? <Closer item={item} /> : null}
      <Coming done={drawn} failed={file.failed ? "The photo did not load." : null} onRetry={file.retry} over={small} progress={file.progress} what="photo" />
    </>
  );
}

/** One memory, filling the screen, with the ones before and after it. */
export function MediaViewer({
  actions = [],
  item,
  itemCount,
  itemIndex,
  onClose,
  onMove,
  showAuthor = false,
  timeZone,
}: {
  /** What can be done with it, behind the dots. */
  actions?: MenuAction[];
  item: MediaAsset;
  itemCount: number;
  itemIndex: number;
  onClose: () => void;
  onMove: (offset: -1 | 1) => void;
  /** Say who added it: only worth it on a trip others add to. */
  showAuthor?: boolean;
  timeZone: string;
}) {
  const from = useRef<{ x: number; y: number } | null>(null);
  const label = memoryLabel(item);

  // Focus, Escape and the page behind are react-aria's; the arrows are ours.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowLeft" && itemIndex > 0) onMove(-1);
      else if (event.key === "ArrowRight" && itemIndex < itemCount - 1) onMove(1);
      else return;
      event.preventDefault();
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [itemCount, itemIndex, onMove]);

  return (
    <ModalOverlay className={styles.viewer} isDismissable isOpen onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal className={styles.viewerFrame}>
        <Dialog aria-label={label} className={styles.viewerDialog}>
          <header>
            <IconButton icon={X} label="Close" onClick={onClose} tone="ghost" />
            <p><strong>{label}</strong><span>{itemIndex + 1} of {itemCount}</span></p>
            {/* A plain link, so the browser handles saving. The `download=1`
                flag reaches the API through the proxy and flips the response
                to an attachment; without it the same URL renders inline. */}
            <a aria-label={`Download ${label}`} href={`${mediaUrl(item)}?download=1`} title="Download"><Download aria-hidden="true" size={21} /></a>
            {actions.length ? <Menu actions={actions} label={`Actions for ${label}`} tone="ghost" /> : null}
          </header>

          <div
            className={styles.stage}
            onTouchEnd={(event) => {
              const start = from.current;
              from.current = null;
              // A pinched picture is being looked at, not left.
              if (!start || (window.visualViewport?.scale ?? 1) > 1.05) return;
              const x = event.changedTouches[0].clientX - start.x;
              const y = event.changedTouches[0].clientY - start.y;
              if (Math.abs(x) < SWIPE || Math.abs(x) < Math.abs(y) * 1.5) return;
              if (x < 0 && itemIndex < itemCount - 1) onMove(1);
              if (x > 0 && itemIndex > 0) onMove(-1);
            }}
            onTouchStart={(event) => {
              from.current = event.touches.length === 1 ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null;
            }}
          >
            {item.processing_status !== "ready" ? (
              <p>{item.processing_error || "This one could not be prepared. Delete it and add it again."}</p>
            ) : item.media_type === "video" ? (
              <FullVideo item={item} key={item.id} label={label} />
            ) : (
              <FullPhoto item={item} key={item.id} label={label} />
            )}
          </div>

          <footer>
            <IconButton disabled={itemIndex === 0} icon={ChevronLeft} label="Previous" onClick={() => onMove(-1)} tone="ghost" />
            <p>{item.place_name || "No place"} · <MemoryWhen item={item} timeZone={timeZone} withDay />{showAuthor && item.uploaded_by_name ? ` · ${item.uploaded_by_name}` : null}</p>
            <IconButton disabled={itemIndex === itemCount - 1} icon={ChevronRight} label="Next" onClick={() => onMove(1)} tone="ghost" />
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
