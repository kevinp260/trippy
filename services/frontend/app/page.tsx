import { Archivo, Instrument_Sans, Martian_Mono } from "next/font/google";

import { AuthLanding } from "../components/auth/auth-landing";

// Landing-only faces. The product UI stays on the brandbook's Inter/system
// stack, so these are declared on this route rather than in the root layout.
const display = Archivo({ subsets: ["latin"], variable: "--landing-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--landing-body", display: "swap" });
const data = Martian_Mono({ subsets: ["latin"], variable: "--landing-data", display: "swap" });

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
      fontClassName={`${display.variable} ${body.variable} ${data.variable}`}
      initialMode={mode}
      initialNextPath={nextPath}
      initialNotice={getInitialNotice(verified, registered, reset, expired)}
    />
  );
}
