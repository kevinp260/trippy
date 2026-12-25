import { useEffect, useRef } from "react";

/**
 * Gives a picture or a video its address, and takes it away on leaving.
 *
 * Taking an element off the page does not stop its download: the browser goes
 * on until the file is in, and whatever the next page needs waits behind it.
 * Without an address there is nothing left to fetch.
 */
export function useMediaSource<T extends HTMLImageElement | HTMLVideoElement>(src: string) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    element.src = src;
    return () => {
      element.removeAttribute("src");
      if (element instanceof HTMLMediaElement) element.load();
    };
  }, [src]);

  return ref;
}
