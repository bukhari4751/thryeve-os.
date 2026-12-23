"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  FileText,
  Landmark,
  Lock,
  LogIn,
  MessageCircle,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Stat,
  Tabs,
  Textarea,
  type Tone,
} from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useAsync } from "@/components/hooks";
import { openWhatsappWithLog, WhatsAppChatButton } from "@/components/whatsapp-button";
import { errorMessage, formatDate, formatMoney } from "@/lib/utils";

export type ServiceCatalogItem = {
  id: string;
  code: string;
  name: string;
  category: "tax_gst" | "identity_kyc" | "company_registration" | "govt_licenses" | "loan_dpr" | "brand_digital";
  short_description: string;
  deliverables: string[];
  required_documents: string[];
  estimated_timeline: string;
  starting_fee_inr: number | string | null;
  fee_note: string | null;
  official_url?: string | null;
  official_portal_name?: string | null;
  badge: string | null;
  is_featured: boolean;
  sort_order: number;
};

export type ServiceRequestRow = {
  id: string;
  service_id: string | null;
  service_code: string | null;
  service_name: string;
  service_category: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string | null;
  business_name: string | null;
  city_state: string | null;
  notes: string | null;
  status: "submitted" | "docs_pending" | "in_progress" | "filed_with_govt" | "completed" | "cancelled";
  quoted_fee_inr: number | string | null;
  admin_notes: string | null;
  created_at: string;
};

const CATEGORY_META: Record<string, { label: string; tone: Tone }> = {
  all: { label: "All Services", tone: "blue" },
  tax_gst: { label: "GST & Income Tax", tone: "green" },
  identity_kyc: { label: "PAN, TAN & DSC", tone: "violet" },
  company_registration: { label: "Company Registration", tone: "blue" },
  govt_licenses: { label: "Govt Licenses & MSME", tone: "teal" },
  loan_dpr: { label: "Bank DPR & Subsidies", tone: "amber" },
};

const STATUS_META: Record<ServiceRequestRow["status"], { label: string; tone: Tone }> = {
  submitted: { label: "Submitted", tone: "blue" },
  docs_pending: { label: "Docs Pending", tone: "amber" },
  in_progress: { label: "In Progress", tone: "violet" },
  filed_with_govt: { label: "Filed with Govt", tone: "teal" },
  completed: { label: "Completed", tone: "green" },
  cancelled: { label: "Cancelled", tone: "rose" },
};

export function ServiceProviderHub({
  mode,
  tenantId = null,
  businessId = null,
  userId = null,
  defaultName = "",
  defaultPhone = "",
  defaultEmail = "",
  defaultBusinessName = "",
  defaultCity = "",
  onNotify,
}: {
  mode: "public" | "workspace";
  tenantId?: string | null;
  businessId?: string | null;
  userId?: string | null;
  defaultName?: string;
  defaultPhone?: string;
  defaultEmail?: string;
  defaultBusinessName?: string;
  defaultCity?: string;
  onNotify?: (kind: "success" | "error", msg: string) => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [tab, setTab] = useState<"catalog" | "requests">("catalog");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");

  const fetchPayload = useCallback(async () => {
    const catPromise = supabase
      .from("services_catalog")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    const reqPromise =
      mode === "workspace" && tenantId
        ? supabase
            .from("service_requests")
            .select("*")
            .eq("tenant_id", tenantId)
            .order("created_at", { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] as ServiceRequestRow[], error: null });

    const [catRes, reqRes] = await Promise.all([catPromise, reqPromise]);
    if (catRes.error) throw catRes.error;
    if (reqRes.error) throw reqRes.error;
    return {
      services: (catRes.data ?? []) as ServiceCatalogItem[],
      requests: (reqRes.data ?? []) as ServiceRequestRow[],
    };
  }, [supabase, mode, tenantId]);

  const { data: loaded, error, loading, reload } = useAsync(fetchPayload, [mode, tenantId, businessId]);
  const services = useMemo(() => loaded?.services ?? [], [loaded?.services]);
  const requests = useMemo(() => loaded?.requests ?? [], [loaded?.requests]);

  // Apply & Login-first modal state
  const [selectedService, setSelectedService] = useState<ServiceCatalogItem | null>(null);
  const [loginPromptService, setLoginPromptService] = useState<ServiceCatalogItem | null>(null);
  const [applicantName, setApplicantName] = useState(defaultName);
  const [applicantPhone, setApplicantPhone] = useState(defaultPhone);
  const [applicantEmail, setApplicantEmail] = useState(defaultEmail);
  const [bizName, setBizName] = useState(defaultBusinessName);
  const [cityState, setCityState] = useState(defaultCity);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const notify = (kind: "success" | "error", msg: string) => {
    if (onNotify) onNotify(kind, msg);
    else setFeedback(msg);
  };

  const loadAll = () => reload(true);

  function openApplyModal(svc: ServiceCatalogItem) {
    if (!userId) {
      setLoginPromptService(svc);
      return;
    }
    setSelectedService(svc);
    if (!applicantName && defaultName) setApplicantName(defaultName);
    if (!applicantPhone && defaultPhone) setApplicantPhone(defaultPhone);
    if (!applicantEmail && defaultEmail) setApplicantEmail(defaultEmail);
    if (!bizName && defaultBusinessName) setBizName(defaultBusinessName);
    if (!cityState && defaultCity) setCityState(defaultCity);
    setNotes("");
    setFeedback(null);
  }

  async function handleSubmitApply(e: FormEvent, launchWhatsApp: boolean) {
    e.preventDefault();
    if (!selectedService) return;
    if (!userId) {
      setSelectedService(null);
      setLoginPromptService(selectedService);
      return;
    }
    if (applicantName.trim().length < 2) {
      notify("error", "Please enter your full name.");
      return;
    }
    if (applicantPhone.trim().length < 6) {
      notify("error", "Please enter your phone / WhatsApp number.");
      return;
    }

    setSubmitting(true);
    try {
      let requestId: string | null = null;
      if (mode === "workspace" && tenantId && userId) {
        const { data, error: insErr } = await supabase
          .from("service_requests")
          .insert({
            tenant_id: tenantId,
            business_id: businessId ?? null,
            user_id: userId,
            service_id: selectedService.id,
            service_code: selectedService.code,
            service_name: selectedService.name,
            service_category: selectedService.category,
            applicant_name: applicantName.trim(),
            applicant_phone: applicantPhone.trim(),
            applicant_email: applicantEmail.trim() || null,
            business_name: bizName.trim() || null,
            city_state: cityState.trim() || null,
            notes: notes.trim() || null,
            contact_channel: launchWhatsApp ? "whatsapp" : "portal",
            source_platform: "web",
            status: "submitted",
            quoted_fee_inr: selectedService.starting_fee_inr != null ? Number(selectedService.starting_fee_inr) : null,
          })
          .select("id")
          .single();
        if (insErr) throw insErr;
        requestId = data?.id ?? null;
      } else {
        const { data, error: rpcErr } = await supabase.rpc("submit_public_service_request", {
          p_service_id: selectedService.id,
          p_service_code: selectedService.code,
          p_service_name: selectedService.name,
          p_service_category: selectedService.category,
          p_applicant_name: applicantName.trim(),
          p_applicant_phone: applicantPhone.trim(),
          p_applicant_email: applicantEmail.trim() || null,
          p_business_name: bizName.trim() || null,
          p_city_state: cityState.trim() || null,
          p_notes: notes.trim() || null,
          p_platform: "web",
        });
        if (rpcErr) throw rpcErr;
        requestId = typeof data === "string" ? data : null;
      }

      const shortRef = requestId ? requestId.slice(0, 8).toUpperCase() : "NEW";
      notify("success", `Application #${shortRef} saved for "${selectedService.name}"!`);

      if (launchWhatsApp) {
        const waMsg = [
          `Hi Thryeve Team! I have applied for *${selectedService.name}* (${selectedService.code}) — Ref #${shortRef}.`,
          `Name: ${applicantName.trim()}`,
          `Phone: ${applicantPhone.trim()}`,
          bizName.trim() ? `Business: ${bizName.trim()}` : null,
          cityState.trim() ? `City/State: ${cityState.trim()}` : null,
          notes.trim() ? `Notes: ${notes.trim()}` : null,
          `Please guide me on submitting documents so we can get it completed.`,
        ]
          .filter(Boolean)
          .join("\n");

        await openWhatsappWithLog({
          stage: "service_provide_apply",
          title: selectedService.name,
          message: waMsg,
          tenantId,
          businessId,
          userId,
        });
      }

      setSelectedService(null);
      await loadAll();
      if (mode === "workspace") setTab("requests");
    } catch (err) {
      notify("error", errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelRequest(id: string) {
    try {
      const { error: err } = await supabase.from("service_requests").update({ status: "cancelled" }).eq("id", id);
      if (err) throw err;
      notify("success", "Service request cancelled.");
      await loadAll();
    } catch (e) {
      notify("error", errorMessage(e));
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (catFilter !== "all" && s.category !== catFilter) return false;
      if (q) {
        const hay = `${s.name} ${s.code} ${s.short_description} ${s.deliverables.join(" ")} ${s.required_documents.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [services, search, catFilter]);

  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Thryeve Service Provide · End-to-End Business Setup & Compliance"
        title="Service Provide — GST, PAN, Company Registration & Govt Filings"
        description="Get every government registration, tax filing, business license, bank-ready DPR, and subsidy application completed end-to-end by our team. Apply in seconds and connect directly on WhatsApp."
        actions={
          <WhatsAppChatButton
            stage="service_provide_header"
            title="Service Provide General Enquiry"
            label="Chat on WhatsApp for Custom Service"
            message={`Hi Thryeve Team! I need help with business registration / GST / PAN / government documents${defaultBusinessName ? ` for ${defaultBusinessName}` : ""}. Please share details.`}
            tenantId={tenantId}
            businessId={businessId}
            userId={userId}
          />
        }
      />

      {feedback && (
        <Notice tone="teal" title="Update">
          {feedback}
        </Notice>
      )}

      <Notice
        tone="amber"
        title="Disclaimer: Thryeve OS (Thryeve Pvt. Ltd.) Does NOT Represent a Government Entity"
        icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber" />}
      >
        Thryeve OS is operated by <strong>Thryeve Pvt. Ltd.</strong>, a registered private company in India, and{" "}
        <strong>does NOT represent a government entity</strong> or any government ministry/department. Tap{" "}
        <strong>Official Website</strong> on any card below to apply directly on the official government portal (or{" "}
        <Link href="/sources" className="font-semibold text-blue underline">view all verified .gov.in source links</Link>), or tap{" "}
        <strong>Apply Now / WhatsApp</strong> for optional assisted filing — our customer support team connects via WhatsApp, collects your requirements and consent-based documents, confirms fees transparently, and files on your behalf.
      </Notice>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Services Provided" value={String(services.length)} hint="GST, PAN, MCA, Licenses" icon={<Briefcase className="size-4" />} tone="blue" />
        <Stat
          label="Company Registrations"
          value={String(services.filter((s) => s.category === "company_registration").length)}
          hint="Pvt Ltd, LLP, OPC, Firm"
          icon={<Building2 className="size-4" />}
          tone="violet"
        />
        <Stat
          label="Govt & Tax Filings"
          value={String(services.filter((s) => s.category === "tax_gst" || s.category === "govt_licenses").length)}
          hint="GST, Udyam, FSSAI, TM"
          icon={<Landmark className="size-4" />}
          tone="green"
        />
        <Stat
          label={mode === "workspace" ? "My Service Orders" : "Direct WhatsApp Desk"}
          value={mode === "workspace" ? String(requests.length) : "Instant"}
          hint={mode === "workspace" ? "Live application tracking" : "Sign in to apply & track"}
          icon={<MessageCircle className="size-4" />}
          tone="teal"
        />
      </div>

      {mode === "workspace" && (
        <Tabs
          value={tab}
          onChange={(v) => setTab(v as "catalog" | "requests")}
          tabs={[
            { value: "catalog", label: "All Services Provided", count: services.length },
            { value: "requests", label: "My Applications & Orders", count: requests.length },
          ]}
        />
      )}

      {loading ? (
        <LoadingBlock rows={4} />
      ) : tab === "catalog" || mode === "public" ? (
        <div className="space-y-4">
          {/* Search + Category Filter Pills */}
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search GST, PAN Card, Pvt Ltd, LLP, Udyam, FSSAI, Shop Act, Trademark, DPR..."
                className="pl-9"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(CATEGORY_META).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCatFilter(key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                    catFilter === key
                      ? "bg-blue text-white shadow-xs"
                      : "border border-line bg-surface text-muted hover:text-fg"
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="size-6" />}
              title="No matching services"
              description="Try another search term or message us directly on WhatsApp for any custom government or compliance requirement."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((s) => {
                const cm = CATEGORY_META[s.category] ?? { label: s.category, tone: "blue" as Tone };
                return (
                  <Card key={s.id} className="flex flex-col justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={cm.tone}>{cm.label}</Badge>
                          {s.badge && <Badge tone="amber">{s.badge}</Badge>}
                        </div>
                        {s.starting_fee_inr != null && (
                          <div className="text-right shrink-0">
                            <p className="text-[10px] font-semibold uppercase text-muted">Starts at</p>
                            <p className="font-display text-sm font-extrabold text-fg">{formatMoney(Number(s.starting_fee_inr), "INR")}</p>
                          </div>
                        )}
                      </div>

                      <div>
                        <h3 className="font-display text-base font-bold text-fg">{s.name}</h3>
                        <p className="mt-1 text-xs leading-relaxed text-muted">{s.short_description}</p>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-medium text-teal">
                        <Clock className="size-3.5 shrink-0" />
                        <span>Timeline: {s.estimated_timeline}</span>
                      </div>

                      {s.deliverables.length > 0 && (
                        <div className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
                          <p className="mb-1.5 font-semibold text-fg">What You Get</p>
                          <ul className="space-y-1">
                            {s.deliverables.map((d, i) => (
                              <li key={i} className="flex items-start gap-1.5 text-muted">
                                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-green" />
                                <span>{d}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {s.required_documents.length > 0 && (
                        <div>
                          <p className="mb-1 text-[11px] font-semibold text-fg">Documents Needed</p>
                          <div className="flex flex-wrap gap-1">
                            {s.required_documents.slice(0, 4).map((d, i) => (
                              <Badge key={i} tone="neutral">{d}</Badge>
                            ))}
                          </div>
                        </div>
                      )}

                      {s.fee_note && <p className="text-[11px] italic text-muted">{s.fee_note}</p>}
                    </div>

                    <div className="space-y-2 border-t border-line pt-3">
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          size="sm"
                          className="w-full"
                          onClick={() => openApplyModal(s)}
                          icon={<BadgeCheck className="size-3.5" />}
                        >
                          Apply Now
                        </Button>
                        <button
                          type="button"
                          onClick={() => openApplyModal(s)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1ebe5d]"
                        >
                          <MessageCircle className="size-3.5 shrink-0" /> WhatsApp
                        </button>
                      </div>
                      {s.official_url && (
                        <a
                          href={s.official_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-bg-soft px-3 py-1.5 text-xs font-semibold text-fg transition hover:border-blue hover:text-blue"
                        >
                          <ExternalLink className="size-3.5 shrink-0" />
                          <span className="truncate">Official Website{s.official_portal_name ? ` · ${s.official_portal_name}` : ""}</span>
                        </a>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-6" />}
              title="No service applications yet"
              description="Choose any service (GST, PAN, Company Registration, Udyam, FSSAI, Trademark, DPR) and tap Apply Now to submit and chat on WhatsApp."
              action={<Button onClick={() => setTab("catalog")}>Browse Services</Button>}
            />
          ) : (
            requests.map((r) => {
              const st = STATUS_META[r.status] ?? STATUS_META.submitted;
              return (
                <Card key={r.id} className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={st.tone}>{st.label}</Badge>
                        <Badge tone="neutral">Ref #{r.id.slice(0, 8).toUpperCase()}</Badge>
                        {r.quoted_fee_inr != null && (
                          <Badge tone="blue">{formatMoney(Number(r.quoted_fee_inr), "INR")}</Badge>
                        )}
                      </div>
                      <h3 className="mt-1 font-display text-base font-bold text-fg">{r.service_name}</h3>
                      <p className="text-xs text-muted">
                        Applicant: {r.applicant_name} ({r.applicant_phone})
                        {r.business_name ? ` · ${r.business_name}` : ""}
                        {r.city_state ? ` · ${r.city_state}` : ""} · Applied {formatDate(r.created_at)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <WhatsAppChatButton
                        compact
                        stage="service_order_followup"
                        title={r.service_name}
                        label="WhatsApp Follow-Up"
                        message={`Hi Thryeve Team! Following up on my Service Request #${r.id.slice(0, 8).toUpperCase()} for *${r.service_name}* (Status: ${st.label}). Name: ${r.applicant_name}, Phone: ${r.applicant_phone}.`}
                        tenantId={tenantId}
                        businessId={businessId}
                        userId={userId}
                      />
                      {r.status === "submitted" && (
                        <Button size="sm" variant="ghost" onClick={() => cancelRequest(r.id)} icon={<Trash2 className="size-3.5 text-rose" />}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </div>
                  {r.notes && <p className="text-xs text-muted"><strong className="text-fg">Your notes:</strong> {r.notes}</p>}
                  {r.admin_notes && (
                    <Notice tone="blue" title="Team Update" icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-blue" />}>
                      {r.admin_notes}
                    </Notice>
                  )}
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Login Required Modal (Shown first when guest clicks Apply) */}
      <Modal
        open={Boolean(loginPromptService)}
        onClose={() => setLoginPromptService(null)}
        title="Sign In Required to Apply"
      >
        {loginPromptService && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-blue/20 bg-blue/8 p-3.5 text-xs">
              <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue text-white">
                <Lock className="size-4" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-fg">{loginPromptService.name}</p>
                <p className="mt-1 leading-relaxed text-muted">
                  Please sign in or create your free Thryeve OS account first to apply for this service, share documents securely, and track your filing status live.
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <Link
                href="/login?next=/app/services"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
              >
                <LogIn className="size-4" />
                Sign In to Apply
              </Link>
              <Link
                href="/signup?next=/app/services"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-bold text-fg transition hover:bg-bg-soft"
              >
                <UserPlus className="size-4" />
                Create Free Account
              </Link>
            </div>
            {loginPromptService.official_url && (
              <div className="border-t border-line pt-3 text-center">
                <p className="mb-2 text-[11px] text-muted">
                  Want to apply directly yourself without assisted support from Thryeve Pvt. Ltd.?
                </p>
                <a
                  href={loginPromptService.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-bg-soft px-3.5 py-2 text-xs font-semibold text-blue transition hover:border-blue"
                >
                  <ExternalLink className="size-3.5" />
                  Visit {loginPromptService.official_portal_name || "Official Government Website"}
                </a>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Apply & WhatsApp Modal (Authenticated Users Only) */}
      <Modal
        open={Boolean(selectedService)}
        onClose={() => !submitting && setSelectedService(null)}
        title={selectedService ? `Apply for ${selectedService.name}` : "Apply for Service"}
      >
        {selectedService && (
          <form onSubmit={(e) => handleSubmitApply(e, true)} className="space-y-4">
            <div className="rounded-xl border border-green/25 bg-green/8 p-3 text-xs">
              <p className="font-bold text-green flex items-center gap-1.5">
                <Sparkles className="size-3.5" /> Assisted Private Filing by Thryeve Pvt. Ltd. + WhatsApp Support
              </p>
              <p className="mt-1 leading-relaxed text-muted">
                Thryeve Pvt. Ltd. is a registered private company (not a government body). Submit your request to receive a reference ID, and our WhatsApp customer support team will connect with you, understand your requirements &amp; required documents, confirm fees upfront, and file on your behalf.
              </p>
              {selectedService.official_url && (
                <a
                  href={selectedService.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-semibold text-blue underline"
                >
                  <ExternalLink className="size-3" /> Or apply directly on {selectedService.official_portal_name || "Official Portal"}
                </a>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Your Full Name *">
                <Input value={applicantName} onChange={(e) => setApplicantName(e.target.value)} placeholder="e.g. Imran Malik" required />
              </Field>
              <Field label="WhatsApp / Mobile Number *">
                <Input value={applicantPhone} onChange={(e) => setApplicantPhone(e.target.value)} placeholder="e.g. +91 98765 43210" required />
              </Field>
              <Field label="Business / Proposed Name">
                <Input value={bizName} onChange={(e) => setBizName(e.target.value)} placeholder="e.g. Kashmir Ethnic Boutique" />
              </Field>
              <Field label="City & State">
                <Input value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="e.g. Jammu, J&K" />
              </Field>
            </div>

            <Field label="Email (Optional)">
              <Input type="email" value={applicantEmail} onChange={(e) => setApplicantEmail(e.target.value)} placeholder="you@company.com" />
            </Field>

            <Field label="Additional Requirement / Notes">
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any specific question, urgency, or document status..." />
            </Field>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" disabled={submitting} onClick={(e) => handleSubmitApply(e as unknown as FormEvent, false)}>
                Save Application Only
              </Button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-[#1ebe5d] disabled:opacity-60"
              >
                <MessageCircle className="size-4" />
                {submitting ? "Submitting…" : "Apply & Open WhatsApp Chat"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
