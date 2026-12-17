import { createClient } from "@/lib/supabase/server";
import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";
import { ContactChannels } from "@/components/contact-channels";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("homepage_settings")
    .select("whatsapp_number,whatsapp_label,whatsapp_default_message,whatsapp_enabled,support_email")
    .eq("id", "default")
    .maybeSingle();

  return (
    <MarketingSectionPage
      eyebrow="Contact & Support"
      title="Reach the Thryeve OS team"
      subtitle="Have questions about entrepreneur onboarding, business registrations, government schemes, or account support? Call, WhatsApp, email, or send us a message directly."
      ctaLabel="Open Portal"
      ctaHref="/login"
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <ContactChannels
          initial={
            data
              ? {
                  whatsapp_number: data.whatsapp_number ?? undefined,
                  whatsapp_label: data.whatsapp_label ?? undefined,
                  whatsapp_default_message: data.whatsapp_default_message ?? undefined,
                  whatsapp_enabled: data.whatsapp_enabled ?? undefined,
                  support_email: data.support_email ?? undefined,
                }
              : undefined
          }
        />

        <div className="card p-6 sm:p-8">
          <PublicEnquiryForm />
        </div>
      </div>
    </MarketingSectionPage>
  );
}
