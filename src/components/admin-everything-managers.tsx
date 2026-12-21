"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  Award,
  BadgeCheck,
  ExternalLink,
  FileText,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Select,
  Textarea,
  type Tone,
} from "@/components/ui";
import { errorMessage, formatMoney, timeAgo } from "@/lib/utils";
import type { LegalDocumentRecord, LegalSection } from "@/components/legal-page-view";

/* ==================================================================
   1. SERVICE PROVIDE FULL CATALOG CRUD + CUSTOMER SERVICE ORDERS
   ================================================================== */

type ServiceRow = {
  id: string;
  code: string;
  name: string;
  category: string;
  short_description: string;
  deliverables: string[];
  required_documents: string[];
  estimated_timeline: string;
  starting_fee_inr: number | string | null;
  fee_note: string | null;
  official_url?: string | null;
  official_portal_name?: string | null;
  badge: string | null;
  is_active: boolean;
  sort_order: number;
};

type ServiceOrderRow = {
  id: string;
  tenant_name: string | null;
  service_code: string | null;
  service_name: string;
  service_category: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string | null;
  business_name: string | null;
  city_state: string | null;
  notes: string | null;
  source_platform: string;
  status: "submitted" | "docs_pending" | "in_progress" | "filed_with_govt" | "completed" | "cancelled";
  quoted_fee_inr: number | string | null;
  admin_notes: string | null;
  created_at: string;
};

export function AdminServicesManager() {
  const { supabase } = useWorkspace();
  const toast = useToast();
  const [view, setView] = useState<"orders" | "catalog">("orders");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingService, setEditingService] = useState<ServiceRow | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Order inline update state
  const [orderDrafts, setOrderDrafts] = useState<Record<string, { status: string; fee: string; notes: string }>>({});

  // Service form state
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("govt_licenses");
  const [shortDesc, setShortDesc] = useState("");
  const [timeline, setTimeline] = useState("3–5 working days");
  const [fee, setFee] = useState("");
  const [feeNote, setFeeNote] = useState("Govt fees at actuals · Transparent processing");
  const [officialUrl, setOfficialUrl] = useState("");
  const [officialPortalName, setOfficialPortalName] = useState("");
  const [badge, setBadge] = useState("");
  const [delivText, setDelivText] = useState("");
  const [docsText, setDocsText] = useState("");

  const { data, error, loading, reload } = useAsync(async () => {
    const [svcRes, ordRes] = await Promise.all([
      supabase.from("services_catalog").select("*").order("sort_order", { ascending: true }),
      supabase.rpc("admin_list_service_requests", { p_limit: 200 }),
    ]);
    return {
      services: (must(svcRes) ?? []) as ServiceRow[],
      orders: (ordRes.error ? [] : (ordRes.data ?? [])) as ServiceOrderRow[],
    };
  }, []);

  function openServiceModal(svc: ServiceRow | null) {
    setEditingService(svc);
    setCreatingNew(svc === null);
    setCode(svc?.code ?? "");
    setName(svc?.name ?? "");
    setCategory(svc?.category ?? "govt_licenses");
    setShortDesc(svc?.short_description ?? "");
    setTimeline(svc?.estimated_timeline ?? "3–5 working days");
    setFee(svc?.starting_fee_inr != null ? String(svc.starting_fee_inr) : "");
    setFeeNote(svc?.fee_note ?? "Govt fees at actuals · Transparent processing");
    setOfficialUrl(svc?.official_url ?? "https://");
    setOfficialPortalName(svc?.official_portal_name ?? "");
    setBadge(svc?.badge ?? "");
    setDelivText((svc?.deliverables ?? []).join("\n"));
    setDocsText((svc?.required_documents ?? []).join("\n"));
  }

  async function saveServiceForm(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !shortDesc.trim()) {
      toast("error", "Code, name, and description are required.");
      return;
    }
    setBusyId("save-svc");
    try {
      const payload = {
        code: code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
        name: name.trim(),
        category,
        short_description: shortDesc.trim(),
        estimated_timeline: timeline.trim() || "3–5 working days",
        starting_fee_inr: fee.trim() ? Number(fee.trim()) : null,
        fee_note: feeNote.trim() || null,
        official_url: officialUrl.trim() && officialUrl.trim() !== "https://" ? officialUrl.trim() : null,
        official_portal_name: officialPortalName.trim() || null,
        badge: badge.trim() || null,
        deliverables: delivText.split("\n").map((s) => s.trim()).filter(Boolean),
        required_documents: docsText.split("\n").map((s) => s.trim()).filter(Boolean),
      };
      const res = editingService
        ? await supabase.from("services_catalog").update(payload).eq("id", editingService.id)
        : await supabase.from("services_catalog").insert({ ...payload, is_active: true, sort_order: 200 });
      if (res.error) throw res.error;
      toast("success", editingService ? "Service updated live!" : "New service published live!");
      setEditingService(null);
      setCreatingNew(false);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleServiceActive(svc: ServiceRow) {
    setBusyId(svc.id);
    try {
      const { error: err } = await supabase.from("services_catalog").update({ is_active: !svc.is_active }).eq("id", svc.id);
      if (err) throw err;
      toast("success", `${svc.name} ${svc.is_active ? "hidden" : "activated"}`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function deleteService(id: string) {
    setBusyId(id);
    try {
      const { error: err } = await supabase.from("services_catalog").delete().eq("id", id);
      if (err) throw err;
      toast("success", "Service deleted from catalog.");
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function saveOrderUpdate(ord: ServiceOrderRow) {
    const d = orderDrafts[ord.id];
    const nextStatus = (d?.status ?? ord.status) as ServiceOrderRow["status"];
    const nextFee = d?.fee !== undefined ? (d.fee.trim() ? Number(d.fee.trim()) : null) : (ord.quoted_fee_inr != null ? Number(ord.quoted_fee_inr) : null);
    const nextNotes = d?.notes !== undefined ? d.notes : (ord.admin_notes ?? "");
    setBusyId(ord.id);
    try {
      const { error: err } = await supabase.rpc("admin_update_service_request", {
        p_id: ord.id,
        p_status: nextStatus,
        p_quoted_fee: nextFee,
        p_admin_notes: nextNotes,
      });
      if (err) throw err;
      toast("success", `Updated Order #${ord.id.slice(0, 8).toUpperCase()}`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !data) return <LoadingBlock rows={4} />;

  const services = data?.services ?? [];
  const orders = data?.orders ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={view === "orders" ? "primary" : "secondary"} onClick={() => setView("orders")}>
            Customer Orders ({orders.length})
          </Button>
          <Button size="sm" variant={view === "catalog" ? "primary" : "secondary"} onClick={() => setView("catalog")}>
            Manage Services Catalog ({services.length})
          </Button>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => reload()} icon={<RefreshCw className="size-3.5" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => openServiceModal(null)} icon={<Plus className="size-3.5" />}>
            Add Service
          </Button>
        </div>
      </div>

      {view === "orders" ? (
        <Card>
          <CardHeader title="Incoming Service Provide Orders" subtitle="Update status, set quoted fee & client update note, or chat directly on WhatsApp" icon={<BadgeCheck className="size-4" />} />
          {orders.length === 0 ? (
            <EmptyState icon={<BadgeCheck className="size-6" />} title="No customer service orders yet" description="Orders submitted from /services, /app/services, and the mobile app appear here live." />
          ) : (
            <div className="space-y-3">
              {orders.map((o) => {
                const d = orderDrafts[o.id] ?? {
                  status: o.status,
                  fee: o.quoted_fee_inr != null ? String(o.quoted_fee_inr) : "",
                  notes: o.admin_notes ?? "",
                };
                const cleanPhone = o.applicant_phone.replace(/[^\d]/g, "");
                const waHref = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hi ${o.applicant_name}! Update on your Thryeve Service Request #${o.id.slice(0, 8).toUpperCase()} (${o.service_name}): status is now ${d.status.replaceAll("_", " ")}. ${d.notes}`)}`;
                return (
                  <div key={o.id} className="space-y-3 rounded-xl border border-line bg-bg-soft p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tone="blue">#{o.id.slice(0, 8).toUpperCase()}</Badge>
                          <Badge tone="teal">{o.source_platform}</Badge>
                          {o.tenant_name && <Badge tone="violet">{o.tenant_name}</Badge>}
                        </div>
                        <p className="mt-1 font-display text-sm font-bold text-fg">{o.service_name}</p>
                        <p className="text-xs text-muted">
                          <strong>{o.applicant_name}</strong> · {o.applicant_phone}
                          {o.business_name ? ` · ${o.business_name}` : ""}
                          {o.city_state ? ` · ${o.city_state}` : ""} · {timeAgo(o.created_at)}
                        </p>
                        {o.notes && <p className="mt-1 text-xs text-fg/80">Applicant Notes: {o.notes}</p>}
                      </div>
                      {cleanPhone && (
                        <a href={waHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1ebe5d]">
                          <MessageCircle className="size-3.5" /> WhatsApp Client
                        </a>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-12">
                      <div className="sm:col-span-3">
                        <Select
                          value={d.status}
                          onChange={(e) => setOrderDrafts((p) => ({ ...p, [o.id]: { ...d, status: e.target.value } }))}
                          className="text-xs"
                        >
                          <option value="submitted">Submitted</option>
                          <option value="docs_pending">Docs Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="filed_with_govt">Filed with Govt</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </Select>
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          type="number"
                          placeholder="Fee (₹)"
                          value={d.fee}
                          onChange={(e) => setOrderDrafts((p) => ({ ...p, [o.id]: { ...d, fee: e.target.value } }))}
                          className="text-xs"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <Input
                          placeholder="Team status note visible to user..."
                          value={d.notes}
                          onChange={(e) => setOrderDrafts((p) => ({ ...p, [o.id]: { ...d, notes: e.target.value } }))}
                          className="text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Button size="sm" className="w-full" loading={busyId === o.id} onClick={() => saveOrderUpdate(o)} icon={<Save className="size-3.5" />}>
                          Save
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {services.map((s) => (
            <Card key={s.id} className="flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone={s.is_active ? "green" : "rose"}>{s.is_active ? "ACTIVE" : "HIDDEN"}</Badge>
                    <Badge tone="blue">{s.code}</Badge>
                    <Badge tone="neutral">{s.category}</Badge>
                  </div>
                  {s.starting_fee_inr != null && <span className="font-display text-sm font-bold text-fg">{formatMoney(Number(s.starting_fee_inr), "INR")}</span>}
                </div>
                <p className="mt-2 font-display text-sm font-bold text-fg">{s.name}</p>
                <p className="mt-1 text-xs text-muted">{s.short_description}</p>
                {s.official_url && (
                  <a
                    href={s.official_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue hover:underline"
                  >
                    <ExternalLink className="size-3" /> {s.official_portal_name || s.official_url}
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-2 border-t border-line pt-2.5">
                <Button size="sm" variant="secondary" onClick={() => openServiceModal(s)}>Edit</Button>
                <Button size="sm" variant="ghost" loading={busyId === s.id} onClick={() => toggleServiceActive(s)}>
                  {s.is_active ? "Hide" : "Activate"}
                </Button>
                <Button size="sm" variant="ghost" loading={busyId === s.id} onClick={() => deleteService(s.id)} icon={<Trash2 className="size-3.5 text-rose" />}>
                  Delete
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={creatingNew || Boolean(editingService)} onClose={() => { setEditingService(null); setCreatingNew(false); }} title={editingService ? `Edit ${editingService.name}` : "Add New Service to Catalog"}>
        <form onSubmit={saveServiceForm} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Unique Code *"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. ISO_CERT" required /></Field>
            <Field label="Category *">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="tax_gst">GST &amp; Income Tax</option>
                <option value="identity_kyc">PAN, TAN &amp; DSC</option>
                <option value="company_registration">Company Registration</option>
                <option value="govt_licenses">Govt Licenses &amp; MSME</option>
                <option value="loan_dpr">Bank DPR &amp; Subsidies</option>
                <option value="brand_digital">Brand &amp; Digital</option>
              </Select>
            </Field>
          </div>
          <Field label="Service Name *"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. ISO 9001:2015 Certification" required /></Field>
          <Field label="Short Description *"><Textarea rows={2} value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} required /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Starting Fee (₹)"><Input type="number" value={fee} onChange={(e) => setFee(e.target.value)} /></Field>
            <Field label="Timeline"><Input value={timeline} onChange={(e) => setTimeline(e.target.value)} /></Field>
            <Field label="Badge (Optional)"><Input value={badge} onChange={(e) => setBadge(e.target.value)} placeholder="Popular" /></Field>
          </div>
          <Field label="Fee Note"><Input value={feeNote} onChange={(e) => setFeeNote(e.target.value)} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Official Portal URL (Apply Directly)"><Input value={officialUrl} onChange={(e) => setOfficialUrl(e.target.value)} placeholder="https://www.gst.gov.in" /></Field>
            <Field label="Official Portal Name"><Input value={officialPortalName} onChange={(e) => setOfficialPortalName(e.target.value)} placeholder="Official GST Portal (gst.gov.in)" /></Field>
          </div>
          <Field label="Deliverables (one per line)"><Textarea rows={3} value={delivText} onChange={(e) => setDelivText(e.target.value)} /></Field>
          <Field label="Required Documents (one per line)"><Textarea rows={3} value={docsText} onChange={(e) => setDocsText(e.target.value)} /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => { setEditingService(null); setCreatingNew(false); }}>Cancel</Button>
            <Button type="submit" loading={busyId === "save-svc"} icon={<Save className="size-4" />}>Save Service Live</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ==================================================================
   2. GOVERNMENT SCHEMES & SUBSIDIES FULL CRUD MANAGER
   ================================================================== */

type SchemeRow = {
  id: string;
  code: string;
  name: string;
  authority: string;
  level: "central" | "state" | "bank_credit";
  state_scope: string;
  benefit_type: "subsidy" | "loan" | "credit_guarantee" | "grant" | "tax_and_registration";
  subsidy_pct_text: string | null;
  max_loan_inr: number | string | null;
  eligibility_summary: string;
  official_url: string;
  is_active: boolean;
};

export function AdminSchemesManager() {
  const { supabase } = useWorkspace();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<SchemeRow | null>(null);
  const [creating, setCreating] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [authority, setAuthority] = useState("");
  const [level, setLevel] = useState<"central" | "state" | "bank_credit">("central");
  const [stateScope, setStateScope] = useState("ALL");
  const [benefitType, setBenefitType] = useState<SchemeRow["benefit_type"]>("subsidy");
  const [subsidyText, setSubsidyText] = useState("");
  const [maxLoan, setMaxLoan] = useState("");
  const [eligibility, setEligibility] = useState("");
  const [url, setUrl] = useState("https://");

  const { data: schemes, error, loading, reload } = useAsync(async () => {
    const res = await supabase.from("govt_schemes").select("*").order("level", { ascending: true }).order("name", { ascending: true });
    return (must(res) ?? []) as SchemeRow[];
  }, []);

  function openModal(sc: SchemeRow | null) {
    setEditing(sc);
    setCreating(sc === null);
    setCode(sc?.code ?? "");
    setName(sc?.name ?? "");
    setAuthority(sc?.authority ?? "");
    setLevel(sc?.level ?? "central");
    setStateScope(sc?.state_scope ?? "ALL");
    setBenefitType(sc?.benefit_type ?? "subsidy");
    setSubsidyText(sc?.subsidy_pct_text ?? "");
    setMaxLoan(sc?.max_loan_inr != null ? String(sc.max_loan_inr) : "");
    setEligibility(sc?.eligibility_summary ?? "");
    setUrl(sc?.official_url ?? "https://");
  }

  async function saveScheme(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || !name.trim() || !authority.trim() || !eligibility.trim()) {
      toast("error", "Code, name, authority, and eligibility are required.");
      return;
    }
    setBusyId("save-sc");
    try {
      const payload = {
        code: code.trim().toUpperCase().replace(/[^A-Z0-9_]+/g, "_"),
        name: name.trim(),
        authority: authority.trim(),
        level,
        state_scope: stateScope.trim() || "ALL",
        benefit_type: benefitType,
        subsidy_pct_text: subsidyText.trim() || null,
        max_loan_inr: maxLoan.trim() ? Number(maxLoan.trim()) : null,
        eligibility_summary: eligibility.trim(),
        official_url: url.trim(),
      };
      const res = editing
        ? await supabase.from("govt_schemes").update(payload).eq("id", editing.id)
        : await supabase.from("govt_schemes").insert({ ...payload, is_active: true, sectors: ["general"] });
      if (res.error) throw res.error;
      toast("success", editing ? "Government scheme updated live!" : "New government scheme added live!");
      setEditing(null);
      setCreating(false);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function toggleActive(sc: SchemeRow) {
    setBusyId(sc.id);
    try {
      const { error: err } = await supabase.from("govt_schemes").update({ is_active: !sc.is_active }).eq("id", sc.id);
      if (err) throw err;
      toast("success", `${sc.name} ${sc.is_active ? "disabled" : "enabled"}`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !schemes) return <LoadingBlock rows={4} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">All edits sync immediately to Web `/app/schemes`, Mobile App, and the 6-Step AI Discovery matcher.</p>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" onClick={() => reload()} icon={<RefreshCw className="size-3.5" />}>Refresh</Button>
          <Button size="sm" onClick={() => openModal(null)} icon={<Plus className="size-3.5" />}>Add Govt Scheme</Button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {(schemes ?? []).map((sc) => (
          <Card key={sc.id} className="flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={sc.is_active ? "green" : "rose"}>{sc.is_active ? "ACTIVE" : "HIDDEN"}</Badge>
                <Badge tone="blue">{sc.code}</Badge>
                <Badge tone="violet">{sc.level} · {sc.state_scope}</Badge>
              </div>
              <p className="font-display text-sm font-bold text-fg">{sc.name}</p>
              <p className="text-xs text-muted">{sc.authority}</p>
              {sc.subsidy_pct_text && <p className="text-xs font-medium text-green">{sc.subsidy_pct_text}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
              <Button size="sm" variant="secondary" onClick={() => openModal(sc)}>Edit</Button>
              <Button size="sm" variant="ghost" loading={busyId === sc.id} onClick={() => toggleActive(sc)}>
                {sc.is_active ? "Disable" : "Enable"}
              </Button>
              <a href={sc.official_url} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-blue hover:underline">
                Portal <ExternalLink className="size-3" />
              </a>
            </div>
          </Card>
        ))}
      </div>

      <Modal open={creating || Boolean(editing)} onClose={() => { setEditing(null); setCreating(false); }} title={editing ? `Edit ${editing.name}` : "Add Government Scheme"}>
        <form onSubmit={saveScheme} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Scheme Code *"><Input value={code} onChange={(e) => setCode(e.target.value)} required /></Field>
            <Field label="Benefit Type">
              <Select value={benefitType} onChange={(e) => setBenefitType(e.target.value as SchemeRow["benefit_type"])}>
                <option value="subsidy">Subsidy</option>
                <option value="loan">Govt Loan</option>
                <option value="credit_guarantee">Collateral-Free Cover</option>
                <option value="grant">Grant / Seed Fund</option>
                <option value="tax_and_registration">Registration &amp; Tax</option>
              </Select>
            </Field>
          </div>
          <Field label="Scheme Name *"><Input value={name} onChange={(e) => setName(e.target.value)} required /></Field>
          <Field label="Ministry / Authority *"><Input value={authority} onChange={(e) => setAuthority(e.target.value)} required /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Level">
              <Select value={level} onChange={(e) => setLevel(e.target.value as SchemeRow["level"])}>
                <option value="central">Central</option>
                <option value="state">State</option>
                <option value="bank_credit">Bank Credit</option>
              </Select>
            </Field>
            <Field label="State Scope"><Input value={stateScope} onChange={(e) => setStateScope(e.target.value)} placeholder="ALL or IN-JK" /></Field>
            <Field label="Max Loan (₹)"><Input type="number" value={maxLoan} onChange={(e) => setMaxLoan(e.target.value)} /></Field>
          </div>
          <Field label="Subsidy / Benefit Headline"><Textarea rows={2} value={subsidyText} onChange={(e) => setSubsidyText(e.target.value)} /></Field>
          <Field label="Eligibility Summary *"><Textarea rows={2} value={eligibility} onChange={(e) => setEligibility(e.target.value)} required /></Field>
          <Field label="Official Portal URL *"><Input value={url} onChange={(e) => setUrl(e.target.value)} required /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => { setEditing(null); setCreating(false); }}>Cancel</Button>
            <Button type="submit" loading={busyId === "save-sc"} icon={<Award className="size-4" />}>Save Scheme Live</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* ==================================================================
   3. LIVE PRIVACY POLICY, TERMS & CONDITIONS & REFUND POLICY CMS
   ================================================================== */

export function AdminLegalCms() {
  const { supabase, user } = useWorkspace();
  const toast = useToast();
  const [activeSlug, setActiveSlug] = useState<string>("privacy-policy");
  const [saving, setSaving] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, LegalDocumentRecord>>({});

  const { data: docs, error, loading, reload } = useAsync(async () => {
    const res = await supabase.from("legal_documents").select("*").order("slug");
    return (must(res) ?? []) as LegalDocumentRecord[];
  }, []);

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !docs) return <LoadingBlock rows={4} />;

  const docList = docs ?? [];
  const baseDoc = docList.find((d) => d.slug === activeSlug) ?? docList[0];
  if (!baseDoc) return <EmptyState icon={<FileText className="size-6" />} title="No legal documents found" description="Run migration 0009_legal_and_super_admin.sql." />;

  const current = drafts[baseDoc.slug] ?? baseDoc;
  const setCurrent = (next: LegalDocumentRecord) => setDrafts((p) => ({ ...p, [baseDoc.slug]: next }));

  async function publishDoc() {
    setSaving(true);
    try {
      const { error: err } = await supabase
        .from("legal_documents")
        .update({
          title: current.title,
          subtitle: current.subtitle,
          version: current.version,
          effective_date: current.effective_date,
          contact_email: current.contact_email,
          grievance_officer: current.grievance_officer,
          sections: current.sections,
          updated_by: user.id,
        })
        .eq("slug", current.slug);
      if (err) throw err;
      toast("success", `"${current.title}" v${current.version} published live to Web & Mobile App!`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function updateSection(idx: number, patch: Partial<LegalSection>) {
    const nextSections = current.sections.map((s, i) => (i === idx ? { ...s, ...patch } : s));
    setCurrent({ ...current, sections: nextSections });
  }

  function addSection() {
    setCurrent({
      ...current,
      sections: [...current.sections, { heading: `${current.sections.length + 1}. New Clause`, body: "" }],
    });
  }

  function removeSection(idx: number) {
    setCurrent({ ...current, sections: current.sections.filter((_, i) => i !== idx) });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {docList.map((d) => (
            <Button key={d.slug} size="sm" variant={current.slug === d.slug ? "primary" : "secondary"} onClick={() => setActiveSlug(d.slug)}>
              {d.title} (v{d.version})
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/privacy" target="_blank" className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-blue hover:bg-bg-soft">
            View /privacy <ExternalLink className="size-3" />
          </Link>
          <Link href="/terms" target="_blank" className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-blue hover:bg-bg-soft">
            View /terms <ExternalLink className="size-3" />
          </Link>
          <Button size="sm" loading={saving} onClick={publishDoc} icon={<Save className="size-3.5" />}>
            Publish Live (Web + App)
          </Button>
        </div>
      </div>

      <Card className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Document Title"><Input value={current.title} onChange={(e) => setCurrent({ ...current, title: e.target.value })} /></Field>
          <Field label="Version"><Input value={current.version} onChange={(e) => setCurrent({ ...current, version: e.target.value })} /></Field>
          <Field label="Effective Date"><Input type="date" value={current.effective_date} onChange={(e) => setCurrent({ ...current, effective_date: e.target.value })} /></Field>
          <Field label="Official Email"><Input value={current.contact_email} onChange={(e) => setCurrent({ ...current, contact_email: e.target.value })} /></Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Subtitle"><Input value={current.subtitle} onChange={(e) => setCurrent({ ...current, subtitle: e.target.value })} /></Field>
          <Field label="Grievance / Compliance Officer"><Input value={current.grievance_officer} onChange={(e) => setCurrent({ ...current, grievance_officer: e.target.value })} /></Field>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-bold text-fg">Policy Clauses ({current.sections.length})</p>
            <Button size="sm" variant="secondary" onClick={addSection} icon={<Plus className="size-3.5" />}>Add Clause</Button>
          </div>
          {current.sections.map((sec, idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-line bg-bg-soft p-3.5">
              <div className="flex items-center gap-2">
                <Input value={sec.heading} onChange={(e) => updateSection(idx, { heading: e.target.value })} className="font-semibold" />
                <Button size="sm" variant="ghost" onClick={() => removeSection(idx)} icon={<Trash2 className="size-3.5 text-rose" />}>
                  Remove
                </Button>
              </div>
              <Textarea rows={3} value={sec.body} onChange={(e) => updateSection(idx, { body: e.target.value })} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ==================================================================
   4. LIVE WHATSAPP INTERACTIONS & BUSINESSES DIRECTORY
   ================================================================== */

type WaLogRow = {
  id: string;
  tenant_name: string | null;
  user_email: string | null;
  source_platform: string;
  context_stage: string;
  context_title: string | null;
  target_phone: string | null;
  prefilled_message: string;
  created_at: string;
};

export function AdminWhatsappLogs() {
  const { supabase } = useWorkspace();
  const { data: logs, error, loading, reload } = useAsync(async () => {
    const res = await supabase.rpc("admin_list_whatsapp_interactions", { p_limit: 100 });
    return (res.error ? [] : (res.data ?? [])) as WaLogRow[];
  }, []);

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !logs) return <LoadingBlock rows={3} />;

  const list = logs ?? [];
  return (
    <Card>
      <CardHeader
        title={`WhatsApp Chat Interactions Log (${list.length})`}
        subtitle="Every WhatsApp button click across Web, Android, and iOS recorded A-to-Z"
        icon={<MessageCircle className="size-4 text-[#25D366]" />}
        action={<Button size="sm" variant="secondary" onClick={() => reload()} icon={<RefreshCw className="size-3.5" />}>Refresh</Button>}
      />
      {list.length === 0 ? (
        <EmptyState icon={<MessageCircle className="size-6" />} title="No WhatsApp clicks yet" description="When visitors or founders tap any WhatsApp chat button, full context is logged here." />
      ) : (
        <div className="space-y-2.5">
          {list.map((w) => (
            <div key={w.id} className="rounded-xl border border-line bg-bg-soft p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="green">{w.source_platform}</Badge>
                  <Badge tone="blue">{w.context_stage}</Badge>
                  {w.tenant_name && <Badge tone="violet">{w.tenant_name}</Badge>}
                </div>
                <span className="text-muted">{timeAgo(w.created_at)}</span>
              </div>
              <p className="mt-1 font-semibold text-fg">{w.context_title || "WhatsApp Chat"} {w.user_email ? `· ${w.user_email}` : "(Public Visitor)"}</p>
              <p className="mt-0.5 text-muted line-clamp-2">{w.prefilled_message}</p>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export const SERVICE_ORDER_TONE: Record<string, Tone> = {
  submitted: "blue",
  docs_pending: "amber",
  in_progress: "violet",
  filed_with_govt: "teal",
  completed: "green",
  cancelled: "rose",
};
