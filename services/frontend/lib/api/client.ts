import type { ApiErrorShape } from "../../types";

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  errors?: Record<string, string[]>;
  code?: string;
  email?: string | null;
  canResend?: boolean;

  constructor(message: string, status: number, errors?: Record<string, string[]>, options?: {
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
      data?.detail ?? `Request failed with status ${response.status}.`,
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

export async function appRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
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
      data?.detail ?? `Request failed with status ${response.status}.`,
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
