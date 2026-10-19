"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { currentEndpoint } from "../../lib/push";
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
  const [signOutEverywhere, setSignOutEverywhere] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<null | "kept" | "signed-out">(null);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        sign_out_everywhere: signOutEverywhere,
        // So this browser keeps its reminders while the others lose theirs.
        keep_device: signOutEverywhere ? await currentEndpoint().catch(() => null) : null,
      });
      setSaved(signOutEverywhere ? "signed-out" : "kept");
      setCurrentPassword("");
      setNewPassword("");
      setSignOutEverywhere(false);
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
          copy="Choose whether your other devices stay signed in."
          eyebrow="Account"
          title="Password"
        />
        <div className={styles.accountColumn}>
        <DetailSection>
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
              <label className={styles.checkboxOption}>
                <input
                  checked={signOutEverywhere}
                  onChange={(event) => setSignOutEverywhere(event.target.checked)}
                  type="checkbox"
                />
                <span>
                  Sign out of all other devices
                  <small>
                    They will need the new password, and stop receiving reminders until they are
                    turned on there again. This device stays signed in.
                  </small>
                </span>
              </label>
              {saved === "kept" ? (
                <FormMessage tone="success">
                  Password changed. Your other devices stay signed in.
                </FormMessage>
              ) : null}
              {saved === "signed-out" ? (
                <FormMessage tone="success">
                  Password changed. Your other devices have been signed out.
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
        </div>
      </Shell>
    </AuthGuard>
  );
}
