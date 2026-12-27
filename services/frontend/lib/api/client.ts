import type { ApiErrorShape } from "../../types";
import { noteResponseSource } from "../offline";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  errors?: Record<string, unknown>;
  code?: string;
  email?: string | null;
  canResend?: boolean;

  constructor(message: string, status: number, errors?: Record<string, unknown>, options?: {
    code?: string;
    email?: string | null;
    can_resend?: boolean;
  }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.code = options?.code;
    this.email = options?.email;
    this.canResend = options?.can_resend;
  }
}

type RequestOptions = RequestInit & {
  accessToken?: string | null;
};

function humanizeFieldName(field: string) {
  return field
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function collectErrorMessages(value: unknown, field?: string): string[] {
  if (value == null) {
    return [];
  }

  if (typeof value === "string") {
    return field ? [`${humanizeFieldName(field)}: ${value}`] : [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectErrorMessages(entry, field));
  }

  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, nestedValue]) =>
      collectErrorMessages(nestedValue, key === "non_field_errors" ? field : key),
    );
  }

  return field ? [`${humanizeFieldName(field)}: ${String(value)}`] : [String(value)];
}

function buildApiErrorMessage(detail?: string, errors?: Record<string, unknown>) {
  const flattenedErrors = errors
    ? Object.entries(errors).flatMap(([field, value]) =>
        collectErrorMessages(value, field === "non_field_errors" ? undefined : field),
      )
    : [];

  if (flattenedErrors.length === 0) {
    return detail ?? "Request failed.";
  }

  if (!detail || detail === "Validation failed.") {
    return flattenedErrors.join(" ");
  }

  return `${detail} ${flattenedErrors.join(" ")}`;
}

function buildHeaders(options: RequestOptions) {
  const headers = new Headers(options.headers);

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (options.accessToken) {
    headers.set("Authorization", `Bearer ${options.accessToken}`);
  }

  return headers;
}

async function parseResponse<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return (await response.json()) as T;
  }
  return (await response.text()) as T;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...options,
    headers: buildHeaders(options),
  });

  if (!response.ok) {
    let data: ApiErrorShape | undefined;

    try {
      data = await parseResponse<ApiErrorShape>(response);
    } catch {
      data = undefined;
    }

    throw new ApiError(
      buildApiErrorMessage(data?.detail, data?.errors) ?? `Request failed with status ${response.status}.`,
      response.status,
      data?.errors,
      {
        code: data?.code,
        email: data?.email,
        can_resend: data?.can_resend,
      },
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return parseResponse<T>(response);
}

/** A read that has said nothing for this long is not going to. */
const READ_TIMEOUT_MS = 30_000;
const READ_RETRY_MS = 600;
/** The server is restarting or busy, not refusing: the same question may be answered a moment later. */
const PASSING = new Set([502, 503, 504]);

/**
 * A read, which can be asked again without harm: once more after a dropped
 * connection or a server that is just coming back. It never waits for ever,
 * because a page that does is blank and cannot say why.
 */
async function read(path: string, init: RequestInit) {
  const attempt = () => fetch(path, { ...init, signal: init.signal ?? AbortSignal.timeout?.(READ_TIMEOUT_MS) });
  try {
    const response = await attempt();
    if (!PASSING.has(response.status)) return response;
  } catch (error) {
    // Offline, too slow or left: asking again would end the same way.
    if (!(error instanceof TypeError) || !navigator.onLine) throw error;
  }
  await new Promise((resolve) => { setTimeout(resolve, READ_RETRY_MS); });
  return attempt();
}

export async function appRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const init = { ...options, headers: buildHeaders(options) };
  const response = (options.method ?? "GET") === "GET" ? await read(path, init) : await fetch(path, init);

  if (path.startsWith("/api/proxy/") && (options.method ?? "GET") === "GET") {
    // The service worker may have answered from the device; the shell says so.
    noteResponseSource(response);
  }

  if (!response.ok) {
    let data: ApiErrorShape | undefined;

    try {
      data = await parseResponse<ApiErrorShape>(response);
    } catch {
      data = undefined;
    }

    throw new ApiError(
      buildApiErrorMessage(data?.detail, data?.errors) ?? `Request failed with status ${response.status}.`,
      response.status,
      data?.errors,
      {
        code: data?.code,
        email: data?.email,
        can_resend: data?.can_resend,
      },
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return parseResponse<T>(response);
}

export { apiBaseUrl };
