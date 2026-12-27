"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, type ReactNode } from "react";

/**
 * Renders what the address says is open (lib/sheet-url.ts). A component of its
 * own, because reading the address has to wait for the browser and the page
 * around it should not.
 */
export function SheetParams({ children }: { children: (params: URLSearchParams) => ReactNode }) {
  return <Suspense fallback={null}><FromAddress>{children}</FromAddress></Suspense>;
}

function FromAddress({ children }: { children: (params: URLSearchParams) => ReactNode }) {
  return <>{children(useSearchParams())}</>;
}
