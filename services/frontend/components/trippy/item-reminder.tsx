"use client";

import { BellOff, BellRing, Check, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { formatDateTime, utcToZonedInput, zonedInputToUtc, zoneAbbreviation } from "../../lib/formatters";
import { pushPermission, registerThisBrowser, type PushPermission } from "../../lib/push";
import { DateTimeInput, Field } from "../forms/field-controls";
import { useAuth } from "../layout/auth-provider";
import type { ItemReminder, NotificationSettings, TimelineItem } from "../../types";
import { formatRequestError } from "./common";
import { DetailSection } from "./detail-components";
import { Badge, Button } from "./ui";
import styles from "./styles.module.css";

type Preset = { label: string; minutesBefore: number };

/**
 * Offsets from the moment the item asks something of you.
 *
 * Anchored to `be_there_at` when it is set — that is already the "leave enough
 * time" moment — and to `start_at` otherwise, so a dinner reservation reminds
 * you before the table, not before some earlier deadline it does not have.
 */
const PRESETS: Preset[] = [
  { label: "30 minutes before", minutesBefore: 30 },
  { label: "1 hour before", minutesBefore: 60 },
  { label: "2 hours before", minutesBefore: 120 },
  { label: "3 hours before", minutesBefore: 180 },
];

/** The anchor a preset counts back from, and which field it came from. */
export function reminderAnchor(item: TimelineItem) {
  if (item.be_there_at) return { at: item.be_there_at, label: "be there" } as const;
  if (item.start_at) return { at: item.start_at, label: "it starts" } as const;
  return null;
}

function eveningBefore(anchorIso: string, timeZone: string | null | undefined) {
  // 18:00 the day before, in the item's own zone rather than the viewer's, so
  // "the evening before" is an evening where the trip is.
  const local = utcToZonedInput(anchorIso, timeZone);
  if (!local) return null;
  const [datePart] = local.split("T");
  const day = new Date(`${datePart}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  const previous = day.toISOString().slice(0, 10);
  return zonedInputToUtc(`${previous}T18:00`, timeZone);
}

export function ItemReminderSection({ item }: { item: TimelineItem }) {
  const { authorizedRequest } = useAuth();
  const [reminder, setReminder] = useState<ItemReminder | null>(null);
  const [draft, setDraft] = useState("");
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  const [pushConfigured, setPushConfigured] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const zone = item.timezone;
  const anchor = reminderAnchor(item);

  const load = useCallback(async () => {
    try {
      const [current, settings] = await Promise.all([
        authorizedRequest<{ reminder: ItemReminder | null }>(`/timeline-items/${item.id}/reminder/`),
        authorizedRequest<NotificationSettings>("/notifications/settings/"),
      ]);
      setReminder(current.reminder);
      setPushConfigured(settings.push_configured);
      setDraft(current.reminder ? utcToZonedInput(current.reminder.send_at, zone) : "");
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load the reminder."));
    } finally {
      setLoaded(true);
    }
  }, [authorizedRequest, item.id, zone]);

  useEffect(() => {
    setPermission(pushPermission());
    void load();
  }, [load]);

  /** Each preset resolved to the instant it would store, or null if too late. */
  const presetTimes = useMemo(() => {
    if (!anchor) return [];
    const anchorMs = Date.parse(anchor.at);
    const options = PRESETS.map((preset) => ({
      label: preset.label,
      at: new Date(anchorMs - preset.minutesBefore * 60000).toISOString(),
    }));
    const evening = eveningBefore(anchor.at, zone);
    if (evening) options.push({ label: "The evening before", at: evening });
    // A preset that has already passed would only ever fail validation.
    return options.filter((option) => Date.parse(option.at) > Date.now());
  }, [anchor, zone]);

  /**
   * A reminder that no longer makes sense for the item it belongs to.
   *
   * Times are stored as absolute instants, so rescheduling an item leaves its
   * reminder where it was. Rather than move it silently, say so.
   */
  const stale = useMemo(() => {
    if (!reminder || !anchor) return null;
    const send = Date.parse(reminder.send_at);
    if (send > Date.parse(anchor.at)) return "after";
    if (reminder.status === "pending" && send < Date.now()) return "passed";
    return null;
  }, [reminder, anchor]);

  async function registerThisDevice() {
    if (!pushConfigured) return;
    // Asks, subscribes and registers this browser; a "no" from the browser
    // comes back as null and the banners below explain it.
    await registerThisBrowser();
    setPermission(pushPermission());
  }

  async function save(sendAtIso: string) {
    setSaving(true);
    setError(null);
    try {
      // Permission first, so the browser prompt arrives while the person is
      // still looking at the button they pressed. In its own try: registering
      // this browser is a courtesy, and failing at it was being reported as
      // "Unable to save the reminder" — for a reminder not yet attempted.
      try {
        await registerThisDevice();
      } catch {
        // Saved below regardless; the permission banners explain the rest.
      }
      const saved = await authorizedRequest<{ reminder: ItemReminder }>(
        `/timeline-items/${item.id}/reminder/`,
        { method: "PUT", body: JSON.stringify({ send_at: sendAtIso }) },
      );
      setReminder(saved.reminder);
      setDraft(utcToZonedInput(saved.reminder.send_at, zone));
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save the reminder."));
    } finally {
      setSaving(false);
    }
  }

  async function clear() {
    setSaving(true);
    setError(null);
    try {
      await authorizedRequest(`/timeline-items/${item.id}/reminder/`, { method: "DELETE" });
      setReminder(null);
      setDraft("");
    } catch (clearError) {
      setError(formatRequestError(clearError, "Unable to remove the reminder."));
    } finally {
      setSaving(false);
    }
  }

  if (!loaded) return null;

  const zoneLabel = reminder && zone ? zoneAbbreviation(reminder.send_at, zone) : null;

  return (
    <DetailSection
      actions={reminder ? <Badge tone={reminder.status === "failed" ? "danger" : "info"}>{reminder.status}</Badge> : null}
      eyebrow="Reminder"
      title="Remind me"
    >
      {reminder ? (
        <p className={styles.reminderCurrent}>
          <BellRing aria-hidden="true" size={16} />
          <span>
            <strong>{formatDateTime(reminder.send_at)}{zoneLabel ? ` ${zoneLabel}` : ""}</strong>
            {reminder.status === "sent" ? <small>Sent.</small> : null}
            {reminder.status === "failed" ? <small>{reminder.error || "Could not be delivered."}</small> : null}
          </span>
          <Button disabled={saving} icon={Trash2} onClick={() => void clear()} variant="secondary">Remove</Button>
        </p>
      ) : (
        <p className={styles.mutedCopy}>No reminder set for this item.</p>
      )}

      {stale === "after" ? (
        <p className={styles.formError}>
          This reminder is later than the item itself. The item was probably moved after it was set — pick a new time.
        </p>
      ) : null}
      {stale === "passed" ? (
        <p className={styles.formError}>
          This reminder&apos;s time has already gone by. Pick a new one.
        </p>
      ) : null}

      {permission === "unsupported" ? (
        <p className={styles.mutedCopy}>
          <BellOff aria-hidden="true" size={15} /> This browser cannot receive notifications. A reminder saved here
          will still be waiting on a device that can.
        </p>
      ) : null}
      {permission === "needs-install" ? (
        <p className={styles.mutedCopy}>
          <BellOff aria-hidden="true" size={15} /> iPhone and iPad only deliver reminders to apps on the Home Screen.
          In Safari, tap Share, then Add to Home Screen, and open Trippy from there.
        </p>
      ) : null}
      {permission === "denied" ? (
        <p className={styles.formError}>
          Notifications are blocked for this site, so nothing can be delivered here. Allow them in your browser&apos;s
          site settings — the browser will not ask again on its own.
        </p>
      ) : null}
      {!pushConfigured ? (
        <p className={styles.formError}>Push is not configured on this server, so reminders will not be delivered.</p>
      ) : null}

      {presetTimes.length ? (
        <div className={styles.reminderPresets}>
          {presetTimes.map((preset) => (
            <button
              disabled={saving}
              key={preset.label}
              onClick={() => void save(preset.at)}
              type="button"
            >
              <strong>{preset.label}</strong>
              {/* The resolved time is shown because it is what gets stored: a
                  preset is a shortcut to an instant, not a rule that follows
                  the item if it is rescheduled. */}
              <small>{formatDateTime(preset.at)}</small>
            </button>
          ))}
        </div>
      ) : null}

      <div className={styles.reminderCustom}>
        <Field label={anchor ? "Or pick a time" : "Pick a time"}>
          <DateTimeInput onChange={setDraft} value={draft} />
        </Field>
        <Button
          disabled={saving || !draft}
          icon={Check}
          onClick={() => {
            // Null means the picker holds something unparseable, which the
            // control itself already refuses to produce — but the conversion
            // is allowed to say so, so it is handled rather than cast away.
            const instant = zonedInputToUtc(draft, zone);
            if (instant) void save(instant);
          }}
        >
          {saving ? "Saving" : reminder ? "Move reminder" : "Set reminder"}
        </Button>
      </div>

      {error ? <p className={styles.formError}>{error}</p> : null}
    </DetailSection>
  );
}
