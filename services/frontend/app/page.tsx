import { AuthLanding } from "../components/auth/auth-landing";

// This route used to load three faces of its own — Archivo, Instrument Sans and
// Martian Mono — which nothing else in the product used. It is the first page
// anybody sees and the last one that should introduce a typeface: it now uses
// the Inter and Fraunces already loaded in the root layout, like every other
// page, and downloads three fewer families before painting.

function getSingleParam(
  value: string | string[] | undefined,
  fallback: string,
) {
  if (Array.isArray(value)) {
    return value[0] ?? fallback;
  }
  return value ?? fallback;
}

function getInitialNotice(
  verified: string,
  registered: string,
  reset: string,
  expired: string,
) {
  if (verified === "success") {
    return "Your email is verified. You can log in now.";
  }
  if (verified === "invalid") {
    return "That verification link is invalid or has expired.";
  }
  if (registered === "1") {
    return "Verification email sent. Confirm your email before logging in.";
  }
  if (reset === "success") {
    return "Your password is set. Log in with it now.";
  }
  if (expired === "1") {
    return "Your session ended. Log in to pick up where you left off.";
  }
  return null;
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const mode = getSingleParam(params.mode, "login") === "register" ? "register" : "login";
  const nextPath = getSingleParam(params.next, "/globe");
  const verified = getSingleParam(params.verified, "");
  const registered = getSingleParam(params.registered, "");
  const reset = getSingleParam(params.reset, "");
  const expired = getSingleParam(params.expired, "");

  return (
    <AuthLanding
      initialMode={mode}
      initialNextPath={nextPath}
      initialNotice={getInitialNotice(verified, registered, reset, expired)}
    />
  );
}
