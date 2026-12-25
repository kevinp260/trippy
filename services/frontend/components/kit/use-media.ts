"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type MediaState = "loading" | "ready" | "failed";

/** Longer than any photo should need. After it, waiting on is not honest. */
const GIVE_UP_MS = 90_000;

/**
 * Loads a picture or a video while it is on or near the screen, and says how
 * that went.
 *
 * Taking an element off the page does not stop its download: the browser goes
 * on until the file is in, and whatever the next page needs waits behind it.
 * So the address is taken away when the page is left, and when something is
 * scrolled past before it arrived.
 */
export function useMedia<T extends HTMLImageElement | HTMLVideoElement>(src: string | undefined) {
  const ref = useRef<T>(null);
  const [state, setState] = useState<MediaState>("loading");
  const [near, setNear] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { setState("loading"); }, [src]);

  useEffect(() => {
    const element = ref.current;
    if (!element || !src) return undefined;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "400px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, [src]);

  const wanted = Boolean(src) && state !== "failed" && (near || state === "ready");
  useEffect(() => {
    const element = ref.current;
    if (!element || !src || !wanted) return undefined;
    element.src = src;
    return () => {
      element.removeAttribute("src");
      if (element instanceof HTMLMediaElement) element.load();
    };
  }, [src, wanted, attempt]);

  const waiting = wanted && state === "loading";
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = window.setTimeout(() => setState("failed"), GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, attempt]);

  const settle = useCallback(() => setState((current) => (current === "loading" ? "ready" : current)), []);
  // Taking an address away can report an error of its own.
  const fail = useCallback(() => { if (ref.current?.getAttribute("src")) setState("failed"); }, []);
  const retry = useCallback(() => {
    setState("loading");
    setAttempt((count) => count + 1);
  }, []);

  return { ref, state, waiting, retry, settle, fail };
}

/** A whole file with its real progress: 0 to 1, or null while its size is not known. */
export function useDownload(url: string) {
  const [attempt, setAttempt] = useState(0);
  const [found, setFound] = useState<{ src: string | null; progress: number | null; failed: boolean }>({ src: null, progress: null, failed: false });

  useEffect(() => {
    const leaving = new AbortController();
    let address: string | null = null;
    setFound({ src: null, progress: null, failed: false });
    void (async () => {
      const response = await fetch(url, { signal: leaving.signal });
      if (!response.ok || !response.body) throw new Error(`Answered ${response.status}`);
      const total = Number(response.headers.get("content-length")) || 0;
      const reader = response.body.getReader();
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let received = 0;
      let shown = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        received += value.length;
        // Every hundredth is plenty for an eye.
        if (total && received / total - shown >= 0.01) {
          shown = received / total;
          setFound({ src: null, progress: Math.min(1, shown), failed: false });
        }
      }
      if (leaving.signal.aborted) return;
      address = URL.createObjectURL(new Blob(parts, { type: response.headers.get("content-type") ?? undefined }));
      setFound({ src: address, progress: 1, failed: false });
    })().catch(() => {
      if (!leaving.signal.aborted) setFound({ src: null, progress: null, failed: true });
    });
    return () => {
      leaving.abort();
      if (address) URL.revokeObjectURL(address);
    };
  }, [url, attempt]);

  return { ...found, retry: () => setAttempt((count) => count + 1) };
}
