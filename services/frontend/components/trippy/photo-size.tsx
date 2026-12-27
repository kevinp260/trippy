"use client";

import { useEffect, useState } from "react";

import { buildUploadVariants, COMPRESSIONS, formatBytes, type CompressionId, type UploadVariant } from "../../lib/media-images";
import type { TripStorage } from "../../types";
import { Answers, Field, FormMessage, Meter, Note, Sheet, Button } from "../kit";

const KEY = "trippy-photo-size";

/** How photos are kept, chosen once on this device. Null until it is. */
export function readPhotoSize(): CompressionId | null {
  try {
    const saved = window.localStorage.getItem(KEY);
    return COMPRESSIONS.find((option) => option.id === saved)?.id ?? null;
  } catch {
    // Storage is off in this browser: ask each time instead.
    return null;
  }
}

function savePhotoSize(size: CompressionId) {
  try {
    window.localStorage.setItem(KEY, size);
  } catch {
    // Used for these photos all the same.
  }
}

export function photoSizeLabel(size: CompressionId | null) {
  return COMPRESSIONS.find((option) => option.id === size)?.label ?? "Asked with the first photo";
}

/**
 * How full this trip is. The account ceiling is only worth saying when it is
 * the one that binds.
 */
function Space({ storage }: { storage: TripStorage }) {
  const { allowance_bytes: allowance, used_bytes: used } = storage.trip;
  return (
    <>
      <Meter
        label="Trip storage used"
        note={storage.is_over ? "Over the limit" : `${formatBytes(storage.remaining_bytes)} left`}
        title={`${formatBytes(used)} of ${formatBytes(allowance)}`}
        total={allowance}
        used={used}
      />
      {storage.account.remaining_bytes < storage.trip.remaining_bytes ? (
        <Note>{`Across all your trips: ${formatBytes(storage.account.used_bytes)} of ${formatBytes(storage.account.allowance_bytes)}.`}</Note>
      ) : null}
    </>
  );
}

/**
 * The one question about photos. It comes with the first ones, and again when
 * what was picked does not fit. Sizes are of a real photo of theirs, because
 * how far one shrinks depends on the photo.
 */
export function PhotoSizeSheet({ files = [], storage, onChosen, onClose }: {
  files?: readonly File[];
  storage?: TripStorage | null;
  onChosen: (size: CompressionId) => void;
  onClose: () => void;
}) {
  const [size, setSize] = useState<CompressionId>(() => readPhotoSize() ?? "original");
  const [sample, setSample] = useState<UploadVariant[] | null>(null);
  const photo = files.find((file) => file.type.startsWith("image/"));

  useEffect(() => {
    if (!photo) return undefined;
    let cancelled = false;
    void buildUploadVariants(photo).then((variants) => { if (!cancelled) setSample(variants); });
    return () => { cancelled = true; };
  }, [photo]);

  const total = files.reduce((sum, file) => sum + file.size, 0);
  const tooMuch = storage ? total > storage.remaining_bytes : false;

  return (
    <Sheet
      footer={<Button type="submit" wide>{files.length ? `Add ${files.length === 1 ? "it" : `all ${files.length}`}` : "Save"}</Button>}
      onClose={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        savePhotoSize(size);
        onChosen(size);
      }}
      title="How should photos be kept?"
    >
      {tooMuch ? (
        <FormMessage>
          {`As they are, these need ${formatBytes(total)} and ${formatBytes(storage?.remaining_bytes ?? 0)} is left. Keep them smaller, or pick fewer.`}
        </FormMessage>
      ) : null}
      <Field group helpText={`${COMPRESSIONS.find((option) => option.id === size)?.detail} Only this version is kept.`} label={sample ? "Photo size, measured on your first photo" : "Photo size"}>
        <Answers
          options={COMPRESSIONS.map((option) => {
            const bytes = sample?.find((variant) => variant.id === option.id)?.bytes;
            return { key: option.id, label: option.label, note: bytes ? formatBytes(bytes) : undefined, chosen: size === option.id, onPress: () => setSize(option.id) };
          })}
        />
      </Field>
      <Note>{files.length ? "Asked only once on this device. You can change it in your account." : "Used for photos you add from this device. The ones already here stay as they are."} Videos are always kept as they are.</Note>
      {storage ? <Space storage={storage} /> : null}
    </Sheet>
  );
}
