/**
 * The largest file the server takes. The same number as MAX_MEDIA_UPLOAD_SIZE_MB
 * in the backend and client_max_body_size in Nginx: change all three together
 * (docs/operations/nginx.md).
 */
export const MAX_UPLOAD_MB = 100;

const megabytes = (bytes: number) => `${Math.ceil(bytes / 1024 / 1024)} MB`;

/** Why this file cannot be sent at all, or null. Trying again would not help. */
export function tooLarge(bytes: number) {
  return bytes > MAX_UPLOAD_MB * 1024 * 1024 ? `It is ${megabytes(bytes)}. Trippy takes files up to ${MAX_UPLOAD_MB} MB.` : null;
}

/** What went wrong with an upload, for the person who picked the file. */
export function uploadProblem(error: unknown, bytes: number) {
  const { status, message = "" } = (error ?? {}) as { status?: number; message?: string };
  if (!status) return "The connection dropped. Try again.";
  if (status === 413) return `It is ${megabytes(bytes)}, more than the server takes.`;
  if (status >= 500) return "The server could not take it just now. Try again in a minute.";
  if (/media file is required/i.test(message)) return "It did not arrive whole. Try again.";
  return message.replace(/^File: /, "") || "It was not accepted.";
}
