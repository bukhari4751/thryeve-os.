import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";

const TIERS = [
  {
    name: "Founder Core",
    tag: "Early Access",
    summary: "For solo entrepreneurs validating and launching their first business.",
    features: ["1 Tenant Workspace & multiple business profiles", "Discover & Plan + Validation Lab test pages", "Private Document Vault & Funding Checklist", "Loan Repayment & Prepayment Simulator"],
  },
  {
    name: "Growth Team",
    tag: "Contact for plans",
    summary: "For growing MSMEs and delivery teams managing clients and content.",
    features: ["Everything in Founder Core", "Multi-member RBAC & single-use invitations", "Lead Intelligence CRM & Realtime inbox", "11-stage Lead-to-Launch board & Content Studio"],
  },
  {
    name: "Institutional / Partner",
    tag: "Custom",
    summary: "For incubators, advisory practices and multi-business groups.",
    features: ["Multi-tenant workspace switching", "Scoped read-only Partner / Auditor roles", "Admin Audit Logs & dedicated support", "Custom integrations subject to API authorization"],
  },
];

export default function PricingPage() {
  return (
    <MarketingSectionPage
      eyebrow="Pricing"
      title="Transparent plans — billing launches after core validation"
      subtitle="Commercial pricing and payment gateways are currently in early access. Create your workspace today or contact us for team and partner plans."
    >
      <div className="grid gap-6 md:grid-cols-3">
        {TIERS.map((tier) => (
          <div key={tier.name} className="card flex flex-col justify-between p-6">
            <div>
              <span className="inline-block rounded-full border border-violet/30 bg-violet/10 px-2.5 py-0.5 text-[11px] font-medium text-violet">
                {tier.tag}
              </span>
              <h2 className="mt-3 font-display text-xl font-bold">{tier.name}</h2>
              <p className="mt-2 text-sm text-muted">{tier.summary}</p>
              <ul className="mt-5 space-y-2.5">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-muted">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              href={tier.name === "Founder Core" ? "/signup" : "/contact"}
              className="mt-6 block rounded-xl border border-line-strong py-2.5 text-center text-sm font-medium hover:bg-surface-2"
            >
              {tier.name === "Founder Core" ? "Start Free Workspace" : "Talk to Us"}
            </Link>
          </div>
        ))}
      </div>
    </MarketingSectionPage>
  );
}
