"use client";

import { AuthGuard } from "../layout/auth-guard";
import { NotificationSettingsSection } from "./notification-settings";
import { PageHeading } from "./common";
import { Shell } from "./ui";

export function ProfileNotifications() {
  return (
    <AuthGuard>
      <Shell>
        <PageHeading
          copy="Reminders are delivered to the devices you allow here. Turning them off keeps the reminders on your trips — it just stops sending them."
          eyebrow="Account"
          title="Reminders"
        />
        <NotificationSettingsSection />
      </Shell>
    </AuthGuard>
  );
}
