"use client";

import { KeyRound, Mail, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { DetailSection, ResourceList, ResourceRow } from "./detail-components";
import { AccountDeletionSection } from "./account-deletion";
import { NotificationSettingsSection } from "./notification-settings";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading } from "./common";
import { Button, Shell } from "./ui";

export function Profile() {
  const { user, updateProfile, changePassword } = useAuth();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [detailsSaving, setDetailsSaving] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsSaved, setDetailsSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.first_name ?? "");
    setLastName(user.last_name ?? "");
    setUsername(user.username ?? "");
  }, [user]);

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDetailsSaving(true);
    setDetailsError(null);
    setDetailsSaved(false);
    try {
      await updateProfile({ first_name: firstName, last_name: lastName, username });
      setDetailsSaved(true);
    } catch (error) {
      setDetailsError(formatRequestError(error, "your profile"));
    } finally {
      setDetailsSaving(false);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordSaving(true);
    setPasswordError(null);
    setPasswordSaved(false);
    try {
      await changePassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordSaved(true);
    } catch (error) {
      setPasswordError(formatRequestError(error, "your password"));
    } finally {
      setPasswordSaving(false);
    }
  }

  const usernameChanged = Boolean(user) && username.trim() !== user?.username;

  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy="Update the name shown across Trippy, the username you sign in with, and your password."
          eyebrow="Account"
          title="Profile"
        />

        <div className={styles.editorWorkspace}>
          <main>
            <DetailSection eyebrow="Personal details" title="Your details">
              <div className={styles.trippyFormBridge}>
                <form className={styles.profileForm} onSubmit={saveDetails}>
                <Field label="First name">
                  <TextInput autoComplete="given-name" onChange={(event) => setFirstName(event.target.value)} value={firstName} />
                </Field>
                <Field label="Last name">
                  <TextInput autoComplete="family-name" onChange={(event) => setLastName(event.target.value)} value={lastName} />
                </Field>
                <Field
                  helpText={usernameChanged ? "You will sign in with the new username from now on." : undefined}
                  label="Username"
                >
                  <TextInput autoComplete="username" onChange={(event) => setUsername(event.target.value)} value={username} />
                </Field>
                {detailsSaved ? <FormMessage tone="success">Profile updated.</FormMessage> : null}
                {detailsError ? <FormMessage>{detailsError}</FormMessage> : null}
                <div className={styles.headingActions}>
                  <Button disabled={detailsSaving} type="submit">
                    {detailsSaving ? "Saving" : "Save changes"}
                  </Button>
                </div>
                </form>
              </div>
            </DetailSection>

            <DetailSection eyebrow="Security" title="Change password">
              <div className={styles.trippyFormBridge}>
                <form className={styles.profileForm} onSubmit={savePassword}>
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
                {passwordSaved ? (
                  <FormMessage tone="success">
                    Password changed. Any other devices signed in to this account have been signed out.
                  </FormMessage>
                ) : null}
                {passwordError ? <FormMessage>{passwordError}</FormMessage> : null}
                <div className={styles.headingActions}>
                  <Button disabled={passwordSaving || !currentPassword || !newPassword} type="submit">
                    {passwordSaving ? "Changing" : "Change password"}
                  </Button>
                </div>
                </form>
              </div>
            </DetailSection>

            <NotificationSettingsSection />

            <AccountDeletionSection />
          </main>

          <aside>
            <DetailSection eyebrow="Account" title="Sign-in details">
              <ResourceList>
                <ResourceRow icon={Mail} meta={user?.email || "Not set"} title="Email" />
                <ResourceRow
                  icon={ShieldCheck}
                  meta={user?.email_verified ? "Verified" : "Not verified"}
                  title="Email status"
                />
                <ResourceRow icon={UserRound} meta={user?.username || "Not set"} title="Signs in as" />
                <ResourceRow icon={KeyRound} meta="Changing it signs out other devices" title="Password" />
              </ResourceList>
              <p className={styles.mutedCopy}>
                Email cannot be changed here yet, because a new address has to be verified before it can be
                used to sign in.
              </p>
              <p className={styles.mutedCopy}>
                <a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms of Service</a> ·{" "}
                <a href="mailto:info@kvn.onl">info@kvn.onl</a>
              </p>
            </DetailSection>
          </aside>
        </div>
      </Shell>
    </AuthGuard>
  );
}
