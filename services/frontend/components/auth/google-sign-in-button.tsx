"use client";

import { useEffect, useRef, useState } from "react";

const GSI_SRC = "https://accounts.google.com/gsi/client";

/**
 * Whether Google sign-in is set up for this build. NEXT_PUBLIC_* values are
 * inlined at build time, so callers can use this to drop the surrounding
 * divider and heading rather than leaving them stranded around nothing.
 */
export const googleSignInConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

type CredentialResponse = { credential?: string };

type GoogleIdentity = {
  accounts: {
    id: {
      initialize: (config: {
        client_id: string;
        callback: (response: CredentialResponse) => void;
        auto_select?: boolean;
      }) => void;
      renderButton: (parent: HTMLElement, options: Record<string, unknown>) => void;
    };
  };
};

declare global {
  interface Window {
    google?: GoogleIdentity;
  }
}

/** Loads Google Identity Services once, however many buttons ask for it. */
function loadGoogleScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();

  const existing = document.querySelector<HTMLScriptElement>(`script[src="${GSI_SRC}"]`);
  if (existing) {
    return new Promise((resolve, reject) => {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("load failed")), { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("load failed")), { once: true });
    document.head.appendChild(script);
  });
}

/**
 * Renders Google's own button rather than a bespoke one. Google's branding
 * terms constrain how a custom sign-in button may look, and their widget also
 * keeps the credential handling inside their frame.
 *
 * Renders nothing when no client id is configured, so a checkout without
 * Google credentials still shows a working email form.
 */
export function GoogleSignInButton({
  onCredential,
  onError,
  text = "continue_with",
}: {
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
  text?: "signin_with" | "signup_with" | "continue_with";
}) {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const containerRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);

  // Google calls back into whatever was registered at initialize() time, so
  // read the current handlers through a ref instead of re-initializing.
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };

  useEffect(() => {
    if (!clientId || !containerRef.current) return;

    let cancelled = false;
    const container = containerRef.current;

    loadGoogleScript()
      .then(() => {
        if (cancelled || !window.google?.accounts?.id) return;

        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (!response.credential) {
              handlers.current.onError("Google did not return a sign-in token. Try again.");
              return;
            }
            handlers.current.onCredential(response.credential);
          },
        });

        container.replaceChildren();
        window.google.accounts.id.renderButton(container, {
          type: "standard",
          theme: "outline",
          size: "large",
          text,
          shape: "rectangular",
          logo_alignment: "center",
          width: Math.min(Math.round(container.offsetWidth) || 320, 400),
        });
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, text]);

  if (!clientId) return null;

  if (unavailable) {
    return (
      <p className="google-signin-note">
        Google sign-in could not load. Use your email and password below.
      </p>
    );
  }

  return <div className="google-signin" ref={containerRef} />;
}
