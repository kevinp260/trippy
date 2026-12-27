"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";

import { useAuth } from "../../../../components/layout/auth-provider";
import { EntryScreen } from "../../../../components/public/entry-screen";
import { Button, Field, FormMessage, FormStack, PasswordInput } from "../../../../components/kit";
import { PASSWORD_RULE } from "../../../../lib/password-rule";
import { formatRequestError } from "../../../../lib/request-error";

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
      router.replace("/login?reset=success");
    } catch (submitError) {
      setError(formatRequestError(submitError, "Unable to set that password. Request a new link."));
      setSubmitting(false);
    }
  }

  return (
    <EntryScreen
      footer={<>Link expired? <Link href="/auth/forgot-password">Request a new one</Link>.</>}
      intro="Setting a new password signs you out everywhere else."
      title="Choose a new password"
    >
      <FormStack onSubmit={handleSubmit}>
        <Field helpText={PASSWORD_RULE} label="New password">
          <PasswordInput
            autoComplete="new-password"
            onChange={(event) => setPassword(event.target.value)}
            required
            value={password}
          />
        </Field>
        <Field label="Confirm new password">
          <PasswordInput
            autoComplete="new-password"
            onChange={(event) => setConfirmation(event.target.value)}
            required
            value={confirmation}
          />
        </Field>
        {error ? <FormMessage>{error}</FormMessage> : null}
        <Button disabled={submitting} type="submit" wide>{submitting ? "Saving" : "Save password"}</Button>
      </FormStack>
    </EntryScreen>
  );
}
