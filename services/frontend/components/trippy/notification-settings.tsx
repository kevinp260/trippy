"use client";

import { Monitor, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { formatDateTime } from "../../lib/formatters";
import {
  currentEndpoint,
  pushPermission,
  registerThisBrowser,
  unregisterThisBrowser,
  type PushPermission,
} from "../../lib/push";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import type { NotificationSettings } from "../../types";
import { formatRequestError } from "./common";
import { ResourceList, ResourceRow } from "./detail-components";
import { Button, IconButton } from "./ui";
import styles from "./styles.module.css";

/**
 * This browser's name, before the server has heard of it.
 *
 * Registered devices come with a name worked out on the server; this one is
 * for the row about the browser you are in when it is not registered yet.
 * User agents are long and mostly lies, but the browser and platform are
 * enough to recognise "the phone" from "the laptop".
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

/** What this browser can currently do, which the list has to say out loud. */
type DeviceState = "ready" | "not-set-up" | "blocked" | "needs-install" | "unsupported";

export function NotificationSettingsSection() {
  const { authorizedRequest } = useAuth();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);
  const [permission, setPermission] = useState<PushPermission>("unsupported");
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSettings(await authorizedRequest<NotificationSettings>("/notifications/settings/"));
    } catch (loadError) {
      setError(formatRequestError(loadError, "Unable to load your notification settings."));
    }
  }, [authorizedRequest]);

  useEffect(() => {
    setPermission(pushPermission());
    void load();
    void currentEndpoint().then(setThisEndpoint);
  }, [load]);

  /**
   * Get this browser receiving: ask, subscribe, and tell the server.
   *
   * Shared by the switch and by the row's own Allow button, because they are
   * the same intention arrived at from two directions — one from somebody
   * turning reminders on for the first time, one from somebody who turned them
   * on elsewhere and is now sitting at a browser that was never registered.
   *
   * Returns the endpoint so callers know whether anything actually happened.
   */
  const registerThisDevice = useCallback(async () => {
    // Keyed on endpoint server-side, so re-registering this browser is free.
    const endpoint = await registerThisBrowser();
    setPermission(pushPermission());
    if (endpoint) setThisEndpoint(endpoint);
    return endpoint;
  }, []);

  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(null);
    try {
      if (enabled) {
        // Before the PATCH, so the browser prompt arrives inside the gesture
        // that asked for it. A refusal is not an error to report: the setting
        // still saves and the row below explains what the browser did.
        await registerThisDevice().catch(() => null);
      }

      const saved = await authorizedRequest<NotificationSettings>("/notifications/settings/", {
        method: "PATCH",
        body: JSON.stringify({ reminders_enabled: enabled }),
      });
      setSettings(saved);
      await load();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to change that setting."));
    } finally {
      setBusy(false);
    }
  }

  async function allowHere() {
    setBusy(true);
    setError(null);
    try {
      const endpoint = await registerThisDevice();
      if (!endpoint) {
        // Permission refused shows in the row itself; anything else here means
        // the browser agreed and the subscription still could not be made.
        if (pushPermission() === "granted") {
          setError("This browser agreed, but could not be registered for reminders. Reload and try again.");
        }
        return;
      }
      await load();
    } catch (allowError) {
      setError(formatRequestError(allowError, "Unable to allow reminders on this device."));
    } finally {
      setBusy(false);
    }
  }

  async function removeDevice(id: number, endpoint: string) {
    setBusy(true);
    setError(null);
    try {
      if (endpoint === thisEndpoint) {
        // Both halves at once: the server forgets it and the browser drops its
        // subscription, so it cannot quietly re-register on the next reminder.
        await unregisterThisBrowser();
        setThisEndpoint(null);
      } else {
        await authorizedRequest(`/notifications/devices/${id}/`, { method: "DELETE" });
      }
      await load();
    } catch (removeError) {
      setError(formatRequestError(removeError, "Unable to remove that device."));
    } finally {
      setBusy(false);
    }
  }

  if (!settings) return null;

  // This browser, and then everything else. It is listed whether or not the
  // server has ever heard of it: a device that is missing from its own list
  // cannot tell you it is missing, which is how somebody ends up looking at a
  // switch reading On and no way to know nothing will arrive here.
  const here = thisEndpoint
    ? settings.devices.find((device) => device.endpoint === thisEndpoint) ?? null
    : null;
  const others = settings.devices.filter((device) => device !== here);

  const deviceState: DeviceState = permission === "unsupported"
    ? "unsupported"
    : permission === "needs-install"
      ? "needs-install"
    : permission === "denied"
      ? "blocked"
      // Granted but unsubscribed looks identical to never-asked from here, and
      // is the state nothing has ever handled: permission given on an earlier
      // visit, subscription never made or since dropped.
      : here
        ? "ready"
        : "not-set-up";

  const hereName = here?.name
    ?? (typeof navigator === "undefined" ? "This device" : deviceName(navigator.userAgent));
  // Short by necessity: .resourceCopy small truncates rather than wraps.
  const hereMeta = {
    ready: "This device · reminders arrive here",
    "not-set-up": "This device · not set up yet",
    blocked: "This device · blocked in your browser",
    "needs-install": "This device · add Trippy to the Home Screen",
    unsupported: "This device · cannot receive reminders",
  }[deviceState];

  // The long form, where it has room to wrap.
  const hereExplainer = {
    ready: null,
    "not-set-up": "Allow reminders here to receive them on this device. Your browser will ask for permission once.",
    blocked: "Reminders are blocked for Trippy in this browser, and it will not ask again. This has to be turned back on in the browser's own site settings.",
    "needs-install": "iPhone and iPad only deliver reminders to apps on the Home Screen. In Safari, tap Share, then Add to Home Screen, and open Trippy from there.",
    unsupported: "This browser cannot receive reminders. Any that you set still reach your other devices.",
  }[deviceState];

  return (
    <>
      <div className={styles.notificationToggleRow}>
        <span>
          <strong>Send reminders</strong>
          <small>
            Turning this off stops delivery to every device. The reminders on your trips stay
            as they are, but any that come due while it is off do not arrive later.
          </small>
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

      {!settings.push_configured ? (
        <FormMessage>Push is not configured on this server, so nothing will be delivered.</FormMessage>
      ) : null}

      {/* The list had no name and no explanation, so the switch above it and
          the delete button inside it looked like two ways to do one thing. */}
      <p className={styles.settingGroupLabel}>Devices</p>
      <p className={styles.settingGroupCopy}>
        Reminders arrive on the devices listed here. Removing one stops it receiving them, and
        changes nothing for the others.
      </p>

      <ResourceList>
        <ResourceRow
          icon={Monitor}
          meta={hereMeta}
          title={hereName}
          trailing={deviceState === "ready" && here ? (
            <IconButton
              label={`Remove ${hereName}`}
              icon={Trash2}
              onClick={() => void removeDevice(here.id, here.endpoint)}
            />
          ) : deviceState === "not-set-up" ? (
            <Button compact disabled={busy} onClick={() => void allowHere()} variant="secondary">
              Allow
            </Button>
          ) : null}
        />
        {others.map((device) => (
          <ResourceRow
            icon={Monitor}
            key={device.id}
            meta={!device.active
              ? "No longer reachable"
              : device.last_success_at
                ? `Last reached ${formatDateTime(device.last_success_at)}`
                : `Added ${formatDateTime(device.created_at)}`}
            title={device.name}
            trailing={(
              <IconButton
                label={`Remove ${device.name}`}
                icon={Trash2}
                onClick={() => void removeDevice(device.id, device.endpoint)}
              />
            )}
          />
        ))}
      </ResourceList>

      {hereExplainer ? <p className={styles.settingGroupCopy}>{hereExplainer}</p> : null}
      {!settings.reminders_enabled ? (
        <p className={styles.settingGroupCopy}>
          Reminders are switched off, so nothing is being delivered to any of these devices.
        </p>
      ) : null}

      {error ? <FormMessage>{error}</FormMessage> : null}
    </>
  );
}
