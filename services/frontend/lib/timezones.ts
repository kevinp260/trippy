const fallbackTimezones = [
  "UTC",
  "Europe/Tirane",
  "Europe/Madrid",
  "Europe/Paris",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "Asia/Tokyo",
  "Asia/Dubai",
  "Australia/Sydney",
];

function normalizeOffsetLabel(value: string) {
  if (value === "GMT" || value === "UTC") {
    return "UTC +0";
  }

  if (value.startsWith("GMT")) {
    return value.replace("GMT", "UTC ").replace("UTC -", "UTC -").replace("UTC +", "UTC +");
  }

  return value;
}

export function getSupportedTimezones() {
  if (typeof Intl !== "undefined" && "supportedValuesOf" in Intl) {
    try {
      return Intl.supportedValuesOf("timeZone").slice().sort();
    } catch {
      return fallbackTimezones;
    }
  }

  return fallbackTimezones;
}

export function formatTimezoneOffset(timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: timezone,
      timeZoneName: "shortOffset",
      hour: "2-digit",
      minute: "2-digit",
    }).formatToParts(new Date());
    const offsetLabel = parts.find((part) => part.type === "timeZoneName")?.value ?? "UTC +0";
    return normalizeOffsetLabel(offsetLabel);
  } catch {
    return "UTC +0";
  }
}

export function formatTimezoneLabel(timezone: string) {
  return `${timezone} (${formatTimezoneOffset(timezone)})`;
}

export function getCurrentTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return null;
  }
}
