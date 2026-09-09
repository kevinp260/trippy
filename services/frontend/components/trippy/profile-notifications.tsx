"use client";

import { AuthGuard } from "../layout/auth-guard";
import { DetailSection } from "./detail-components";
import { NotificationSettingsSection } from "./notification-settings";
import styles from "./styles.module.css";
import { PageHeading } from "./common";
import { Shell } from "./ui";

export function ProfileNotifications() {
  return (
    <AuthGuard>
      <Shell>
        {/* No subtitle. The switch below is labelled "Send reminders" and
            carries the one thing that is not obvious — that turning it off
            keeps the reminders and only stops delivering them. Saying it twice
            taught nobody anything the second time. */}
        <PageHeading eyebrow="Account" title="Reminders" />
        <div className={`${styles.accountColumn} ${styles.trippyFormBridge}`}>
          <DetailSection>
            <NotificationSettingsSection />
          </DetailSection>
        </div>
      </Shell>
    </AuthGuard>
  );
}
