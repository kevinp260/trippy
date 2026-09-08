"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { DetailSection } from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading } from "./common";
import { Button, Shell } from "./ui";

export function ProfilePassword() {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      setSaved(true);
      setCurrentPassword("");
      setNewPassword("");
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to change your password."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy="Changing your password signs out every other device."
          eyebrow="Account"
          title="Password"
        />
        <DetailSection eyebrow="Security" title="Change password">
          <div className={styles.trippyFormBridge}>
            <form className={styles.profileForm} onSubmit={save}>
              <Field label="Current password">
                <TextInput
                  autoComplete="current-password"
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  type="password"
                  value={currentPassword}
                />
              </Field>
              <Field helpText="At least 8 characters." label="New password">
                <TextInput
                  autoComplete="new-password"
                  onChange={(event) => setNewPassword(event.target.value)}
                  type="password"
                  value={newPassword}
                />
              </Field>
              {saved ? (
                <FormMessage tone="success">
                  Password changed. Any other devices signed in to this account have been signed out.
                </FormMessage>
              ) : null}
              {error ? <FormMessage>{error}</FormMessage> : null}
              <div className={styles.headingActions}>
                <Button disabled={saving || !currentPassword || !newPassword} type="submit">
                  {saving ? "Changing" : "Change password"}
                </Button>
              </div>
            </form>
          </div>
        </DetailSection>
      </Shell>
    </AuthGuard>
  );
}
