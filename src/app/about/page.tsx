import { MarketingSectionPage } from "@/components/marketing-page";

export default function AboutPage() {
  return (
    <MarketingSectionPage
      eyebrow="About Thryeve OS"
      title="Built to replace guesswork with verifiable business execution"
      subtitle="Most first-time ventures fail not because founders lack effort, but because capital gets locked in before demand, pricing, cash flow and delivery workflows are proven."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <div className="card p-6">
          <h2 className="font-display text-xl font-semibold">Our Product Philosophy</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Thryeve OS unites discovery, validation experiments, funding readiness, launch management, lead intelligence,
            content governance and loan repayment into a single modular platform. Every number has a clear source,
            every metric states its denominator, and sensitive decisions stay under human approval.
          </p>
        </div>
        <div className="card p-6">
          <h2 className="font-display text-xl font-semibold">Security &amp; Multi-Tenancy First</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted">
            Built with enterprise-grade privacy, granular role-based access control, encrypted private document
            storage and append-only audit trails so entrepreneurs, internal executives and invited advisors collaborate safely.
          </p>
        </div>
      </div>
    </MarketingSectionPage>
  );
}
