"use client";

import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components";

import { AuthProvider } from "../components/layout/auth-provider";
import { ToastProvider } from "../components/kit";
import { OfflineSync } from "../components/pwa/offline-sync";
import { ServiceWorkerRegistration } from "../components/pwa/service-worker-registration";
import { UploadQueueProvider } from "../components/upload/upload-queue-provider";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="en-GB">
      <AuthProvider>
        {/* Above the router, so an upload started on the memories page survives
            navigating away from it. */}
        <UploadQueueProvider>
          <ServiceWorkerRegistration />
          <OfflineSync />
          <ToastProvider>{children}</ToastProvider>
        </UploadQueueProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
