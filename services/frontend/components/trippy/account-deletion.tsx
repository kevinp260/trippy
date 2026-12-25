"use client";

import { Download, Package, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "../layout/auth-provider";
import type { AccountDeletionState, AccountExportState } from "../../types";
import { formatRequestError } from "./common";
import { Button, ButtonRow, ConfirmDialog, Disclosure, Field, FormMessage, Note, Section, TextInput } from "../kit";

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
    } finally {
      // Cleared either way. It used to be reset only on failure, on the
      // assumption that success swaps this tree for the restore screen — but
      // if `refreshProfile` is the thing that fails, the button stays disabled
      // with no way back.
      setBusy(false);
    }
  }

  if (!state) return null;

  const { trips_transferred: transferred, trips_deleted: deleted } = state.impact;
  // Photos added to other people's shared trips, which survive this. The
  // backend has sent this count since the attribution work and nothing read it.
  const kept = state.impact.media_kept_on_shared_trips;
  // Matches ACCOUNT_EXPORT_TTL_DAYS, which the archive is swept on.
  const exportTtlCopy = "seven days";
  const ready = exportState?.status === "ready";
  const building = exportState?.status === "pending" || exportState?.status === "processing";

  return (
    <>
      {/* Two sections, not two buttons in a row. Taking a copy of your work and
          destroying it are not options of equal weight, and a shared button row
          said they were. */}
      <Section title="Export your data">
        <Note>
          A zip of everything you have stored: your trips and timelines, and every photo,
          ticket and document on them. Ready to download for {exportTtlCopy}.
        </Note>
        <ButtonRow>
          <Button disabled={busy || building} icon={Package} onClick={() => void startExport()} variant="secondary">
            {building ? "Preparing your archive" : "Export data"}
          </Button>
          {ready && exportState?.id ? (
            <Button
              icon={Download}
              onClick={() => {
                window.location.href = `/api/proxy/auth/account/export/${exportState.id}/download/`;
              }}
            >
              Download {exportState.size_bytes ? formatBytes(exportState.size_bytes) : "archive"}
            </Button>
          ) : null}
        </ButtonRow>
      </Section>

      <Section title="Delete your account" tone="danger">
        <Note>
          Scheduled 30 days ahead. Signing in during that time cancels it, and nothing is
          destroyed until it runs.
        </Note>
        {/* No trip names here. This section used to list every trip that would
            be destroyed and every editor yours would pass to, permanently, to
            somebody who had not asked to delete anything. The detail belongs to
            the moment it is acted on, which is the dialog. */}
        {!confirming && error ? <FormMessage>{error}</FormMessage> : null}
        <ButtonRow>
          <Button icon={Trash2} onClick={() => setConfirming(true)} variant="danger">
            Delete account
          </Button>
        </ButtonRow>
      </Section>

      {confirming ? (
        <ConfirmDialog
          asForm
          body={
            <>
              {deleted.length
                ? `${deleted.length === 1 ? "One trip" : `${deleted.length} trips`} will be deleted for everyone, along with every photo, ticket and document on ${deleted.length === 1 ? "it" : "them"}.`
                : "Nothing you own will be lost — every trip you own has another editor to pass to."}{" "}
              This happens in 30 days. Signing in before then cancels it.
            </>
          }
          busy={busy}
          busyLabel="Scheduling"
          cancelLabel="Keep my account"
          confirmIcon={Trash2}
          confirmLabel="Delete my account"
          error={error}
          onCancel={() => setConfirming(false)}
          onConfirm={() => void scheduleDeletion()}
          title="Delete your account?"
        >
          {/* The counts above are what nobody may miss. Which trips, and who
              they pass to, is what somebody checks once they have decided to
              look — so it is here, closed, rather than in the page behind. */}
          <Disclosure title="What happens to each trip">
            {deleted.length ? (
              <FormMessage>
                Deleted: {deleted.map((trip) => (
                  trip.shared_with ? `${trip.title} (shared with ${trip.shared_with})` : trip.title
                )).join(", ")}.
              </FormMessage>
            ) : null}
            {transferred.length ? (
              <Note>
                {transferred.length === 1 ? "Passes" : "Pass"} to another editor, keeping every
                memory: {transferred.map((trip) => `${trip.title} → ${trip.successor}`).join(", ")}.
              </Note>
            ) : null}
            {kept ? (
              <Note>
                {kept === 1 ? "One photo you added" : `${kept} photos you added`} to other
                people&apos;s trips {kept === 1 ? "stays" : "stay"} with those trips, without your
                name on {kept === 1 ? "it" : "them"}.
              </Note>
            ) : null}
            {!deleted.length && !transferred.length && !kept ? (
              <Note>You have no trips, so there is nothing to pass on.</Note>
            ) : null}
          </Disclosure>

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
        </ConfirmDialog>
      ) : null}
    </>
  );
}
