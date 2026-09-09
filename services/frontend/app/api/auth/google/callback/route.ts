import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { writeAuthCookies } from "../../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../../lib/server/backend-proxy";
import { appOrigin, clearHandoff, readHandoff } from "../../../../../lib/server/google-oauth";

function backToLogin(request: NextRequest, error: string) {
  const url = new URL("/login", appOrigin(request));
  url.searchParams.set("error", error);
  const response = NextResponse.redirect(url);
  clearHandoff(response);
  return response;
}

/**
 * Where Google sends people back, and the only place a code is redeemed.
 *
 * The code is worthless without the PKCE verifier and the client secret, and
 * neither has ever been in the browser: the verifier is in an httpOnly cookie
 * this handler reads, and the secret only exists on the Django side. So the
 * page is never handed anything it could replay.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;

  // Pressing Cancel on Google's chooser is a normal thing to do, not a fault.
  const googleError = params.get("error");
  if (googleError) {
    return backToLogin(request, googleError === "access_denied" ? "google_cancelled" : "google_failed");
  }

  const handoff = readHandoff(request);
  const code = params.get("code");
  const state = params.get("state");

  if (!handoff || !code || !state) {
    return backToLogin(request, "google_expired");
  }
  // The CSRF control: without it, anyone could feed this handler a code of
  // their own and sign the visitor into an account they control.
  if (state !== handoff.state) {
    return backToLogin(request, "google_state");
  }

  const googleResponse = await fetchBackendJson<{ access: string; refresh: string }>(
    "/auth/google/",
    {
      method: "POST",
      body: JSON.stringify({ code, code_verifier: handoff.verifier }),
      headers: { "Content-Type": "application/json" },
    },
  );

  if (!googleResponse.ok) {
    return backToLogin(request, "google_failed");
  }

  const tokens = await googleResponse.json();
  const response = NextResponse.redirect(new URL(handoff.next, appOrigin(request)));
  writeAuthCookies(response, tokens);
  clearHandoff(response);
  return response;
}
