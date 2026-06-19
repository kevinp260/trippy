"use client";

import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components";

import { AuthProvider } from "../components/layout/auth-provider";
import { ServiceWorkerRegistration } from "../components/pwa/service-worker-registration";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="en-GB">
      <AuthProvider>
        <ServiceWorkerRegistration />
        {children}
      </AuthProvider>
    </I18nProvider>
  );
}
