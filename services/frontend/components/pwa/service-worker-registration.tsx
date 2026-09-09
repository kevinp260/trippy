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

    // `load` may already have fired by the time this effect runs — a normal
    // hydration race. Listening for it then attaches a handler to an event
    // that is never coming, and no worker is registered for the rest of the
    // session. Nothing that depends on one can recover from that: every
    // `serviceWorker.ready` in lib/push.ts waits on an active worker, so
    // reminders silently never register on this browser.
    if (document.readyState === "complete") {
      registerWorker();
      return;
    }

    window.addEventListener("load", registerWorker);
    return () => {
      window.removeEventListener("load", registerWorker);
    };
  }, []);

  return null;
}
