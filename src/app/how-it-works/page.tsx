import { Compass, FlaskConical, Landmark, Megaphone, PiggyBank, Rocket, Target, TrendingUp } from "lucide-react";
import { MarketingSectionPage } from "@/components/marketing-page";

const STEPS = [
  { icon: Compass, step: "Stage 1", title: "Discover & Plan", body: "Complete your entrepreneur profile (skills, investment range, risk tolerance, location), record local market and competitor observations, score ideas with transparent weights and compare shortlisted opportunities." },
  { icon: FlaskConical, step: "Stage 2", title: "Validate Your Idea", body: "Publish a real test landing page with UTM links, track unique sessions and conversions, collect consented waitlist/enquiry leads, and make a Proceed, Improve or Stop decision backed by sample size thresholds." },
  { icon: Landmark, step: "Stage 3", title: "Get Loan Support", body: "Track MSME readiness checklists, upload KYC, ITR and DPR files into a private signed-URL document vault, and maintain a real cash-flow ledger." },
  { icon: Rocket, step: "Stage 4", title: "Prepare & Launch", body: "Execute a structured 30/60/90-day roadmap covering brand setup, licensing, suppliers, SOPs and go-live tasks with owners and due dates." },
  { icon: Target, step: "Stage 5", title: "Grow with Lead Intelligence", body: "Capture leads from landing pages and manual entry, deduplicate automatically, score with explainable rules, track SLAs and manage the 11-stage Lead-to-Launch client pipeline." },
  { icon: Megaphone, step: "Connected", title: "Governed Content Studio", body: "Draft bilingual English & Hindi content, preview per channel, route through role-gated editorial approval and track confirmed publications." },
  { icon: PiggyBank, step: "Stage 6", title: "Repay Loan Faster", body: "Log active loans and actual EMI or prepayment transactions, simulate monthly extra or lump-sum prepayments with paise-level accuracy, and protect working capital." },
  { icon: TrendingUp, step: "Stage 7", title: "Scale & Beyond", body: "Run multiple businesses and teams with enterprise-grade privacy, role-based access control and full audit trails." },
];

export default function HowItWorksPage() {
  return (
    <MarketingSectionPage
      eyebrow="How It Works"
      title="An evidence-first operating system from idea to scale"
      subtitle="Every stage connects to your unified cloud workspace so nothing gets lost between validation, funding, launch and growth."
    >
      <div className="grid gap-5 md:grid-cols-2">
        {STEPS.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="card p-6">
              <div className="flex items-center justify-between">
                <div className="grid size-10 place-items-center rounded-xl bg-violet/15 text-violet">
                  <Icon className="size-5" />
                </div>
                <span className="text-xs font-semibold uppercase tracking-wider text-teal">{s.step}</span>
              </div>
              <h2 className="mt-4 font-display text-lg font-semibold">{s.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{s.body}</p>
            </div>
          );
        })}
      </div>
    </MarketingSectionPage>
  );
}
