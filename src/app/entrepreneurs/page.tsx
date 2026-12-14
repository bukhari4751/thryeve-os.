import { CheckCircle2 } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";

const BENEFITS = [
  "Capture your actual budget, skills, timeline and supplier links to evaluate business opportunities realistically.",
  "Run live validation landing pages at /e/{slug} and collect consented leads before investing in inventory or rent.",
  "Organize private KYC, Udyam, GST and DPR documents using time-limited signed URLs.",
  "Track 30/60/90-day launch milestones and overdue actions in one workspace.",
  "Simulate loan prepayment scenarios while respecting a user-defined working-capital safety reserve.",
];

export default function EntrepreneursPage() {
  return (
    <MarketingSectionPage
      eyebrow="For Entrepreneurs & MSMEs"
      title="Validate demand before committing capital"
      subtitle="Whether you are starting your first venture or expanding an established MSME, Thryeve OS replaces guesswork with structured evidence."
    >
      <div className="grid gap-8 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-6">
          <h2 className="font-display text-2xl font-bold">What you get inside your workspace</h2>
          <ul className="space-y-3">
            {BENEFITS.map((b) => (
              <li key={b} className="card flex items-start gap-3 p-4 text-sm text-muted">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-6">
          <div className="card p-6">
            <h3 className="font-display text-lg font-semibold">Request Entrepreneur Onboarding Support</h3>
            <p className="mt-1 text-xs text-muted">Share your business interest and city — our team receives your real enquiry directly.</p>
            <div className="mt-5">
              <PublicEnquiryForm defaultAudience="entrepreneur" />
            </div>
          </div>
        </div>
      </div>
    </MarketingSectionPage>
  );
}
