"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
import {
  ArrowRightLeft,
  ArrowUpRight,
  Briefcase,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  IndianRupee,
  Link2,
  MapPin,
  Plus,
  Rocket,
  Search,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  Notice,
  PageHeader,
  Select,
  Stat,
  Textarea,
  type Tone,
} from "@/components/ui";
import { cn, errorMessage, formatDate, formatMoney, formatNumber, toNum } from "@/lib/utils";

type ProjectStage =
  | "enquiry"
  | "screening"
  | "discovery_call"
  | "requirements"
  | "assigned"
  | "proposal"
  | "confirmed"
  | "execution"
  | "delivery"
  | "handover"
  | "after_sales";

type ProjectPriority = "low" | "medium" | "high" | "urgent";
type PriorityTier = "P1" | "P2" | "P3" | "P4";

type DeliverableItem = {
  title: string;
  done: boolean;
};

type ClientProject = {
  id: string;
  tenant_id: string;
  lead_id: string | null;
  name: string;
  client_name: string | null;
  client_code: string | null;
  stage: ProjectStage;
  priority: ProjectPriority;
  priority_tier: PriorityTier | null;
  sla_target_hours: number | null;
  service_scope: string[] | null;
  investment_budget: number | string | null;
  target_location: string | null;
  deliverables: DeliverableItem[] | null;
  executive_id: string | null;
  value: number | string | null;
  due_date: string | null;
  requirements: string | null;
  created_at: string;
  updated_at: string;
};

type ConvertibleLead = {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  interest: string | null;
  message: string | null;
  status: "qualified" | "proposal" | "won";
  deal_value: number | string | null;
  created_at: string;
};

type DirectoryMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: string;
  status: string;
};

const STAGES: { key: ProjectStage; label: string; accent: string }[] = [
  { key: "enquiry", label: "Enquiry", accent: "bg-violet" },
  { key: "screening", label: "Screening", accent: "bg-violet" },
  { key: "discovery_call", label: "Discovery Call", accent: "bg-blue" },
  { key: "requirements", label: "Requirements", accent: "bg-blue" },
  { key: "assigned", label: "Assigned", accent: "bg-blue" },
  { key: "proposal", label: "Proposal", accent: "bg-amber" },
  { key: "confirmed", label: "Confirmed", accent: "bg-teal" },
  { key: "execution", label: "Execution", accent: "bg-teal" },
  { key: "delivery", label: "Delivery", accent: "bg-green" },
  { key: "handover", label: "Handover", accent: "bg-green" },
  { key: "after_sales", label: "After Sales", accent: "bg-green" },
];

const STAGE_INDEX = new Map<ProjectStage, number>(STAGES.map((s, idx) => [s.key, idx]));

const PRIORITY_TIERS: {
  key: PriorityTier;
  label: string;
  pillLabel: string;
  slaHours: number;
  tone: Tone;
  legacyPriority: ProjectPriority;
}[] = [
  { key: "P1", label: "P1 · Urgent (2h SLA)", pillLabel: "P1 Urgent · 2h", slaHours: 2, tone: "rose", legacyPriority: "urgent" },
  { key: "P2", label: "P2 · High (4h SLA)", pillLabel: "P2 High · 4h", slaHours: 4, tone: "amber", legacyPriority: "high" },
  { key: "P3", label: "P3 · Normal (24h SLA)", pillLabel: "P3 Normal · 24h", slaHours: 24, tone: "blue", legacyPriority: "medium" },
  { key: "P4", label: "P4 · Nurture (72h SLA)", pillLabel: "P4 Nurture · 72h", slaHours: 72, tone: "neutral", legacyPriority: "low" },
];

const PRIORITY_TIER_MAP = Object.fromEntries(PRIORITY_TIERS.map((t) => [t.key, t])) as Record<
  PriorityTier,
  (typeof PRIORITY_TIERS)[number]
>;

const SERVICE_SCOPE_OPTIONS = [
  "Validation",
  "DPR & Loan Support",
  "Setup & Launch",
  "Marketing & Growth",
  "Repayment Plan",
] as const;

const LEAD_STATUS_TONE: Record<ConvertibleLead["status"], Tone> = {
  qualified: "teal",
  proposal: "amber",
  won: "green",
};

function generateClientCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `THR-${digits}`;
}

function resolvePriorityTier(tier: string | null | undefined, legacy?: ProjectPriority): PriorityTier {
  if (tier === "P1" || tier === "P2" || tier === "P3" || tier === "P4") return tier;
  if (legacy === "urgent") return "P1";
  if (legacy === "high") return "P2";
  if (legacy === "low") return "P4";
  return "P3";
}

function parseDeliverables(raw: unknown): DeliverableItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is { title: string; done?: unknown } =>
        typeof item === "object" && item !== null && typeof (item as { title?: unknown }).title === "string",
    )
    .map((item) => ({ title: item.title, done: Boolean(item.done) }));
}

function parseServiceScope(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

function toggleScopeOption(list: string[], option: string): string[] {
  return list.includes(option) ? list.filter((x) => x !== option) : [...list, option];
}

function ServiceScopePicker({
  value,
  onChange,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5 sm:col-span-2">
      <span className="block text-xs font-medium text-muted">Service scope</span>
      <div className="flex flex-wrap gap-2">
        {SERVICE_SCOPE_OPTIONS.map((opt) => {
          const checked = value.includes(opt);
          return (
            <label
              key={opt}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition select-none",
                checked
                  ? "border-violet/60 bg-violet/12 font-medium text-fg"
                  : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="checkbox"
                disabled={disabled}
                checked={checked}
                onChange={() => onChange(toggleScopeOption(value, opt))}
                className="size-3.5 accent-violet"
              />
              <span>{opt}</span>
            </label>
          );
        })}
      </div>
    </div>
  );
}

function defaultStageForLead(status: ConvertibleLead["status"]): ProjectStage {
  if (status === "won") return "confirmed";
  if (status === "proposal") return "proposal";
  return "requirements";
}

function EditProjectModal({
  project,
  members,
  canWrite,
  onClose,
  onSaved,
}: {
  project: ClientProject;
  members: DirectoryMember[];
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { supabase, tenant } = useWorkspace();
  const toast = useToast();

  const initialTier = resolvePriorityTier(project.priority_tier, project.priority);
  const [name, setName] = useState(project.name);
  const [clientName, setClientName] = useState(project.client_name ?? "");
  const [clientCode, setClientCode] = useState(project.client_code ?? "");
  const [stage, setStage] = useState<ProjectStage>(project.stage);
  const [priorityTier, setPriorityTier] = useState<PriorityTier>(initialTier);
  const [slaTargetHours, setSlaTargetHours] = useState(
    String(project.sla_target_hours ?? PRIORITY_TIER_MAP[initialTier].slaHours),
  );
  const [serviceScope, setServiceScope] = useState<string[]>(() => parseServiceScope(project.service_scope));
  const [investmentBudget, setInvestmentBudget] = useState(
    project.investment_budget !== null && project.investment_budget !== undefined && project.investment_budget !== ""
      ? String(project.investment_budget)
      : "",
  );
  const [targetLocation, setTargetLocation] = useState(project.target_location ?? "");
  const [deliverables, setDeliverables] = useState<DeliverableItem[]>(() => parseDeliverables(project.deliverables));
  const [newDeliverable, setNewDeliverable] = useState("");
  const [executiveId, setExecutiveId] = useState(project.executive_id ?? "");
  const [value, setValue] = useState(project.value !== null ? String(project.value) : "");
  const [dueDate, setDueDate] = useState(project.due_date ?? "");
  const [requirements, setRequirements] = useState(project.requirements ?? "");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);

  const handleAddDeliverable = () => {
    const title = newDeliverable.trim();
    if (!title) return;
    setDeliverables((prev) => [...prev, { title, done: false }]);
    setNewDeliverable("");
  };

  const handleToggleDeliverable = (index: number) => {
    setDeliverables((prev) => prev.map((item, i) => (i === index ? { ...item, done: !item.done } : item)));
  };

  const handleRemoveDeliverable = (index: number) => {
    setDeliverables((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!name.trim()) {
      setFormError("Project name is required.");
      return;
    }
    if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      setFormError("Project value must be a valid non-negative number.");
      return;
    }
    if (investmentBudget !== "" && (!Number.isFinite(Number(investmentBudget)) || Number(investmentBudget) < 0)) {
      setFormError("Investment budget must be a valid non-negative number.");
      return;
    }
    const parsedSla = Number(slaTargetHours);
    if (!Number.isFinite(parsedSla) || parsedSla < 1) {
      setFormError("SLA target hours must be at least 1 hour.");
      return;
    }

    const cleanedDeliverables = deliverables
      .map((d) => ({ title: d.title.trim(), done: d.done }))
      .filter((d) => d.title.length > 0);
    const tierMeta = PRIORITY_TIER_MAP[priorityTier];

    setSaving(true);
    setFormError(null);
    try {
      const { error } = await supabase
        .from("client_projects")
        .update({
          name: name.trim(),
          client_name: clientName.trim() || null,
          client_code: clientCode.trim() || generateClientCode(),
          stage,
          priority: tierMeta.legacyPriority,
          priority_tier: priorityTier,
          sla_target_hours: Math.round(parsedSla),
          service_scope: serviceScope,
          investment_budget: investmentBudget !== "" ? Number(investmentBudget) : null,
          target_location: targetLocation.trim() || null,
          deliverables: cleanedDeliverables,
          executive_id: executiveId || null,
          value: value !== "" ? Number(value) : null,
          due_date: dueDate || null,
          requirements: requirements.trim() || null,
        })
        .eq("id", project.id)
        .eq("tenant_id", tenant.id);

      if (error) throw new Error(error.message);
      toast("success", "Client project updated.");
      onClose();
      await onSaved();
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!canWrite) return;
    setDeleting(true);
    try {
      const { error } = await supabase
        .from("client_projects")
        .delete()
        .eq("id", project.id)
        .eq("tenant_id", tenant.id);
      if (error) throw new Error(error.message);
      toast("success", `Project "${project.name}" deleted.`);
      onClose();
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Client Project Details"
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div>
            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <Button variant="danger" size="sm" loading={deleting} onClick={handleDelete} disabled={!canWrite}>
                  Confirm delete
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)} disabled={deleting}>
                  Keep
                </Button>
              </div>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="size-3.5 text-rose" />}
                onClick={() => setConfirmDelete(true)}
                disabled={!canWrite}
                className="text-rose hover:bg-rose/10 hover:text-rose"
              >
                Delete project
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving || deleting}>
              Cancel
            </Button>
            <Button type="submit" form="edit-project-form" loading={saving} disabled={!canWrite || deleting}>
              Save changes
            </Button>
          </div>
        </div>
      }
    >
      <form id="edit-project-form" onSubmit={handleSave} className="space-y-4">
        {formError && <ErrorState message={formError} />}

        {project.lead_id && (
          <div className="flex items-center justify-between rounded-xl border border-line bg-bg-soft px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 text-muted">
              <Link2 className="size-3.5 text-teal" />
              Linked to CRM lead
            </span>
            <Link
              href={`/app/leads?lead=${project.lead_id}`}
              className="inline-flex items-center gap-1 font-medium text-violet hover:underline"
            >
              Inspect lead <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Project name *" className="sm:col-span-2">
            <Input required disabled={!canWrite} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Client name">
            <Input disabled={!canWrite} value={clientName} onChange={(e) => setClientName(e.target.value)} />
          </Field>
          <Field label="Client code" hint="Auto-generated (THR-XXXX) if left blank">
            <Input
              disabled={!canWrite}
              placeholder="e.g. THR-4821"
              value={clientCode}
              onChange={(e) => setClientCode(e.target.value)}
            />
          </Field>
          <Field label="Stage">
            <Select disabled={!canWrite} value={stage} onChange={(e) => setStage(e.target.value as ProjectStage)}>
              {STAGES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority tier (SLA queue)">
            <Select
              disabled={!canWrite}
              value={priorityTier}
              onChange={(e) => {
                const next = e.target.value as PriorityTier;
                setPriorityTier(next);
                setSlaTargetHours(String(PRIORITY_TIER_MAP[next].slaHours));
              }}
            >
              {PRIORITY_TIERS.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="SLA target (hours)">
            <Input
              type="number"
              min="1"
              step="1"
              disabled={!canWrite}
              value={slaTargetHours}
              onChange={(e) => setSlaTargetHours(e.target.value)}
            />
          </Field>
          <Field label="Assigned executive">
            <Select disabled={!canWrite} value={executiveId} onChange={(e) => setExecutiveId(e.target.value)}>
              <option value="">Unassigned</option>
              {activeMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.full_name || m.email} ({m.role})
                </option>
              ))}
            </Select>
          </Field>
          <Field label={`Project value (${tenant.default_currency})`}>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </Field>
          <Field label={`Investment budget (${tenant.default_currency})`}>
            <Input
              type="number"
              min="0"
              step="0.01"
              disabled={!canWrite}
              placeholder="Client capital budget"
              value={investmentBudget}
              onChange={(e) => setInvestmentBudget(e.target.value)}
            />
          </Field>
          <Field label="Target location">
            <Input
              disabled={!canWrite}
              placeholder="e.g. Pune, Maharashtra"
              value={targetLocation}
              onChange={(e) => setTargetLocation(e.target.value)}
            />
          </Field>
          <Field label="Target due date">
            <Input type="date" disabled={!canWrite} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>

          <ServiceScopePicker value={serviceScope} onChange={setServiceScope} disabled={!canWrite} />

          <Field label="Requirements & delivery scope" className="sm:col-span-2">
            <Textarea
              rows={3}
              disabled={!canWrite}
              placeholder="Outline client scope, milestones, deliverables, and handover criteria..."
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
            />
          </Field>

          {/* Editable Deliverables JSONB Checklist */}
          <div className="space-y-2.5 rounded-xl border border-line bg-bg-soft p-3.5 sm:col-span-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-fg">
                <CheckSquare className="size-3.5 text-teal" />
                Deliverables checklist
              </span>
              <Badge tone={deliverables.length > 0 && deliverables.every((d) => d.done) ? "green" : "neutral"}>
                {deliverables.filter((d) => d.done).length} / {deliverables.length} done
              </Badge>
            </div>

            {deliverables.length === 0 ? (
              <p className="text-xs text-muted">No deliverables added yet. Add concrete milestones below.</p>
            ) : (
              <ul className="space-y-1.5">
                {deliverables.map((item, idx) => (
                  <li
                    key={`${idx}-${item.title}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs"
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={item.done}
                        onChange={() => handleToggleDeliverable(idx)}
                        className="size-3.5 shrink-0 accent-violet"
                      />
                      <span className={cn("truncate text-fg", item.done && "line-through text-muted")}>
                        {item.title}
                      </span>
                    </label>
                    {canWrite && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDeliverable(idx)}
                        aria-label={`Remove deliverable ${item.title}`}
                        className="rounded p-1 text-muted transition hover:bg-surface-2 hover:text-rose"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {canWrite && (
              <div className="flex gap-2">
                <Input
                  value={newDeliverable}
                  onChange={(e) => setNewDeliverable(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddDeliverable();
                    }
                  }}
                  placeholder="Add deliverable (e.g. Final DPR PDF, Udyam certificate)…"
                  className="h-9 py-1 text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  icon={<Plus className="size-3.5" />}
                  disabled={!newDeliverable.trim()}
                  onClick={handleAddDeliverable}
                >
                  Add
                </Button>
              </div>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}

function ConvertLeadModal({
  open,
  onClose,
  leads,
  linkedLeadIds,
  members,
  canWrite,
  onConverted,
}: {
  open: boolean;
  onClose: () => void;
  leads: ConvertibleLead[];
  linkedLeadIds: Set<string>;
  members: DirectoryMember[];
  canWrite: boolean;
  onConverted: () => Promise<void>;
}) {
  const { supabase, tenant, user } = useWorkspace();
  const toast = useToast();

  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientCode, setClientCode] = useState("");
  const [stage, setStage] = useState<ProjectStage>("proposal");
  const [priorityTier, setPriorityTier] = useState<PriorityTier>("P3");
  const [slaTargetHours, setSlaTargetHours] = useState("24");
  const [serviceScope, setServiceScope] = useState<string[]>([]);
  const [investmentBudget, setInvestmentBudget] = useState("");
  const [targetLocation, setTargetLocation] = useState("");
  const [executiveId, setExecutiveId] = useState("");
  const [value, setValue] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [requirements, setRequirements] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);

  const handleSelectLead = (lead: ConvertibleLead) => {
    setSelectedLeadId(lead.id);
    setName(`${lead.full_name} — ${lead.interest || "Client Delivery"}`);
    setClientName(lead.full_name);
    setClientCode("");
    setStage(defaultStageForLead(lead.status));
    setValue(lead.deal_value !== null ? String(lead.deal_value) : "");
    setTargetLocation(lead.city ?? "");
    setRequirements(lead.message ?? "");
    setFormError(null);
  };

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    if (!selectedLeadId) {
      setFormError("Please select a qualified, proposal, or won lead to convert.");
      return;
    }
    if (!name.trim()) {
      setFormError("Project name is required.");
      return;
    }
    if (value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)) {
      setFormError("Project value must be a valid non-negative number.");
      return;
    }
    if (investmentBudget !== "" && (!Number.isFinite(Number(investmentBudget)) || Number(investmentBudget) < 0)) {
      setFormError("Investment budget must be a valid non-negative number.");
      return;
    }
    const parsedSla = Number(slaTargetHours);
    if (!Number.isFinite(parsedSla) || parsedSla < 1) {
      setFormError("SLA target hours must be at least 1 hour.");
      return;
    }

    const tierMeta = PRIORITY_TIER_MAP[priorityTier];
    setSaving(true);
    setFormError(null);
    try {
      const { error: insErr } = await supabase.from("client_projects").insert({
        tenant_id: tenant.id,
        lead_id: selectedLeadId,
        name: name.trim(),
        client_name: clientName.trim() || null,
        client_code: clientCode.trim() || generateClientCode(),
        stage,
        priority: tierMeta.legacyPriority,
        priority_tier: priorityTier,
        sla_target_hours: Math.round(parsedSla),
        service_scope: serviceScope,
        investment_budget: investmentBudget !== "" ? Number(investmentBudget) : null,
        target_location: targetLocation.trim() || null,
        deliverables: [],
        executive_id: executiveId || null,
        value: value !== "" ? Number(value) : null,
        due_date: dueDate || null,
        requirements: requirements.trim() || null,
      });

      if (insErr) throw new Error(insErr.message);

      await supabase.from("lead_events").insert({
        tenant_id: tenant.id,
        lead_id: selectedLeadId,
        event_type: "converted_to_project",
        note: `Converted to Lead-to-Launch project "${name.trim()}" (${stage.replace("_", " ")})`,
        actor_id: user.id,
      });

      toast("success", `Lead converted into project "${name.trim()}".`);
      onClose();
      await onConverted();
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Convert CRM Lead to Client Project"
      size="lg"
      footer={
        leads.length > 0 ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="convert-lead-form" loading={saving} disabled={!canWrite || !selectedLeadId}>
              Create linked project
            </Button>
          </>
        ) : undefined
      }
    >
      {leads.length === 0 ? (
        <EmptyState
          icon={<ArrowRightLeft className="size-5" />}
          title="No qualified, proposal, or won leads available"
          description="Move a lead to Qualified, Proposal, or Won in Lead Intelligence before converting it into a Lead-to-Launch client project."
          action={
            <Link href="/app/leads">
              <Button variant="secondary">Open Lead Intelligence</Button>
            </Link>
          }
        />
      ) : (
        <form id="convert-lead-form" onSubmit={handleConvert} className="space-y-4">
          {formError && <ErrorState message={formError} />}

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">1. Choose a real lead (Qualified / Proposal / Won)</p>
            <div className="scrollbar-thin max-h-48 space-y-2 overflow-y-auto pr-1">
              {leads.map((lead) => {
                const selected = selectedLeadId === lead.id;
                const alreadyLinked = linkedLeadIds.has(lead.id);
                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => handleSelectLead(lead)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition",
                      selected
                        ? "border-violet bg-violet/12"
                        : "border-line bg-bg-soft hover:border-line-strong hover:bg-surface-2",
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium text-fg">{lead.full_name}</span>
                        <Badge tone={LEAD_STATUS_TONE[lead.status]}>{lead.status}</Badge>
                        {alreadyLinked && <Badge tone="neutral">Already has project</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {[lead.interest, lead.email, lead.phone].filter(Boolean).join(" · ") || "No extra details"}
                      </p>
                    </div>
                    <span className="shrink-0 font-display text-sm font-semibold text-teal">
                      {formatMoney(lead.deal_value, tenant.default_currency)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedLeadId && (
            <div className="space-y-4 border-t border-line pt-4">
              <p className="text-xs font-medium text-muted">2. Confirm project details</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Project name *" className="sm:col-span-2">
                  <Input required value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Client name">
                  <Input value={clientName} onChange={(e) => setClientName(e.target.value)} />
                </Field>
                <Field label="Client code" hint="Auto-generated (THR-XXXX) if blank">
                  <Input
                    placeholder="Auto-generated if blank"
                    value={clientCode}
                    onChange={(e) => setClientCode(e.target.value)}
                  />
                </Field>
                <Field label="Initial stage">
                  <Select value={stage} onChange={(e) => setStage(e.target.value as ProjectStage)}>
                    {STAGES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Priority tier (SLA queue)">
                  <Select
                    value={priorityTier}
                    onChange={(e) => {
                      const next = e.target.value as PriorityTier;
                      setPriorityTier(next);
                      setSlaTargetHours(String(PRIORITY_TIER_MAP[next].slaHours));
                    }}
                  >
                    {PRIORITY_TIERS.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="SLA target (hours)">
                  <Input
                    type="number"
                    min="1"
                    step="1"
                    value={slaTargetHours}
                    onChange={(e) => setSlaTargetHours(e.target.value)}
                  />
                </Field>
                <Field label="Assigned executive">
                  <Select value={executiveId} onChange={(e) => setExecutiveId(e.target.value)}>
                    <option value="">Unassigned</option>
                    {activeMembers.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.full_name || m.email} ({m.role})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={`Value (${tenant.default_currency})`}>
                  <Input type="number" min="0" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
                </Field>
                <Field label={`Investment budget (${tenant.default_currency})`}>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Client capital budget"
                    value={investmentBudget}
                    onChange={(e) => setInvestmentBudget(e.target.value)}
                  />
                </Field>
                <Field label="Target location">
                  <Input
                    placeholder="e.g. Jaipur, Rajasthan"
                    value={targetLocation}
                    onChange={(e) => setTargetLocation(e.target.value)}
                  />
                </Field>
                <Field label="Due date">
                  <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </Field>
                <ServiceScopePicker value={serviceScope} onChange={setServiceScope} />
                <Field label="Requirements" className="sm:col-span-2">
                  <Textarea rows={3} value={requirements} onChange={(e) => setRequirements(e.target.value)} />
                </Field>
              </div>
            </div>
          )}
        </form>
      )}
    </Modal>
  );
}

type NewProjectForm = {
  name: string;
  client_name: string;
  client_code: string;
  stage: ProjectStage;
  priority_tier: PriorityTier;
  sla_target_hours: string;
  service_scope: string[];
  investment_budget: string;
  target_location: string;
  executive_id: string;
  value: string;
  due_date: string;
  requirements: string;
};

const EMPTY_PROJECT: NewProjectForm = {
  name: "",
  client_name: "",
  client_code: "",
  stage: "enquiry",
  priority_tier: "P3",
  sla_target_hours: "24",
  service_scope: [],
  investment_budget: "",
  target_location: "",
  executive_id: "",
  value: "",
  due_date: "",
  requirements: "",
};

export default function ClientsPage() {
  const { supabase, tenant, can } = useWorkspace();
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [tierFilter, setTierFilter] = useState<"all" | PriorityTier>("all");
  const [execFilter, setExecFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ClientProject | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);

  const [form, setForm] = useState<NewProjectForm>(EMPTY_PROJECT);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync(async () => {
    const [projectsRes, dirRes, leadsRes] = await Promise.all([
      supabase
        .from("client_projects")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("updated_at", { ascending: false }),
      supabase.rpc("tenant_directory", { p_tenant: tenant.id }),
      supabase
        .from("leads")
        .select("id, full_name, email, phone, city, interest, message, status, deal_value, created_at")
        .eq("tenant_id", tenant.id)
        .in("status", ["qualified", "proposal", "won"])
        .order("created_at", { ascending: false }),
    ]);

    const projects = must<ClientProject[]>(projectsRes) ?? [];
    const members = (dirRes.data as DirectoryMember[] | null) ?? [];
    const convertibleLeads = must<ConvertibleLead[]>(leadsRes) ?? [];
    return { projects, members, convertibleLeads, fetchedDateIso: new Date().toISOString().slice(0, 10) };
  }, [tenant.id]);

  const projects = useMemo(() => data?.projects ?? [], [data]);
  const members = useMemo(() => data?.members ?? [], [data]);
  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);
  const convertibleLeads = useMemo(() => data?.convertibleLeads ?? [], [data]);
  const todayIso = data?.fetchedDateIso ?? "";

  const memberMap = useMemo(() => {
    const map = new Map<string, DirectoryMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const linkedLeadIds = useMemo(() => {
    const set = new Set<string>();
    for (const p of projects) {
      if (p.lead_id) set.add(p.lead_id);
    }
    return set;
  }, [projects]);

  const tierCounts = useMemo(() => {
    const counts: Record<"all" | PriorityTier, number> = { all: projects.length, P1: 0, P2: 0, P3: 0, P4: 0 };
    for (const p of projects) {
      counts[resolvePriorityTier(p.priority_tier, p.priority)] += 1;
    }
    return counts;
  }, [projects]);

  const executiveWorkload = useMemo(() => {
    const map = new Map<
      string,
      { userId: string; name: string; role: string | null; activeCount: number; urgentCount: number }
    >();
    for (const p of projects) {
      if (!p.executive_id) continue;
      const member = memberMap.get(p.executive_id);
      const entry = map.get(p.executive_id) ?? {
        userId: p.executive_id,
        name: member ? member.full_name || member.email : "Assigned executive",
        role: member?.role ?? null,
        activeCount: 0,
        urgentCount: 0,
      };
      entry.activeCount += 1;
      const tier = resolvePriorityTier(p.priority_tier, p.priority);
      if (tier === "P1" || tier === "P2") entry.urgentCount += 1;
      map.set(p.executive_id, entry);
    }
    return Array.from(map.values()).sort((a, b) => b.activeCount - a.activeCount || a.name.localeCompare(b.name));
  }, [projects, memberMap]);

  const effectiveExecFilter =
    execFilter === "all" || executiveWorkload.some((e) => e.userId === execFilter) ? execFilter : "all";

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const tier = resolvePriorityTier(p.priority_tier, p.priority);
      if (tierFilter !== "all" && tier !== tierFilter) return false;
      if (effectiveExecFilter !== "all" && p.executive_id !== effectiveExecFilter) return false;
      if (!q) return true;
      const exec = p.executive_id ? memberMap.get(p.executive_id) : null;
      const scopes = parseServiceScope(p.service_scope).join(" ");
      return [p.name, p.client_name, p.client_code, p.target_location, scopes, p.requirements, exec?.full_name, exec?.email]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [projects, tierFilter, effectiveExecFilter, query, memberMap]);

  const projectsByStage = useMemo(() => {
    const map = new Map<ProjectStage, { items: ClientProject[]; sum: number }>();
    for (const s of STAGES) map.set(s.key, { items: [], sum: 0 });
    for (const p of filteredProjects) {
      const bucket = map.get(p.stage);
      if (bucket) {
        bucket.items.push(p);
        if (p.value !== null) bucket.sum += toNum(p.value);
      }
    }
    return map;
  }, [filteredProjects]);

  const summary = useMemo(() => {
    let totalValue = 0;
    let inDelivery = 0;
    let highPriority = 0;
    for (const p of projects) {
      if (p.value !== null) totalValue += toNum(p.value);
      if (p.stage === "confirmed" || p.stage === "execution" || p.stage === "delivery") inDelivery += 1;
      const tier = resolvePriorityTier(p.priority_tier, p.priority);
      if (tier === "P1" || tier === "P2") highPriority += 1;
    }
    return { totalValue, inDelivery, highPriority };
  }, [projects]);

  const handleMoveStage = async (project: ClientProject, delta: -1 | 1) => {
    if (!can.write) return;
    const idx = STAGE_INDEX.get(project.stage);
    if (idx === undefined) return;
    const nextStage = STAGES[idx + delta];
    if (!nextStage) return;

    setMovingId(project.id);
    try {
      const { error: updErr } = await supabase
        .from("client_projects")
        .update({ stage: nextStage.key })
        .eq("id", project.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);
      toast("success", `Moved "${project.name}" to ${nextStage.label}.`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setMovingId(null);
    }
  };

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!can.write) return;
    if (!form.name.trim()) {
      setFormError("Project name is required.");
      return;
    }
    if (form.value !== "" && (!Number.isFinite(Number(form.value)) || Number(form.value) < 0)) {
      setFormError("Value must be a valid non-negative number.");
      return;
    }
    if (
      form.investment_budget !== "" &&
      (!Number.isFinite(Number(form.investment_budget)) || Number(form.investment_budget) < 0)
    ) {
      setFormError("Investment budget must be a valid non-negative number.");
      return;
    }
    const parsedSla = Number(form.sla_target_hours);
    if (!Number.isFinite(parsedSla) || parsedSla < 1) {
      setFormError("SLA target hours must be at least 1 hour.");
      return;
    }

    const tierMeta = PRIORITY_TIER_MAP[form.priority_tier];
    setSaving(true);
    setFormError(null);
    try {
      const { error: insErr } = await supabase.from("client_projects").insert({
        tenant_id: tenant.id,
        name: form.name.trim(),
        client_name: form.client_name.trim() || null,
        client_code: form.client_code.trim() || generateClientCode(),
        stage: form.stage,
        priority: tierMeta.legacyPriority,
        priority_tier: form.priority_tier,
        sla_target_hours: Math.round(parsedSla),
        service_scope: form.service_scope,
        investment_budget: form.investment_budget !== "" ? Number(form.investment_budget) : null,
        target_location: form.target_location.trim() || null,
        deliverables: [],
        executive_id: form.executive_id || null,
        value: form.value !== "" ? Number(form.value) : null,
        due_date: form.due_date || null,
        requirements: form.requirements.trim() || null,
      });
      if (insErr) throw new Error(insErr.message);
      toast("success", `Client project "${form.name.trim()}" created.`);
      setCreateOpen(false);
      setForm(EMPTY_PROJECT);
      await reload(true);
    } catch (err) {
      const msg = errorMessage(err);
      setFormError(msg);
      toast("error", msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Growth Engine · Delivery Operations"
        title="Lead-to-Launch Operations"
        description="Track client engagements across all 11 stages from initial enquiry through discovery, proposal, execution, handover, and after-sales."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<ArrowRightLeft className="size-4" />}
              onClick={() => setConvertOpen(true)}
              disabled={!can.write}
            >
              Convert lead ({convertibleLeads.length})
            </Button>
            <Button
              icon={<Plus className="size-4" />}
              onClick={() => {
                setForm(EMPTY_PROJECT);
                setFormError(null);
                setCreateOpen(true);
              }}
              disabled={!can.write}
            >
              New client project
            </Button>
          </>
        }
      />

      {loading && <LoadingBlock rows={6} />}
      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {!loading && !error && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Active projects"
              value={formatNumber(projects.length)}
              hint="Across 11 operational stages"
              icon={<Briefcase className="size-4" />}
              tone="violet"
            />
            <Stat
              label="Total pipeline value"
              value={formatMoney(summary.totalValue, tenant.default_currency)}
              hint="Sum of recorded project values"
              icon={<IndianRupee className="size-4" />}
              tone="teal"
            />
            <Stat
              label="Confirmed & in delivery"
              value={formatNumber(summary.inDelivery)}
              hint="Confirmed, execution & delivery"
              icon={<Rocket className="size-4" />}
              tone="blue"
            />
            <Stat
              label="P1 / P2 SLA queue"
              value={formatNumber(summary.highPriority)}
              hint="Urgent (2h) & High (4h) priority"
              icon={<Flame className="size-4" />}
              tone={summary.highPriority > 0 ? "amber" : "green"}
            />
          </div>

          {projects.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="size-5" />}
              title="No client projects yet"
              description="Start a new client engagement directly or convert a qualified, proposal, or won lead from Lead Intelligence into your 11-stage workflow."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    icon={<Plus className="size-4" />}
                    onClick={() => {
                      setForm(EMPTY_PROJECT);
                      setFormError(null);
                      setCreateOpen(true);
                    }}
                    disabled={!can.write}
                  >
                    New client project
                  </Button>
                  <Button
                    variant="secondary"
                    icon={<ArrowRightLeft className="size-4" />}
                    onClick={() => setConvertOpen(true)}
                    disabled={!can.write}
                  >
                    Convert lead
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="space-y-4">
              {/* Filter toolbar + P1-P4 Priority Filter pill bar */}
              <div className="space-y-3">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  {/* P1-P4 Priority Filter Pills */}
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by P1-P4 priority tier">
                    <button
                      type="button"
                      onClick={() => setTierFilter("all")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                        tierFilter === "all"
                          ? "border-violet bg-violet/15 text-fg"
                          : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                      )}
                    >
                      All tiers
                      <span className="rounded-md bg-bg px-1.5 py-0.5 text-[10px] text-muted">{tierCounts.all}</span>
                    </button>
                    {PRIORITY_TIERS.map((tier) => {
                      const active = tierFilter === tier.key;
                      const activeTone =
                        tier.key === "P1"
                          ? "border-rose bg-rose/15 text-rose"
                          : tier.key === "P2"
                            ? "border-amber bg-amber/15 text-amber"
                            : tier.key === "P3"
                              ? "border-blue bg-blue/15 text-blue"
                              : "border-line-strong bg-surface-2 text-fg";
                      return (
                        <button
                          key={tier.key}
                          type="button"
                          onClick={() => setTierFilter(active ? "all" : tier.key)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                            active ? activeTone : "border-line bg-bg-soft text-muted hover:border-line-strong hover:text-fg",
                          )}
                        >
                          {tier.pillLabel}
                          <span className="rounded-md bg-bg/80 px-1.5 py-0.5 text-[10px] text-muted">
                            {tierCounts[tier.key]}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative w-full lg:max-w-xs">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <Input
                      placeholder="Search code, client, location, scope…"
                      className="pl-9"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                </div>

                {/* Compact Executive Workload Summary Strip */}
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-2.5">
                  <div className="mr-1 flex items-center gap-1.5 text-xs font-semibold text-fg">
                    <Users className="size-3.5 text-violet" />
                    <span>Executive Workload</span>
                  </div>

                  {executiveWorkload.length === 0 ? (
                    <span className="text-xs text-muted">
                      No executives assigned to active projects yet.
                    </span>
                  ) : (
                    <>
                      {executiveWorkload.map((item) => {
                        const selected = effectiveExecFilter === item.userId;
                        return (
                          <button
                            key={item.userId}
                            type="button"
                            onClick={() => setExecFilter(selected ? "all" : item.userId)}
                            className={cn(
                              "inline-flex items-center gap-2 rounded-xl border px-2.5 py-1 text-xs transition",
                              selected
                                ? "border-violet bg-violet/15 text-fg"
                                : "border-line bg-bg-soft text-fg hover:border-line-strong",
                            )}
                          >
                            <span className="max-w-[140px] truncate font-medium">{item.name}</span>
                            <Badge tone="teal">{item.activeCount} active</Badge>
                            {item.urgentCount > 0 && <Badge tone="rose">{item.urgentCount} P1/P2</Badge>}
                          </button>
                        );
                      })}
                      {effectiveExecFilter !== "all" && (
                        <button
                          type="button"
                          onClick={() => setExecFilter("all")}
                          className="ml-auto text-xs font-medium text-violet hover:underline"
                        >
                          Show all executives
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {!can.write && (
                <Notice tone="blue">
                  You have read-only access in this workspace. Stage moves and edits are disabled.
                </Notice>
              )}

              {/* 11-Stage Horizontal Scrollable Kanban */}
              <div className="scrollbar-thin -mx-4 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
                <div className="flex w-max items-start gap-3">
                  {STAGES.map((stage, stageIdx) => {
                    const bucket = projectsByStage.get(stage.key) ?? { items: [], sum: 0 };
                    return (
                      <section
                        key={stage.key}
                        className="flex w-[280px] shrink-0 flex-col rounded-2xl border border-line bg-bg-soft/75"
                      >
                        {/* Column header */}
                        <div className="border-b border-line px-3.5 py-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className={cn("size-2 shrink-0 rounded-full", stage.accent)} />
                              <h2 className="truncate font-display text-sm font-semibold text-fg">{stage.label}</h2>
                            </div>
                            <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                              {bucket.items.length}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted">
                            Value:{" "}
                            <span className="font-medium text-fg">
                              {bucket.sum > 0 ? formatMoney(bucket.sum, tenant.default_currency, true) : "—"}
                            </span>
                          </p>
                        </div>

                        {/* Cards */}
                        <div className="space-y-2.5 p-2.5">
                          {bucket.items.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[11px] text-muted/80">
                              No projects in {stage.label.toLowerCase()}
                            </p>
                          ) : (
                            bucket.items.map((proj) => {
                              const exec = proj.executive_id ? memberMap.get(proj.executive_id) : null;
                              const tier = resolvePriorityTier(proj.priority_tier, proj.priority);
                              const tierMeta = PRIORITY_TIER_MAP[tier];
                              const slaHours = proj.sla_target_hours ?? tierMeta.slaHours;
                              const scopes = parseServiceScope(proj.service_scope);
                              const delivs = parseDeliverables(proj.deliverables);
                              const delivsDone = delivs.filter((d) => d.done).length;
                              const isOverdue =
                                Boolean(proj.due_date && todayIso && proj.due_date < todayIso) &&
                                proj.stage !== "handover" &&
                                proj.stage !== "after_sales";
                              const busy = movingId === proj.id;

                              return (
                                <div
                                  key={proj.id}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => setEditingProject(proj)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                      e.preventDefault();
                                      setEditingProject(proj);
                                    }
                                  }}
                                  className="card cursor-pointer space-y-2.5 p-3.5 text-left transition hover:border-line-strong"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      {proj.client_code && (
                                        <span className="mb-1 inline-block rounded-md border border-line bg-bg-soft px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
                                          {proj.client_code}
                                        </span>
                                      )}
                                      <p className="truncate font-display text-sm font-semibold text-fg">{proj.name}</p>
                                      {proj.client_name && (
                                        <p className="mt-0.5 truncate text-xs text-muted">{proj.client_name}</p>
                                      )}
                                    </div>
                                    <Badge tone={tierMeta.tone} className="shrink-0">
                                      <Clock className="size-2.5" />
                                      {tier} · {slaHours}h
                                    </Badge>
                                  </div>

                                  {scopes.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                      {scopes.slice(0, 3).map((s) => (
                                        <span
                                          key={s}
                                          className="rounded-md border border-violet/20 bg-violet/8 px-1.5 py-0.5 text-[10px] font-medium text-violet"
                                        >
                                          {s}
                                        </span>
                                      ))}
                                      {scopes.length > 3 && (
                                        <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                                          +{scopes.length - 3}
                                        </span>
                                      )}
                                    </div>
                                  )}

                                  <div className="space-y-1 text-[11px] text-muted">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="inline-flex min-w-0 items-center gap-1.5">
                                        <User className="size-3 shrink-0 text-violet" />
                                        <span className="truncate">
                                          {exec ? exec.full_name || exec.email : "Unassigned"}
                                        </span>
                                      </span>
                                      {proj.value !== null && (
                                        <span className="shrink-0 font-semibold text-teal">
                                          {formatMoney(proj.value, tenant.default_currency, true)}
                                        </span>
                                      )}
                                    </div>

                                    {(proj.target_location || proj.investment_budget !== null) && (
                                      <div className="flex items-center justify-between gap-2">
                                        {proj.target_location ? (
                                          <span className="inline-flex min-w-0 items-center gap-1.5">
                                            <MapPin className="size-3 shrink-0 text-blue" />
                                            <span className="truncate">{proj.target_location}</span>
                                          </span>
                                        ) : (
                                          <span />
                                        )}
                                        {proj.investment_budget !== null && proj.investment_budget !== "" && (
                                          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-muted" title="Client investment budget">
                                            <Wallet className="size-2.5 text-amber" />
                                            {formatMoney(proj.investment_budget, tenant.default_currency, true)}
                                          </span>
                                        )}
                                      </div>
                                    )}

                                    <div className="flex items-center justify-between gap-2">
                                      <span
                                        className={cn(
                                          "inline-flex items-center gap-1.5",
                                          isOverdue && "font-medium text-rose",
                                        )}
                                      >
                                        <Calendar className="size-3 shrink-0" />
                                        {proj.due_date ? formatDate(proj.due_date) : "No due date"}
                                      </span>
                                      <div className="flex items-center gap-2">
                                        {delivs.length > 0 && (
                                          <span
                                            className={cn(
                                              "inline-flex items-center gap-1 text-[10px] font-medium",
                                              delivsDone === delivs.length ? "text-green" : "text-teal",
                                            )}
                                          >
                                            <CheckSquare className="size-3" />
                                            {delivsDone}/{delivs.length}
                                          </span>
                                        )}
                                        {proj.lead_id && (
                                          <span className="inline-flex items-center gap-1 text-[10px] text-blue">
                                            <Link2 className="size-3" /> Lead
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  {/* Quick stage movement buttons */}
                                  <div className="flex items-center justify-between gap-1.5 border-t border-line pt-2">
                                    <button
                                      type="button"
                                      disabled={!can.write || stageIdx === 0 || busy}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleMoveStage(proj, -1);
                                      }}
                                      aria-label={`Move ${proj.name} back`}
                                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-bg-soft py-1 text-[11px] font-medium text-muted transition hover:border-line-strong hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
                                    >
                                      <ChevronLeft className="size-3.5" /> Back
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!can.write || stageIdx === STAGES.length - 1 || busy}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleMoveStage(proj, 1);
                                      }}
                                      aria-label={`Move ${proj.name} forward`}
                                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-line bg-bg-soft py-1 text-[11px] font-medium text-fg transition hover:border-violet/50 hover:text-violet disabled:cursor-not-allowed disabled:opacity-35"
                                    >
                                      Forward <ChevronRight className="size-3.5" />
                                    </button>
                                  </div>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* New Client Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New client project"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="create-project-form" loading={saving} disabled={!can.write}>
              Create project
            </Button>
          </>
        }
      >
        <form id="create-project-form" onSubmit={handleCreateProject} className="space-y-4">
          {formError && <ErrorState message={formError} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Project name *" className="sm:col-span-2">
              <Input
                required
                placeholder="e.g. Retail Store Branding & POS Rollout"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </Field>
            <Field label="Client name">
              <Input
                placeholder="e.g. Meera Foods Pvt Ltd"
                value={form.client_name}
                onChange={(e) => setForm((f) => ({ ...f, client_name: e.target.value }))}
              />
            </Field>
            <Field label="Client code" hint="Auto-generated (THR-XXXX) if blank">
              <Input
                placeholder="e.g. THR-4821"
                value={form.client_code}
                onChange={(e) => setForm((f) => ({ ...f, client_code: e.target.value }))}
              />
            </Field>
            <Field label="Stage">
              <Select
                value={form.stage}
                onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as ProjectStage }))}
              >
                {STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Priority tier (SLA queue)">
              <Select
                value={form.priority_tier}
                onChange={(e) => {
                  const next = e.target.value as PriorityTier;
                  setForm((f) => ({
                    ...f,
                    priority_tier: next,
                    sla_target_hours: String(PRIORITY_TIER_MAP[next].slaHours),
                  }));
                }}
              >
                {PRIORITY_TIERS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="SLA target (hours)">
              <Input
                type="number"
                min="1"
                step="1"
                value={form.sla_target_hours}
                onChange={(e) => setForm((f) => ({ ...f, sla_target_hours: e.target.value }))}
              />
            </Field>
            <Field label="Assigned executive">
              <Select
                value={form.executive_id}
                onChange={(e) => setForm((f) => ({ ...f, executive_id: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {activeMembers.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.full_name || m.email} ({m.role})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Project value (${tenant.default_currency})`}>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 75000"
                value={form.value}
                onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              />
            </Field>
            <Field label={`Investment budget (${tenant.default_currency})`}>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 500000"
                value={form.investment_budget}
                onChange={(e) => setForm((f) => ({ ...f, investment_budget: e.target.value }))}
              />
            </Field>
            <Field label="Target location">
              <Input
                placeholder="e.g. Pune, Maharashtra"
                value={form.target_location}
                onChange={(e) => setForm((f) => ({ ...f, target_location: e.target.value }))}
              />
            </Field>
            <Field label="Due date">
              <Input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))}
              />
            </Field>
            <ServiceScopePicker
              value={form.service_scope}
              onChange={(next) => setForm((f) => ({ ...f, service_scope: next }))}
            />
            <Field label="Requirements & delivery scope" className="sm:col-span-2">
              <Textarea
                rows={4}
                placeholder="Document deliverables, dependencies, and handover expectations..."
                value={form.requirements}
                onChange={(e) => setForm((f) => ({ ...f, requirements: e.target.value }))}
              />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Convert Lead Modal */}
      <ConvertLeadModal
        key={String(convertOpen)}
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        leads={convertibleLeads}
        linkedLeadIds={linkedLeadIds}
        members={members}
        canWrite={can.write}
        onConverted={() => reload(true)}
      />

      {/* Detail / Edit Modal */}
      {editingProject && (
        <EditProjectModal
          key={`${editingProject.id}-${editingProject.updated_at}`}
          project={editingProject}
          members={members}
          canWrite={can.write}
          onClose={() => setEditingProject(null)}
          onSaved={() => reload(true)}
        />
      )}
    </div>
  );
}
