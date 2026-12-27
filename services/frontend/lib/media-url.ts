import type { MediaAsset } from "../types";

/** 720 pixels, for a grid, or 1600, which fills a phone. */
export type MediaSize = "small" | "screen";

/** A memory's file, or the smaller copy of it where there is one. */
export function mediaUrl(item: MediaAsset, size?: MediaSize) {
  const address = `/api/proxy/media/${item.id}/download/`;
  return size && item.copies.includes(size) ? `${address}?size=${size}` : address;
}

const PREPARING_MS = 2 * 60_000;

/**
 * Added a moment ago, and its small copy is seconds away: worth waiting for,
 * where loading the file whole would take longer. An older photo without one is
 * in line behind the rest, so it is shown as it is.
 */
export function isPreparing(item: MediaAsset, now = Date.now()) {
  return item.copies_pending && now - Date.parse(item.created_at) < PREPARING_MS;
}

/** What a tile of the mosaic loads. The one tile of a day is as wide as the page. */
export function mediaTile(item: MediaAsset, alone: boolean) {
  const video = item.media_type === "video";
  return {
    src: mediaUrl(item, alone && item.copies.includes("screen") ? "screen" : "small"),
    video,
    clip: video && !item.copies.includes("small"),
  };
}
