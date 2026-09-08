"use client";

import { BellOff, Monitor, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { formatDateTime } from "../../lib/formatters";
import {
  currentEndpoint,
  ensureSubscription,
  pushPermission,
  requestPushPermission,
  subscriptionPayload,
  unsubscribeHere,
  type PushPermission,
} from "../../lib/push";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import type { NotificationSettings, VapidKeyResponse } from "../../types";
import { formatRequestError } from "./common";
import { ResourceList, ResourceRow } from "./detail-components";
import { IconButton } from "./ui";
import styles from "./styles.module.css";

/**
 * A device's name, from the only thing it tells us about itself.
 *
 * User agents are long and mostly lies, but the browser and platform are
 * enough to recognise "the phone" from "the laptop", which is all this list
 * has to do.
 */
function deviceName(userAgent: string) {
  if (!userAgent) return "Unknown device";
  const browser = /Edg\//.test(userAgent) ? "Edge"
    : /OPR\//.test(userAgent) ? "Opera"
    : /Chrome\//.test(userAgent) ? "Chrome"
    : /Firefox\//.test(userAgent) ? "Firefox"
    : /Safari\//.test(userAgent) ? "Safari"
    : "Browser";
  const platform = /Android/.test(userAgent) ? "Android"
    : /iPhone|iPad|iPod/.test(userAgent) ? "iOS"
    : /Mac OS X/.test(userAgent) ? "macOS"
    : /Windows/.test(userAgent) ? "Windows"
    : /Linux/.test(userAgent) ? "Linux"
    : "";
  return platform ? `${browser} on ${platform}` : browser;
}

export function NotificationSettingsSection() {
  const { authorizedRequest } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [vapidKey, setVapidKey] = useState<VapidKeyResponse | null>(null);
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [current, key] = await Promise.all([
        authorizedRequest<NotificationSettings>("/notifications/settings/"),
        authorizedRequest<VapidKeyResponse>("/notifications/vapid-key/"),
      ]);
      setSettings(current);
      setVapidKey(key);
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load your notification settings."));
    }
  }, [authorizedRequest]);

  useEffect(() => {
    setPermission(pushPermission());
    void load();
    // Guarded: `currentEndpoint` waits on `serviceWorker.ready`, which never
    // settles when no worker is registered, and an unsettled promise here
    // left this browser unrecognisable in its own device list.
    void currentEndpoint().then(setThisEndpoint).catch(() => setThisEndpoint(null));
  }, [load]);

  /**
   * Switching this on is the whole intention, so it does the whole job.
   *
   * It used to PATCH a server flag and stop, which left somebody with the
   * switch on, no error, no device registered, and a second button as the only
   * way to finish what they had already asked for. Permission comes first
   * because it has to happen inside the gesture that started this — a browser
   * ignores a request that did not come from a click.
   */
  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      let granted = permission;
      if (enabled) {
        granted = await requestPushPermission();
        setPermission(granted);
      }

      const saved = await authorizedRequest<NotificationSettings>("/notifications/settings/", {
        method: "PATCH",
        body: JSON.stringify({ reminders_enabled: enabled }),
      });
      setSettings(saved);

      // A refusal is not an error to report here: the banner below already
      // explains that the browser will not ask again, and the setting saved.
      if (!enabled || granted !== "granted" || !vapidKey?.public_key) return;

      const subscription = await ensureSubscription(vapidKey.public_key);
      if (!subscription) return;
      // Keyed on endpoint server-side, so re-registering this browser is free.
      await authorizedRequest("/notifications/subscriptions/", {
        method: "POST",
        body: JSON.stringify(subscriptionPayload(subscription)),
      });
      setThisEndpoint(subscription.endpoint);
      await load();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to change that setting."));
    } finally {
      setBusy(false);
    }
  }

  async function removeDevice(id: string, endpoint: string) {
    setBusy(true);
    setError(null);
    try {
      await authorizedRequest(`/notifications/subscriptions/${id}/`, { method: "DELETE" });
      // Removing the row is only half of it: this browser would otherwise keep
      // its own subscription and quietly re-register on the next reminder.
      if (endpoint === thisEndpoint) {
        await unsubscribeHere();
        setThisEndpoint(null);
      }
      await load();
    } catch (removeError) {
      setError(formatRequestError(removeError, "Unable to remove that device."));
    } finally {
      setBusy(false);
    }
  }

  if (!settings) return null;

  const devices = settings.devices;

  return (
    <>
      <div className={styles.notificationToggleRow}>
        <span>
          <strong>Send reminders</strong>
          <small>Turning this off keeps your reminders — it just stops delivering them.</small>
        </span>
        <label className={styles.notificationSwitch}>
          <input
            checked={settings.reminders_enabled}
            disabled={busy}
            onChange={(event) => void toggle(event.target.checked)}
            type="checkbox"
          />
          <span>{settings.reminders_enabled ? "On" : "Off"}</span>
        </label>
      </div>

      {permission === "unsupported" ? (
        <FormMessage>
          This browser cannot receive notifications. Reminders you set will still reach devices that can.
        </FormMessage>
      ) : null}
      {permission === "denied" ? (
        <FormMessage>
          Notifications are blocked for this site. Your browser will not ask again, so this has to be changed in its
          site settings.
        </FormMessage>
      ) : null}
      {vapidKey && !vapidKey.configured ? (
        <FormMessage>Push is not configured on this server, so nothing will be delivered.</FormMessage>
      ) : null}

      {devices.length ? (
        <ResourceList>
          {devices.map((device) => (
            <ResourceRow
              icon={Monitor}
              key={device.id}
              meta={device.endpoint === thisEndpoint
                ? "This device"
                : device.last_seen_at
                  ? `Last reached ${formatDateTime(device.last_seen_at)}`
                  : `Added ${formatDateTime(device.created_at)}`}
              title={deviceName(device.user_agent)}
              trailing={(
                <IconButton
                  label={`Remove ${deviceName(device.user_agent)}`}
                  icon={Trash2}
                  onClick={() => void removeDevice(device.id, device.endpoint)}
                />
              )}
            />
          ))}
        </ResourceList>
      ) : (
        <p className={styles.mutedCopy}>
          <BellOff aria-hidden="true" size={15} /> No devices are set up to receive reminders yet.
        </p>
      )}

      {error ? <FormMessage>{error}</FormMessage> : null}
    </>
  );
}
