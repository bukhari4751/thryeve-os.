import { MarketingSectionPage } from "@/components/marketing-page";

const FAQS = [
  {
    q: "Does Thryeve OS use dummy or fabricated market data?",
    a: "No. Every dashboard metric, experiment conversion rate, lead score, cash-flow entry and loan schedule is computed strictly from real records stored in your workspace's PostgreSQL database.",
  },
  {
    q: "Does Thryeve OS guarantee loan approval or business profit?",
    a: "No. Financial projections, opportunity scores and loan prepayment simulations are planning tools based on the assumptions and real transactions you enter. They are not regulated financial advice or lender commitments.",
  },
  {
    q: "How is my organization's data isolated?",
    a: "Every business workspace is strictly isolated with enterprise-grade access control, and uploaded files reside in a private encrypted vault accessed exclusively through short-lived secure links.",
  },
  {
    q: "Can my team collaborate with different permissions?",
    a: "Yes. Workspace owners and admins can generate single-use expiring invite links with specific roles such as Business Owner, Finance Manager, Marketing Manager, Content Creator, Operations, Viewer or Partner.",
  },
  {
    q: "Are Hindi and Indian Rupee formatting supported?",
    a: "Yes. You can switch workspace navigation between English and हिन्दी, create content drafts in Hindi, and format monetary figures using Indian numbering and ₹ (INR) or other ISO currency codes.",
  },
];

export default function FaqPage() {
  return (
    <MarketingSectionPage
      eyebrow="FAQ"
      title="Frequently Asked Questions"
      subtitle="Clear answers about real data integrity, security, roles and compliance."
    >
      <div className="mx-auto max-w-3xl space-y-4">
        {FAQS.map((f) => (
          <div key={f.q} className="card p-5">
            <h2 className="font-display text-base font-semibold">{f.q}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">{f.a}</p>
          </div>
        ))}
      </div>
    </MarketingSectionPage>
  );
}
