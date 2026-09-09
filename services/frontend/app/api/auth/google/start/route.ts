import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  GOOGLE_AUTHORIZE_ENDPOINT,
  appOrigin,
  codeChallenge,
  newState,
  newVerifier,
  safeNextPath,
  writeHandoff,
} from "../../../../../lib/server/google-oauth";

/**
 * Sends somebody to Google to choose an account.
 *
 * This replaces Google Identity Services' rendered button, which personalised
 * itself — "Sign in as …" — whenever it could see a session, with no way to
 * turn that off. `prompt=select_account` is the opposite instruction: always
 * ask, never assume the session in the browser is the account wanted here.
 */
export async function GET(request: NextRequest) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const origin = appOrigin(request);
  const next = safeNextPath(request.nextUrl.searchParams.get("next"));

  if (!clientId) {
    return NextResponse.redirect(new URL("/login?error=google_unavailable", origin));
  }

  const state = newState();
  const verifier = newVerifier();

  const authorize = new URL(GOOGLE_AUTHORIZE_ENDPOINT);
  authorize.searchParams.set("client_id", clientId);
  // Must match GOOGLE_OAUTH_REDIRECT_URI on the Django side and the value
  // registered in the console, or the exchange fails rather than the redirect.
  authorize.searchParams.set("redirect_uri", `${origin}/api/auth/google/callback`);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("scope", "openid email profile");
  authorize.searchParams.set("prompt", "select_account");
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", await codeChallenge(verifier));
  authorize.searchParams.set("code_challenge_method", "S256");

  const response = NextResponse.redirect(authorize);
  writeHandoff(response, { state, verifier, next });
  return response;
}
