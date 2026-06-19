"use client";

import { useEffect } from "react";

export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      return;
    }

    const registerWorker = () => {
      void navigator.serviceWorker.register("/sw.js");
    };

    window.addEventListener("load", registerWorker);
    return () => {
      window.removeEventListener("load", registerWorker);
    };
  }, []);

  return null;
}
