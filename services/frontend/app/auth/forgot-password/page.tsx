"use client";

import Link from "next/link";
import { useState } from "react";

import { useAuth } from "../../../components/layout/auth-provider";
import { EntryScreen } from "../../../components/public/entry-screen";
import { Button, Field, FormMessage, FormStack, TextInput } from "../../../components/kit";
import { formatRequestError } from "../../../lib/request-error";

export default function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      setNotice(await requestPasswordReset(email));
    } catch (submitError) {
      setError(formatRequestError(submitError, "Unable to send a reset link right now."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <EntryScreen
      footer={<>Remembered it? <Link href="/login">Back to log in</Link>.</>}
      intro="Enter the address you signed up with and we will send a link to choose a new password."
      title="Reset your password"
    >
      <FormStack onSubmit={handleSubmit}>
        <Field label="Email">
          <TextInput
            autoComplete="email"
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </Field>
        {/* The reply is the same whether or not the address has an account,
            so the form stays rather than claiming the mail was sent. */}
        {notice ? <FormMessage tone="success">{notice}</FormMessage> : null}
        {error ? <FormMessage>{error}</FormMessage> : null}
        <Button disabled={submitting} type="submit" wide>{submitting ? "Sending" : "Send reset link"}</Button>
      </FormStack>
    </EntryScreen>
  );
}
