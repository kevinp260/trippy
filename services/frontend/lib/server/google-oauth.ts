import type { NextRequest, NextResponse } from "next/server";

export const GOOGLE_AUTHORIZE_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";

/**
 * The origin the browser actually reached us on.
 *
 * Not `request.nextUrl.origin`: inside a container that is the address the
 * server bound to — http://0.0.0.0:3000 — which is not somewhere any browser
 * can follow a redirect to. NEXT_PUBLIC_APP_URL is the same value the Google
 * redirect_uri is built from and the one registered in the console, so using
 * it here keeps the whole round trip on one origin.
 */
export function appOrigin(request: NextRequest) {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  return (configured || request.nextUrl.origin).replace(/\/$/, "");
}

/** Holds `state`, the PKCE verifier and where to land, for one round trip. */
export const OAUTH_STATE_COOKIE = "trippy_oauth_state";

export type OAuthHandoff = {
  state: string;
  verifier: string;
  next: string;
};

/**
 * Somewhere inside this app, or nowhere.
 *
 * `next` arrives on a query string and ends up in a `Location` header, which is
 * an open redirect waiting to happen. A single leading slash is the whole test:
 * "//evil.com" and "https://evil.com" are both absolute, and a browser follows
 * the first as readily as the second.
 */
export function safeNextPath(value: string | null, fallback = "/globe") {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomToken(byteLength = 32) {
  return base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));
}

export function newState() {
  return randomToken();
}

export function newVerifier() {
  return randomToken();
}

/** S256, the only method Google accepts besides the one nobody should use. */
export async function codeChallenge(verifier: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

export function writeHandoff(response: NextResponse, handoff: OAuthHandoff) {
  response.cookies.set(OAUTH_STATE_COOKIE, JSON.stringify(handoff), {
    httpOnly: true,
    // Google's callback is a top-level cross-site GET, which "strict" would
    // strip the cookie from — and then every sign-in fails state validation.
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
}

export function readHandoff(request: NextRequest): OAuthHandoff | null {
  const raw = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<OAuthHandoff>;
    if (!parsed.state || !parsed.verifier) return null;
    return { state: parsed.state, verifier: parsed.verifier, next: safeNextPath(parsed.next ?? null) };
  } catch {
    return null;
  }
}

export function clearHandoff(response: NextResponse) {
  response.cookies.set(OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
