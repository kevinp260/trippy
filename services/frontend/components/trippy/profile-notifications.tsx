"use client";

import { AuthGuard } from "../layout/auth-guard";
import { NotificationSettingsSection } from "./notification-settings";
import { Narrow } from "../kit";
import { Shell } from "../layout/shell";
import { PageHeading } from "../layout/page-heading";

export function ProfileNotifications() {
  return (
    <AuthGuard>
      <Shell>
        {/* No subtitle. The switch below is labelled "Send reminders" and
            carries the one thing that is not obvious — that turning it off
            keeps the reminders and only stops delivering them. Saying it twice
            taught nobody anything the second time. */}
        <PageHeading eyebrow="Account" title="Reminders" />
        <Narrow>
          <NotificationSettingsSection />
        </Narrow>
      </Shell>
    </AuthGuard>
  );
}
