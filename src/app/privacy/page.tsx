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
    subtitle: "How Thryeve Pvt. Ltd. (operator of Thryeve OS) collects, uses, secures, and protects your data across Web, Android, and iOS.",
    version: "3.0",
    effective_date: new Date().toISOString().slice(0, 10),
    contact_email: "thryeve@gmail.com",
    grievance_officer: "Privacy & Grievance Officer, Thryeve Pvt. Ltd. (India)",
    sections: [
      {
        heading: "1. Independent Private Company & Non-Government Disclaimer",
        body: "Thryeve OS is owned and operated by Thryeve Pvt. Ltd., a privately registered company in India. It is NOT an official government app or website and is not affiliated with any government ministry or agency. Every service and scheme card provides direct official government portal links, as well as optional private assisted filing where our WhatsApp support team collects your requirements and documents with your consent before applying on your behalf.",
      },
      {
        heading: "2. Workspace Privacy & Data Ownership",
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
