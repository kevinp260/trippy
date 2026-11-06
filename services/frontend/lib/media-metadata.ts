/**
 * When a photo or video was taken, read from the file in the browser.
 *
 * Read here rather than on the server because the server never sees the
 * original of a compressed upload: Balanced and Space saver are re-encoded
 * through a canvas, which drops the metadata. Only the date is read. Location
 * is never looked at, and the server blanks it from what is stored
 * (docs/decisions/0026-memories-dates-places-no-location.md).
 */

import { zonedInputToUtc } from "./formatters";

export type CaptureTime =
  /** A camera's wall clock, with its UTC offset when the camera recorded one. */
  | { kind: "wall"; wall: string; offset: string | null }
  /** An exact instant, as video containers record it. */
  | { kind: "instant"; instant: string };

const HEAD_BYTES = 256 * 1024;
// Seconds between 1904-01-01 (QuickTime's epoch) and 1970-01-01.
const QUICKTIME_EPOCH_OFFSET = 2082844800;

const TAG_EXIF_IFD = 0x8769;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_OFFSET_TIME = 0x9010;
const TAG_OFFSET_TIME_ORIGINAL = 0x9011;

function plausible(year: number) {
  return year >= 1990 && year <= new Date().getFullYear() + 1;
}

/** "2026:11:05 14:32:10" → "2026-11-05T14:32:10", or null. */
function exifWall(value: string | null) {
  const match = value?.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match || !plausible(Number(match[1]))) return null;
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}`;
}

function exifOffset(value: string | null) {
  return value && /^[+-]\d{2}:\d{2}$/.test(value) ? value : null;
}

/** DateTimeOriginal (or DateTime) and its offset from a TIFF block. */
function readTiff(view: DataView, start: number, end: number): CaptureTime | null {
  if (end - start < 8) return null;
  const order = view.getUint16(start);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return null;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);

  function entries(offset: number) {
    const at = start + offset;
    if (offset < 8 || at + 2 > end) return new Map<number, number>();
    const count = u16(at);
    const found = new Map<number, number>();
    for (let index = 0; index < count; index += 1) {
      const entry = at + 2 + index * 12;
      if (entry + 12 > end) break;
      found.set(u16(entry), entry);
    }
    return found;
  }

  function ascii(entry: number | undefined) {
    if (entry === undefined || u16(entry + 2) !== 2) return null;
    const count = u32(entry + 4);
    const at = count <= 4 ? entry + 8 : start + u32(entry + 8);
    if (at + count > end) return null;
    let text = "";
    for (let index = 0; index < count; index += 1) {
      const code = view.getUint8(at + index);
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
    return text.trim();
  }

  const ifd0 = entries(u32(start + 4));
  const exifPointer = ifd0.get(TAG_EXIF_IFD);
  const exif = exifPointer !== undefined ? entries(u32(exifPointer + 8)) : new Map<number, number>();

  const original = exifWall(ascii(exif.get(TAG_DATETIME_ORIGINAL)));
  if (original) {
    return { kind: "wall", wall: original, offset: exifOffset(ascii(exif.get(TAG_OFFSET_TIME_ORIGINAL))) };
  }
  // DateTime is when the file was last changed, which for a phone photo is
  // when it was taken; an editor may have moved it, so it is only a fallback.
  const modified = exifWall(ascii(ifd0.get(TAG_DATETIME)));
  return modified ? { kind: "wall", wall: modified, offset: exifOffset(ascii(exif.get(TAG_OFFSET_TIME))) } : null;
}

function fromJpeg(view: DataView): CaptureTime | null {
  let at = 2;
  while (at + 4 <= view.byteLength) {
    if (view.getUint8(at) !== 0xff) return null;
    const marker = view.getUint8(at + 1);
    if (marker === 0xda || marker === 0xd9) return null;
    const length = view.getUint16(at + 2);
    const data = at + 4;
    const end = Math.min(at + 2 + length, view.byteLength);
    // "Exif\0\0"
    if (marker === 0xe1 && view.getUint32(data) === 0x45786966 && view.getUint16(data + 4) === 0) {
      const found = readTiff(view, data + 6, end);
      if (found) return found;
    }
    at += 2 + length;
  }
  return null;
}

function fromWebp(view: DataView): CaptureTime | null {
  let at = 12;
  while (at + 8 <= view.byteLength) {
    const kind = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, 4));
    const length = view.getUint32(at + 4, true);
    const data = at + 8;
    if (kind === "EXIF") {
      const tiff = view.getUint32(data) === 0x45786966 ? data + 6 : data;
      return readTiff(view, tiff, Math.min(data + length, view.byteLength));
    }
    at = data + length + (length & 1);
  }
  return null;
}

function fromPng(view: DataView): CaptureTime | null {
  let at = 8;
  while (at + 12 <= view.byteLength) {
    const length = view.getUint32(at);
    const kind = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at + 4, 4));
    if (kind === "eXIf") return readTiff(view, at + 8, Math.min(at + 8 + length, view.byteLength));
    if (kind === "IDAT" || kind === "IEND") return null;
    at += 12 + length;
  }
  return null;
}

async function bytes(file: File, start: number, end: number) {
  return new DataView(await file.slice(start, end).arrayBuffer());
}

/** The movie header's creation time, walking boxes without reading the media. */
async function fromQuickTime(file: File): Promise<CaptureTime | null> {
  let at = 0;
  while (at + 8 <= file.size) {
    const header = await bytes(file, at, at + 16);
    let size = header.getUint32(0);
    const kind = header.getUint32(4);
    let headerSize = 8;
    if (size === 1) {
      size = Number(header.getBigUint64(8));
      headerSize = 16;
    } else if (size === 0) {
      size = file.size - at;
    }
    if (size < headerSize) return null;
    if (kind === 0x6d6f6f76) {
      // moov: mvhd is its first child in practice, and small.
      const moov = await bytes(file, at + headerSize, Math.min(at + size, at + headerSize + 4096));
      let child = 0;
      while (child + 8 <= moov.byteLength) {
        const childSize = moov.getUint32(child);
        if (moov.getUint32(child + 4) === 0x6d766864) {
          const version = moov.getUint8(child + 8);
          const seconds = version === 1
            ? Number(moov.getBigUint64(child + 12))
            : moov.getUint32(child + 12);
          if (!seconds) return null;
          const instant = new Date((seconds - QUICKTIME_EPOCH_OFFSET) * 1000);
          return plausible(instant.getUTCFullYear()) ? { kind: "instant", instant: instant.toISOString() } : null;
        }
        if (childSize < 8) return null;
        child += childSize;
      }
      return null;
    }
    at += size;
  }
  return null;
}

/** When the file says it was taken, or null when it does not say. */
export async function readCaptureTime(file: File): Promise<CaptureTime | null> {
  try {
    const name = file.name.toLowerCase();
    if (file.type.startsWith("video/") || /\.(mp4|m4v|mov)$/.test(name)) {
      return await fromQuickTime(file);
    }
    const view = await bytes(file, 0, HEAD_BYTES);
    if (view.byteLength < 12) return null;
    if (view.getUint16(0) === 0xffd8) return fromJpeg(view);
    if (view.getUint32(0) === 0x89504e47) return fromPng(view);
    if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) return fromWebp(view);
    return null;
  } catch {
    // A truncated or unusual file is a photo without a known date, not an error.
    return null;
  }
}

/**
 * The capture moment as an ISO instant.
 *
 * A camera without an offset recorded only its wall clock; that clock was
 * almost certainly set to local time where the trip was, so it is read in the
 * trip's time zone.
 */
export function captureInstant(capture: CaptureTime, tripTimeZone: string) {
  if (capture.kind === "instant") return capture.instant;
  if (capture.offset) return new Date(`${capture.wall}${capture.offset}`).toISOString();
  const minutes = zonedInputToUtc(capture.wall.slice(0, 16), tripTimeZone);
  if (!minutes) return null;
  const seconds = Number(capture.wall.slice(17, 19)) || 0;
  return new Date(new Date(minutes).getTime() + seconds * 1000).toISOString();
}
