/**
 * The native replacement for the BFF.
 *
 * On the web, `appRequest` calls Next route handlers on the same origin; those
 * handlers hold the JWTs in httpOnly cookies, refresh them, and forward to
 * Django. A static export has no route handlers and a WebView has no origin to
 * hang those cookies on, so this file does the same job in the client: it
 * keeps the token pair in device storage, attaches it as a bearer, refreshes
 * once on a 401, and speaks the same `/api/...` paths the components already
 * use.
 *
 * Everything else in the original module — the error class, its message
 * flattening, the direct `apiRequest` — is unchanged and re-exported from
 * `client.base.ts`, which is this file's untouched web counterpart. Only the
 * transport differs.
 */

import { ApiError, apiBaseUrl, apiRequest } from "./client.base";
import { clearTokens, readTokens, writeTokens } from "../mobile/token-store";
import type { ApiErrorShape } from "../../types";

export { ApiError, apiBaseUrl, apiRequest };

const backend = apiBaseUrl.replace(/\/$/, "");

function buildHeaders(init: RequestInit, accessToken: string | null) {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (!(init.body instanceof FormData) && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  return headers;
}

async function toApiError(response: Response) {
  let data: ApiErrorShape | undefined;
  try {
    data = (await response.clone().json()) as ApiErrorShape;
  } catch {
    data = undefined;
  }
  // Reuse the base module's formatting by round-tripping through apiRequest's
  // error path would need a second call, so build the message the same way the
  // shared class does and hand it the same metadata.
  const detail = data?.detail ?? `Request failed with status ${response.status}.`;
  return new ApiError(detail, response.status, data?.errors, {
    code: data?.code,
    email: data?.email,
    can_resend: data?.can_resend,
  });
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) return (await response.json()) as T;
  return (await response.text()) as T;
}

/* --- refresh, shared across concurrent callers ------------------------- */

// Refresh tokens rotate, so two requests that both see a 401 must not each
// spend the same refresh token: the loser would present one the winner has
// already blacklisted. The web BFF solves this with a module-level map; the
// same trick works here because a WebView runs one JS context.
let inFlightRefresh: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (inFlightRefresh) return inFlightRefresh;

  inFlightRefresh = (async () => {
    const tokens = await readTokens();
    if (!tokens?.refresh) return null;

    const response = await fetch(`${backend}/auth/refresh/`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ refresh: tokens.refresh }),
    });

    if (!response.ok) {
      await clearTokens();
      return null;
    }

    const rotated = (await response.json()) as { access: string; refresh?: string };
    await writeTokens({ access: rotated.access, refresh: rotated.refresh ?? tokens.refresh });
    return rotated.access;
  })().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
}

/** One authenticated call to Django, retried once if the access token expired. */
async function backendFetch(path: string, init: RequestInit = {}) {
  const tokens = await readTokens();
  let response = await fetch(`${backend}${path}`, {
    ...init,
    headers: buildHeaders(init, tokens?.access ?? null),
  });

  if (response.status === 401 && tokens?.refresh) {
    const access = await refreshAccessToken();
    if (access) {
      response = await fetch(`${backend}${path}`, {
        ...init,
        headers: buildHeaders(init, access),
      });
    }
  }

  if (response.status === 401) await clearTokens();
  return response;
}

async function backendJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await backendFetch(path, init);
  if (!response.ok) throw await toApiError(response);
  return parse<T>(response);
}

/* --- the handlers the BFF used to provide ------------------------------ */

type Tokens = { access: string; refresh: string };

/** Trades credentials for a token pair, then returns the profile, as /api/auth/login did. */
async function signIn(path: string, body: string) {
  const response = await fetch(`${backend}${path}`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) throw await toApiError(response);

  const tokens = (await response.json()) as Tokens;
  await writeTokens(tokens);
  return { user: await backendJson("/auth/me/") };
}

async function register(body: string) {
  const response = await fetch(`${backend}/auth/register/`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body,
  });
  if (!response.ok) throw await toApiError(response);

  const data = (await response.json()) as {
    detail: string;
    access?: string;
    refresh?: string;
    user: unknown;
    requires_verification: boolean;
  };

  if (data.access && data.refresh) {
    await writeTokens({ access: data.access, refresh: data.refresh });
  }

  return {
    detail: data.detail,
    autoLoggedIn: Boolean(data.access && data.refresh),
    requiresVerification: data.requires_verification,
    user: data.user,
  };
}

async function signOut() {
  const tokens = await readTokens();
  try {
    if (tokens?.refresh) {
      await backendFetch("/auth/logout/", {
        method: "POST",
        body: JSON.stringify({ refresh: tokens.refresh }),
      });
    }
  } finally {
    await clearTokens();
  }
  return { detail: "Logged out." };
}

/**
 * Changing a password blacklists every outstanding refresh token, this device's
 * included, so sign back in with the new one rather than dropping the person
 * who just changed it.
 */
async function changePassword(body: string) {
  const payload = JSON.parse(body) as {
    login?: string;
    current_password?: string;
    new_password?: string;
  };

  const response = await backendFetch("/auth/password/", {
    method: "POST",
    body: JSON.stringify({
      current_password: payload.current_password,
      new_password: payload.new_password,
    }),
  });
  if (!response.ok) throw await toApiError(response);

  const login = await fetch(`${backend}/auth/login/`, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ login: payload.login, password: payload.new_password }),
  });

  if (!login.ok) {
    await clearTokens();
    return { detail: "Password changed. Please sign in again." };
  }

  await writeTokens((await login.json()) as Tokens);
  return { detail: "Password changed." };
}

/**
 * Same signature and same paths as the web module, so no component knows which
 * build it is running in.
 */
export async function appRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const body = typeof options.body === "string" ? options.body : "";

  if (path === "/api/auth/login") return signIn("/auth/login/", body) as Promise<T>;
  if (path === "/api/auth/google") return signIn("/auth/google/", body) as Promise<T>;
  if (path === "/api/auth/register") return register(body) as Promise<T>;
  if (path === "/api/auth/logout") return signOut() as Promise<T>;
  if (path === "/api/auth/password") return changePassword(body) as Promise<T>;

  if (path === "/api/auth/me") {
    return backendJson<T>("/auth/me/", options);
  }
  if (path === "/api/auth/password-reset") {
    return backendJson<T>("/auth/password/reset/", options);
  }
  if (path === "/api/auth/password-reset-confirm") {
    return backendJson<T>("/auth/password/reset/confirm/", options);
  }
  if (path === "/api/auth/resend-verification") {
    return backendJson<T>("/auth/resend-verification/", options);
  }

  // Everything the app does after sign-in arrives here as /api/proxy/<path>.
  if (path.startsWith("/api/proxy/")) {
    return backendJson<T>(path.slice("/api/proxy".length), options);
  }

  throw new ApiError(`No native route for ${path}.`, 500);
}
