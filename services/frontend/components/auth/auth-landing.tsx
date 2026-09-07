"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { GoogleSignInButton, googleSignInConfigured } from "./google-sign-in-button";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { ApiError } from "../../lib/api/client";
import globeEurope from "../../public/trippy/globe-europe.png";

// One real Friday. Gap heights on the rail are driven by `minutes`, so the
// page's vertical rhythm is the trip's actual timing.
type RailEntry =
  | { kind: "stop"; time: string; title: string; meta: string }
  | { kind: "gap"; minutes: number; label: string; note: string; tight?: boolean };

const RAIL: RailEntry[] = [
  { kind: "stop", time: "07:20", title: "Charles de Gaulle, Terminal 2E", meta: "Be there by 07:20 \u00b7 bag drop closes 08:05" },
  { kind: "gap", minutes: 115, label: "1h 55m", note: "Breakfast, once you are through security." },
  { kind: "stop", time: "09:15", title: "Paris to Barcelona", meta: "AF1348 \u00b7 CDG to BCN \u00b7 ref 4KJ2P1" },
  { kind: "gap", minutes: 160, label: "2h 40m", note: "Landed, too early to check in. The bags stay with you." },
  { kind: "stop", time: "13:35", title: "Check in at Nobu Barcelona", meta: "Passeig de Joan de Borb\u00f3 \u00b7 8 min from Barceloneta" },
  { kind: "gap", minutes: 55, label: "55m", note: "Tight. The tour meets on the other side of the city.", tight: true },
  { kind: "stop", time: "15:10", title: "Gothic Quarter walking tour", meta: "Pla\u00e7a Nova \u00b7 ticket saved to the item" },
];

type AuthMode = "login" | "register";

export function AuthLanding({
  fontClassName = "",
  initialMode = "login",
  initialNextPath = "/globe",
  initialNotice = null,
}: {
  fontClassName?: string;
  initialMode?: AuthMode;
  initialNextPath?: string;
  initialNotice?: string | null;
}) {
  const { login, loginWithGoogle, register, ready, isAuthenticated, resendVerificationEmail } = useAuth();
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [nextPath] = useState(initialNextPath);
  const [loginValue, setLoginValue] = useState("");
  const [password, setPassword] = useState("");
  const [registerForm, setRegisterForm] = useState({
    username: "",
    email: "",
    password: "",
  });
  // Deliberately not part of `registerForm`: it is a condition of submitting,
  // not a field of the account, and it resets when the reader leaves the tab.
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [verificationLogin, setVerificationLogin] = useState<string | null>(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [registerSubmitting, setRegisterSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setNotice(initialNotice);
  }, [initialNotice]);

  useEffect(() => {
    if (ready && isAuthenticated) {
      router.replace(nextPath);
    }
  }, [ready, isAuthenticated, nextPath, router]);

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
  }

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginSubmitting(true);
    setError(null);
    setVerificationLogin(null);

    try {
      await login({ login: loginValue, password });
      router.replace(nextPath);
    } catch (submitError) {
      if (
        submitError instanceof ApiError &&
        submitError.code === "email_verification_required"
      ) {
        setVerificationLogin(loginValue);
        try {
          const detail = await resendVerificationEmail(loginValue);
          setNotice(detail);
        } catch {
          setNotice("Email verification is required before you can log in.");
        }
      } else {
        setError(submitError instanceof Error ? submitError.message : "Unable to log in.");
      }
    } finally {
      setLoginSubmitting(false);
    }
  }

  async function handleRegister(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegisterSubmitting(true);
    setError(null);

    try {
      const response = await register({ ...registerForm, accept_terms: acceptTerms });
      if (response.autoLoggedIn) {
        router.replace(nextPath);
        return;
      }

      setMode("login");
      setLoginValue(registerForm.email);
      setVerificationLogin(registerForm.email);
      setNotice(response.detail);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to create your account.");
    } finally {
      setRegisterSubmitting(false);
    }
  }

  async function handleGoogleCredential(credential: string) {
    setGoogleSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      await loginWithGoogle(credential);
      router.replace(nextPath);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to sign in with Google.");
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleResend() {
    if (!verificationLogin) {
      return;
    }

    setError(null);
    const detail = await resendVerificationEmail(verificationLogin);
    setNotice(detail);
  }

  return (
    <main className={`landing ${fontClassName}`}>
      <div className="landing-shell">
        <header className="landing-bar">
          <span className="landing-wordmark">Trippy</span>
          <a className="landing-bar-link" href="#get-started">
            {mode === "login" ? "Log in" : "Create account"}
          </a>
        </header>

        <section className="landing-hero">
          <div className="landing-hero-copy">
            <p className="landing-kicker">Personal trip timelines</p>
            <h1 className="landing-headline">Everything you booked, and the time in between.</h1>
            <p className="landing-lead">
              Trippy lays your flights, stays, transfers and tickets on one timeline, then shows you
              the gaps you would otherwise discover at the gate.
            </p>
            <button
              className="landing-button landing-button-primary landing-hero-cta"
              onClick={() => {
                switchMode("register");
                document.getElementById("get-started")?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              type="button"
            >
              Create account
            </button>
          </div>

          <div className="landing-hero-visual">
            <Image
              alt="Western Europe seen from orbit, with the route from Paris to Barcelona marked."
              className="landing-hero-image"
              placeholder="blur"
              priority
              sizes="(max-width: 860px) 100vw, 520px"
              src={globeEurope}
            />
            {/* Same viewBox and fit as the photo, so the route stays locked to the geography. */}
            <svg
              aria-hidden="true"
              className="landing-hero-route"
              preserveAspectRatio="xMidYMid slice"
              viewBox="0 0 1568 980"
            >
              <path className="landing-route-arc" d="M 951 350 Q 968 500 830 645" />
              <circle className="landing-route-pin" cx="951" cy="350" r="9" />
              <circle className="landing-route-pin" cx="830" cy="645" r="9" />
            </svg>
          </div>
        </section>

        <section className="landing-day" aria-labelledby="landing-day-heading">
          <h2 className="landing-day-heading" id="landing-day-heading">
            One Friday, Paris to Barcelona
          </h2>
          <p className="landing-day-note">
            Spacing below is to scale. A longer gap takes up more of the page, because it takes up more
            of your day.
          </p>

          <ol className="rail">
            {RAIL.map((entry, index) =>
              entry.kind === "stop" ? (
                <li className="rail-stop" key={entry.time} style={{ "--i": index } as React.CSSProperties}>
                  <span className="rail-dot" aria-hidden="true" />
                  <time className="rail-time">{entry.time}</time>
                  <div className="rail-detail">
                    <strong>{entry.title}</strong>
                    <span>{entry.meta}</span>
                  </div>
                </li>
              ) : (
                <li
                  className={`rail-gap ${entry.tight ? "is-tight" : ""}`}
                  key={`${entry.label}-${index}`}
                  style={{ "--minutes": entry.minutes, "--i": index } as React.CSSProperties}
                >
                  <span className="rail-gap-rule" aria-hidden="true" />
                  <span className="rail-gap-duration">{entry.label}</span>
                  <span className="rail-gap-note">
                    {entry.tight ? <b>Tight. </b> : null}
                    {entry.tight ? entry.note.replace("Tight. ", "") : entry.note}
                  </span>
                </li>
              ),
            )}
          </ol>
        </section>

        <section className="landing-auth" id="get-started">
          <span className="rail-dot rail-dot-terminal" aria-hidden="true" />

          <div className="landing-auth-inner">
            <div className="landing-auth-header">
              <div>
                <span className="landing-auth-kicker">
                  {mode === "login" ? "Welcome back" : "Start your first trip"}
                </span>
                <h2>{mode === "login" ? "Log in" : "Create account"}</h2>
              </div>
              <div className="auth-mode-switch" role="tablist" aria-label="Authentication mode">
                <button
                  aria-selected={mode === "login"}
                  className={`auth-mode-button ${mode === "login" ? "is-active" : ""}`}
                  onClick={() => switchMode("login")}
                  role="tab"
                  type="button"
                >
                  Log in
                </button>
                <button
                  aria-selected={mode === "register"}
                  className={`auth-mode-button ${mode === "register" ? "is-active" : ""}`}
                  onClick={() => switchMode("register")}
                  role="tab"
                  type="button"
                >
                  Register
                </button>
              </div>
            </div>

            <p className="landing-auth-copy">
              {mode === "login"
                ? "Pick up the timeline where you left it."
                : "Start with one booking. The timeline fills in as you add the rest."}
            </p>

            {googleSignInConfigured ? (
              <div className="landing-social" aria-busy={googleSubmitting}>
                <GoogleSignInButton
                  onCredential={(credential) => void handleGoogleCredential(credential)}
                  onError={setError}
                  text={mode === "login" ? "signin_with" : "signup_with"}
                />
                <p className="landing-social-divider"><span>or</span></p>
              </div>
            ) : null}

            {mode === "login" ? (
              <form className="auth-form" onSubmit={handleLogin}>
                <Field label="Username or email">
                  <TextInput value={loginValue} onChange={(event) => setLoginValue(event.target.value)} />
                </Field>
                <Field label="Password">
                  <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
                </Field>
                <p className="landing-auth-aside">
                  <Link href="/auth/forgot-password">Forgot your password?</Link>
                </p>
                {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
                {error ? <FormMessage>{error}</FormMessage> : null}
                <div className="landing-auth-actions">
                  {verificationLogin ? (
                    <button className="landing-button landing-button-quiet" onClick={() => void handleResend()} type="button">
                      Send verification email again
                    </button>
                  ) : null}
                  <button className="landing-button landing-button-primary" disabled={loginSubmitting} type="submit">
                    {loginSubmitting ? "Logging in..." : "Log in"}
                  </button>
                </div>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleRegister}>
                <Field label="Username">
                  <TextInput
                    value={registerForm.username}
                    onChange={(event) =>
                      setRegisterForm((current) => ({ ...current, username: event.target.value }))
                    }
                  />
                </Field>
                <Field label="Email">
                  <TextInput
                    type="email"
                    value={registerForm.email}
                    onChange={(event) =>
                      setRegisterForm((current) => ({ ...current, email: event.target.value }))
                    }
                  />
                </Field>
                <Field label="Password">
                  <TextInput
                    type="password"
                    value={registerForm.password}
                    onChange={(event) =>
                      setRegisterForm((current) => ({ ...current, password: event.target.value }))
                    }
                  />
                </Field>
                {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
                {error ? <FormMessage>{error}</FormMessage> : null}
                {/* A tick, recorded against the version of the documents in
                    force at the moment it is made. The button waits for it
                    rather than the sentence claiming agreement on the reader's
                    behalf, which is a claim nothing could back up. */}
                <label className="landing-auth-consent">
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
                <div className="landing-auth-actions">
                  <button
                    className="landing-button landing-button-primary"
                    disabled={registerSubmitting || !acceptTerms}
                    type="submit"
                  >
                    {registerSubmitting ? "Creating account..." : "Create account"}
                  </button>
                </div>
              </form>
            )}

            <p className="landing-auth-footnote">
              {mode === "login" ? (
                <>
                  Need an account?{" "}
                  <Link href="/?mode=register" onClick={() => switchMode("register")}>
                    Create one here
                  </Link>
                  .
                </>
              ) : (
                <>
                  Already registered?{" "}
                  <Link href="/?mode=login" onClick={() => switchMode("login")}>
                    Log in here
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
        </section>
      </div>

      {/* The legal pages have to be reachable without an account, and this is
          the only page someone signed out ever sees. */}
      <footer className="landing-footer">
        <Link href="/privacy">Privacy Policy</Link>
        <Link href="/terms">Terms of Service</Link>
        <a href="mailto:info@kvn.onl">info@kvn.onl</a>
      </footer>
    </main>
  );
}
