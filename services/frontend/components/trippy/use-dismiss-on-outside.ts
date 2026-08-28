import { useEffect, useRef } from "react";

/**
 * Closes a <details> popover on outside pointerdown, focus leaving it, or
 * Escape. Shared by the saved-place menu on the trip page and the profile menu
 * in the shell.
 */
export function useDismissOnOutside(open: boolean, close: () => void) {
  const containerRef = useRef<HTMLDetailsElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }

    function handleFocusIn(event: FocusEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        close();
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") close();
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [close, open]);

  return containerRef;
}
