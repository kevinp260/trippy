import type { Metadata } from "next";

import { LegalDocumentView } from "../../components/legal/legal-document";
import { loadLegalDocument } from "../../lib/legal";

export const metadata: Metadata = {
  title: "Terms of Service · Trippy",
  description:
    "The terms you agree to when you use Trippy: your account, your content, shared trips, and account deletion.",
};

export default async function TermsPage() {
  const document = await loadLegalDocument("TERMS_OF_SERVICE");
  return (
    <LegalDocumentView current="terms" document={document} other={{ href: "/privacy", label: "Privacy Policy" }} />
  );
}
