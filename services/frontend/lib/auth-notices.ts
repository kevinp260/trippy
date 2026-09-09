/**
 * The messages the auth pages carry on their query string.
 *
 * These come from places that cannot render a message themselves: an email
 * link Django redirects, a session the guard found expired, a reset that
 * finished on another page. They moved here with the forms, because they are
 * all sentences about signing in.
 */

export function getSingleParam(value: string | string[] | undefined, fallback = "") {
  if (Array.isArray(value)) return value[0] ?? fallback;
  return value ?? fallback;
}

export function getInitialNotice(params: Record<string, string | string[] | undefined>) {
  const verified = getSingleParam(params.verified);
  const registered = getSingleParam(params.registered);
  const reset = getSingleParam(params.reset);
  const expired = getSingleParam(params.expired);

  if (verified === "success") return "Your email is verified. You can log in now.";
  if (verified === "invalid") return "That verification link is invalid or has expired.";
  if (registered === "1") return "Verification email sent. Confirm your email before logging in.";
  if (reset === "success") return "Your password is set. Log in with it now.";
  if (expired === "1") return "Your session ended. Log in to pick up where you left off.";
  return null;
}

/** Where to land afterwards. Re-validated server-side on the OAuth route too. */
export function getNextPath(params: Record<string, string | string[] | undefined>) {
  const next = getSingleParam(params.next, "/globe");
  if (!next.startsWith("/") || next.startsWith("//")) return "/globe";
  return next;
}

/**
 * What the Google callback sends back when it could not finish. Each one is a
 * thing that actually happens, so each gets a sentence rather than a code.
 */
const GOOGLE_ERRORS: Record<string, string> = {
  google_cancelled: "You cancelled the Google sign-in. Nothing has changed.",
  google_state: "That sign-in did not come back the way it left. Start it again.",
  google_expired: "That Google sign-in took too long. Start it again.",
  google_failed: "Google could not complete that sign-in. Try again.",
  google_unavailable: "Google sign-in is not available right now. Use your email and password.",
};

export function googleErrorMessage(code: string | null) {
  if (!code) return null;
  return GOOGLE_ERRORS[code] ?? GOOGLE_ERRORS.google_failed;
}
