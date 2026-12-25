"use client";

import { AuthGuard } from "../layout/auth-guard";
import { AccountDeletionSection } from "./account-deletion";
import { Narrow } from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

/**
 * Everything that is about the data rather than the settings: taking a copy of
 * it, and ending the account that holds it.
 */
export function ProfileData() {
  return (
    <AuthGuard>
      <Shell>
        <PageHeading copy="Take a copy, or close your account." eyebrow="Account" title="Your data" />
        <Narrow>
          <AccountDeletionSection />
        </Narrow>
      </Shell>
    </AuthGuard>
  );
}
