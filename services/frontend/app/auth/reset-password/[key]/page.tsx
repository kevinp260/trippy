"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";

import { Field, TextInput } from "../../../../components/forms/field-controls";
import { useAuth } from "../../../../components/layout/auth-provider";
import { FormMessage } from "../../../../components/ui/form-message";
import { PublicFooter, PublicHeader, proseLinks } from "../../../../components/public/public-chrome";

export default function ResetPasswordPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = use(params);
  const { confirmPasswordReset } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Checked here as well as on submit so the mismatch is caught before a
    // round trip spends the single-use key.
    if (password !== confirmation) {
      setError("The two passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await confirmPasswordReset({ key, new_password: password });
      router.replace("/?mode=login&reset=success");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Unable to set that password. Request a new link.",
      );
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <PublicHeader />
      <div className="auth-screen-body">
      <section className={`auth-screen-card ${proseLinks}`}>
        <h1>Choose a new password</h1>
        <p>
          Setting a new password signs you out everywhere else.
        </p>

        {error ? <FormMessage>{error}</FormMessage> : null}

        <form className="auth-form" onSubmit={handleSubmit}>
          <Field label="New password">
            <TextInput
              autoComplete="new-password"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </Field>
          <Field label="Confirm new password">
            <TextInput
              autoComplete="new-password"
              onChange={(event) => setConfirmation(event.target.value)}
              required
              type="password"
              value={confirmation}
            />
          </Field>
          <div className="auth-screen-actions">
            <button className="auth-screen-button" disabled={submitting} type="submit">
              {submitting ? "Saving..." : "Save password"}
            </button>
          </div>
        </form>

        <p className="auth-screen-footer">
          Link expired? <Link href="/auth/forgot-password">Request a new one</Link>.
        </p>
      </section>
      </div>
      <PublicFooter />
    </main>
  );
}
