"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { useAuth } from "../layout/auth-provider";
import { formatRequestError } from "./common";
import { Button, Field, FormMessage, Note, Sheet, TextInput, useToast } from "../kit";

/** The name shown across Trippy, and the username signed in with. */
export function ProfileDetails({ onClose }: { onClose: () => void }) {
  const { user, updateProfile } = useAuth();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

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
    try {
      await updateProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        username: username.trim(),
      });
      toast("Saved");
      onClose();
    } catch (saveError) {
      setError(formatRequestError(saveError, "Unable to save your profile."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet footer={<Button disabled={saving} type="submit" wide>{saving ? "Saving" : "Save changes"}</Button>} locked onClose={onClose} onSubmit={save} title="Your name">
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
      <Note>
        Signed in as <strong>{user?.email || "no address on file"}</strong>
        {user?.email_verified ? ", verified." : ", not yet verified."} Email cannot be changed
        here yet, because a new address has to be verified before it can be used to sign in.
      </Note>

      {error ? <FormMessage>{error}</FormMessage> : null}
    </Sheet>
  );
}
