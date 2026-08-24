const parsedMaxDimension = Number(process.env.NEXT_PUBLIC_MEDIA_PREPROCESS_MAX_DIMENSION ?? "2560");
const parsedQuality = Number(process.env.NEXT_PUBLIC_MEDIA_PREPROCESS_QUALITY ?? "92");
const configuredMaxDimension = Number.isFinite(parsedMaxDimension) && parsedMaxDimension > 0 ? parsedMaxDimension : 2560;
const configuredQuality = Number.isFinite(parsedQuality) && parsedQuality >= 1 && parsedQuality <= 100 ? parsedQuality / 100 : 0.92;

function preprocessedName(filename: string) {
  const stem = filename.replace(/\.[^.]+$/, "") || "image";
  return `${stem}.webp`;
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

function canvasBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, "image/webp", configuredQuality);
  });
}

export async function prepareMediaUpload(file: File) {
  const sourceFilename = file.name;
  if (!file.type.startsWith("image/")) {
    return { file, sourceFilename, wasPreprocessed: false };
  }

  try {
    const image = await loadImage(file);
    const scale = Math.min(
      1,
      configuredMaxDimension / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) return { file, sourceFilename, wasPreprocessed: false };
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await canvasBlob(canvas);
    if (!blob || blob.type !== "image/webp" || blob.size >= file.size) {
      return { file, sourceFilename, wasPreprocessed: false };
    }
    return {
      file: new File([blob], preprocessedName(file.name), {
        type: "image/webp",
        lastModified: file.lastModified,
      }),
      sourceFilename,
      wasPreprocessed: true,
    };
  } catch {
    return { file, sourceFilename, wasPreprocessed: false };
  }
}
