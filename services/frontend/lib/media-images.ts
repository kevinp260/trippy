/**
 * How a photo is kept: as it is, or re-encoded here, by choice. Re-encoding it
 * without asking loses detail nobody agreed to lose, so the choice is asked
 * once and kept (`photo-size.tsx`), and the bytes sent are the bytes stored.
 * Sizes are measured, never estimated: how far a photo shrinks depends on it.
 */

import { stillPhoto } from "./still-photo";

export type CompressionId = "original" | "balanced" | "space_saver";

export type UploadVariant = {
  id: CompressionId;
  file: File;
  bytes: number;
};

type Preset = {
  id: Exclude<CompressionId, "original">;
  label: string;
  detail: string;
  maxDimension: number;
  quality: number;
};

/**
 * What each option actually trades away.
 *
 * Balanced keeps every pixel. It used to cap the longest side at 3200, and that
 * cap — not the WebP quality — was what made it look like Space saver rather
 * than like the original: on a 4032px phone photo it discarded 63% of the
 * pixels before encoding. Measured against the source at full resolution, the
 * capped version scored 29.5dB against Space saver's 27.3dB, while keeping the
 * pixels scores 31.6dB. A promise that it "looks the same" is only keepable if
 * it does not resize.
 *
 * The 8192 guard is not a quality decision. Canvas has hard dimension and area
 * limits, and no camera anyone is uploading from comes close to it.
 *
 * Quality 82 is WebP's knee: above it size climbs steeply for differences
 * nobody sees. Space saver's 65 sits above where WebP starts banding skies,
 * which is the first artifact people notice in travel photos.
 */
const PRESETS: Preset[] = [
  {
    id: "balanced",
    label: "Balanced",
    detail: "Every pixel kept, in a smaller file.",
    maxDimension: 8192,
    quality: 0.82,
  },
  {
    id: "space_saver",
    label: "Space saver",
    detail: "Smaller and softer up close.",
    maxDimension: 2048,
    quality: 0.65,
  },
];

/** What a photo can be kept as, largest first. */
export const COMPRESSIONS: ReadonlyArray<{ id: CompressionId; label: string; detail: string }> = [
  // The server blanks the location a phone writes into a photo, and nothing
  // else (docs/decisions/0026-memories-dates-places-no-location.md).
  { id: "original", label: "Original", detail: "Full quality, without its location. A motion photo is kept as a still." },
  ...PRESETS.map(({ id, label, detail }) => ({ id, label, detail })),
];

function webpName(filename: string, suffix: string) {
  const stem = filename.replace(/\.[^.]+$/, "") || "image";
  return `${stem}-${suffix}.webp`;
}

function loadImage(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to prepare this image in the browser."));
    };
    image.src = objectUrl;
  });
}

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", quality);
  });
}

async function encode(image: HTMLImageElement, file: File, preset: Preset) {
  const scale = Math.min(
    1,
    preset.maxDimension / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  // Only Space saver resizes, and the default "low" resampling costs it both
  // sharpness and bytes: measured 176KB at 32.03dB against 133KB at 32.11dB.
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  // Drawing through a canvas bakes in EXIF orientation, which the browser has
  // already applied to the loaded image. An original keeps its EXIF orientation
  // tag instead, and browsers honour it, so both paths display upright.
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const blob = await canvasBlob(canvas, preset.quality);
  if (!blob || blob.type !== "image/webp") return null;
  return new File([blob], webpName(file.name, preset.id), {
    type: "image/webp",
    lastModified: file.lastModified,
  });
}

function originalVariant(file: File): UploadVariant {
  return { id: "original", file, bytes: file.size };
}

/**
 * The file to send for a chosen size: itself when it is a video, cannot be read,
 * or would not shrink. A motion photo is sent as its still picture.
 */
export async function prepareUpload(picked: File, size: CompressionId): Promise<UploadVariant> {
  const file = await stillPhoto(picked).catch(() => picked);
  const preset = PRESETS.find((option) => option.id === size);
  if (!preset || !file.type.startsWith("image/")) return originalVariant(file);
  try {
    const output = await encode(await loadImage(file), file, preset);
    return output && output.size < file.size ? { id: preset.id, file: output, bytes: output.size } : originalVariant(file);
  } catch {
    return originalVariant(file);
  }
}

/**
 * Every option this file can be stored as, with its real size.
 *
 * Videos and anything that fails to decode come back with the original alone —
 * there is no video compression in the browser, and offering an option that
 * cannot be produced would be worse than offering none.
 *
 * A preset that comes out larger than the source is dropped: that happens with
 * small or already-compressed images, and "save space" that costs space is not
 * a choice worth showing.
 */
export async function buildUploadVariants(picked: File): Promise<UploadVariant[]> {
  const file = await stillPhoto(picked).catch(() => picked);
  if (!file.type.startsWith("image/")) {
    return [originalVariant(file)];
  }

  try {
    const image = await loadImage(file);
    const encoded = await Promise.all(
      PRESETS.map(async (preset): Promise<UploadVariant | null> => {
        const output = await encode(image, file, preset);
        if (!output || output.size >= file.size) return null;
        return {
          id: preset.id,
          file: output,
          bytes: output.size,
        };
      }),
    );
    return [
      originalVariant(file),
      ...encoded.filter((variant): variant is UploadVariant => variant !== null),
    ];
  } catch {
    return [originalVariant(file)];
  }
}

/** Sizes as a person reads them, matching the 1024 base the backend reports. */
export function formatBytes(value: number) {
  if (!Number.isFinite(value) || value < 0) return "—";
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let amount = value / 1024;
  let unit = 0;
  while (amount >= 1024 && unit < units.length - 1) {
    amount /= 1024;
    unit += 1;
  }
  return `${amount < 10 ? amount.toFixed(1) : Math.round(amount)} ${units[unit]}`;
}
