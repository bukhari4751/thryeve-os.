"use client";

import { useMemo, useState } from "react";
import {
  Award,
  BookmarkCheck,
  BookmarkPlus,
  Building2,
  CheckCircle2,
  ExternalLink,
  Landmark,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  Notice,
  PageHeader,
  Select,
  Stat,
  Tabs,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { scoped, useWorkspace } from "@/components/workspace";
import { WhatsAppChatButton } from "@/components/whatsapp-button";
import { errorMessage, formatMoney } from "@/lib/utils";

type GovtScheme = {
  id: string;
  code: string;
  name: string;
  authority: string;
  level: "central" | "state" | "bank_credit";
  state_scope: string;
  sectors: string[];
  benefit_type: "subsidy" | "loan" | "credit_guarantee" | "grant" | "tax_and_registration";
  subsidy_pct_text: string | null;
  max_loan_inr: number | string | null;
  max_subsidy_inr: number | string | null;
  interest_benefit: string | null;
  eligibility_summary: string;
  required_documents: string[];
  application_steps: string[];
  official_url: string;
  last_verified_date: string;
};

type SchemeBookmark = {
  id: string;
  scheme_id: string | null;
  scheme_code: string | null;
  scheme_name: string;
  authority: string | null;
  benefit_type: string | null;
  subsidy_summary: string | null;
  max_loan_inr: number | string | null;
  estimated_subsidy_inr: number | string | null;
  eligibility_fit: string | null;
  status: "matched" | "shortlisted" | "preparing_docs" | "applied" | "approved" | "rejected";
  official_url: string | null;
  notes: string | null;
  created_at: string;
};

const BENEFIT_META: Record<string, { label: string; tone: Tone }> = {
  subsidy: { label: "Govt Subsidy", tone: "green" },
  loan: { label: "Govt Loan", tone: "blue" },
  credit_guarantee: { label: "Collateral-Free Cover", tone: "teal" },
  grant: { label: "Grant / Seed Fund", tone: "violet" },
  tax_and_registration: { label: "Registration & Tax", tone: "amber" },
};

const STATUS_META: Record<SchemeBookmark["status"], { label: string; tone: Tone }> = {
  matched: { label: "AI Matched", tone: "violet" },
  shortlisted: { label: "Shortlisted", tone: "blue" },
  preparing_docs: { label: "Preparing Docs", tone: "amber" },
  applied: { label: "Applied", tone: "teal" },
  approved: { label: "Approved", tone: "green" },
  rejected: { label: "Rejected", tone: "rose" },
};

export default function GovtSchemesPage() {
  const { supabase, tenant, businessId, business, user, can } = useWorkspace();
  const toast = useToast();

  const [tab, setTab] = useState<"catalog" | "tracker">("catalog");
  const [search, setSearch] = useState("");
  const [benefitFilter, setBenefitFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const [catRes, bmRes] = await Promise.all([
      supabase.from("govt_schemes").select("*").eq("is_active", true).order("level", { ascending: true }).order("name", { ascending: true }),
      scoped(supabase.from("tenant_scheme_bookmarks").select("*"), tenant.id, businessId).order("created_at", { ascending: false }),
    ]);
    return {
      schemes: (must(catRes) ?? []) as GovtScheme[],
      bookmarks: (must(bmRes) ?? []) as SchemeBookmark[],
    };
  }, [tenant.id, businessId]);

  const schemes = useMemo(() => data?.schemes ?? [], [data?.schemes]);
  const bookmarks = useMemo(() => data?.bookmarks ?? [], [data?.bookmarks]);

  const bookmarkedCodes = useMemo(
    () => new Set(bookmarks.map((b) => (b.scheme_code ?? b.scheme_name).toLowerCase())),
    [bookmarks],
  );

  const filteredSchemes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schemes.filter((s) => {
      if (benefitFilter !== "all" && s.benefit_type !== benefitFilter) return false;
      if (levelFilter !== "all" && s.level !== levelFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.code} ${s.authority} ${s.subsidy_pct_text ?? ""} ${s.eligibility_summary} ${s.sectors.join(" ")} ${s.state_scope}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [schemes, search, benefitFilter, levelFilter]);

  async function saveScheme(s: GovtScheme) {
    if (!can.write) return;
    setBusyId(s.id);
    try {
      const { error: err } = await supabase.from("tenant_scheme_bookmarks").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        scheme_id: s.id,
        scheme_code: s.code,
        scheme_name: s.name,
        authority: s.authority,
        benefit_type: s.benefit_type,
        subsidy_summary: s.subsidy_pct_text ?? s.interest_benefit ?? s.eligibility_summary,
        max_loan_inr: s.max_loan_inr != null ? Number(s.max_loan_inr) : null,
        estimated_subsidy_inr: s.max_subsidy_inr != null ? Number(s.max_subsidy_inr) : null,
        eligibility_fit: s.eligibility_summary,
        status: "shortlisted",
        official_url: s.official_url,
        created_by: user.id,
      });
      if (err) throw err;
      toast("success", `Saved "${s.name}" to your workspace scheme tracker.`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function updateBookmarkStatus(id: string, status: SchemeBookmark["status"]) {
    setBusyId(id);
    try {
      const { error: err } = await supabase.from("tenant_scheme_bookmarks").update({ status }).eq("id", id);
      if (err) throw err;
      toast("success", `Scheme status updated to ${STATUS_META[status].label}`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  async function removeBookmark(id: string) {
    setBusyId(id);
    try {
      const { error: err } = await supabase.from("tenant_scheme_bookmarks").delete().eq("id", id);
      if (err) throw err;
      toast("success", "Removed scheme from tracker.");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyId(null);
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;

  const subsidyCount = schemes.filter((s) => s.benefit_type === "subsidy" || s.benefit_type === "grant").length;
  const activeApps = bookmarks.filter((b) => ["preparing_docs", "applied", "approved"].includes(b.status)).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Central & State MSME Benefits · Official Portals"
        title="Government Schemes, Loans & Subsidies"
        description={
          business
            ? `Explore verified Indian MSME subsidies, collateral-free credit guarantees & state schemes for ${business.name}. Every matched or shortlisted scheme is saved directly in your workspace.`
            : "Explore verified Indian Central & State MSME subsidies, loans, grants & registration benefits. Shortlist and track applications end-to-end."
        }
        actions={
          <WhatsAppChatButton
            stage="govt_schemes"
            title={business?.name ?? tenant.name}
            label="Ask Scheme Advisor on WhatsApp"
            message={`Hi Thryeve Team! I need help selecting and applying for the best Government Schemes, Subsidies & MSME Loans for ${business?.name ?? tenant.name} (${business?.category ?? "my business"}, ${business?.city ?? "India"}).`}
            tenantId={tenant.id}
            businessId={businessId}
            userId={user.id}
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Verified Govt Schemes" value={String(schemes.length)} hint="Central & State MSME" icon={<Landmark className="size-4" />} tone="blue" />
        <Stat label="Subsidy & Grant Programs" value={String(subsidyCount)} hint="Up to 35%–80% support" icon={<Award className="size-4" />} tone="green" />
        <Stat label="Saved / AI Matched" value={String(bookmarks.length)} hint="Stored in workspace" icon={<Sparkles className="size-4" />} tone="violet" />
        <Stat label="In Progress / Applied" value={String(activeApps)} hint="Docs & bank filings" icon={<CheckCircle2 className="size-4" />} tone="teal" />
      </div>

      <Notice
        tone="amber"
        title="Non-Government Disclosure · Thryeve Pvt. Ltd. (Official Sources Linked)"
        icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber" />}
      >
        Thryeve OS is operated by <strong>Thryeve Pvt. Ltd.</strong> (a registered private company in India) and is{" "}
        <strong>NOT an official government portal or agency</strong>. Scheme ceilings, subsidies, and guidelines are referenced from publicly available official Government of India and State portals. Tap{" "}
        <strong>Official Portal</strong> on any card to verify terms and apply directly, or use WhatsApp for optional private requirement-review and filing assistance.
      </Notice>

      <Tabs
        value={tab}
        onChange={(v) => setTab(v as "catalog" | "tracker")}
        tabs={[
          { value: "catalog", label: "All Govt Schemes & Subsidies", count: schemes.length },
          { value: "tracker", label: "My Matched & Saved Tracker", count: bookmarks.length },
        ]}
      />

      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : tab === "catalog" ? (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-12">
            <div className="relative md:col-span-6">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search PMEGP, Mudra, Food, Women, J&K, Collateral-free..."
                className="pl-9"
              />
            </div>
            <div className="md:col-span-3">
              <Select value={benefitFilter} onChange={(e) => setBenefitFilter(e.target.value)}>
                <option value="all">All Benefit Types</option>
                <option value="subsidy">Subsidy (15%–80%)</option>
                <option value="loan">Govt-Backed Loan</option>
                <option value="credit_guarantee">Collateral-Free Guarantee</option>
                <option value="grant">Grant / Seed Fund</option>
                <option value="tax_and_registration">Registration & Tax</option>
              </Select>
            </div>
            <div className="md:col-span-3">
              <Select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)}>
                <option value="all">Central + State</option>
                <option value="central">Central Govt (All India)</option>
                <option value="state">State Schemes (e.g. J&amp;K)</option>
              </Select>
            </div>
          </div>

          {filteredSchemes.length === 0 ? (
            <EmptyState
              icon={<Landmark className="size-6" />}
              title="No matching government schemes"
              description="Clear your filters or search by a broader category such as MSME, Food, Women, or Retail."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredSchemes.map((s) => {
                const bm = BENEFIT_META[s.benefit_type] ?? { label: s.benefit_type, tone: "blue" as Tone };
                const alreadySaved = bookmarkedCodes.has(s.code.toLowerCase()) || bookmarkedCodes.has(s.name.toLowerCase());
                return (
                  <Card key={s.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge tone={bm.tone}>{bm.label}</Badge>
                            <Badge tone={s.level === "state" ? "violet" : "neutral"}>
                              {s.level === "state" ? `State (${s.state_scope})` : "Central · All India"}
                            </Badge>
                          </div>
                          <h3 className="font-display text-base font-bold text-fg">{s.name}</h3>
                          <p className="flex items-center gap-1 text-xs text-muted">
                            <Building2 className="size-3.5 shrink-0" /> {s.authority}
                          </p>
                        </div>
                        {s.max_loan_inr != null && (
                          <div className="rounded-xl border border-blue/25 bg-blue/8 px-3 py-1.5 text-right">
                            <p className="text-[10px] font-semibold uppercase text-muted">Max Support</p>
                            <p className="font-display text-sm font-bold text-blue">{formatMoney(Number(s.max_loan_inr), "INR")}</p>
                          </div>
                        )}
                      </div>

                      {s.subsidy_pct_text && (
                        <div className="rounded-xl border border-green/25 bg-green/8 p-3 text-xs font-medium text-fg">
                          <span className="font-bold text-green">Key Benefit / Subsidy: </span>
                          {s.subsidy_pct_text}
                        </div>
                      )}

                      {s.interest_benefit && (
                        <p className="text-xs text-teal">
                          <strong>Interest / Cost Advantage:</strong> {s.interest_benefit}
                        </p>
                      )}

                      <p className="text-xs text-muted leading-relaxed">
                        <strong className="text-fg">Eligibility:</strong> {s.eligibility_summary}
                      </p>

                      {s.required_documents.length > 0 && (
                        <div>
                          <p className="mb-1 text-[11px] font-semibold text-fg">Required Documents</p>
                          <div className="flex flex-wrap gap-1.5">
                            {s.required_documents.map((d, i) => (
                              <Badge key={i} tone="neutral">{d}</Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {s.application_steps.length > 0 && (
                        <div className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
                          <p className="font-semibold text-fg">How to Apply</p>
                          <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted">
                            {s.application_steps.map((st, i) => (
                              <li key={i}>{st}</li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
                      {can.write && (
                        <Button
                          size="sm"
                          variant={alreadySaved ? "secondary" : "primary"}
                          disabled={alreadySaved || busyId === s.id}
                          loading={busyId === s.id}
                          onClick={() => saveScheme(s)}
                          icon={alreadySaved ? <BookmarkCheck className="size-3.5" /> : <BookmarkPlus className="size-3.5" />}
                        >
                          {alreadySaved ? "Saved in Tracker" : "Save & Track"}
                        </Button>
                      )}
                      <a
                        href={s.official_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-blue hover:bg-bg-soft"
                      >
                        Official Portal <ExternalLink className="size-3.5" />
                      </a>
                      <WhatsAppChatButton
                        compact
                        stage="govt_scheme_card"
                        title={s.name}
                        label="WhatsApp Help"
                        message={`Hi Thryeve Team! I want to check eligibility & apply for "${s.name}" (${s.code}) for my business${business?.name ? ` (${business.name})` : ""}. Please guide me on subsidy & documents.`}
                        tenantId={tenant.id}
                        businessId={businessId}
                        userId={user.id}
                      />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {bookmarks.length === 0 ? (
            <EmptyState
              icon={<BookmarkPlus className="size-6" />}
              title="No schemes tracked yet"
              description="Run the 6-Step AI Discovery Wizard (which automatically matches & saves eligible schemes) or bookmark schemes from the catalog tab."
              action={<Button onClick={() => setTab("catalog")}>Browse Govt Schemes</Button>}
            />
          ) : (
            bookmarks.map((b) => {
              const st = STATUS_META[b.status] ?? STATUS_META.matched;
              return (
                <Card key={b.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        {b.scheme_code && <Badge tone="neutral">{b.scheme_code}</Badge>}
                      </div>
                      <h3 className="mt-1 font-display text-base font-bold text-fg">{b.scheme_name}</h3>
                      {b.authority && <p className="text-xs text-muted">{b.authority}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {can.write && (
                        <Select
                          value={b.status}
                          disabled={busyId === b.id}
                          onChange={(e) => updateBookmarkStatus(b.id, e.target.value as SchemeBookmark["status"])}
                          className="w-40 text-xs"
                        >
                          <option value="matched">AI Matched</option>
                          <option value="shortlisted">Shortlisted</option>
                          <option value="preparing_docs">Preparing Docs</option>
                          <option value="applied">Applied</option>
                          <option value="approved">Approved</option>
                          <option value="rejected">Rejected</option>
                        </Select>
                      )}
                      {can.write && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === b.id}
                          onClick={() => removeBookmark(b.id)}
                          icon={<Trash2 className="size-3.5 text-rose" />}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                  {b.subsidy_summary && <p className="text-xs font-medium text-green">{b.subsidy_summary}</p>}
                  {b.eligibility_fit && <p className="text-xs text-muted">{b.eligibility_fit}</p>}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {b.official_url && (
                      <a
                        href={b.official_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-line px-3 py-1.5 text-xs font-semibold text-blue hover:bg-bg-soft"
                      >
                        Official Portal <ExternalLink className="size-3.5" />
                      </a>
                    )}
                    <WhatsAppChatButton
                      compact
                      stage="govt_scheme_tracker"
                      title={b.scheme_name}
                      label="Chat on WhatsApp"
                      message={`Hi Thryeve Team! I am tracking "${b.scheme_name}" (Status: ${st.label}) for ${business?.name ?? tenant.name}. Please help me complete the documents & application.`}
                      tenantId={tenant.id}
                      businessId={businessId}
                      userId={user.id}
                    />
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
