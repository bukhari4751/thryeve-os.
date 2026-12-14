import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";
import { LegalPageView, type LegalDocumentRecord } from "@/components/legal-page-view";

export const dynamic = "force-dynamic";

export default async function PrivacyPage() {
  const supabase = await createClient();
  const [{ data: auth }, { data: doc }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("legal_documents").select("*").eq("slug", "privacy-policy").maybeSingle(),
  ]);

  const fallback: LegalDocumentRecord = {
    slug: "privacy-policy",
    title: "Privacy Policy",
    subtitle: "How Thryeve OS collects, uses, secures, and protects your data across Web, Android, and iOS.",
    version: "2.0",
    effective_date: new Date().toISOString().slice(0, 10),
    contact_email: "support@thryeveos.com",
    grievance_officer: "Privacy & Grievance Officer, Thryeve OS (India)",
    sections: [
      {
        heading: "1. Workspace Privacy & Data Ownership",
        body: "All business records, leads, financial logs, and uploaded files belong strictly to your organization and are protected by encryption and database-level access isolation.",
      },
    ],
  };

  return (
    <PublicShell isSignedIn={Boolean(auth.user)}>
      <LegalPageView doc={(doc as LegalDocumentRecord | null) ?? fallback} />
    </PublicShell>
  );
}
