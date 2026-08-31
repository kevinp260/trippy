/**
 * Where the JWTs live on a device.
 *
 * On the web these are httpOnly cookies the browser attaches for us and
 * JavaScript can never read. A WebView has no such origin to hang them on, so
 * the native build holds the pair itself.
 *
 * Capacitor's Preferences plugin is used when it is present and localStorage
 * otherwise, which lets the exact same bundle run in a desktop browser for
 * testing. Preferences is backed by SharedPreferences on Android: adequate for
 * a debug build, but production should move to an encrypted store before the
 * app handles anyone's real trips.
 */

const ACCESS_KEY = "trippy.access";
const REFRESH_KEY = "trippy.refresh";

type PreferencesPlugin = {
  get: (options: { key: string }) => Promise<{ value: string | null }>;
  set: (options: { key: string; value: string }) => Promise<void>;
  remove: (options: { key: string }) => Promise<void>;
};

function preferences(): PreferencesPlugin | null {
  if (typeof window === "undefined") return null;
  const capacitor = (window as { Capacitor?: { Plugins?: Record<string, unknown> } }).Capacitor;
  return (capacitor?.Plugins?.Preferences as PreferencesPlugin | undefined) ?? null;
}

async function read(key: string): Promise<string | null> {
  const plugin = preferences();
  if (plugin) {
    const { value } = await plugin.get({ key });
    return value;
  }
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

async function write(key: string, value: string | null): Promise<void> {
  const plugin = preferences();
  if (plugin) {
    if (value === null) await plugin.remove({ key });
    else await plugin.set({ key, value });
    return;
  }
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* Private mode and blocked site data both land here; the session simply
       does not survive a restart, which is better than failing to sign in. */
  }
}

export type TokenPair = { access: string; refresh: string | null };

export async function readTokens(): Promise<TokenPair | null> {
  const access = await read(ACCESS_KEY);
  if (!access) return null;
  return { access, refresh: await read(REFRESH_KEY) };
}

export async function writeTokens(tokens: { access: string; refresh?: string | null }) {
  await write(ACCESS_KEY, tokens.access);
  if (tokens.refresh !== undefined) {
    await write(REFRESH_KEY, tokens.refresh ?? null);
  }
}

export async function clearTokens() {
  await write(ACCESS_KEY, null);
  await write(REFRESH_KEY, null);
}
