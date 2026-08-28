import type { NextRequest } from "next/server";

import { handleAuthenticatedProxy } from "../../../../lib/server/backend-proxy";

export async function GET(request: NextRequest) {
  return handleAuthenticatedProxy(request, "/auth/me/");
}

export async function PATCH(request: NextRequest) {
  return handleAuthenticatedProxy(request, "/auth/me/");
}
