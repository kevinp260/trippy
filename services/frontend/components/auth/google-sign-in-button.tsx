import styles from "./google-sign-in-button.module.css";

/**
 * Whether Google sign-in is set up for this build. NEXT_PUBLIC_* values are
 * inlined at build time, so callers can use this to drop the surrounding
 * divider and heading rather than leaving them stranded around nothing.
 */
export const googleSignInConfigured = Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);

/** Google's mark, from their branding guidelines. Four colours, one path each. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" height="18" viewBox="0 0 48 48" width="18">
      <path d="M45.12 24.5c0-1.56-.14-3.06-.4-4.5H24v8.51h11.84c-.51 2.75-2.06 5.08-4.39 6.64v5.52h7.11c4.16-3.83 6.56-9.47 6.56-16.17z" fill="#4285F4" />
      <path d="M24 46c5.94 0 10.92-1.97 14.56-5.33l-7.11-5.52c-1.97 1.32-4.49 2.1-7.45 2.1-5.73 0-10.58-3.87-12.31-9.07H4.34v5.7C7.96 41.07 15.4 46 24 46z" fill="#34A853" />
      <path d="M11.69 28.18C11.25 26.86 11 25.45 11 24s.25-2.86.69-4.18v-5.7H4.34C2.85 17.09 2 20.45 2 24s.85 6.91 2.34 9.88l7.35-5.7z" fill="#FBBC05" />
      <path d="M24 10.75c3.23 0 6.13 1.11 8.41 3.29l6.31-6.31C34.91 4.18 29.93 2 24 2 15.4 2 7.96 6.93 4.34 14.12l7.35 5.7c1.73-5.2 6.58-9.07 12.31-9.07z" fill="#EA4335" />
    </svg>
  );
}

/**
 * Our own button, on Google's redirect flow.
 *
 * It used to be Google's rendered widget, which personalises itself the moment
 * it can see a session — "Sign in as Kevin", before anyone has asked to sign in
 * as anybody. That is a property of their button with no setting to disable it,
 * so the button is ours now and the flow starts at /api/auth/google/start,
 * which asks Google for the account chooser every time.
 *
 * A link rather than a button: it is a navigation, so it should middle-click,
 * open in a new tab, and work before hydration like any other link.
 *
 * Renders nothing when no client id is configured, so a checkout without Google
 * credentials still shows a working email form.
 */
export function GoogleSignInButton({
  next,
  label = "Continue with Google",
}: {
  /** Where to land afterwards. Validated again server-side. */
  next?: string;
  label?: string;
}) {
  if (!googleSignInConfigured) return null;

  const href = next
    ? `/api/auth/google/start?next=${encodeURIComponent(next)}`
    : "/api/auth/google/start";

  return (
    <a className={styles.button} href={href}>
      <GoogleMark />
      <span>{label}</span>
    </a>
  );
}
