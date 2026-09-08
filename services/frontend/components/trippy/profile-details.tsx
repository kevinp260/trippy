"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Field, TextInput } from "../forms/field-controls";
import { AuthGuard } from "../layout/auth-guard";
import { useAuth } from "../layout/auth-provider";
import { FormMessage } from "../ui/form-message";
import { DetailSection } from "./detail-components";
import styles from "./styles.module.css";
import { formatRequestError, PageHeading } from "./common";
import { Button, Shell } from "./ui";

/** The name shown across Trippy, and the username signed in with. */
export function ProfileDetails() {
  const { user, updateProfile } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFirstName(user.first_name ?? "");
    setLastName(user.last_name ?? "");
    setUsername(user.username ?? "");
  }, [user]);

  const usernameChanged = Boolean(user) && username.trim() !== user?.username;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await updateProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: username.trim(),
      });
      setSaved(true);
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save your profile."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy="The name shown across Trippy, and the username you sign in with."
          eyebrow="Account"
          title="Personal details"
        />
        <DetailSection eyebrow="Personal details" title="Your details">
          <div className={styles.trippyFormBridge}>
            <form className={styles.profileForm} onSubmit={save}>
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

              {/* Where the address lives, said next to the fields that can be
                  changed rather than in a sidebar away from them. */}
              <p className={styles.mutedCopy}>
                Signed in as <strong>{user?.email || "no address on file"}</strong>
                {user?.email_verified ? ", verified." : ", not yet verified."} Email cannot be changed
                here yet, because a new address has to be verified before it can be used to sign in.
              </p>

              {saved ? <FormMessage tone="success">Profile updated.</FormMessage> : null}
              {error ? <FormMessage>{error}</FormMessage> : null}
              <div className={styles.headingActions}>
                <Button disabled={saving} type="submit">{saving ? "Saving" : "Save changes"}</Button>
              </div>
            </form>
          </div>
        </DetailSection>
      </Shell>
    </AuthGuard>
  );
}
