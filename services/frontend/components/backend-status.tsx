"use client";

import { useEffect, useState } from "react";

import { apiBaseUrl } from "../lib/api/client";

type HealthState =
  | { kind: "loading"; message: string }
  | { kind: "ok"; message: string }
  | { kind: "error"; message: string };

export function BackendStatus() {
  const [state, setState] = useState<HealthState>({
    kind: "loading",
    message: "Checking backend health endpoint...",
  });

  useEffect(() => {
    let active = true;

    async function checkHealth() {
      try {
        const response = await fetch(`${apiBaseUrl}/health/`, {
          cache: "no-store",
        });

        if (!response.ok) {
          throw new Error(`Unexpected status ${response.status}`);
        }

        const data = (await response.json()) as { status?: string };
        if (!active) {
          return;
        }

        setState({
          kind: data.status === "ok" ? "ok" : "error",
          message:
            data.status === "ok"
              ? "Backend is responding at /api/v1/health/."
              : "Backend returned an unexpected payload.",
        });
      } catch (error) {
        if (!active) {
          return;
        }

        setState({
          kind: "error",
          message:
            error instanceof Error
              ? error.message
              : "Unable to reach the backend health endpoint.",
        });
      }
    }

    void checkHealth();

    return () => {
      active = false;
    };
  }, []);

  const badgeLabel =
    state.kind === "ok"
      ? "Healthy"
      : state.kind === "loading"
        ? "Checking"
        : "Unavailable";

  return (
    <div className="status-card">
      <div className="status-row">
        <div>
          <strong>Backend API</strong>
          <p className="status-meta">{apiBaseUrl}</p>
        </div>
        <span className={`status-badge ${state.kind}`}>{badgeLabel}</span>
      </div>
      <p>{state.message}</p>
    </div>
  );
}
