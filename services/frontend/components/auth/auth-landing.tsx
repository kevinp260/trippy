"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, MapPinned, Plane, Ticket } from "lucide-react";
import { useEffect, useState } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { ApiError } from "../../lib/api/client";

const HERO_IMAGE_URL =
  "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1400&q=80";

type AuthMode = "login" | "register";

export function AuthLanding({
  initialMode = "login",
  initialNextPath = "/trips",
  initialNotice = null,
}: {
  initialMode?: AuthMode;
  initialNextPath?: string;
  initialNotice?: string | null;
}) {
  const { login, register, ready, isAuthenticated, resendVerificationEmail } = useAuth();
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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const [verificationLogin, setVerificationLogin] = useState<string | null>(null);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [registerSubmitting, setRegisterSubmitting] = useState(false);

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
      const response = await register(registerForm);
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

  async function handleResend() {
    if (!verificationLogin) {
      return;
    }

    setError(null);
    const detail = await resendVerificationEmail(verificationLogin);
    setNotice(detail);
  }

  return (
    <main className="landing-page">
      <div className="landing-frame">
        <section className="landing-story surface-card">
          <div className="landing-copy">
            <span className="eyebrow">Trippy</span>
            <h1>See the whole trip in one calm timeline.</h1>
            <p className="landing-lead">
              Flights, stays, transfers, tickets, maps, and the quiet gaps between them stay readable,
              editable, and close at hand.
            </p>
            <div className="landing-feature-list" aria-label="Key benefits">
              <div className="landing-feature-chip">
                <Plane size={16} strokeWidth={2} />
                <span>Travel legs stay connected</span>
              </div>
              <div className="landing-feature-chip">
                <Ticket size={16} strokeWidth={2} />
                <span>Open tickets and links fast</span>
              </div>
              <div className="landing-feature-chip">
                <Clock3 size={16} strokeWidth={2} />
                <span>Spot tight gaps before they hurt</span>
              </div>
            </div>
          </div>

          <div className="landing-visual">
            <img
              alt="A traveler planning a trip with maps and travel notes."
              className="landing-visual-image"
              decoding="async"
              loading="eager"
              src={HERO_IMAGE_URL}
            />
            <div className="landing-visual-overlay" />
            <div className="landing-visual-card">
              <span className="landing-visual-kicker">What Trippy helps with</span>
              <div className="landing-visual-stop">
                <strong>Paris to Barcelona flight</strong>
                <div className="landing-visual-meta">
                  <span className="landing-visual-chip">Fri, Jul 3, 2026</span>
                  <span className="landing-visual-chip">CDG to BCN</span>
                </div>
              </div>
              <div className="landing-visual-stop">
                <strong>Check in at Nobu Hotel Barcelona</strong>
                <div className="landing-visual-meta">
                  <span className="landing-visual-chip">2-week city stay</span>
                  <span className="landing-visual-chip">Near Barcelona Sants</span>
                </div>
              </div>
              <div className="landing-visual-route">
                <MapPinned size={16} strokeWidth={2} />
                <span>Keep maps, tickets, and timing together</span>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-auth surface-card">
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

          <p className="muted-copy landing-auth-copy">
            {mode === "login"
              ? "Jump back into your trip timeline without hunting for the important details."
              : "Create a lightweight travel workspace that stays useful even before every detail is known."}
          </p>

          {mode === "login" ? (
            <form className="form-card auth-form" onSubmit={handleLogin}>
              <Field label="Username or email">
                <TextInput value={loginValue} onChange={(event) => setLoginValue(event.target.value)} />
              </Field>
              <Field label="Password">
                <TextInput type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </Field>
              {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
              {error ? <FormMessage>{error}</FormMessage> : null}
              <div className="landing-auth-actions">
                {verificationLogin ? (
                  <button className="button button-secondary" onClick={() => void handleResend()} type="button">
                    Send verification email again
                  </button>
                ) : null}
                <button className="button button-primary" disabled={loginSubmitting} type="submit">
                  {loginSubmitting ? "Logging in..." : "Log in"}
                </button>
              </div>
            </form>
          ) : (
            <form className="form-card auth-form" onSubmit={handleRegister}>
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
              <div className="landing-auth-actions">
                <button className="button button-primary" disabled={registerSubmitting} type="submit">
                  {registerSubmitting ? "Creating..." : "Create account"}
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
        </section>
      </div>
    </main>
  );
}
