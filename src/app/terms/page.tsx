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
    subtitle: "Legal conditions governing use of Thryeve OS across Web, Android, and iOS.",
    version: "2.0",
    effective_date: new Date().toISOString().slice(0, 10),
    contact_email: "support@thryeveos.com",
    grievance_officer: "Legal & Compliance Desk, Thryeve OS (India)",
    sections: [
      {
        heading: "1. Planning & Decision-Support",
        body: "Opportunity scores, AI blueprints, government scheme guides, and loan repayment schedules are planning aids. Thryeve OS does not guarantee loan approvals or business profits.",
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
