import type { NextRequest } from "next/server";

import { handleAuthenticatedProxy } from "../../../../lib/server/backend-proxy";

function buildBackendPath(path: string[] | undefined) {
  return `/${(path ?? []).join("/")}/`;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  return handleAuthenticatedProxy(request, buildBackendPath(path));
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  return handleAuthenticatedProxy(request, buildBackendPath(path));
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  return handleAuthenticatedProxy(request, buildBackendPath(path));
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  return handleAuthenticatedProxy(request, buildBackendPath(path));
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const { path } = await context.params;
  return handleAuthenticatedProxy(request, buildBackendPath(path));
}
