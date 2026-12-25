const LONGEST = 720;

/** Whether there is anything to see: many videos open on black. */
function isBlank(context: CanvasRenderingContext2D, width: number, height: number) {
  const { data } = context.getImageData(0, 0, width, height);
  for (let index = 0; index < data.length; index += 4 * 97) {
    if (data[index] + data[index + 1] + data[index + 2] > 60) return false;
  }
  return true;
}

/**
 * The moment a video is showing, as a picture. The server cannot open a video,
 * and a browser that has drawn it already can. Null when there is nothing to
 * draw, or nothing worth it.
 */
export async function videoPicture(video: HTMLVideoElement): Promise<Blob | null> {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  const scale = Math.min(1, LONGEST / Math.max(video.videoWidth, video.videoHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  if (isBlank(context, canvas.width, canvas.height)) return null;
  return new Promise((resolve) => { canvas.toBlob(resolve, "image/jpeg", 0.88); });
}
