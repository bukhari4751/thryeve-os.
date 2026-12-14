"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Landmark,
  ListChecks,
  Lock,
  Paperclip,
  Percent,
  PiggyBank,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  EvidenceBadge,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Progress,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { scoped, useWorkspace } from "@/components/workspace";
import { cn, errorMessage, formatDate, formatMoney, formatNumber, pct, toNum } from "@/lib/utils";
import { calcEmi } from "@/lib/finance";

type ChecklistStatus = "pending" | "in_progress" | "ready" | "not_applicable";

type ChecklistRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  item: string;
  category: string;
  status: ChecklistStatus;
  document_id: string | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
};

type VaultDoc = {
  id: string;
  name: string;
  category: string;
  storage_path: string;
  mime_type: string | null;
};

type CashflowRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  entry_date: string;
  kind: "inflow" | "outflow";
  category: string;
  amount: string | number;
  notes: string | null;
  created_at: string;
};

type LoanApplicationStatus =
  | "preparing"
  | "submitted"
  | "under_review"
  | "sanctioned"
  | "disbursed"
  | "rejected";

type LoanApplicationRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  lender_or_scheme: string;
  scheme_type: string;
  requested_amount: string | number;
  interest_rate_est: string | number | null;
  currency: string;
  status: LoanApplicationStatus;
  explicit_confirmed_at: string | null;
  explicit_confirmed_by: string | null;
  submitted_at: string | null;
  source_url: string | null;
  last_verified_date: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type FundingData = {
  checklist: ChecklistRow[];
  documents: VaultDoc[];
  cashflow: CashflowRow[];
  applications: LoanApplicationRow[];
};

const GUARDED_APP_STATUSES: LoanApplicationStatus[] = [
  "submitted",
  "under_review",
  "sanctioned",
  "disbursed",
];

const LOAN_APP_STATUS_META: Record<LoanApplicationStatus, { label: string; tone: Tone }> = {
  preparing: { label: "Preparing", tone: "neutral" },
  submitted: { label: "Submitted", tone: "blue" },
  under_review: { label: "Under Review", tone: "amber" },
  sanctioned: { label: "Sanctioned", tone: "teal" },
  disbursed: { label: "Disbursed", tone: "green" },
  rejected: { label: "Rejected", tone: "rose" },
};

const SCHEME_TYPE_SUGGESTIONS = [
  "MSME Term Loan",
  "Mudra Shishu / Kishore / Tarun",
  "PMEGP Subsidy Loan",
  "CGTMSE Collateral-Free",
  "Stand-Up India",
  "Working Capital / CC / OD",
  "Equipment / Machinery Finance",
  "NBFC Business Loan",
  "State MSME Subsidy Scheme",
];

function safeExternalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

const STATUS_CYCLE: ChecklistStatus[] = ["pending", "in_progress", "ready", "not_applicable"];

const STATUS_META: Record<ChecklistStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "neutral" },
  in_progress: { label: "In Progress", tone: "amber" },
  ready: { label: "Ready", tone: "green" },
  not_applicable: { label: "Not Applicable", tone: "blue" },
};

const CHECKLIST_CATEGORIES = [
  { value: "kyc", label: "KYC" },
  { value: "registration", label: "Registration" },
  { value: "tax", label: "Tax & GST" },
  { value: "financial", label: "Financial" },
  { value: "business_plan", label: "Business Plan" },
  { value: "legal", label: "Legal & Premises" },
  { value: "document", label: "Document" },
];

const STANDARD_MSME_CHECKLIST: { item: string; category: string }[] = [
  { item: "PAN Card", category: "kyc" },
  { item: "Aadhaar / Promoter KYC", category: "kyc" },
  { item: "Udyam MSME Registration", category: "registration" },
  { item: "GST Registration & Returns", category: "tax" },
  { item: "12-Month Bank Statements", category: "financial" },
  { item: "2-Year ITR & Financials", category: "financial" },
  { item: "Detailed Project Report (DPR)", category: "business_plan" },
  { item: "Equipment / Supplier Quotations", category: "financial" },
  { item: "Business Premises Address Proof", category: "legal" },
  { item: "Cash-Flow & Break-Even Projection", category: "financial" },
];

const CASHFLOW_CATEGORY_SUGGESTIONS: Record<"inflow" | "outflow", string[]> = {
  inflow: [
    "Customer Sales",
    "Advance / Booking Receipts",
    "Promoter Equity",
    "Grant / Subsidy",
    "Loan Disbursement",
    "Other Inflow",
  ],
  outflow: [
    "Inventory & Raw Materials",
    "Rent & Utilities",
    "Payroll & Contractors",
    "Marketing & Ads",
    "Loan EMI & Interest",
    "Equipment & Capex",
    "Taxes & Compliance",
    "Logistics & Operations",
  ],
};

function todayInputDate(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return new Intl.DateTimeFormat("en-IN", { month: "short", year: "2-digit" }).format(new Date(y, m - 1, 1));
}

export default function FundingReadinessPage() {
  const { supabase, tenant, user, businessId, business, can } = useWorkspace();
  const toast = useToast();
  const router = useRouter();
  const currency = tenant.default_currency || "INR";
  const [convertingAppId, setConvertingAppId] = useState<string | null>(null);

  const [tab, setTab] = useState<"checklist" | "cashflow" | "applications">("checklist");

  // Checklist states
  const [addItemOpen, setAddItemOpen] = useState(false);
  const [newItemText, setNewItemText] = useState("");
  const [newItemCat, setNewItemCat] = useState("financial");
  const [newItemDue, setNewItemDue] = useState("");
  const [newItemDocId, setNewItemDocId] = useState("");
  const [seedingChecklist, setSeedingChecklist] = useState(false);
  const [busyChecklistId, setBusyChecklistId] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [deleteChecklistTarget, setDeleteChecklistTarget] = useState<ChecklistRow | null>(null);

  // Cash-flow states
  const [addEntryOpen, setAddEntryOpen] = useState(false);
  const [entryDate, setEntryDate] = useState(todayInputDate);
  const [entryKind, setEntryKind] = useState<"inflow" | "outflow">("inflow");
  const [entryCategory, setEntryCategory] = useState("");
  const [entryAmount, setEntryAmount] = useState("");
  const [entryNotes, setEntryNotes] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "inflow" | "outflow">("all");
  const [catFilter, setCatFilter] = useState("all");
  const [cfSearch, setCfSearch] = useState("");
  const [deleteEntryTarget, setDeleteEntryTarget] = useState<CashflowRow | null>(null);

  // Loan applications states
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<LoanApplicationRow | null>(null);
  const [appLender, setAppLender] = useState("");
  const [appSchemeType, setAppSchemeType] = useState("MSME Term Loan");
  const [appRequestedAmount, setAppRequestedAmount] = useState("");
  const [appInterestRate, setAppInterestRate] = useState("");
  const [appStatus, setAppStatus] = useState<LoanApplicationStatus>("preparing");
  const [appSourceUrl, setAppSourceUrl] = useState("");
  const [appLastVerifiedDate, setAppLastVerifiedDate] = useState("");
  const [appNotes, setAppNotes] = useState("");
  const [appExplicitConfirmed, setAppExplicitConfirmed] = useState(false);
  const [appStatusFilter, setAppStatusFilter] = useState<"all" | LoanApplicationStatus>("all");
  const [appSearch, setAppSearch] = useState("");
  const [deleteAppTarget, setDeleteAppTarget] = useState<LoanApplicationRow | null>(null);

  const [saving, setSaving] = useState(false);

  const { data, error, loading, reload } = useAsync<FundingData>(async () => {
    const [checklistRes, docsRes, cashflowRes, appsRes] = await Promise.all([
      scoped(supabase.from("funding_checklist").select("*"), tenant.id, businessId).order("created_at", {
        ascending: true,
      }),
      supabase
        .from("documents")
        .select("id, name, category, storage_path, mime_type")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false }),
      scoped(supabase.from("cashflow_entries").select("*"), tenant.id, businessId).order("entry_date", {
        ascending: false,
      }),
      scoped(supabase.from("loan_applications").select("*"), tenant.id, businessId).order("updated_at", {
        ascending: false,
      }),
    ]);

    return {
      checklist: must(checklistRes) as ChecklistRow[],
      documents: must(docsRes) as VaultDoc[],
      cashflow: must(cashflowRes) as CashflowRow[],
      applications: must(appsRes) as LoanApplicationRow[],
    };
  }, [supabase, tenant.id, businessId]);

  const checklist = useMemo(() => data?.checklist ?? [], [data]);
  const documents = useMemo(() => data?.documents ?? [], [data]);
  const cashflow = useMemo(() => data?.cashflow ?? [], [data]);
  const applications = useMemo(() => data?.applications ?? [], [data]);

  const docById = useMemo(() => {
    const map = new Map<string, VaultDoc>();
    for (const d of documents) map.set(d.id, d);
    return map;
  }, [documents]);

  // Checklist metrics
  const readiness = useMemo(() => {
    const applicable = checklist.filter((i) => i.status !== "not_applicable");
    const ready = applicable.filter((i) => i.status === "ready").length;
    const inProgress = applicable.filter((i) => i.status === "in_progress").length;
    const pending = applicable.filter((i) => i.status === "pending").length;
    const notApplicable = checklist.length - applicable.length;
    const attached = checklist.filter((i) => i.document_id && docById.has(i.document_id)).length;
    const ratio = applicable.length > 0 ? (ready / applicable.length) * 100 : 0;
    return {
      total: checklist.length,
      applicable: applicable.length,
      ready,
      inProgress,
      pending,
      notApplicable,
      attached,
      ratio,
    };
  }, [checklist, docById]);

  // Cash-flow metrics
  const cashflowSummary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    const byMonth = new Map<string, { month: string; label: string; inflow: number; outflow: number; net: number }>();

    for (const row of cashflow) {
      const amt = toNum(row.amount);
      if (row.kind === "inflow") inflow += amt;
      else outflow += amt;

      const ym = row.entry_date.slice(0, 7);
      const bucket = byMonth.get(ym) ?? { month: ym, label: monthLabel(ym), inflow: 0, outflow: 0, net: 0 };
      if (row.kind === "inflow") bucket.inflow += amt;
      else bucket.outflow += amt;
      bucket.net = bucket.inflow - bucket.outflow;
      byMonth.set(ym, bucket);
    }

    const monthly = Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
    return {
      inflow,
      outflow,
      net: inflow - outflow,
      monthly,
    };
  }, [cashflow]);

  const cashflowCategories = useMemo(() => {
    const set = new Set<string>();
    for (const row of cashflow) set.add(row.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [cashflow]);

  const filteredCashflow = useMemo(() => {
    const q = cfSearch.trim().toLowerCase();
    return cashflow.filter((row) => {
      if (kindFilter !== "all" && row.kind !== kindFilter) return false;
      if (catFilter !== "all" && row.category !== catFilter) return false;
      if (!q) return true;
      return row.category.toLowerCase().includes(q) || (row.notes ?? "").toLowerCase().includes(q);
    });
  }, [cashflow, kindFilter, catFilter, cfSearch]);

  // Loan applications metrics & filtering
  const appSummary = useMemo(() => {
    let totalRequested = 0;
    let activeReviewCount = 0;
    let sanctionedOrDisbursedCount = 0;
    let sanctionedOrDisbursedAmount = 0;
    const byStatus: Record<LoanApplicationStatus, number> = {
      preparing: 0,
      submitted: 0,
      under_review: 0,
      sanctioned: 0,
      disbursed: 0,
      rejected: 0,
    };

    for (const app of applications) {
      const amt = toNum(app.requested_amount);
      totalRequested += amt;
      byStatus[app.status] += 1;
      if (app.status === "submitted" || app.status === "under_review") activeReviewCount += 1;
      if (app.status === "sanctioned" || app.status === "disbursed") {
        sanctionedOrDisbursedCount += 1;
        sanctionedOrDisbursedAmount += amt;
      }
    }

    return {
      totalRequested,
      activeReviewCount,
      sanctionedOrDisbursedCount,
      sanctionedOrDisbursedAmount,
      byStatus,
    };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return applications.filter((app) => {
      if (appStatusFilter !== "all" && app.status !== appStatusFilter) return false;
      if (!q) return true;
      return [app.lender_or_scheme, app.scheme_type, app.notes, app.source_url]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [applications, appStatusFilter, appSearch]);

  const requiresExplicitConfirm =
    GUARDED_APP_STATUSES.includes(appStatus) &&
    (!editingApp || editingApp.status !== appStatus || !editingApp.explicit_confirmed_at);

  const handleStartRepayStrategy = async (app: LoanApplicationRow) => {
    if (!can.finance) return;
    setConvertingAppId(app.id);
    try {
      const principal = toNum(app.requested_amount);
      const rate = app.interest_rate_est !== null && app.interest_rate_est !== "" ? toNum(app.interest_rate_est) : 11;
      const tenure = 36;
      const { data: existing } = await supabase
        .from("loans")
        .select("id")
        .eq("tenant_id", tenant.id)
        .eq("lender_name", app.lender_or_scheme)
        .eq("principal", principal)
        .maybeSingle();

      let loanId = existing?.id as string | undefined;
      if (!loanId) {
        const { data: created, error: insErr } = await supabase
          .from("loans")
          .insert({
            tenant_id: tenant.id,
            business_id: app.business_id ?? businessId,
            lender_name: app.lender_or_scheme,
            loan_type: app.scheme_type,
            principal,
            annual_rate: rate,
            tenure_months: tenure,
            start_date: todayInputDate(),
            emi: calcEmi(principal, rate, tenure),
            currency: app.currency || currency,
            notes: `Created from ${app.status} loan application. Verify exact tenure & rate from sanction letter.`,
          })
          .select("id")
          .single();
        if (insErr) throw insErr;
        loanId = created?.id;
      }
      toast("success", "Loan ready in Repay Loan Faster — create or AI-generate your payment strategy!");
      router.push(loanId ? `/app/repay?loan=${loanId}&createStrategy=1` : "/app/repay?createStrategy=1");
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setConvertingAppId(null);
    }
  };

  // Handlers — Checklist
  const handleAddStandardChecklist = async () => {
    if (!can.write) return;
    setSeedingChecklist(true);
    try {
      const existingLower = new Set(checklist.map((c) => c.item.trim().toLowerCase()));
      const toInsert = STANDARD_MSME_CHECKLIST.filter(
        (item) => !existingLower.has(item.item.toLowerCase()),
      ).map((entry) => ({
        tenant_id: tenant.id,
        business_id: businessId,
        item: entry.item,
        category: entry.category,
        status: "pending" as ChecklistStatus,
      }));

      if (toInsert.length === 0) {
        toast("info", "All 10 standard MSME checklist items are already present.");
        return;
      }

      const res = await supabase.from("funding_checklist").insert(toInsert);
      if (res.error) throw res.error;
      toast("success", `Added ${toInsert.length} standard MSME loan checklist item${toInsert.length > 1 ? "s" : ""}.`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSeedingChecklist(false);
    }
  };

  const handleCycleStatus = async (row: ChecklistRow) => {
    if (!can.write) return;
    const idx = STATUS_CYCLE.indexOf(row.status);
    const next = STATUS_CYCLE[(idx + 1) % STATUS_CYCLE.length];
    setBusyChecklistId(row.id);
    try {
      const res = await supabase
        .from("funding_checklist")
        .update({ status: next })
        .eq("id", row.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", `"${row.item}" marked ${STATUS_META[next].label.toLowerCase()}.`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyChecklistId(null);
    }
  };

  const handleAttachDocument = async (row: ChecklistRow, documentId: string | null) => {
    if (!can.write) return;
    setBusyChecklistId(row.id);
    try {
      const res = await supabase
        .from("funding_checklist")
        .update({ document_id: documentId || null })
        .eq("id", row.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", documentId ? "Document linked to checklist item." : "Document detached.");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyChecklistId(null);
    }
  };

  const handleDownloadLinkedDoc = async (doc: VaultDoc) => {
    setDownloadingDocId(doc.id);
    try {
      const { data: signed, error: signErr } = await supabase.storage
        .from("tenant-documents")
        .createSignedUrl(doc.storage_path, 60);
      if (signErr) throw signErr;
      if (!signed?.signedUrl) throw new Error("Could not generate signed URL.");
      window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleAddChecklistItem = async () => {
    if (!newItemText.trim()) {
      toast("error", "Checklist item name is required.");
      return;
    }
    setSaving(true);
    try {
      const res = await supabase.from("funding_checklist").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        item: newItemText.trim(),
        category: newItemCat,
        status: "pending",
        due_date: newItemDue || null,
        document_id: newItemDocId || null,
      });
      if (res.error) throw res.error;
      toast("success", "Checklist item added.");
      setAddItemOpen(false);
      setNewItemText("");
      setNewItemCat("financial");
      setNewItemDue("");
      setNewItemDocId("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteChecklistItem = async () => {
    if (!deleteChecklistTarget) return;
    setSaving(true);
    try {
      const res = await supabase
        .from("funding_checklist")
        .delete()
        .eq("id", deleteChecklistTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Checklist item deleted.");
      setDeleteChecklistTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  // Handlers — Cash Flow
  const handleAddCashflow = async () => {
    const parsedAmount = Number(entryAmount);
    if (!entryDate) {
      toast("error", "Entry date is required.");
      return;
    }
    if (!entryCategory.trim()) {
      toast("error", "Category is required.");
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast("error", "Amount must be greater than zero.");
      return;
    }

    setSaving(true);
    try {
      const res = await supabase.from("cashflow_entries").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        entry_date: entryDate,
        kind: entryKind,
        category: entryCategory.trim(),
        amount: parsedAmount,
        notes: entryNotes.trim() || null,
      });
      if (res.error) throw res.error;
      toast("success", `${entryKind === "inflow" ? "Inflow" : "Outflow"} recorded.`);
      setAddEntryOpen(false);
      setEntryCategory("");
      setEntryAmount("");
      setEntryNotes("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCashflow = async () => {
    if (!deleteEntryTarget) return;
    setSaving(true);
    try {
      const res = await supabase
        .from("cashflow_entries")
        .delete()
        .eq("id", deleteEntryTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Cash-flow entry deleted.");
      setDeleteEntryTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  // Handlers — Loan Applications & Schemes
  const openCreateApplication = () => {
    setEditingApp(null);
    setAppLender("");
    setAppSchemeType("MSME Term Loan");
    setAppRequestedAmount("");
    setAppInterestRate("");
    setAppStatus("preparing");
    setAppSourceUrl("");
    setAppLastVerifiedDate(todayInputDate());
    setAppNotes("");
    setAppExplicitConfirmed(false);
    setAppModalOpen(true);
  };

  const openEditApplication = (row: LoanApplicationRow) => {
    setEditingApp(row);
    setAppLender(row.lender_or_scheme);
    setAppSchemeType(row.scheme_type || "MSME Term Loan");
    setAppRequestedAmount(String(row.requested_amount));
    setAppInterestRate(row.interest_rate_est !== null && row.interest_rate_est !== "" ? String(row.interest_rate_est) : "");
    setAppStatus(row.status);
    setAppSourceUrl(row.source_url ?? "");
    setAppLastVerifiedDate(row.last_verified_date ?? "");
    setAppNotes(row.notes ?? "");
    setAppExplicitConfirmed(false);
    setAppModalOpen(true);
  };

  const handleSaveApplication = async () => {
    if (!can.finance) {
      toast("error", "Finance role access is required to manage loan applications.");
      return;
    }
    if (!appLender.trim()) {
      toast("error", "Lender or scheme name is required.");
      return;
    }
    if (!appSchemeType.trim()) {
      toast("error", "Scheme type is required.");
      return;
    }
    const parsedAmt = Number(appRequestedAmount);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      toast("error", "Requested amount must be greater than zero.");
      return;
    }
    const parsedRate = appInterestRate.trim() === "" ? null : Number(appInterestRate);
    if (parsedRate !== null && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100)) {
      toast("error", "Estimated interest rate must be between 0% and 100%.");
      return;
    }
    if (requiresExplicitConfirm && !appExplicitConfirmed) {
      toast(
        "error",
        "Explicit human confirmation is required before setting status to submitted, under review, sanctioned, or disbursed.",
      );
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const confirmedAt = requiresExplicitConfirm
        ? nowIso
        : editingApp?.explicit_confirmed_at ?? null;
      const confirmedBy = requiresExplicitConfirm
        ? user.id
        : editingApp?.explicit_confirmed_by ?? null;

      const payload = {
        tenant_id: tenant.id,
        business_id: editingApp ? editingApp.business_id : businessId,
        lender_or_scheme: appLender.trim(),
        scheme_type: appSchemeType.trim(),
        requested_amount: parsedAmt,
        interest_rate_est: parsedRate,
        currency: editingApp?.currency || currency,
        status: appStatus,
        explicit_confirmed_at: confirmedAt,
        explicit_confirmed_by: confirmedBy,
        source_url: appSourceUrl.trim() || null,
        last_verified_date: appLastVerifiedDate || null,
        notes: appNotes.trim() || null,
      };

      const res = editingApp
        ? await supabase
            .from("loan_applications")
            .update(payload)
            .eq("id", editingApp.id)
            .eq("tenant_id", tenant.id)
        : await supabase.from("loan_applications").insert(payload);

      if (res.error) throw res.error;
      toast("success", editingApp ? "Loan application updated." : "Loan application saved.");
      setAppModalOpen(false);
      setEditingApp(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteApplication = async () => {
    if (!deleteAppTarget || !can.finance) return;
    setSaving(true);
    try {
      const res = await supabase
        .from("loan_applications")
        .delete()
        .eq("id", deleteAppTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", `Deleted loan application for "${deleteAppTarget.lender_or_scheme}".`);
      setDeleteAppTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 3 · Business journey"
        title="Loan Support & Funding Readiness"
        description="Assemble lender-ready documentation, attach vault files, and monitor real monthly cash flow and break-even margin."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InlineAiAssist
              workflow="business_plan"
              buttonLabel="AI Funding Advisor"
              title="Gemini Funding & DPR Advisor"
            />
            {tab === "checklist" ? (
              <>
                <Button
                  variant="secondary"
                  icon={<Sparkles className="size-4" />}
                  loading={seedingChecklist}
                  disabled={!can.write}
                  onClick={handleAddStandardChecklist}
                >
                  Add standard MSME loan checklist
                </Button>
                <Button
                  icon={<Plus className="size-4" />}
                  disabled={!can.write}
                  onClick={() => setAddItemOpen(true)}
                >
                  Add custom item
                </Button>
              </>
            ) : tab === "cashflow" ? (
              <Button
                icon={<Plus className="size-4" />}
                disabled={!can.write}
                onClick={() => setAddEntryOpen(true)}
              >
                Add cash-flow entry
              </Button>
            ) : (
              <>
                <Link href="/app/repay">
                  <Button variant="secondary" icon={<PiggyBank className="size-4" />}>
                    Repayment Strategies
                  </Button>
                </Link>
                <Button
                  icon={<Plus className="size-4" />}
                  disabled={!can.finance}
                  title={!can.finance ? "Finance role required to create loan applications" : undefined}
                  onClick={openCreateApplication}
                >
                  Track loan application
                </Button>
              </>
            )}
          </div>
        }
      />

      <Notice
        tone="amber"
        title="Compliance & financial planning disclosure"
        icon={<ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber" />}
      >
        Thryeve OS provides funding-readiness planning and financial tracking only — it does not guarantee loan
        eligibility, interest rates, or approval, and never submits any application without your explicit confirmation.
      </Notice>

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: "checklist",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <ListChecks className="size-3.5" /> Funding Readiness Checklist
              </span>
            ),
            count: checklist.length,
          },
          {
            value: "cashflow",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <Wallet className="size-3.5" /> Cash-Flow Ledger &amp; Break-Even
              </span>
            ),
            count: cashflow.length,
          },
          {
            value: "applications",
            label: (
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="size-3.5" /> Loan Applications &amp; Schemes
              </span>
            ),
            count: applications.length,
          },
        ]}
      />

      {loading ? (
        <LoadingBlock rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : tab === "checklist" ? (
        <div className="space-y-5">
          {/* Readiness Progress Card */}
          <Card>
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-base font-semibold">Readiness progress</h2>
                  <Badge tone={readiness.ratio >= 80 ? "green" : readiness.ratio >= 40 ? "amber" : "neutral"}>
                    {pct(readiness.ready, readiness.applicable)}
                  </Badge>
                </div>
                <p className="text-xs text-muted">
                  {readiness.ready} of {readiness.applicable} applicable item{readiness.applicable === 1 ? "" : "s"} marked
                  ready {business ? `for ${business.name}` : "across workspace"}
                  {readiness.notApplicable > 0 ? ` (${readiness.notApplicable} marked N/A)` : ""}.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge tone="green">{readiness.ready} ready</Badge>
                <Badge tone="amber">{readiness.inProgress} in progress</Badge>
                <Badge tone="neutral">{readiness.pending} pending</Badge>
                <Badge tone="violet">{readiness.attached} docs linked</Badge>
              </div>
            </div>
            <div className="mt-4">
              <Progress value={readiness.ratio} tone={readiness.ratio >= 80 ? "teal" : "violet"} />
            </div>
          </Card>

          {checklist.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="size-5" />}
              title="No funding checklist items yet"
              description="Populate the 10 standard Indian MSME loan readiness items with one click, or add your own custom document requirements."
              action={
                can.write ? (
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      icon={<Sparkles className="size-4" />}
                      loading={seedingChecklist}
                      onClick={handleAddStandardChecklist}
                    >
                      Add standard MSME loan checklist
                    </Button>
                    <Button variant="secondary" icon={<Plus className="size-4" />} onClick={() => setAddItemOpen(true)}>
                      Add custom item
                    </Button>
                  </div>
                ) : undefined
              }
            />
          ) : (
            <Card className="overflow-hidden p-0">
              <Table>
                <thead>
                  <tr>
                    <Th>Status (click to cycle)</Th>
                    <Th>Checklist item</Th>
                    <Th>Category</Th>
                    <Th>Due date</Th>
                    <Th>Vault document</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {checklist.map((row) => {
                    const meta = STATUS_META[row.status];
                    const linkedDoc = row.document_id ? docById.get(row.document_id) : undefined;
                    const busy = busyChecklistId === row.id;
                    const overdue =
                      Boolean(row.due_date) &&
                      row.status !== "ready" &&
                      row.status !== "not_applicable" &&
                      new Date(row.due_date!) < new Date(todayInputDate());

                    return (
                      <tr key={row.id} className="transition hover:bg-surface-2/40">
                        <Td>
                          <button
                            type="button"
                            disabled={!can.write || busy}
                            onClick={() => handleCycleStatus(row)}
                            title={can.write ? "Click to cycle status: Pending → In Progress → Ready → N/A" : undefined}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full transition",
                              can.write && "cursor-pointer hover:brightness-110",
                              !can.write && "cursor-default",
                            )}
                          >
                            <Badge tone={meta.tone}>
                              {row.status === "ready" && <CheckCircle2 className="size-3" />}
                              {meta.label}
                            </Badge>
                          </button>
                        </Td>
                        <Td>
                          <p
                            className={cn(
                              "font-medium text-fg",
                              row.status === "not_applicable" && "line-through text-muted",
                            )}
                          >
                            {row.item}
                          </p>
                        </Td>
                        <Td>
                          <Badge tone="neutral">{row.category.replace("_", " ")}</Badge>
                        </Td>
                        <Td className="whitespace-nowrap">
                          {row.due_date ? (
                            <span className={cn("text-xs", overdue ? "font-semibold text-rose" : "text-muted")}>
                              {formatDate(row.due_date)}
                              {overdue ? " (overdue)" : ""}
                            </span>
                          ) : (
                            <span className="text-xs text-muted">—</span>
                          )}
                        </Td>
                        <Td>
                          <div className="flex flex-wrap items-center gap-2">
                            {can.write ? (
                              <Select
                                value={row.document_id ?? ""}
                                disabled={busy}
                                onChange={(e) => handleAttachDocument(row, e.target.value || null)}
                                className="h-8 max-w-[220px] py-1 text-xs"
                                aria-label={`Attach document to ${row.item}`}
                              >
                                <option value="">No document attached</option>
                                {documents.map((doc) => (
                                  <option key={doc.id} value={doc.id}>
                                    {doc.name}
                                  </option>
                                ))}
                              </Select>
                            ) : linkedDoc ? (
                              <span className="inline-flex items-center gap-1 text-xs text-fg">
                                <Paperclip className="size-3 text-violet" /> {linkedDoc.name}
                              </span>
                            ) : (
                              <span className="text-xs text-muted">None</span>
                            )}

                            {linkedDoc && (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={downloadingDocId === linkedDoc.id}
                                icon={<Download className="size-3" />}
                                onClick={() => handleDownloadLinkedDoc(linkedDoc)}
                              >
                                Download
                              </Button>
                            )}
                          </div>
                          {documents.length === 0 && (
                            <Link href="/app/documents" className="mt-1 inline-flex items-center gap-1 text-[11px] text-violet hover:underline">
                              <FileText className="size-3" /> Upload files in Document Vault
                            </Link>
                          )}
                        </Td>
                        <Td className="text-right">
                          {can.write && (
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={<Trash2 className="size-3.5 text-rose" />}
                              onClick={() => setDeleteChecklistTarget(row)}
                              aria-label={`Delete ${row.item}`}
                            />
                          )}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </Card>
          )}
        </div>
      ) : tab === "cashflow" ? (
        /* TAB 2: Cash-Flow Ledger & Break-Even */
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Total inflow"
              value={formatMoney(cashflowSummary.inflow, currency)}
              hint={`${cashflow.filter((c) => c.kind === "inflow").length} inflow entries`}
              icon={<ArrowDownLeft className="size-4" />}
              tone="teal"
            />
            <Stat
              label="Total outflow"
              value={formatMoney(cashflowSummary.outflow, currency)}
              hint={`${cashflow.filter((c) => c.kind === "outflow").length} outflow entries`}
              icon={<ArrowUpRight className="size-4" />}
              tone="rose"
            />
            <Stat
              label="Net cash flow"
              value={formatMoney(cashflowSummary.net, currency)}
              hint={
                cashflow.length === 0
                  ? "No entries recorded yet"
                  : cashflowSummary.net >= 0
                    ? "Operating surplus (above break-even)"
                    : "Deficit (below break-even)"
              }
              icon={<TrendingUp className="size-4" />}
              tone={cashflowSummary.net >= 0 ? "green" : "rose"}
            />
            <Stat
              label="Savings / Margin ratio"
              value={cashflowSummary.inflow > 0 ? pct(cashflowSummary.net, cashflowSummary.inflow) : "—"}
              hint={cashflowSummary.inflow > 0 ? "Net cash flow ÷ total inflow" : "Record inflow to compute margin"}
              icon={<Percent className="size-4" />}
              tone="violet"
            />
          </div>

          <Card>
            <CardHeader
              title="Monthly Inflow vs Outflow & Net"
              subtitle="Grouped monthly summary aggregated strictly from your recorded ledger entries."
              icon={<Landmark className="size-4" />}
              action={<EvidenceBadge value="observed" />}
            />

            {cashflowSummary.monthly.length === 0 ? (
              <EmptyState
                icon={<Wallet className="size-5" />}
                title="No cash-flow data to chart yet"
                description="Log your first inflow or outflow entry to visualize monthly cash-flow trends and break-even position."
                action={
                  can.write ? (
                    <Button icon={<Plus className="size-4" />} onClick={() => setAddEntryOpen(true)}>
                      Add first cash-flow entry
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cashflowSummary.monthly} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "var(--muted)", fontSize: 12 }} axisLine={{ stroke: "var(--line)" }} tickLine={false} />
                    <YAxis
                      tick={{ fill: "var(--muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatMoney(Number(v), currency, true)}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(139, 92, 246, 0.08)" }}
                      contentStyle={{
                        backgroundColor: "var(--surface)",
                        border: "1px solid var(--line-strong)",
                        borderRadius: "12px",
                        color: "var(--fg)",
                        fontSize: "12px",
                      }}
                      formatter={(val) => formatMoney(typeof val === "number" ? val : Number(val ?? 0), currency)}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
                    <ReferenceLine y={0} stroke="var(--line-strong)" />
                    <Bar dataKey="inflow" name="Inflow" fill="var(--teal)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="outflow" name="Outflow" fill="var(--rose)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="net" name="Net" fill="var(--violet)" radius={[6, 6, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Filterable Ledger Table */}
          {cashflow.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <Tabs
                    value={kindFilter}
                    onChange={setKindFilter}
                    tabs={[
                      { value: "all", label: "All", count: cashflow.length },
                      { value: "inflow", label: "Inflow", count: cashflow.filter((c) => c.kind === "inflow").length },
                      { value: "outflow", label: "Outflow", count: cashflow.filter((c) => c.kind === "outflow").length },
                    ]}
                  />
                  <Select
                    value={catFilter}
                    onChange={(e) => setCatFilter(e.target.value)}
                    className="h-10 sm:w-48"
                    aria-label="Filter by category"
                  >
                    <option value="all">All categories</option>
                    {cashflowCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="relative sm:w-60">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    value={cfSearch}
                    onChange={(e) => setCfSearch(e.target.value)}
                    placeholder="Search category or notes…"
                    className="h-10 pl-9"
                  />
                </div>
              </div>

              {filteredCashflow.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-5" />}
                  title="No matching cash-flow entries"
                  description="Adjust your filters or search text to view recorded transactions."
                />
              ) : (
                <Card className="overflow-hidden p-0">
                  <Table>
                    <thead>
                      <tr>
                        <Th>Date</Th>
                        <Th>Kind</Th>
                        <Th>Category</Th>
                        <Th>Notes</Th>
                        <Th className="text-right">Amount</Th>
                        <Th className="text-right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCashflow.map((row) => (
                        <tr key={row.id} className="transition hover:bg-surface-2/40">
                          <Td className="whitespace-nowrap text-muted">{formatDate(row.entry_date)}</Td>
                          <Td>
                            <Badge tone={row.kind === "inflow" ? "green" : "rose"}>
                              {row.kind === "inflow" ? "Inflow" : "Outflow"}
                            </Badge>
                          </Td>
                          <Td className="font-medium text-fg">{row.category}</Td>
                          <Td className="max-w-[280px] truncate text-xs text-muted">{row.notes || "—"}</Td>
                          <Td
                            className={cn(
                              "whitespace-nowrap text-right font-mono font-semibold",
                              row.kind === "inflow" ? "text-green" : "text-rose",
                            )}
                          >
                            {row.kind === "inflow" ? "+" : "-"}
                            {formatMoney(toNum(row.amount), currency)}
                          </Td>
                          <Td className="text-right">
                            {can.write && (
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Trash2 className="size-3.5 text-rose" />}
                                onClick={() => setDeleteEntryTarget(row)}
                                aria-label="Delete cash-flow entry"
                              />
                            )}
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </Card>
              )}
            </div>
          )}
        </div>
      ) : (
        /* TAB 3: Loan Applications & Schemes */
        <div className="space-y-5">
          {!can.finance && (
            <Notice tone="amber" title="Finance permission required" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
              You can view tracked loan applications, but creating, editing, confirming submissions, or deleting
              applications requires a Finance, Business Owner, Admin, or Owner role.
            </Notice>
          )}

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Applications tracked"
              value={formatNumber(applications.length)}
              hint={`${appSummary.byStatus.preparing} preparing · ${appSummary.byStatus.rejected} rejected`}
              icon={<Building2 className="size-4" />}
              tone="violet"
            />
            <Stat
              label="Total requested"
              value={formatMoney(appSummary.totalRequested, currency)}
              hint="Sum across tracked schemes"
              icon={<Landmark className="size-4" />}
              tone="blue"
            />
            <Stat
              label="Submitted / Under review"
              value={formatNumber(appSummary.activeReviewCount)}
              hint={`${appSummary.byStatus.submitted} submitted · ${appSummary.byStatus.under_review} under review`}
              icon={<ClipboardCheck className="size-4" />}
              tone="amber"
            />
            <Stat
              label="Sanctioned & Disbursed"
              value={formatMoney(appSummary.sanctionedOrDisbursedAmount, currency)}
              hint={`${appSummary.sanctionedOrDisbursedCount} approved application${appSummary.sanctionedOrDisbursedCount === 1 ? "" : "s"}`}
              icon={<CheckCircle2 className="size-4" />}
              tone="green"
            />
          </div>

          {applications.length === 0 ? (
            <EmptyState
              icon={<Building2 className="size-5" />}
              title="No loan applications or schemes tracked yet"
              description="Record real bank lenders or government MSME schemes you are evaluating, with source URLs, verification dates, and explicit human confirmation before marking as submitted."
              action={
                can.finance ? (
                  <Button icon={<Plus className="size-4" />} onClick={openCreateApplication}>
                    Track first loan application
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <Tabs
                  value={appStatusFilter}
                  onChange={setAppStatusFilter}
                  tabs={[
                    { value: "all", label: "All", count: applications.length },
                    { value: "preparing", label: "Preparing", count: appSummary.byStatus.preparing },
                    { value: "submitted", label: "Submitted", count: appSummary.byStatus.submitted },
                    { value: "under_review", label: "Under Review", count: appSummary.byStatus.under_review },
                    { value: "sanctioned", label: "Sanctioned", count: appSummary.byStatus.sanctioned },
                    { value: "disbursed", label: "Disbursed", count: appSummary.byStatus.disbursed },
                    { value: "rejected", label: "Rejected", count: appSummary.byStatus.rejected },
                  ]}
                />
                <div className="relative lg:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Search lender, scheme, or notes…"
                    className="h-10 pl-9"
                  />
                </div>
              </div>

              {filteredApplications.length === 0 ? (
                <EmptyState
                  icon={<Search className="size-5" />}
                  title="No matching loan applications"
                  description="Clear your search text or switch status filters to inspect tracked applications."
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setAppStatusFilter("all");
                        setAppSearch("");
                      }}
                    >
                      Reset filters
                    </Button>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {filteredApplications.map((app) => {
                    const meta = LOAN_APP_STATUS_META[app.status];
                    const href = safeExternalUrl(app.source_url);
                    const hasRate =
                      app.interest_rate_est !== null &&
                      app.interest_rate_est !== "" &&
                      Number.isFinite(Number(app.interest_rate_est));
                    return (
                      <Card key={app.id} className="flex flex-col justify-between gap-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone={meta.tone}>{meta.label}</Badge>
                                <Badge tone="violet">{app.scheme_type}</Badge>
                                {app.explicit_confirmed_at && (
                                  <Badge tone="teal">
                                    <ShieldCheck className="size-3" /> Confirmed
                                  </Badge>
                                )}
                              </div>
                              <h3 className="font-display text-base font-semibold text-fg">
                                {app.lender_or_scheme}
                              </h3>
                            </div>

                            <div className="shrink-0 rounded-xl border border-line bg-bg-soft px-3 py-2 text-right">
                              <p className="font-display text-base font-bold text-fg">
                                {formatMoney(toNum(app.requested_amount), app.currency || currency)}
                              </p>
                              <p className="text-[11px] text-muted">
                                {hasRate ? `${Number(app.interest_rate_est).toFixed(2)}% est. p.a.` : "Rate not set"}
                              </p>
                            </div>
                          </div>

                          {/* Source URL & Last Verified Date — always displayed */}
                          <div className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-bg-soft/80 p-3 text-xs sm:grid-cols-2">
                            <div className="min-w-0 truncate text-muted">
                              <span className="font-medium text-fg">Source URL: </span>
                              {href ? (
                                <a
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-blue hover:underline"
                                >
                                  Open official link
                                  <ExternalLink className="size-3 shrink-0" />
                                </a>
                              ) : app.source_url?.trim() ? (
                                <span className="truncate">{app.source_url.trim()}</span>
                              ) : (
                                <span>Not provided</span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 text-muted">
                              <Calendar className="size-3.5 shrink-0 text-violet" />
                              <span>
                                <span className="font-medium text-fg">Last verified: </span>
                                {app.last_verified_date ? formatDate(app.last_verified_date) : "Not verified yet"}
                              </span>
                            </div>

                            {app.submitted_at && (
                              <div className="text-muted">
                                <span className="font-medium text-fg">Submitted: </span>
                                {formatDate(app.submitted_at)}
                              </div>
                            )}

                            {app.explicit_confirmed_at && (
                              <div className="text-muted">
                                <span className="font-medium text-fg">Authorized: </span>
                                {formatDate(app.explicit_confirmed_at, {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </div>
                            )}
                          </div>

                          {app.notes && (
                            <p className="whitespace-pre-wrap rounded-xl border border-line bg-bg-soft/50 px-3 py-2 text-xs leading-relaxed text-muted">
                              {app.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                          <span>Updated {formatDate(app.updated_at)}</span>
                          {can.finance && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(app.status === "sanctioned" || app.status === "disbursed") && (
                                <Button
                                  size="sm"
                                  loading={convertingAppId === app.id}
                                  icon={<PiggyBank className="size-3.5" />}
                                  onClick={() => handleStartRepayStrategy(app)}
                                >
                                  Create Repayment Strategy
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<Edit3 className="size-3.5" />}
                                onClick={() => openEditApplication(app)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<Trash2 className="size-3.5 text-rose" />}
                                onClick={() => setDeleteAppTarget(app)}
                                aria-label={`Delete ${app.lender_or_scheme}`}
                              />
                            </div>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Custom Checklist Item Modal */}
      <Modal
        open={addItemOpen}
        onClose={() => setAddItemOpen(false)}
        title="Add checklist item"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddItemOpen(false)}>
              Cancel
            </Button>
            <Button loading={saving} icon={<Plus className="size-4" />} onClick={handleAddChecklistItem}>
              Add item
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Requirement / Document item *">
            <Input
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              placeholder="e.g., Partnership Deed / Shop & Establishment License"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category">
              <Select value={newItemCat} onChange={(e) => setNewItemCat(e.target.value)}>
                {CHECKLIST_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Target due date (optional)">
              <Input type="date" value={newItemDue} onChange={(e) => setNewItemDue(e.target.value)} />
            </Field>
          </div>

          <Field label="Attach vault document (optional)">
            <Select value={newItemDocId} onChange={(e) => setNewItemDocId(e.target.value)}>
              <option value="">Attach later</option>
              {documents.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>

      {/* Delete Checklist Item Modal */}
      <Modal
        open={Boolean(deleteChecklistTarget)}
        onClose={() => setDeleteChecklistTarget(null)}
        size="sm"
        title="Delete checklist item?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteChecklistTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={saving} onClick={handleDeleteChecklistItem}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Remove <strong className="text-fg">{deleteChecklistTarget?.item}</strong> from your funding checklist? Any
          linked document stays safely in your Document Vault.
        </p>
      </Modal>

      {/* Add Cash-Flow Entry Modal */}
      <Modal
        open={addEntryOpen}
        onClose={() => setAddEntryOpen(false)}
        title="Add cash-flow entry"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddEntryOpen(false)}>
              Cancel
            </Button>
            <Button loading={saving} icon={<Plus className="size-4" />} onClick={handleAddCashflow}>
              Save entry
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Entry date *">
              <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} />
            </Field>

            <Field label="Type *">
              <Select
                value={entryKind}
                onChange={(e) => setEntryKind(e.target.value as "inflow" | "outflow")}
              >
                <option value="inflow">Inflow (money in)</option>
                <option value="outflow">Outflow (money out)</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category *">
              <Input
                list="cashflow-category-suggestions"
                value={entryCategory}
                onChange={(e) => setEntryCategory(e.target.value)}
                placeholder={entryKind === "inflow" ? "e.g., Customer Sales" : "e.g., Rent & Utilities"}
              />
              <datalist id="cashflow-category-suggestions">
                {CASHFLOW_CATEGORY_SUGGESTIONS[entryKind].map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>

            <Field label={`Amount (${currency}) *`}>
              <Input
                type="number"
                min="0.01"
                step="0.01"
                value={entryAmount}
                onChange={(e) => setEntryAmount(e.target.value)}
                placeholder="0.00"
              />
            </Field>
          </div>

          <Field label="Notes (optional)">
            <Textarea
              value={entryNotes}
              onChange={(e) => setEntryNotes(e.target.value)}
              placeholder="Invoice reference, supplier name, or context…"
            />
          </Field>
        </div>
      </Modal>

      {/* Delete Cash-Flow Entry Modal */}
      <Modal
        open={Boolean(deleteEntryTarget)}
        onClose={() => setDeleteEntryTarget(null)}
        size="sm"
        title="Delete cash-flow entry?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteEntryTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={saving} onClick={handleDeleteCashflow}>
              Delete entry
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Delete the{" "}
          <strong className="text-fg">
            {deleteEntryTarget ? formatMoney(toNum(deleteEntryTarget.amount), currency) : ""}
          </strong>{" "}
          {deleteEntryTarget?.kind} entry ({deleteEntryTarget?.category})? This cannot be undone.
        </p>
      </Modal>

      {/* Create / Edit Loan Application Modal */}
      <Modal
        open={appModalOpen}
        onClose={() => !saving && setAppModalOpen(false)}
        title={editingApp ? `Edit loan application — ${editingApp.lender_or_scheme}` : "Track loan application or scheme"}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAppModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              loading={saving}
              disabled={!can.finance || (requiresExplicitConfirm && !appExplicitConfirmed)}
              icon={editingApp ? <CheckCircle2 className="size-4" /> : <Plus className="size-4" />}
              onClick={handleSaveApplication}
            >
              {editingApp ? "Save changes" : "Save application"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Lender or scheme name *">
              <Input
                value={appLender}
                onChange={(e) => setAppLender(e.target.value)}
                placeholder="e.g. SBI SME Mudra Kishore / SIDBI CGTMSE"
              />
            </Field>
            <Field label="Scheme type *">
              <Input
                list="loan-scheme-type-suggestions"
                value={appSchemeType}
                onChange={(e) => setAppSchemeType(e.target.value)}
                placeholder="e.g. MSME Term Loan"
              />
              <datalist id="loan-scheme-type-suggestions">
                {SCHEME_TYPE_SUGGESTIONS.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={`Requested amount (${editingApp?.currency || currency}) *`}>
              <Input
                type="number"
                min="1"
                step="0.01"
                value={appRequestedAmount}
                onChange={(e) => setAppRequestedAmount(e.target.value)}
                placeholder="e.g. 500000"
              />
            </Field>
            <Field label="Est. interest rate (% p.a.)">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={appInterestRate}
                onChange={(e) => setAppInterestRate(e.target.value)}
                placeholder="e.g. 10.75"
              />
            </Field>
            <Field label="Application status *">
              <Select
                value={appStatus}
                onChange={(e) => {
                  const next = e.target.value as LoanApplicationStatus;
                  setAppStatus(next);
                  setAppExplicitConfirmed(false);
                }}
              >
                <option value="preparing">Preparing</option>
                <option value="submitted">Submitted</option>
                <option value="under_review">Under Review</option>
                <option value="sanctioned">Sanctioned</option>
                <option value="disbursed">Disbursed</option>
                <option value="rejected">Rejected</option>
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Official source URL" hint="Link to official bank or government scheme page">
              <Input
                type="url"
                value={appSourceUrl}
                onChange={(e) => setAppSourceUrl(e.target.value)}
                placeholder="https://udyamimitra.in/…"
              />
            </Field>
            <Field label="Last verified date" hint="When you last checked terms & eligibility">
              <Input
                type="date"
                value={appLastVerifiedDate}
                onChange={(e) => setAppLastVerifiedDate(e.target.value)}
              />
            </Field>
          </div>

          <Field label="Notes & lender feedback">
            <Textarea
              value={appNotes}
              onChange={(e) => setAppNotes(e.target.value)}
              placeholder="Branch contact, collateral requirements, DPR submission milestones, or conditions…"
            />
          </Field>

          {requiresExplicitConfirm && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber/40 bg-amber/10 p-3.5 text-xs text-fg">
              <input
                type="checkbox"
                checked={appExplicitConfirmed}
                onChange={(e) => setAppExplicitConfirmed(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-violet"
              />
              <span>
                <strong className="block text-amber">Explicit authorization required</strong>
                I explicitly confirm this application has been reviewed and authorized for submission
              </span>
            </label>
          )}

          {!requiresExplicitConfirm && editingApp?.explicit_confirmed_at && GUARDED_APP_STATUSES.includes(appStatus) && (
            <Notice tone="teal" icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" />}>
              Human submission confirmation recorded on{" "}
              {formatDate(editingApp.explicit_confirmed_at, {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
              .
            </Notice>
          )}
        </div>
      </Modal>

      {/* Delete Loan Application Modal */}
      <Modal
        open={Boolean(deleteAppTarget)}
        onClose={() => !saving && setDeleteAppTarget(null)}
        size="sm"
        title="Delete loan application?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteAppTarget(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="danger" loading={saving} onClick={handleDeleteApplication}>
              Delete application
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Permanently remove the tracked loan application for{" "}
          <strong className="text-fg">{deleteAppTarget?.lender_or_scheme}</strong>? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
