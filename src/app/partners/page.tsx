import { ShieldCheck, Users, Landmark } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";
import { PublicEnquiryForm } from "@/components/enquiry-form";

export default function PartnersPage() {
  return (
    <MarketingSectionPage
      eyebrow="For Partners, Advisors & Institutions"
      title="Consent-based visibility into real, structured MSME readiness"
      subtitle="Incubators, chartered accountants, business advisors and financial facilitation partners collaborate inside tenant workspaces under explicit role controls."
    >
      <div className="grid gap-5 md:grid-cols-3">
        {[
          { icon: ShieldCheck, title: "Scoped Partner Role", body: "Partners receive read-only, consent-based workspace invitations with strict enterprise access controls — zero data leakage." },
          { icon: Landmark, title: "Structured Readiness", body: "Review funding checklists, cash-flow ledgers and private documents shared via short-lived signed links." },
          { icon: Users, title: "Multi-Workspace Switching", body: "Belong to multiple entrepreneur workspaces and switch cleanly from the sidebar." },
        ].map((p) => {
          const Icon = p.icon;
          return (
            <div key={p.title} className="card p-6">
              <Icon className="size-6 text-teal" />
              <h2 className="mt-3 font-display text-lg font-semibold">{p.title}</h2>
              <p className="mt-2 text-sm text-muted">{p.body}</p>
            </div>
          );
        })}
      </div>
      <div className="card mx-auto mt-10 max-w-2xl p-6">
        <h3 className="font-display text-lg font-semibold">Partner with Thryeve OS</h3>
        <div className="mt-4">
          <PublicEnquiryForm defaultAudience="partner" />
        </div>
      </div>
    </MarketingSectionPage>
  );
}
