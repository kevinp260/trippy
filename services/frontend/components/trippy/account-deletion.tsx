"use client";

import { Download, Package, Trash2, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import type { AccountDeletionState, AccountExportState } from "../../types";
import { formatRequestError } from "./common";
import { DetailSection } from "./detail-components";
import { Button } from "./ui";
import styles from "./styles.module.css";

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  let amount = value / 1024;
  for (const unit of ["KB", "MB", "GB", "TB"]) {
    if (amount < 1024 || unit === "TB") {
      return amount < 10 ? `${amount.toFixed(1)} ${unit}` : `${Math.round(amount)} ${unit}`;
    }
    amount /= 1024;
  }
  return `${amount} TB`;
}

export function AccountDeletionSection() {
  const { authorizedRequest, refreshProfile, user } = useAuth();
  const [state, setState] = useState<AccountDeletionState | null>(null);
  const [exportState, setExportState] = useState<AccountExportState | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const [deletion, archive] = await Promise.all([
        authorizedRequest<AccountDeletionState>("/auth/account/deletion/"),
        authorizedRequest<AccountExportState>("/auth/account/export/"),
      ]);
      setState(deletion);
      setExportState(archive);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to read your account details."));
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  // An archive is built by a worker, so the page has to look again. Only while
  // one is actually being built — there is nothing to poll for otherwise.
  useEffect(() => {
    if (exportState?.status !== "pending" && exportState?.status !== "processing") return undefined;
    const timer = window.setInterval(() => void load(), 4000);
    return () => window.clearInterval(timer);
  }, [exportState?.status, load]);

  // The one irreversible action in the app gets what the other confirm dialogs
  // do not: Escape closes it, and focus starts inside it.
  useEffect(() => {
    if (!confirming) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setConfirming(false);
    }
    window.addEventListener("keydown", onKeyDown);
    dialogRef.current?.querySelector("input")?.focus();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirming]);

  async function startExport() {
    setBusy(true);
    setError(null);
    try {
      await authorizedRequest("/auth/account/export/", { method: "POST" });
      await load();
    } catch (exportError) {
      setError(formatRequestError(exportError, "Unable to start your export."));
    } finally {
      setBusy(false);
    }
  }

  async function scheduleDeletion() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/account/deletion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: password }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body?.current_password?.[0] || body?.detail || "Unable to schedule deletion.",
        );
      }
      setPassword("");
      setConfirming(false);
      // The profile now carries the scheduled date, and AuthGuard takes over.
      await refreshProfile();
    } catch (deleteError) {
      setError(formatRequestError(deleteError, "Unable to schedule deletion."));
      setBusy(false);
    }
  }

  if (!state) return null;

  const { trips_transferred: transferred, trips_deleted: deleted } = state.impact;
  const ready = exportState?.status === "ready";
  const building = exportState?.status === "pending" || exportState?.status === "processing";

  return (
    <DetailSection eyebrow="Account" title="Leaving Trippy">
      <p className={styles.mutedCopy}>
        Take a copy of everything first if you want one. Deleting your account is scheduled 30 days
        ahead, and signing in during that time cancels it.
      </p>

      <div className={styles.headingActions}>
        <Button disabled={busy || building} icon={Package} onClick={() => void startExport()} variant="secondary">
          {building ? "Preparing your archive" : "Export my data"}
        </Button>
        {ready && exportState?.id ? (
          <Button
            icon={Download}
            onClick={() => {
              window.location.href = `/api/proxy/auth/account/export/${exportState.id}/download/`;
            }}
            variant="secondary"
          >
            Download {exportState.size_bytes ? formatBytes(exportState.size_bytes) : "archive"}
          </Button>
        ) : null}
      </div>

      {deleted.length ? (
        <p className={styles.formError}>
          <TriangleAlert aria-hidden="true" size={15} />{" "}
          {deleted.length === 1 ? "This trip will be deleted" : `${deleted.length} trips will be deleted`}
          , with everything on them: {deleted.map((trip) => trip.title).join(", ")}.
        </p>
      ) : null}
      {transferred.length ? (
        <p className={styles.mutedCopy}>
          {transferred.length === 1 ? "This trip passes" : `${transferred.length} trips pass`} to
          another editor and keeps its memories:{" "}
          {transferred.map((trip) => `${trip.title} (to ${trip.successor})`).join(", ")}.
        </p>
      ) : null}

      {error ? <FormMessage>{error}</FormMessage> : null}

      <div className={styles.headingActions}>
        <Button icon={Trash2} onClick={() => setConfirming(true)} variant="danger">
          Delete my account
        </Button>
      </div>

      {confirming ? (
        <div aria-label="Delete your account" aria-modal="true" className={styles.v2ModalOverlay} role="dialog">
          <div className={styles.v2ConfirmDialog} ref={dialogRef}>
            <h2>Delete your account?</h2>
            <p>
              {deleted.length
                ? `${deleted.map((trip) => trip.title).join(", ")} will be deleted for everyone, along with every photo, ticket and document on ${deleted.length === 1 ? "it" : "them"}.`
                : "Nothing you own will be lost — every trip you own has another editor to pass to."}{" "}
              This happens in 30 days. Signing in before then cancels it.
            </p>
            <Field label={user?.email ? `Confirm with the password for ${user.email}` : "Confirm with your password"}>
              {/* Deliberately not `current-password`: the browser autofills that
                  on sight, which leaves a field that looks answered next to a
                  button that is still disabled, and turns a re-authentication
                  gate into one more thing to click past. */}
              <TextInput
                autoComplete="off"
                onChange={(event) => setPassword(event.target.value)}
                type="password"
                value={password}
              />
            </Field>
            {error ? <p className={styles.formError}>{error}</p> : null}
            <div className={styles.headingActions}>
              <Button disabled={busy} onClick={() => setConfirming(false)} variant="secondary">
                Keep my account
              </Button>
              <Button disabled={busy || !password} icon={Trash2} onClick={() => void scheduleDeletion()} variant="danger">
                {busy ? "Scheduling" : "Delete my account"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </DetailSection>
  );
}
