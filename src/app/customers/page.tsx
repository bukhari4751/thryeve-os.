import { Briefcase, Megaphone, Target } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";

export default function CustomersPage() {
  return (
    <MarketingSectionPage
      eyebrow="For Existing Businesses & Clients"
      title="Turn enquiries into delivered projects and repeat revenue"
      subtitle="Operating businesses and service clients use Thryeve OS to govern marketing, capture and qualify leads, track delivery milestones and monitor cash flow."
    >
      <div className="grid gap-5 md:grid-cols-3">
        {[
          { icon: Target, title: "Deduplicated Lead Inbox", body: "Capture leads with consent & UTM parameters, score transparently, enforce SLAs and view full activity timelines." },
          { icon: Briefcase, title: "Lead-to-Launch Delivery", body: "Track every project from screening and proposal acceptance through execution, delivery and after-sales check-ins." },
          { icon: Megaphone, title: "Client-Approved Content", body: "Review drafts, preview posts in English or Hindi, and approve before any scheduled or published state is unlocked." },
        ].map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.title} className="card p-6">
              <Icon className="size-6 text-violet" />
              <h2 className="mt-3 font-display text-lg font-semibold">{c.title}</h2>
              <p className="mt-2 text-sm text-muted">{c.body}</p>
            </div>
          );
        })}
      </div>
      <div className="card mx-auto mt-10 max-w-2xl p-6">
        <h3 className="font-display text-lg font-semibold">Speak with our client delivery desk</h3>
        <div className="mt-4">
          <PublicEnquiryForm defaultAudience="customer" />
        </div>
      </div>
    </MarketingSectionPage>
  );
}
