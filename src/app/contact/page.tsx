import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";

export default function ContactPage() {
  return (
    <MarketingSectionPage
      eyebrow="Contact"
      title="Reach the Thryeve OS team"
      subtitle="Have questions about entrepreneur onboarding, business workspaces, or institutional partnerships? Send us a message directly."
      ctaLabel="Open Portal"
      ctaHref="/login"
    >
      <div className="card mx-auto max-w-2xl p-6 sm:p-8">
        <PublicEnquiryForm />
      </div>
    </MarketingSectionPage>
  );
}
