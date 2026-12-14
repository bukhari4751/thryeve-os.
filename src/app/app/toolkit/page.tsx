"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Calculator,
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  Package,
  Plus,
  Receipt,
  Save,
  Sparkles,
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
  PageHeader,
  Select,
  Stat,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { errorMessage, formatDate, formatMoney } from "@/lib/utils";

type ToolkitTab = "calculators" | "invoices" | "vendors" | "compliance";

type InvoiceLineItem = {
  description: string;
  qty: number;
  rate: number;
  gst_pct: number;
};

type InvoiceRow = {
  id: string;
  doc_type: "invoice" | "quotation" | "proforma";
  invoice_number: string;
  customer_name: string;
  customer_phone: string | null;
  customer_gstin: string | null;
  issue_date: string;
  due_date: string | null;
  items: InvoiceLineItem[];
  subtotal: number | string;
  tax_total: number | string;
  grand_total: number | string;
  status: "draft" | "sent" | "paid" | "overdue" | "cancelled";
  cashflow_entry_id: string | null;
  notes: string | null;
  created_at: string;
};

type VendorRow = {
  id: string;
  name: string;
  category: string;
  contact_person: string | null;
  phone: string | null;
  whatsapp: string | null;
  city: string | null;
  product_supplied: string | null;
  unit_price_inr: number | string | null;
  moq: string | null;
  lead_time_days: number | null;
  payment_terms: string | null;
  rating: number | null;
  status: "shortlisted" | "verified" | "active" | "paused";
  notes: string | null;
};

type ComplianceRow = {
  id: string;
  title: string;
  category: "gst" | "income_tax" | "license" | "company" | "loan_emi" | "other";
  due_date: string;
  frequency: "once" | "monthly" | "quarterly" | "annual";
  status: "pending" | "in_progress" | "completed" | "overdue";
  priority: "low" | "medium" | "high";
  linked_service_code: string | null;
  notes: string | null;
};

type CalcRow = {
  id: string;
  calc_type: "unit_economics" | "gst" | "subsidy_loan" | "break_even";
  title: string;
  inputs: Record<string, number | string>;
  outputs: Record<string, number | string>;
  created_at: string;
};

const INV_TONE: Record<InvoiceRow["status"], Tone> = {
  draft: "neutral",
  sent: "blue",
  paid: "green",
  overdue: "rose",
  cancelled: "neutral",
};

const VENDOR_TONE: Record<VendorRow["status"], Tone> = {
  shortlisted: "amber",
  verified: "blue",
  active: "green",
  paused: "neutral",
};

function calcMonthlyEmi(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12 / 100;
  if (r <= 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}

function cleanPhone(raw: string | null): string {
  const d = (raw ?? "").replace(/[^\d]/g, "");
  if (!d) return "";
  return d.length === 10 ? `91${d}` : d;
}

export default function FounderToolkitPage() {
  const { supabase, user, tenant, business } = useWorkspace();
  const toast = useToast();

  const [tab, setTab] = useState<ToolkitTab>("calculators");
  const [busy, setBusy] = useState(false);
  const [nowMs] = useState(() => Date.now());

  // ---------------- Calculator State (1) Unit Economics & Break-Even
  const [sellingPrice, setSellingPrice] = useState("1500");
  const [unitCost, setUnitCost] = useState("750");
  const [variableCost, setVariableCost] = useState("150");
  const [monthlyFixed, setMonthlyFixed] = useState("60000");
  const [targetUnits, setTargetUnits] = useState("220");
  const [initialSetup, setInitialSetup] = useState("600000");

  // ---------------- Calculator State (2) GST Tax
  const [gstBaseAmount, setGstBaseAmount] = useState("10000");
  const [gstRate, setGstRate] = useState("18");
  const [gstMode, setGstMode] = useState<"exclusive" | "inclusive">("exclusive");

  // ---------------- Calculator State (3) Subsidy & Loan EMI
  const [projectCost, setProjectCost] = useState("1000000");
  const [subsidyPct, setSubsidyPct] = useState("25");
  const [marginPct, setMarginPct] = useState("10");
  const [loanRate, setLoanRate] = useState("10.5");
  const [loanYears, setLoanYears] = useState("5");

  // ---------------- Invoice Modal State
  const [invModal, setInvModal] = useState(false);
  const [docType, setDocType] = useState<InvoiceRow["doc_type"]>("invoice");
  const [custName, setCustName] = useState("");
  const [custPhone, setCustPhone] = useState("");
  const [custGstin, setCustGstin] = useState("");
  const [invDueDate, setInvDueDate] = useState("");
  const [invNotes, setInvNotes] = useState("Thank you for your business! Payment due within 7 days.");
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([
    { description: "Product / Service Item", qty: 1, rate: 1000, gst_pct: 18 },
  ]);

  // ---------------- Vendor Modal State
  const [vendorModal, setVendorModal] = useState(false);
  const [vName, setVName] = useState("");
  const [vCat, setVCat] = useState("Raw Material");
  const [vPerson, setVPerson] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vCity, setVCity] = useState("");
  const [vProduct, setVProduct] = useState("");
  const [vPrice, setVPrice] = useState("");
  const [vMoq, setVMoq] = useState("");
  const [vLeadDays, setVLeadDays] = useState("5");
  const [vStatus, setVStatus] = useState<VendorRow["status"]>("shortlisted");

  // ---------------- Compliance Modal State
  const [compModal, setCompModal] = useState(false);
  const [cTitle, setCTitle] = useState("");
  const [cCat, setCCat] = useState<ComplianceRow["category"]>("gst");
  const [cDue, setCDue] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [cFreq, setCFreq] = useState<ComplianceRow["frequency"]>("monthly");
  const [cNotes, setCNotes] = useState("");

  const { data, error, loading, reload } = useAsync(async () => {
    let invQ = supabase.from("invoices").select("*").eq("tenant_id", tenant.id).order("created_at", { ascending: false });
    let venQ = supabase.from("vendors").select("*").eq("tenant_id", tenant.id).order("created_at", { ascending: false });
    let cmpQ = supabase.from("compliance_reminders").select("*").eq("tenant_id", tenant.id).order("due_date", { ascending: true });
    let clcQ = supabase.from("business_calculations").select("*").eq("tenant_id", tenant.id).order("created_at", { ascending: false }).limit(20);

    if (business?.id) {
      invQ = invQ.eq("business_id", business.id);
      venQ = venQ.eq("business_id", business.id);
      cmpQ = cmpQ.eq("business_id", business.id);
      clcQ = clcQ.eq("business_id", business.id);
    }

    const [invRes, venRes, cmpRes, clcRes] = await Promise.all([invQ, venQ, cmpQ, clcQ]);
    return {
      invoices: (must(invRes) ?? []) as InvoiceRow[],
      vendors: (must(venRes) ?? []) as VendorRow[],
      reminders: (must(cmpRes) ?? []) as ComplianceRow[],
      calcs: (must(clcRes) ?? []) as CalcRow[],
    };
  }, [tenant.id, business?.id]);

  // ---------------- Live Calculator Computations
  const unitMetrics = useMemo(() => {
    const sp = Number(sellingPrice) || 0;
    const cost = Number(unitCost) || 0;
    const varC = Number(variableCost) || 0;
    const fixed = Number(monthlyFixed) || 0;
    const units = Number(targetUnits) || 0;
    const capex = Number(initialSetup) || 0;
    const contribution = sp - cost - varC;
    const marginPctVal = sp > 0 ? (contribution / sp) * 100 : 0;
    const breakEvenUnits = contribution > 0 ? Math.ceil(fixed / contribution) : 0;
    const dailyTarget = Math.ceil(breakEvenUnits / 30);
    const monthlyRev = sp * units;
    const monthlyNet = contribution * units - fixed;
    const paybackMonths = monthlyNet > 0 && capex > 0 ? Math.ceil(capex / monthlyNet) : 0;
    return { contribution, marginPctVal, breakEvenUnits, dailyTarget, monthlyRev, monthlyNet, paybackMonths };
  }, [sellingPrice, unitCost, variableCost, monthlyFixed, targetUnits, initialSetup]);

  const gstMetrics = useMemo(() => {
    const amt = Number(gstBaseAmount) || 0;
    const rate = Number(gstRate) || 0;
    if (gstMode === "exclusive") {
      const gst = (amt * rate) / 100;
      return { taxable: amt, gst, cgst: gst / 2, sgst: gst / 2, total: amt + gst };
    }
    const taxable = amt / (1 + rate / 100);
    const gst = amt - taxable;
    return { taxable, gst, cgst: gst / 2, sgst: gst / 2, total: amt };
  }, [gstBaseAmount, gstRate, gstMode]);

  const subsidyMetrics = useMemo(() => {
    const cost = Number(projectCost) || 0;
    const subPct = Math.min(90, Math.max(0, Number(subsidyPct) || 0));
    const marPct = Math.min(50, Math.max(0, Number(marginPct) || 0));
    const rate = Number(loanRate) || 0;
    const months = Math.max(6, Math.round((Number(loanYears) || 1) * 12));
    const ownMargin = (cost * marPct) / 100;
    const subsidyAmt = (cost * subPct) / 100;
    const grossLoan = Math.max(0, cost - ownMargin);
    const effectiveLoan = Math.max(0, grossLoan - subsidyAmt);
    const grossEmi = calcMonthlyEmi(grossLoan, rate, months);
    const effectiveEmi = calcMonthlyEmi(effectiveLoan, rate, months);
    const interestSaved = Math.max(0, grossEmi * months - grossLoan - (effectiveEmi * months - effectiveLoan));
    return { ownMargin, subsidyAmt, grossLoan, effectiveLoan, grossEmi, effectiveEmi, interestSaved };
  }, [projectCost, subsidyPct, marginPct, loanRate, loanYears]);

  const invoiceDraftTotals = useMemo(() => {
    let subtotal = 0;
    let tax = 0;
    for (const it of lineItems) {
      const lineSub = (Number(it.qty) || 0) * (Number(it.rate) || 0);
      const lineTax = (lineSub * (Number(it.gst_pct) || 0)) / 100;
      subtotal += lineSub;
      tax += lineTax;
    }
    return { subtotal, tax, grand: subtotal + tax };
  }, [lineItems]);

  async function saveCalcScenario(
    calcType: CalcRow["calc_type"],
    title: string,
    inputs: Record<string, number | string>,
    outputs: Record<string, number | string>,
  ) {
    setBusy(true);
    try {
      const { error: err } = await supabase.from("business_calculations").insert({
        tenant_id: tenant.id,
        business_id: business?.id ?? null,
        calc_type: calcType,
        title,
        inputs,
        outputs,
        created_by: user.id,
      });
      if (err) throw err;
      toast("success", `Saved "${title}" to your workspace`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function createInvoice() {
    if (!custName.trim()) {
      toast("error", "Enter customer / client name");
      return;
    }
    const validItems = lineItems.filter((i) => i.description.trim() && i.qty > 0);
    if (validItems.length === 0) {
      toast("error", "Add at least one line item");
      return;
    }
    setBusy(true);
    try {
      const prefix = docType === "quotation" ? "QTN" : docType === "proforma" ? "PI" : "INV";
      const seq = String((data?.invoices.length ?? 0) + 1).padStart(3, "0");
      const invNum = `${prefix}-${new Date().getFullYear()}-${seq}`;
      const { error: err } = await supabase.from("invoices").insert({
        tenant_id: tenant.id,
        business_id: business?.id ?? null,
        doc_type: docType,
        invoice_number: invNum,
        customer_name: custName.trim(),
        customer_phone: custPhone.trim() || null,
        customer_gstin: custGstin.trim().toUpperCase() || null,
        due_date: invDueDate || null,
        items: validItems,
        subtotal: Number(invoiceDraftTotals.subtotal.toFixed(2)),
        tax_total: Number(invoiceDraftTotals.tax.toFixed(2)),
        grand_total: Number(invoiceDraftTotals.grand.toFixed(2)),
        status: "sent",
        notes: invNotes.trim() || null,
        created_by: user.id,
      });
      if (err) throw err;
      toast("success", `${invNum} created!`);
      setInvModal(false);
      setCustName("");
      setCustPhone("");
      setCustGstin("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function markInvoicePaid(inv: InvoiceRow) {
    setBusy(true);
    try {
      const { error: err } = await supabase.rpc("mark_invoice_paid_and_log_cashflow", { p_invoice_id: inv.id });
      if (err) throw err;
      toast("success", `${inv.invoice_number} marked PAID & synced to Cash-Flow Ledger!`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function shareInvoiceWhatsapp(inv: InvoiceRow) {
    const itemsText = (inv.items ?? [])
      .map((i, idx) => `${idx + 1}. ${i.description} (${i.qty} x ₹${i.rate}, GST ${i.gst_pct}%)`)
      .join("\n");
    const msg = `Hello ${inv.customer_name},\n\nHere is your ${inv.doc_type.toUpperCase()} (${inv.invoice_number}) from ${business?.name || tenant.name}:\n${itemsText}\n\nSubtotal: ₹${Number(inv.subtotal).toLocaleString("en-IN")}\nGST: ₹${Number(inv.tax_total).toLocaleString("en-IN")}\nGrand Total: ₹${Number(inv.grand_total).toLocaleString("en-IN")}\nStatus: ${inv.status.toUpperCase()}\n\nThank you!`;
    const phone = cleanPhone(inv.customer_phone);
    const url = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function addVendor() {
    if (!vName.trim()) {
      toast("error", "Enter supplier name");
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase.from("vendors").insert({
        tenant_id: tenant.id,
        business_id: business?.id ?? null,
        name: vName.trim(),
        category: vCat.trim() || "Raw Material",
        contact_person: vPerson.trim() || null,
        phone: vPhone.trim() || null,
        whatsapp: vPhone.trim() || null,
        city: vCity.trim() || null,
        product_supplied: vProduct.trim() || null,
        unit_price_inr: vPrice ? Number(vPrice) : null,
        moq: vMoq.trim() || null,
        lead_time_days: vLeadDays ? Number(vLeadDays) : null,
        status: vStatus,
        created_by: user.id,
      });
      if (err) throw err;
      toast("success", "Supplier added to procurement directory");
      setVendorModal(false);
      setVName("");
      setVPerson("");
      setVPhone("");
      setVCity("");
      setVProduct("");
      setVPrice("");
      setVMoq("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function addComplianceReminder() {
    if (!cTitle.trim() || !cDue) {
      toast("error", "Title and due date are required");
      return;
    }
    setBusy(true);
    try {
      const { error: err } = await supabase.from("compliance_reminders").insert({
        tenant_id: tenant.id,
        business_id: business?.id ?? null,
        title: cTitle.trim(),
        category: cCat,
        due_date: cDue,
        frequency: cFreq,
        status: "pending",
        priority: "high",
        notes: cNotes.trim() || null,
        created_by: user.id,
      });
      if (err) throw err;
      toast("success", "Compliance reminder scheduled");
      setCompModal(false);
      setCTitle("");
      setCNotes("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function seedIndiaMsmeCalendar() {
    setBusy(true);
    try {
      const now = new Date();
      const fmt = (daysAhead: number) => new Date(now.getTime() + daysAhead * 86400000).toISOString().slice(0, 10);
      const starter = [
        { title: "GSTR-1 Monthly Sales Return Filing", category: "gst", due_date: fmt(11), frequency: "monthly", linked_service_code: "GST_FILING", notes: "Due by 11th of every month to avoid late fees." },
        { title: "GSTR-3B Summary Tax Return & Payment", category: "gst", due_date: fmt(20), frequency: "monthly", linked_service_code: "GST_FILING", notes: "Verify ITC reconciliation before submitting." },
        { title: "Udyam MSME Registration & Profile Audit", category: "license", due_date: fmt(15), frequency: "annual", linked_service_code: "UDYAM_MSME", notes: "Keep NIC codes and bank details updated for subsidies." },
        { title: "FSSAI / Trade License Renewal Check", category: "license", due_date: fmt(30), frequency: "annual", linked_service_code: "FSSAI_REG", notes: "Renew 30 days before expiry to avoid penalties." },
        { title: "Quarterly Advance Tax & Books Review", category: "income_tax", due_date: fmt(45), frequency: "quarterly", linked_service_code: "ITR_FILING", notes: "Keep profit & loss ready for bank loan applications." },
        { title: "Business Loan EMI Buffer Verification", category: "loan_emi", due_date: fmt(5), frequency: "monthly", linked_service_code: null, notes: "Maintain 1.25x EMI balance before auto-debit date." },
      ];
      const { error: err } = await supabase.from("compliance_reminders").insert(
        starter.map((s) => ({
          tenant_id: tenant.id,
          business_id: business?.id ?? null,
          ...s,
          status: "pending",
          priority: "high",
          created_by: user.id,
        })),
      );
      if (err) throw err;
      toast("success", "Loaded 6 India MSME compliance & due-date reminders!");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleReminder(r: ComplianceRow) {
    const next = r.status === "completed" ? "pending" : "completed";
    const { error: err } = await supabase
      .from("compliance_reminders")
      .update({ status: next, completed_at: next === "completed" ? new Date().toISOString() : null })
      .eq("id", r.id);
    if (err) toast("error", errorMessage(err));
    else await reload(true);
  }

  const invStats = useMemo(() => {
    const list = data?.invoices ?? [];
    let billed = 0;
    let paid = 0;
    let pending = 0;
    for (const inv of list) {
      const g = Number(inv.grand_total) || 0;
      if (inv.status !== "cancelled") billed += g;
      if (inv.status === "paid") paid += g;
      else if (inv.status !== "cancelled") pending += g;
    }
    return { billed, paid, pending, count: list.length };
  }, [data?.invoices]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Founder Toolkit & Daily Operations"
        title="Calculators, GST Billing, Suppliers & Compliance"
        description="Practical everyday business tools that help you price profitably, issue WhatsApp-ready GST invoices, manage verified suppliers, and never miss a tax or license deadline."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setInvModal(true)} icon={<Receipt className="size-4" />}>
              New Invoice / Quote
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setVendorModal(true)} icon={<Package className="size-4" />}>
              Add Supplier
            </Button>
          </div>
        }
      />

      {error && <ErrorState message={error} onRetry={() => reload()} />}
      {loading && !data && <LoadingBlock rows={5} />}

      {data && (
        <>
          <Tabs<ToolkitTab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "calculators", label: "Profit, GST & Subsidy Calculators", count: data.calcs.length },
              { value: "invoices", label: "GST Invoices & Quotes", count: data.invoices.length },
              { value: "vendors", label: "Suppliers & Vendors", count: data.vendors.length },
              { value: "compliance", label: "Compliance Calendar", count: data.reminders.filter((r) => r.status !== "completed").length },
            ]}
          />

          {/* ============================================================ TAB 1: CALCULATORS */}
          {tab === "calculators" && (
            <div className="space-y-6">
              {/* 1A: Unit Economics & Break-Even */}
              <Card>
                <CardHeader
                  title="Unit Economics & Break-Even Profit Calculator"
                  subtitle="Know your exact profit per order, monthly break-even sales target, and investment payback period before spending"
                  icon={<Calculator className="size-4" />}
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busy}
                      icon={<Save className="size-3.5" />}
                      onClick={() =>
                        saveCalcScenario(
                          "unit_economics",
                          `Break-Even: ₹${sellingPrice} SP (${unitMetrics.breakEvenUnits} units/mo)`,
                          { sellingPrice, unitCost, variableCost, monthlyFixed, targetUnits, initialSetup },
                          {
                            contributionPerUnit: Math.round(unitMetrics.contribution),
                            marginPct: Number(unitMetrics.marginPctVal.toFixed(1)),
                            breakEvenUnits: unitMetrics.breakEvenUnits,
                            monthlyNetProfit: Math.round(unitMetrics.monthlyNet),
                            paybackMonths: unitMetrics.paybackMonths,
                          },
                        )
                      }
                    >
                      Save Scenario
                    </Button>
                  }
                />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Selling Price / Unit (₹)"><Input type="number" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} /></Field>
                  <Field label="Product / Material Cost (₹)"><Input type="number" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} /></Field>
                  <Field label="Marketing / Packaging / Delivery (₹)"><Input type="number" value={variableCost} onChange={(e) => setVariableCost(e.target.value)} /></Field>
                  <Field label="Monthly Fixed Costs (Rent + Staff) (₹)"><Input type="number" value={monthlyFixed} onChange={(e) => setMonthlyFixed(e.target.value)} /></Field>
                  <Field label="Target Monthly Orders / Units"><Input type="number" value={targetUnits} onChange={(e) => setTargetUnits(e.target.value)} /></Field>
                  <Field label="Initial Setup Investment (₹)"><Input type="number" value={initialSetup} onChange={(e) => setInitialSetup(e.target.value)} /></Field>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Stat
                    label="Contribution / Order"
                    value={formatMoney(unitMetrics.contribution)}
                    hint={`${unitMetrics.marginPctVal.toFixed(1)}% gross margin`}
                    tone={unitMetrics.contribution > 0 ? "green" : "rose"}
                  />
                  <Stat
                    label="Break-Even Sales"
                    value={`${unitMetrics.breakEvenUnits} units/mo`}
                    hint={`~${unitMetrics.dailyTarget} orders per day`}
                    tone="blue"
                  />
                  <Stat
                    label="Estimated Monthly Net Profit"
                    value={formatMoney(unitMetrics.monthlyNet)}
                    hint={`Revenue: ${formatMoney(unitMetrics.monthlyRev)}/mo`}
                    tone={unitMetrics.monthlyNet >= 0 ? "teal" : "rose"}
                  />
                  <Stat
                    label="Capital Payback Period"
                    value={unitMetrics.paybackMonths > 0 ? `${unitMetrics.paybackMonths} months` : "—"}
                    hint={unitMetrics.paybackMonths > 0 ? "Time to recover setup cost" : "Increase profit to break even"}
                    tone="violet"
                  />
                </div>
              </Card>

              {/* 1B: GST & Subsidy EMI side-by-side */}
              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader
                    title="India GST Calculator (CGST / SGST / IGST)"
                    subtitle="Instant GST Exclusive & Inclusive billing split"
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy}
                        onClick={() =>
                          saveCalcScenario(
                            "gst",
                            `GST ${gstRate}% (${gstMode}) on ₹${gstBaseAmount}`,
                            { amount: gstBaseAmount, gstRate, gstMode },
                            { taxable: Math.round(gstMetrics.taxable), gst: Math.round(gstMetrics.gst), total: Math.round(gstMetrics.total) },
                          )
                        }
                      >
                        Save
                      </Button>
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Amount (₹)"><Input type="number" value={gstBaseAmount} onChange={(e) => setGstBaseAmount(e.target.value)} /></Field>
                    <Field label="GST Slab">
                      <Select value={gstRate} onChange={(e) => setGstRate(e.target.value)}>
                        <option value="5">5% (Essentials)</option>
                        <option value="12">12% (Standard)</option>
                        <option value="18">18% (Services / Retail)</option>
                        <option value="28">28% (Luxury)</option>
                      </Select>
                    </Field>
                    <Field label="Calculation Mode">
                      <Select value={gstMode} onChange={(e) => setGstMode(e.target.value as "exclusive" | "inclusive")}>
                        <option value="exclusive">Add GST (+)</option>
                        <option value="inclusive">Remove GST (Incl.)</option>
                      </Select>
                    </Field>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-bg-soft p-4 text-sm">
                    <div><p className="text-xs text-muted">Taxable Value</p><p className="font-bold text-fg">{formatMoney(gstMetrics.taxable)}</p></div>
                    <div><p className="text-xs text-muted">Total GST (IGST)</p><p className="font-bold text-teal">{formatMoney(gstMetrics.gst)}</p></div>
                    <div><p className="text-xs text-muted">CGST ({Number(gstRate) / 2}%) + SGST ({Number(gstRate) / 2}%)</p><p className="font-semibold text-fg">{formatMoney(gstMetrics.cgst)} + {formatMoney(gstMetrics.sgst)}</p></div>
                    <div><p className="text-xs text-muted">Final Invoice Total</p><p className="text-lg font-extrabold text-blue">{formatMoney(gstMetrics.total)}</p></div>
                  </div>
                </Card>

                <Card>
                  <CardHeader
                    title="Govt Subsidy + Loan EMI Calculator"
                    subtitle="Estimate PMEGP / Mudra / State subsidy impact on monthly EMI"
                    action={
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busy}
                        onClick={() =>
                          saveCalcScenario(
                            "subsidy_loan",
                            `Subsidy ${subsidyPct}% on ₹${projectCost} (${loanYears}y)`,
                            { projectCost, subsidyPct, marginPct, loanRate, loanYears },
                            {
                              subsidyAmount: Math.round(subsidyMetrics.subsidyAmt),
                              effectiveLoan: Math.round(subsidyMetrics.effectiveLoan),
                              effectiveEmi: Math.round(subsidyMetrics.effectiveEmi),
                              interestSaved: Math.round(subsidyMetrics.interestSaved),
                            },
                          )
                        }
                      >
                        Save
                      </Button>
                    }
                  />
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field label="Project Cost (₹)"><Input type="number" value={projectCost} onChange={(e) => setProjectCost(e.target.value)} /></Field>
                    <Field label="Govt Subsidy (%)"><Input type="number" value={subsidyPct} onChange={(e) => setSubsidyPct(e.target.value)} /></Field>
                    <Field label="Own Margin (%)"><Input type="number" value={marginPct} onChange={(e) => setMarginPct(e.target.value)} /></Field>
                    <Field label="Interest Rate (% p.a.)"><Input type="number" step="0.1" value={loanRate} onChange={(e) => setLoanRate(e.target.value)} /></Field>
                    <Field label="Tenure (Years)"><Input type="number" value={loanYears} onChange={(e) => setLoanYears(e.target.value)} /></Field>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-bg-soft p-4 text-sm">
                    <div><p className="text-xs text-muted">Govt Subsidy Grant</p><p className="font-bold text-green">{formatMoney(subsidyMetrics.subsidyAmt)}</p></div>
                    <div><p className="text-xs text-muted">Effective Bank Loan</p><p className="font-bold text-fg">{formatMoney(subsidyMetrics.effectiveLoan)}</p></div>
                    <div><p className="text-xs text-muted">Effective Monthly EMI</p><p className="text-lg font-extrabold text-blue">{formatMoney(subsidyMetrics.effectiveEmi)}/mo</p></div>
                    <div><p className="text-xs text-muted">Extra Interest Saved</p><p className="font-bold text-teal">{formatMoney(subsidyMetrics.interestSaved)}</p></div>
                  </div>
                </Card>
              </div>

              {/* Saved Calculations */}
              {data.calcs.length > 0 && (
                <Card>
                  <CardHeader title={`Saved Business Scenarios (${data.calcs.length})`} subtitle="Compare saved pricing, GST, and loan-subsidy models" />
                  <div className="grid gap-3 md:grid-cols-2">
                    {data.calcs.map((c) => (
                      <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-line bg-bg-soft p-3.5">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge tone="teal">{c.calc_type.replace("_", " ")}</Badge>
                            <span className="text-xs text-muted">{formatDate(c.created_at)}</span>
                          </div>
                          <p className="mt-1 text-sm font-bold text-fg">{c.title}</p>
                          <p className="mt-1 text-xs text-muted">
                            {Object.entries(c.outputs)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join(" · ")}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await supabase.from("business_calculations").delete().eq("id", c.id);
                            await reload(true);
                          }}
                          className="rounded-lg p-1.5 text-muted hover:bg-rose/10 hover:text-rose"
                          aria-label="Delete scenario"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* ============================================================ TAB 2: GST INVOICES */}
          {tab === "invoices" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat label="Total Billed" value={formatMoney(invStats.billed)} hint={`${invStats.count} documents`} tone="blue" />
                <Stat label="Collected (Paid)" value={formatMoney(invStats.paid)} hint="Auto-synced to Cash-Flow" tone="green" />
                <Stat label="Pending Receivable" value={formatMoney(invStats.pending)} hint="Follow up on WhatsApp" tone="amber" />
              </div>

              <Card>
                <CardHeader
                  title="GST Invoices & Customer Quotations"
                  subtitle="Create itemized bills, send directly on WhatsApp, and 1-click sync paid revenue into your Cash-Flow Ledger"
                  action={<Button size="sm" onClick={() => setInvModal(true)} icon={<Plus className="size-4" />}>Create Invoice / Quote</Button>}
                />
                {data.invoices.length === 0 ? (
                  <EmptyState
                    icon={<Receipt className="size-5" />}
                    title="No invoices or quotations yet"
                    description="Generate your first GST invoice or quotation and share it straight to your customer's WhatsApp."
                    action={<Button size="sm" onClick={() => setInvModal(true)}>Create First Invoice</Button>}
                  />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Number &amp; Type</Th>
                        <Th>Customer</Th>
                        <Th>Subtotal + GST</Th>
                        <Th>Grand Total</Th>
                        <Th>Status</Th>
                        <Th>Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.invoices.map((inv) => (
                        <tr key={inv.id}>
                          <Td>
                            <p className="font-mono text-xs font-bold text-fg">{inv.invoice_number}</p>
                            <p className="text-[11px] uppercase text-muted">{inv.doc_type} · {formatDate(inv.issue_date)}</p>
                          </Td>
                          <Td>
                            <p className="font-semibold text-fg">{inv.customer_name}</p>
                            <p className="text-xs text-muted">{[inv.customer_phone, inv.customer_gstin].filter(Boolean).join(" · ") || "—"}</p>
                          </Td>
                          <Td className="text-xs text-muted">
                            {formatMoney(Number(inv.subtotal))} + {formatMoney(Number(inv.tax_total))} GST
                          </Td>
                          <Td className="font-bold text-fg">{formatMoney(Number(inv.grand_total))}</Td>
                          <Td><Badge tone={INV_TONE[inv.status]}>{inv.status}</Badge></Td>
                          <Td>
                            <div className="flex flex-wrap gap-1.5">
                              <Button size="sm" variant="secondary" onClick={() => shareInvoiceWhatsapp(inv)} icon={<MessageCircle className="size-3.5 text-emerald-600" />}>
                                WhatsApp
                              </Button>
                              {inv.status !== "paid" && (
                                <Button size="sm" loading={busy} onClick={() => markInvoicePaid(inv)} icon={<CheckCircle2 className="size-3.5" />}>
                                  Mark Paid
                                </Button>
                              )}
                            </div>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </Card>
            </div>
          )}

          {/* ============================================================ TAB 3: SUPPLIERS */}
          {tab === "vendors" && (
            <Card>
              <CardHeader
                title="Verified Suppliers & Procurement Directory"
                subtitle="Compare wholesale unit rates, MOQs, and delivery lead times across vendors — send order inquiries on WhatsApp"
                action={<Button size="sm" onClick={() => setVendorModal(true)} icon={<Plus className="size-4" />}>Add Supplier</Button>}
              />
              {data.vendors.length === 0 ? (
                <EmptyState
                  icon={<Package className="size-5" />}
                  title="No suppliers saved yet"
                  description="Add raw material, packaging, or wholesale suppliers to compare prices, MOQs, and lead times."
                  action={<Button size="sm" onClick={() => setVendorModal(true)}>Add First Supplier</Button>}
                />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Supplier &amp; City</Th>
                      <Th>Product / Category</Th>
                      <Th>Unit Price &amp; MOQ</Th>
                      <Th>Lead Time</Th>
                      <Th>Status</Th>
                      <Th>Contact</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.vendors.map((v) => {
                      const waDigits = cleanPhone(v.whatsapp || v.phone);
                      return (
                        <tr key={v.id}>
                          <Td>
                            <p className="font-semibold text-fg">{v.name}</p>
                            <p className="text-xs text-muted">{[v.contact_person, v.city].filter(Boolean).join(" · ") || "—"}</p>
                          </Td>
                          <Td>
                            <p className="text-xs font-medium text-fg">{v.product_supplied || "—"}</p>
                            <p className="text-[11px] text-muted">{v.category}</p>
                          </Td>
                          <Td>
                            <p className="text-xs font-bold text-fg">{v.unit_price_inr ? formatMoney(Number(v.unit_price_inr)) : "Quote pending"}</p>
                            <p className="text-[11px] text-muted">MOQ: {v.moq || "—"}</p>
                          </Td>
                          <Td className="text-xs text-muted">{v.lead_time_days ? `${v.lead_time_days} days` : "—"}</Td>
                          <Td><Badge tone={VENDOR_TONE[v.status]}>{v.status}</Badge></Td>
                          <Td>
                            {waDigits ? (
                              <a
                                href={`https://wa.me/${waDigits}?text=${encodeURIComponent(`Hi ${v.contact_person || v.name}, I am contacting from ${business?.name || tenant.name} regarding wholesale supply of ${v.product_supplied || v.category}. Please share your latest rate list & MOQ.`)}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                              >
                                <MessageCircle className="size-3.5" /> WhatsApp RFQ
                              </a>
                            ) : (
                              <span className="text-xs text-muted">No phone</span>
                            )}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              )}
            </Card>
          )}

          {/* ============================================================ TAB 4: COMPLIANCE CALENDAR */}
          {tab === "compliance" && (
            <Card>
              <CardHeader
                title="Compliance, GST & License Renewal Calendar"
                subtitle="Stay penalty-free with timely GSTR-1, GSTR-3B, FSSAI, Udyam, ITR & Loan EMI reminders"
                icon={<CalendarClock className="size-4" />}
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" loading={busy} onClick={seedIndiaMsmeCalendar} icon={<Sparkles className="size-3.5" />}>
                      Load India MSME Calendar
                    </Button>
                    <Button size="sm" onClick={() => setCompModal(true)} icon={<Plus className="size-4" />}>
                      Add Reminder
                    </Button>
                  </div>
                }
              />
              {data.reminders.length === 0 ? (
                <EmptyState
                  icon={<CalendarClock className="size-5" />}
                  title="No compliance reminders scheduled"
                  description="Tap 'Load India MSME Calendar' to automatically schedule GSTR-1, GSTR-3B, Udyam, FSSAI, ITR, and EMI checks."
                  action={<Button size="sm" loading={busy} onClick={seedIndiaMsmeCalendar}>Load India MSME Calendar</Button>}
                />
              ) : (
                <div className="space-y-2.5">
                  {data.reminders.map((r) => {
                    const isDone = r.status === "completed";
                    const daysLeft = Math.ceil((new Date(r.due_date).getTime() - nowMs) / 86400000);
                    const tone: Tone = isDone ? "green" : daysLeft < 0 ? "rose" : daysLeft <= 7 ? "amber" : "blue";
                    return (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg-soft p-3.5">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => toggleReminder(r)}
                            className="mt-1 size-4 accent-teal"
                          />
                          <div>
                            <p className={`text-sm font-bold ${isDone ? "line-through text-muted" : "text-fg"}`}>{r.title}</p>
                            <p className="text-xs text-muted">
                              Due: {formatDate(r.due_date)} · {r.category.replace("_", " ").toUpperCase()} · {r.frequency}
                              {r.notes ? ` — ${r.notes}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge tone={tone}>
                            {isDone ? "Completed" : daysLeft < 0 ? `${Math.abs(daysLeft)}d overdue` : `Due in ${daysLeft}d`}
                          </Badge>
                          {!isDone && (
                            <Link
                              href="/app/services"
                              className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-blue hover:bg-bg-soft"
                            >
                              Get CA Help →
                            </Link>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}
        </>
      )}

      {/* ============================================================ MODAL: NEW INVOICE */}
      <Modal open={invModal} onClose={() => setInvModal(false)} title="Create GST Invoice / Quotation" size="lg">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Document Type">
              <Select value={docType} onChange={(e) => setDocType(e.target.value as InvoiceRow["doc_type"])}>
                <option value="invoice">Tax Invoice (GST)</option>
                <option value="quotation">Customer Quotation</option>
                <option value="proforma">Proforma Invoice</option>
              </Select>
            </Field>
            <Field label="Customer Name *"><Input value={custName} onChange={(e) => setCustName(e.target.value)} placeholder="e.g. Sharma Traders" /></Field>
            <Field label="Customer WhatsApp / Phone"><Input value={custPhone} onChange={(e) => setCustPhone(e.target.value)} placeholder="10-digit mobile" /></Field>
            <Field label="Customer GSTIN (Optional)"><Input value={custGstin} onChange={(e) => setCustGstin(e.target.value)} placeholder="01ABCDE1234F1Z5" /></Field>
            <Field label="Due Date"><Input type="date" value={invDueDate} onChange={(e) => setInvDueDate(e.target.value)} /></Field>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Line Items</p>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setLineItems((prev) => [...prev, { description: "", qty: 1, rate: 0, gst_pct: 18 }])}
                icon={<Plus className="size-3.5" />}
              >
                Add Item
              </Button>
            </div>
            {lineItems.map((it, idx) => (
              <div key={idx} className="grid gap-2 rounded-xl border border-line bg-bg-soft p-2.5 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Input
                    value={it.description}
                    onChange={(e) => setLineItems((p) => p.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                    placeholder="Item / Service description"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    value={String(it.qty)}
                    onChange={(e) => setLineItems((p) => p.map((x, i) => (i === idx ? { ...x, qty: Number(e.target.value) || 0 } : x)))}
                    placeholder="Qty"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    type="number"
                    value={String(it.rate)}
                    onChange={(e) => setLineItems((p) => p.map((x, i) => (i === idx ? { ...x, rate: Number(e.target.value) || 0 } : x)))}
                    placeholder="Rate ₹"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    value={String(it.gst_pct)}
                    onChange={(e) => setLineItems((p) => p.map((x, i) => (i === idx ? { ...x, gst_pct: Number(e.target.value) || 0 } : x)))}
                  >
                    <option value="0">0% GST</option>
                    <option value="5">5% GST</option>
                    <option value="12">12% GST</option>
                    <option value="18">18% GST</option>
                    <option value="28">28% GST</option>
                  </Select>
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {lineItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLineItems((p) => p.filter((_, i) => i !== idx))}
                      className="rounded-lg p-1.5 text-rose hover:bg-rose/10"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-bg-soft px-4 py-3 text-sm">
            <span>Subtotal: <strong>{formatMoney(invoiceDraftTotals.subtotal)}</strong> · GST: <strong>{formatMoney(invoiceDraftTotals.tax)}</strong></span>
            <span className="text-base font-extrabold text-blue">Grand Total: {formatMoney(invoiceDraftTotals.grand)}</span>
          </div>

          <Field label="Notes / Bank & UPI Details"><Textarea rows={2} value={invNotes} onChange={(e) => setInvNotes(e.target.value)} /></Field>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setInvModal(false)}>Cancel</Button>
            <Button loading={busy} onClick={createInvoice}>Save &amp; Generate Bill</Button>
          </div>
        </div>
      </Modal>

      {/* ============================================================ MODAL: NEW SUPPLIER */}
      <Modal open={vendorModal} onClose={() => setVendorModal(false)} title="Add Supplier / Vendor">
        <div className="space-y-3">
          <Field label="Supplier / Factory Name *"><Input value={vName} onChange={(e) => setVName(e.target.value)} placeholder="e.g. Surat Textile Wholesale Hub" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category"><Input value={vCat} onChange={(e) => setVCat(e.target.value)} placeholder="Raw Material / Packaging / Apparel" /></Field>
            <Field label="City"><Input value={vCity} onChange={(e) => setVCity(e.target.value)} placeholder="e.g. Ludhiana / Delhi / Surat" /></Field>
            <Field label="Contact Person"><Input value={vPerson} onChange={(e) => setVPerson(e.target.value)} /></Field>
            <Field label="Phone / WhatsApp"><Input value={vPhone} onChange={(e) => setVPhone(e.target.value)} placeholder="10-digit mobile" /></Field>
            <Field label="Product Supplied"><Input value={vProduct} onChange={(e) => setVProduct(e.target.value)} placeholder="e.g. Cotton Kurti Sets" /></Field>
            <Field label="Unit Price (₹)"><Input type="number" value={vPrice} onChange={(e) => setVPrice(e.target.value)} /></Field>
            <Field label="MOQ (Min Order Qty)"><Input value={vMoq} onChange={(e) => setVMoq(e.target.value)} placeholder="e.g. 50 pieces" /></Field>
            <Field label="Lead Time (Days)"><Input type="number" value={vLeadDays} onChange={(e) => setVLeadDays(e.target.value)} /></Field>
          </div>
          <Field label="Status">
            <Select value={vStatus} onChange={(e) => setVStatus(e.target.value as VendorRow["status"])}>
              <option value="shortlisted">Shortlisted</option>
              <option value="verified">Verified</option>
              <option value="active">Active Supplier</option>
              <option value="paused">Paused</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setVendorModal(false)}>Cancel</Button>
            <Button loading={busy} onClick={addVendor}>Save Supplier</Button>
          </div>
        </div>
      </Modal>

      {/* ============================================================ MODAL: NEW COMPLIANCE */}
      <Modal open={compModal} onClose={() => setCompModal(false)} title="Add Compliance / Renewal Reminder">
        <div className="space-y-3">
          <Field label="Title *"><Input value={cTitle} onChange={(e) => setCTitle(e.target.value)} placeholder="e.g. GSTR-3B Monthly Return" /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Category">
              <Select value={cCat} onChange={(e) => setCCat(e.target.value as ComplianceRow["category"])}>
                <option value="gst">GST</option>
                <option value="income_tax">Income Tax</option>
                <option value="license">License / FSSAI</option>
                <option value="company">Company / ROC</option>
                <option value="loan_emi">Loan EMI</option>
                <option value="other">Other</option>
              </Select>
            </Field>
            <Field label="Due Date *"><Input type="date" value={cDue} onChange={(e) => setCDue(e.target.value)} /></Field>
            <Field label="Repeat">
              <Select value={cFreq} onChange={(e) => setCFreq(e.target.value as ComplianceRow["frequency"])}>
                <option value="once">One-time</option>
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="annual">Annual</option>
              </Select>
            </Field>
          </div>
          <Field label="Notes"><Textarea rows={2} value={cNotes} onChange={(e) => setCNotes(e.target.value)} /></Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCompModal(false)}>Cancel</Button>
            <Button loading={busy} onClick={addComplianceReminder}>Save Reminder</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
