"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { EntryDivider, EntryScreen } from "../public/entry-screen";
import { GoogleSignInButton, googleSignInConfigured } from "./google-sign-in-button";
import { useAuth } from "../layout/auth-provider";
import { ApiError } from "../../lib/api/client";
import { PASSWORD_RULE } from "../../lib/password-rule";
import { formatRequestError } from "../../lib/request-error";
import { Button, CheckField, Field, FormMessage, FormStack, PasswordInput, TextInput } from "../kit";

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
  nextPath = "/today",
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
        setError(formatRequestError(submitError, "Unable to log in."));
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
      if (nextPath !== "/today") params.set("next", nextPath);
      router.replace(`/login?${params.toString()}`);
    } catch (submitError) {
      setError(formatRequestError(submitError, "Unable to create your account."));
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
  const nextQuery = nextPath === "/today" ? "" : `?next=${encodeURIComponent(nextPath)}`;

  return (
    <EntryScreen
      footer={isLogin ? (
        <>Need an account? <Link href={`/register${nextQuery}`}>Create one here</Link>.</>
      ) : (
        <>Already registered? <Link href={`/login${nextQuery}`}>Log in here</Link>.</>
      )}
      intro={isLogin
        ? "Pick up your trips where you left them."
        : "Start with one booking. The plan fills in as you add the rest."}
      title={isLogin ? "Log in" : "Create account"}
      trailing={<Link href={`${isLogin ? "/register" : "/login"}${nextQuery}`}>{isLogin ? "Create account" : "Log in"}</Link>}
    >
      {googleSignInConfigured ? (
        <>
          <GoogleSignInButton next={nextPath} />
          <EntryDivider />
        </>
      ) : null}

      {isLogin ? (
        <FormStack onSubmit={handleLogin}>
          <Field label="Username or email">
            <TextInput
              autoCapitalize="none"
              autoComplete="username"
              onChange={(event) => setLoginValue(event.target.value)}
              required
              value={loginValue}
            />
          </Field>
          <Field label="Password">
            <PasswordInput
              autoComplete="current-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              value={password}
            />
          </Field>
          {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
          {error ? <FormMessage>{error}</FormMessage> : null}
          <Button disabled={submitting} type="submit" wide>{submitting ? "Logging in" : "Log in"}</Button>
          {verificationLogin ? (
            <Button onClick={() => void handleResend()} variant="secondary" wide>Send verification email again</Button>
          ) : null}
          <p><Link href="/auth/forgot-password">Forgot your password?</Link></p>
        </FormStack>
      ) : (
        <FormStack onSubmit={handleRegister}>
          <Field label="Username">
            <TextInput
              autoCapitalize="none"
              autoComplete="username"
              onChange={(event) => setRegisterForm((c) => ({ ...c, username: event.target.value }))}
              required
              value={registerForm.username}
            />
          </Field>
          <Field label="Email">
            <TextInput
              autoComplete="email"
              onChange={(event) => setRegisterForm((c) => ({ ...c, email: event.target.value }))}
              required
              type="email"
              value={registerForm.email}
            />
          </Field>
          <Field helpText={PASSWORD_RULE} label="Password">
            <PasswordInput
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setRegisterForm((c) => ({ ...c, password: event.target.value }))}
              required
              value={registerForm.password}
            />
          </Field>
          {/* A tick, recorded against the version of the documents in force
              at the moment it is made. Without it the browser says at the box
              what is missing, rather than the button being grey for no reason
              anybody can see. */}
          <CheckField
            checked={acceptTerms}
            label={<>I agree to the <Link href="/terms">Terms of Service</Link> and have read the <Link href="/privacy">Privacy Policy</Link>.</>}
            onChange={(event) => setAcceptTerms(event.target.checked)}
            required
          />
          {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
          {error ? <FormMessage>{error}</FormMessage> : null}
          <Button disabled={submitting} type="submit" wide>{submitting ? "Creating account" : "Create account"}</Button>
        </FormStack>
      )}
    </EntryScreen>
  );
}
