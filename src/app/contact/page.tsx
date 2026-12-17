import { Mail, MessageCircle, Phone } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";

export default function ContactPage() {
  return (
    <MarketingSectionPage
      eyebrow="Contact & Support"
      title="Reach the Thryeve OS team"
      subtitle="Have questions about entrepreneur onboarding, business registrations, government schemes, or account support? Call, WhatsApp, email, or send us a message directly."
      ctaLabel="Open Portal"
      ctaHref="/login"
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href="https://wa.me/919906192798?text=Hi%20Thryeve%20OS%20Team%2C%20I%20need%20help%20with%20my%20business%20workspace."
            target="_blank"
            rel="noopener noreferrer"
            className="card flex items-center gap-3.5 p-4 transition hover:border-teal"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#25D366]/15 text-[#16a34a]">
              <Phone className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Phone &amp; WhatsApp Support</p>
              <p className="font-display text-sm font-bold text-fg">+91 99061 92798</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#16a34a]">
                <MessageCircle className="size-3" /> Tap to chat on WhatsApp
              </p>
            </div>
          </a>

          <a
            href="mailto:thryeve@gmail.com"
            className="card flex items-center gap-3.5 p-4 transition hover:border-blue"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue/12 text-blue">
              <Mail className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Official Support Email</p>
              <p className="truncate font-display text-sm font-bold text-fg">thryeve@gmail.com</p>
              <p className="mt-0.5 text-[11px] font-semibold text-blue">Support, legal &amp; data requests</p>
            </div>
          </a>
        </div>

        <div className="card p-6 sm:p-8">
          <PublicEnquiryForm />
        </div>
      </div>
    </MarketingSectionPage>
  );
}
