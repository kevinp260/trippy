"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PublicFooter, PublicHeader, proseLinks } from "../public/public-chrome";
import { Field, TextInput } from "../forms/field-controls";
import { GoogleSignInButton, googleSignInConfigured } from "./google-sign-in-button";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { ApiError } from "../../lib/api/client";

export type AuthMode = "login" | "register";

/**
 * Signing in, on its own page.
 *
 * This used to live at the bottom of the marketing page, under a hero and a
 * demo timeline — which meant the people who meet it most often, whose session
 * has just expired, had to scroll past a sales pitch to get back to work.
 */
export function AuthCard({
  mode,
  nextPath = "/globe",
  initialNotice = null,
  initialError = null,
}: {
  mode: AuthMode;
  nextPath?: string;
  initialNotice?: string | null;
  initialError?: string | null;
}) {
  const { login, register, ready, isAuthenticated, resendVerificationEmail } = useAuth();
  const router = useRouter();
  const [loginValue, setLoginValue] = useState("");
  const [password, setPassword] = useState("");
  const [registerForm, setRegisterForm] = useState({ username: "", email: "", password: "" });
  // Deliberately not part of `registerForm`: it is a condition of submitting,
  // not a field of the account, and it resets when the reader leaves the tab.
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [verificationLogin, setVerificationLogin] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => setNotice(initialNotice), [initialNotice]);
  useEffect(() => setError(initialError), [initialError]);

  useEffect(() => {
    if (ready && isAuthenticated) router.replace(nextPath);
  }, [ready, isAuthenticated, nextPath, router]);

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setVerificationLogin(null);

    try {
      await login({ login: loginValue, password });
      router.replace(nextPath);
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.code === "email_verification_required") {
        setVerificationLogin(loginValue);
        try {
          setNotice(await resendVerificationEmail(loginValue));
        } catch {
          setNotice("Email verification is required before you can log in.");
        }
      } else {
        setError(submitError instanceof Error ? submitError.message : "Unable to log in.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await register({ ...registerForm, accept_terms: acceptTerms });
      if (response.autoLoggedIn) {
        router.replace(nextPath);
        return;
      }
      // Registered but not signed in: the address has to be confirmed, and the
      // place to do that from is the login page with the notice attached.
      const params = new URLSearchParams({ registered: "1" });
      if (nextPath !== "/globe") params.set("next", nextPath);
      router.replace(`/login?${params.toString()}`);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to create your account.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (!verificationLogin) return;
    setError(null);
    setNotice(await resendVerificationEmail(verificationLogin));
  }

  const isLogin = mode === "login";
  // Switching between the two forms keeps where the reader was going. An invite
  // sends people here, and half of them have no account yet.
  const nextQuery = nextPath === "/globe" ? "" : `?next=${encodeURIComponent(nextPath)}`;

  return (
    <main className="auth-screen">
      <PublicHeader
        trailing={<Link href={`${isLogin ? "/register" : "/login"}${nextQuery}`}>{isLogin ? "Create account" : "Log in"}</Link>}
      />
      <div className="auth-screen-body">
        {/* Every link here sits inside a sentence — the forgotten password, the
            consent line, the switch between the two pages. */}
        <section className={`auth-screen-card ${proseLinks}`}>
          <h1>{isLogin ? "Log in" : "Create account"}</h1>
          <p>
            {isLogin
              ? "Pick up the timeline where you left it."
              : "Start with one booking. The timeline fills in as you add the rest."}
          </p>

          {googleSignInConfigured ? (
            <div className="auth-screen-social">
              <GoogleSignInButton next={nextPath} />
              <p className="auth-screen-divider"><span>or</span></p>
            </div>
          ) : null}

          {isLogin ? (
            <form className="auth-form" onSubmit={handleLogin}>
              <Field label="Username or email">
                <TextInput
                  autoComplete="username"
                  onChange={(event) => setLoginValue(event.target.value)}
                  value={loginValue}
                />
              </Field>
              <Field label="Password">
                <TextInput
                  autoComplete="current-password"
                  onChange={(event) => setPassword(event.target.value)}
                  type="password"
                  value={password}
                />
              </Field>
              <p className="auth-screen-aside">
                <Link href="/auth/forgot-password">Forgot your password?</Link>
              </p>
              {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
              {error ? <FormMessage>{error}</FormMessage> : null}
              <div className="auth-screen-actions">
                <button className="auth-screen-button" disabled={submitting} type="submit">
                  {submitting ? "Logging in..." : "Log in"}
                </button>
                {verificationLogin ? (
                  <button
                    className="auth-screen-button is-quiet"
                    onClick={() => void handleResend()}
                    type="button"
                  >
                    Send verification email again
                  </button>
                ) : null}
              </div>
            </form>
          ) : (
            <form className="auth-form" onSubmit={handleRegister}>
              <Field label="Username">
                <TextInput
                  autoComplete="username"
                  onChange={(event) => setRegisterForm((c) => ({ ...c, username: event.target.value }))}
                  value={registerForm.username}
                />
              </Field>
              <Field label="Email">
                <TextInput
                  autoComplete="email"
                  onChange={(event) => setRegisterForm((c) => ({ ...c, email: event.target.value }))}
                  type="email"
                  value={registerForm.email}
                />
              </Field>
              <Field label="Password">
                <TextInput
                  autoComplete="new-password"
                  onChange={(event) => setRegisterForm((c) => ({ ...c, password: event.target.value }))}
                  type="password"
                  value={registerForm.password}
                />
              </Field>
              {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
              {error ? <FormMessage>{error}</FormMessage> : null}
              {/* A tick, recorded against the version of the documents in force
                  at the moment it is made. The button waits for it rather than
                  the sentence claiming agreement on the reader's behalf. */}
              <label className="auth-screen-consent">
                <input
                  checked={acceptTerms}
                  onChange={(event) => setAcceptTerms(event.target.checked)}
                  type="checkbox"
                />
                <span>
                  I agree to the <Link href="/terms">Terms of Service</Link> and have read the{" "}
                  <Link href="/privacy">Privacy Policy</Link>.
                </span>
              </label>
              <div className="auth-screen-actions">
                <button className="auth-screen-button" disabled={submitting || !acceptTerms} type="submit">
                  {submitting ? "Creating account..." : "Create account"}
                </button>
              </div>
            </form>
          )}

          <p className="auth-screen-footer">
            {isLogin ? (
              <>Need an account? <Link href={`/register${nextQuery}`}>Create one here</Link>.</>
            ) : (
              <>Already registered? <Link href={`/login${nextQuery}`}>Log in here</Link>.</>
            )}
          </p>
        </section>
      </div>
      <PublicFooter />
    </main>
  );
}
