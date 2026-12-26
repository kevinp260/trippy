"use client";

import { useState } from "react";
import type { FormEvent } from "react";

import { currentEndpoint } from "../../lib/push";
import { PASSWORD_RULE } from "../../lib/password-rule";
import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "./common";
import { Button, CheckField, Field, FormMessage, PasswordInput, Sheet, useToast } from "../kit";

export function ProfilePassword({ onClose }: { onClose: () => void }) {
  const { changePassword } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [signOutEverywhere, setSignOutEverywhere] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        sign_out_everywhere: signOutEverywhere,
        // So this browser keeps its reminders while the others lose theirs.
        keep_device: signOutEverywhere ? await currentEndpoint().catch(() => null) : null,
      });
      toast(signOutEverywhere ? "Password changed. Your other devices are signed out" : "Password changed. Your other devices stay signed in");
      onClose();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to change your password."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet footer={<Button disabled={saving || !currentPassword || !newPassword} type="submit" wide>{saving ? "Changing" : "Change password"}</Button>} locked onClose={onClose} onSubmit={save} title="Password">
      <Field label="Current password">
        <PasswordInput
          autoComplete="current-password"
          onChange={(event) => setCurrentPassword(event.target.value)}
          value={currentPassword}
        />
      </Field>
      <Field helpText={PASSWORD_RULE} label="New password">
        <PasswordInput
          autoComplete="new-password"
          onChange={(event) => setNewPassword(event.target.value)}
          value={newPassword}
        />
      </Field>
      <CheckField
        checked={signOutEverywhere}
        helpText="They will need the new password, and stop receiving reminders until they are turned on there again. This device stays signed in."
        label="Sign out of all other devices"
        onChange={(event) => setSignOutEverywhere(event.target.checked)}
      />
      {error ? <FormMessage>{error}</FormMessage> : null}
    </Sheet>
  );
}
