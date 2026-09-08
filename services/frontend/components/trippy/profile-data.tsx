"use client";

import { AuthGuard } from "../layout/auth-guard";
import { AccountDeletionSection } from "./account-deletion";
import { PageHeading } from "./common";
import { Shell } from "./ui";

/**
 * Everything that is about the data rather than the settings: taking a copy of
 * it, and ending the account that holds it.
 */
export function ProfileData() {
  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy="Take a copy of everything you have stored, or close the account."
          eyebrow="Account"
          title="Your data"
        />
        <AccountDeletionSection />
      </Shell>
    </AuthGuard>
  );
}
