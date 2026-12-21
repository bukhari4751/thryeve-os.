import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";
import { LegalPageView, type LegalDocumentRecord } from "@/components/legal-page-view";

export const dynamic = "force-dynamic";

export default async function TermsPage() {
  const supabase = await createClient();
  const [{ data: auth }, { data: docs }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from("legal_documents")
      .select("*")
      .in("slug", ["terms-and-conditions", "refund-and-service-policy"]),
  ]);

  const list = (docs ?? []) as LegalDocumentRecord[];
  const terms = list.find((d) => d.slug === "terms-and-conditions") ?? {
    slug: "terms-and-conditions",
    title: "Terms & Conditions",
    subtitle: "Legal terms governing use of Thryeve OS (operated by Thryeve Pvt. Ltd.) across Web, Android, and iOS.",
    version: "3.0",
    effective_date: new Date().toISOString().slice(0, 10),
    contact_email: "thryeve@gmail.com",
    grievance_officer: "Legal & Compliance Desk, Thryeve Pvt. Ltd. (India)",
    sections: [
      {
        heading: "1. Legal Entity & Non-Government Affiliation Disclaimer",
        body: "Thryeve OS is operated by Thryeve Pvt. Ltd., a registered private limited company in India, and is NOT an official government application or agency. Users may apply directly via official government portal links provided on every service/scheme card or request assisted filing via our WhatsApp customer support desk, which gathers requirements and documents with explicit user consent before submitting on their behalf.",
      },
      {
        heading: "2. Planning & Decision-Support",
        body: "Opportunity scores, AI blueprints, government scheme guides, and loan repayment schedules are planning aids. Thryeve Pvt. Ltd. does not guarantee loan approvals or business profits.",
      },
    ],
  };
  const refund = list.find((d) => d.slug === "refund-and-service-policy") ?? null;

  return (
    <PublicShell isSignedIn={Boolean(auth.user)}>
      <LegalPageView doc={terms} secondaryDoc={refund} />
    </PublicShell>
  );
}
