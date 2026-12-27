"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { cx } from "./cx";
import styles from "./toast.module.css";

type Toast = { id: number; text: string; action?: { label: string; onPress: () => void } };

const ToastContext = createContext<(text: string, action?: Toast["action"]) => void>(() => undefined);

/** `const toast = useToast()`, then `toast("Added")` or with an Undo. */
export function useToast() {
  return useContext(ToastContext);
}

/**
 * Says that something worked, and offers the way back. It goes by itself, so
 * it never holds anything a person has to read: an error stays where it
 * happened instead.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const show = useCallback((text: string, action?: Toast["action"]) => setToast({ id: Date.now(), text, action }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), toast.action ? 7000 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={useMemo(() => show, [show])}>
      {children}
      <div aria-live="polite" className={cx(styles.toast, toast && styles.on)} role="status">
        {toast ? (
          <>
            <span>{toast.text}</span>
            {toast.action ? (
              <button onClick={() => { toast.action?.onPress(); setToast(null); }} type="button">{toast.action.label}</button>
            ) : null}
          </>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}
