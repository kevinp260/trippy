/**
 * The still picture of a motion photo.
 *
 * Android phones save one as a JPEG with a short video stuck to its end. The
 * picture is all Trippy shows, the video can be most of the file, and it may
 * say where it was filmed, so it is left out before the photo is sent. The
 * picture's own bytes are not touched.
 */

const MARKER = 0xff;
const END_OF_IMAGE = 0xd9;
const START_OF_SCAN = 0xda;
/** Samsung writes this just before the video, after an eight-byte label. */
const SAMSUNG = "MotionPhoto_Data";

/** Where the main picture ends, or -1 when this is not a whole JPEG. */
function endOfPicture(bytes: Uint8Array) {
  if (bytes[0] !== MARKER || bytes[1] !== 0xd8) return -1;
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== MARKER) return -1;
    const marker = bytes[at + 1];
    if (marker === MARKER) { at += 1; continue; }
    if (marker === END_OF_IMAGE) return at + 2;
    at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (marker !== START_OF_SCAN) continue;
    // Picture data: a marker inside it is escaped (FF 00) or a restart (FF D0 to D7).
    for (;;) {
      at = bytes.indexOf(MARKER, at);
      if (at < 0 || at + 1 >= bytes.length) return -1;
      const next = bytes[at + 1];
      if (next !== 0 && next !== MARKER && !(next >= 0xd0 && next <= 0xd7)) break;
      at += next === MARKER ? 1 : 2;
    }
    if (bytes[at + 1] === END_OF_IMAGE) return at + 2;
  }
  return -1;
}

const text = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

/** How many bytes from the start hold the photo without its video. All of them when it has none. */
export function stillLength(bytes: Uint8Array) {
  const end = endOfPicture(bytes);
  if (end < 0) return bytes.length;
  // An MP4 opens with a small box: its length, then "ftyp". What lies between
  // the picture and that is kept, because it can be the photo's HDR layer.
  for (let at = bytes.indexOf(0x66, end); at >= 0; at = bytes.indexOf(0x66, at + 1)) {
    if (at - 4 < end || text(bytes, at, 4) !== "ftyp") continue;
    const size = (bytes[at - 4] << 24) | (bytes[at - 3] << 16) | (bytes[at - 2] << 8) | bytes[at - 1];
    if (size < 16 || size > 512) continue;
    const video = at - 4;
    const label = video - SAMSUNG.length;
    return label - 8 >= end && text(bytes, label, SAMSUNG.length) === SAMSUNG ? label - 8 : video;
  }
  return bytes.length;
}

/** The file to keep: the photo alone when a video is attached, otherwise the same file. */
export async function stillPhoto(file: File): Promise<File> {
  if (!/\.jpe?g$/i.test(file.name) && file.type !== "image/jpeg") return file;
  const length = stillLength(new Uint8Array(await file.arrayBuffer()));
  return length < file.size ? new File([file.slice(0, length)], file.name, { type: file.type, lastModified: file.lastModified }) : file;
}
