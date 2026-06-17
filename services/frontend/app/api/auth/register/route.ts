import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { writeAuthCookies } from "../../../../lib/server/auth-cookies";
import { fetchBackendJson } from "../../../../lib/server/backend-proxy";

type RegisterResponse = {
  detail: string;
  access?: string;
  refresh?: string;
  user: unknown;
  requires_verification: boolean;
};

export async function POST(request: NextRequest) {
  const payload = await request.json();
  const registerResponse = await fetchBackendJson<RegisterResponse>("/auth/register/", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!registerResponse.ok) {
    return new NextResponse(registerResponse.body, {
      status: registerResponse.status,
      headers: {
        "Content-Type": registerResponse.headers.get("content-type") ?? "application/json",
      },
    });
  }

  const data = (await registerResponse.json()) as RegisterResponse;
  const response = NextResponse.json({
    detail: data.detail,
    autoLoggedIn: Boolean(data.access && data.refresh),
    requiresVerification: data.requires_verification,
    user: data.user,
  });

  if (data.access && data.refresh) {
    writeAuthCookies(response, {
      access: data.access,
      refresh: data.refresh,
    });
  }

  return response;
}
