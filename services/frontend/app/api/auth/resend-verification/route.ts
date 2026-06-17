import type { NextRequest } from "next/server";

import { handleAuthenticatedProxy } from "../../../../lib/server/backend-proxy";

export async function POST(request: NextRequest) {
  return handleAuthenticatedProxy(request, "/auth/resend-verification/");
}
