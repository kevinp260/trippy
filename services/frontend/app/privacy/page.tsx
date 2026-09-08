import type { Metadata } from "next";

import { LegalDocumentView } from "../../components/legal/legal-document";
import { loadLegalDocument } from "../../lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy · Trippy",
  description:
    "What Trippy stores about you, who else receives it, how long it is kept, and how to delete your account.",
};

export default async function PrivacyPage() {
  const document = await loadLegalDocument("PRIVACY_POLICY");
  return (
    <LegalDocumentView current="privacy" document={document} other={{ href: "/terms", label: "Terms of Service" }} />
  );
}
