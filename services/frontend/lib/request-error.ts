/** What each browser calls a request that never got an answer. */
const NO_ANSWER = /fetch|network|load failed/i;

/**
 * What to tell somebody when a request fails. The browser's own words ("Failed
 * to fetch") and a server's fault are said in Trippy's; what the server says
 * about what was typed is passed on.
 */
export function formatRequestError(error: unknown, fallback: string) {
  if (error instanceof TypeError) {
    if (!NO_ANSWER.test(error.message)) return fallback;
    // Nothing was kept on the device for it, or it would have been shown.
    return typeof navigator !== "undefined" && navigator.onLine === false
      ? "You are offline, and this is not saved on this device. Trippy keeps the trip in progress and the next one for offline use."
      : "Trippy could not be reached. Check your connection, then try again.";
  }
  if (error instanceof DOMException) {
    return error.name === "TimeoutError" ? "This is taking too long. Check your connection, then try again." : fallback;
  }
  if (!(error instanceof Error)) return fallback;
  if ("status" in error && error.status === 500) return "Something went wrong at Trippy, not with what you did. Try again in a moment.";
  return !error.message || error.message === "Request failed." ? fallback : error.message;
}
