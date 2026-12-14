"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Clock,
  FlaskConical,
  Mail,
  MapPin,
  MessageSquarePlus,
  Phone,
  Plus,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  Target,
  Trophy,
  UserCheck,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { scoped, useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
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
import { errorMessage, formatDate, formatMoney, formatNumber, timeAgo, toNum } from "@/lib/utils";

type LeadStatus = "new" | "contacted" | "qualified" | "proposal" | "won" | "lost";
type LeadSource = "web_form" | "landing_page" | "manual" | "whatsapp" | "referral" | "event" | "social" | "other";

type ScoreReason = {
  rule: string;
  points: number;
};

type LeadRow = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  experiment_id: string | null;
  full_name: string;
  email: string | null;
  phone: string | null;
  city: string | null;
  interest: string | null;
  message: string | null;
  source: LeadSource;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  landing_page: string | null;
  consent: boolean;
  consent_at: string | null;
  status: LeadStatus;
  score: number;
  score_reasons: ScoreReason[] | null;
  owner_id: string | null;
  sla_due_at: string | null;
  deal_value: number | string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
};

type LeadEventRow = {
  id: number;
  tenant_id: string;
  lead_id: string;
  event_type: string;
  note: string | null;
  actor_id: string | null;
  created_at: string;
};

type DirectoryMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: string;
  status: string;
};

type ExperimentRef = {
  id: string;
  name: string;
};

const LEAD_STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "proposal", "won", "lost"];

const STATUS_TONE: Record<LeadStatus, Tone> = {
  new: "violet",
  contacted: "blue",
  qualified: "teal",
  proposal: "amber",
  won: "green",
  lost: "rose",
};

const SOURCE_OPTIONS: { value: LeadSource; label: string }[] = [
  { value: "manual", label: "Manual entry" },
  { value: "landing_page", label: "Landing page" },
  { value: "web_form", label: "Web form" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "referral", label: "Referral" },
  { value: "social", label: "Social media" },
  { value: "event", label: "Event / Offline" },
  { value: "other", label: "Other" },
];

function scoreTone(score: number): Tone {
  if (score >= 70) return "green";
  if (score >= 45) return "teal";
  if (score >= 25) return "amber";
  return "neutral";
}

function isSlaBreached(lead: LeadRow, nowMs: number): boolean {
  if (lead.status !== "new" || !lead.sla_due_at) return false;
  return new Date(lead.sla_due_at).getTime() < nowMs;
}

function parseScoreReasons(raw: LeadRow["score_reasons"]): ScoreReason[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (item): item is ScoreReason =>
      typeof item === "object" &&
      item !== null &&
      typeof item.rule === "string" &&
      typeof item.points === "number",
  );
}

function LeadDetailModal({
  lead,
  members,
  experimentName,
  nowMs,
  onClose,
  onRefresh,
}: {
  lead: LeadRow;
  members: DirectoryMember[];
  experimentName: string | null;
  nowMs: number;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}) {
  const { supabase, tenant, user, can } = useWorkspace();
  const toast = useToast();

  const [dealInput, setDealInput] = useState(lead.deal_value !== null ? String(lead.deal_value) : "");
  const [noteInput, setNoteInput] = useState("");
  const [updatingField, setUpdatingField] = useState<string | null>(null);

  const memberMap = useMemo(() => {
    const map = new Map<string, DirectoryMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);

  const {
    data: events,
    error: eventsErr,
    loading: eventsLoading,
    reload: reloadEvents,
  } = useAsync(async () => {
    return (
      must<LeadEventRow[]>(
        await supabase
          .from("lead_events")
          .select("*")
          .eq("tenant_id", tenant.id)
          .eq("lead_id", lead.id)
          .order("created_at", { ascending: false }),
      ) ?? []
    );
  }, [lead.id, tenant.id]);

  const reasons = useMemo(() => parseScoreReasons(lead.score_reasons), [lead.score_reasons]);
  const breached = isSlaBreached(lead, nowMs);

  const handleStatusChange = async (nextStatus: LeadStatus) => {
    if (!can.write || nextStatus === lead.status) return;
    setUpdatingField("status");
    try {
      const nowIso = new Date().toISOString();
      const { error: updErr } = await supabase
        .from("leads")
        .update({ status: nextStatus, last_activity_at: nowIso })
        .eq("id", lead.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);

      const { error: evErr } = await supabase.from("lead_events").insert({
        tenant_id: tenant.id,
        lead_id: lead.id,
        event_type: "status_changed",
        note: `Status changed from ${lead.status} to ${nextStatus}`,
        actor_id: user.id,
      });
      if (evErr) throw new Error(evErr.message);

      toast("success", `Lead moved to ${nextStatus}.`);
      await Promise.all([onRefresh(), reloadEvents(true)]);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUpdatingField(null);
    }
  };

  const handleOwnerChange = async (nextOwnerId: string) => {
    if (!can.write) return;
    const ownerValue = nextOwnerId || null;
    if (ownerValue === lead.owner_id) return;
    setUpdatingField("owner");
    try {
      const nowIso = new Date().toISOString();
      const { error: updErr } = await supabase
        .from("leads")
        .update({ owner_id: ownerValue, last_activity_at: nowIso })
        .eq("id", lead.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);

      const targetMember = ownerValue ? memberMap.get(ownerValue) : null;
      const ownerLabel = targetMember ? targetMember.full_name || targetMember.email : "Unassigned";

      const { error: evErr } = await supabase.from("lead_events").insert({
        tenant_id: tenant.id,
        lead_id: lead.id,
        event_type: "assigned",
        note: `Owner set to ${ownerLabel}`,
        actor_id: user.id,
      });
      if (evErr) throw new Error(evErr.message);

      toast("success", `Lead assigned to ${ownerLabel}.`);
      await Promise.all([onRefresh(), reloadEvents(true)]);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUpdatingField(null);
    }
  };

  const handleSaveDealValue = async (e: FormEvent) => {
    e.preventDefault();
    if (!can.write) return;
    const parsed = dealInput.trim() === "" ? null : Number(dealInput);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) {
      toast("error", "Deal value must be a valid non-negative number.");
      return;
    }
    setUpdatingField("deal");
    try {
      const nowIso = new Date().toISOString();
      const { error: updErr } = await supabase
        .from("leads")
        .update({ deal_value: parsed, last_activity_at: nowIso })
        .eq("id", lead.id)
        .eq("tenant_id", tenant.id);
      if (updErr) throw new Error(updErr.message);

      await supabase.from("lead_events").insert({
        tenant_id: tenant.id,
        lead_id: lead.id,
        event_type: "deal_updated",
        note:
          parsed !== null
            ? `Estimated deal value set to ${formatMoney(parsed, tenant.default_currency)}`
            : "Estimated deal value cleared",
        actor_id: user.id,
      });

      toast("success", "Deal value updated.");
      await Promise.all([onRefresh(), reloadEvents(true)]);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUpdatingField(null);
    }
  };

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!can.write || !noteInput.trim()) return;
    setUpdatingField("note");
    try {
      const nowIso = new Date().toISOString();
      const { error: evErr } = await supabase.from("lead_events").insert({
        tenant_id: tenant.id,
        lead_id: lead.id,
        event_type: "note",
        note: noteInput.trim(),
        actor_id: user.id,
      });
      if (evErr) throw new Error(evErr.message);

      await supabase
        .from("leads")
        .update({ last_activity_at: nowIso })
        .eq("id", lead.id)
        .eq("tenant_id", tenant.id);

      setNoteInput("");
      toast("success", "Activity note added.");
      await Promise.all([onRefresh(), reloadEvents(true)]);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setUpdatingField(null);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <span>{lead.full_name}</span>
          <Badge tone={STATUS_TONE[lead.status]}>{lead.status}</Badge>
          <Badge tone={scoreTone(lead.score)}>Score {lead.score}/100</Badge>
        </span>
      }
      size="xl"
    >
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Profile, Score Explainability, Consent, Attribution */}
        <div className="space-y-5 lg:col-span-7">
          {/* Contact & Context */}
          <div className="rounded-xl border border-line bg-bg-soft p-4">
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2 text-fg">
                <Mail className="size-3.5 shrink-0 text-violet" />
                <span className="truncate">{lead.email || "No email provided"}</span>
              </div>
              <div className="flex items-center gap-2 text-fg">
                <Phone className="size-3.5 shrink-0 text-blue" />
                <span>{lead.phone || "No phone provided"}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <MapPin className="size-3.5 shrink-0 text-teal" />
                <span>{lead.city || "City not recorded"}</span>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Tag className="size-3.5 shrink-0 text-amber" />
                <span>{lead.interest || "No stated interest"}</span>
              </div>
            </div>

            {lead.message && (
              <div className="mt-3 border-t border-line pt-3">
                <p className="text-[11px] font-medium uppercase tracking-wide text-muted">Customer message</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{lead.message}</p>
              </div>
            )}

            {lead.experiment_id && (
              <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-xs">
                <span className="inline-flex items-center gap-1.5 text-muted">
                  <FlaskConical className="size-3.5 text-violet" />
                  Captured via experiment: <strong className="text-fg">{experimentName || "Validation experiment"}</strong>
                </span>
                <Link href={`/app/validate/${lead.experiment_id}`} className="font-medium text-violet hover:underline">
                  View experiment →
                </Link>
              </div>
            )}
          </div>

          {/* Explainable Score Breakdown */}
          <div className="rounded-xl border border-line bg-bg-soft p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-violet" />
                <h3 className="font-display text-sm font-semibold text-fg">Explainable Lead Score</h3>
              </div>
              <span className="font-display text-base font-bold text-fg">{lead.score} / 100</span>
            </div>

            <Progress value={lead.score} tone={lead.score >= 60 ? "teal" : "violet"} />

            {reasons.length === 0 ? (
              <p className="text-xs text-muted">No scoring rules triggered yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {reasons.map((r, i) => (
                  <span
                    key={`${r.rule}-${i}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs"
                  >
                    <span className="text-fg">{r.rule}</span>
                    <span className="font-semibold text-teal">+{r.points}</span>
                  </span>
                ))}
              </div>
            )}

            <p className="text-[11px] text-muted">
              Scoring is computed transparently from contact completeness, explicit consent, requirement detail, source
              intent, and team qualification — never sensitive personal attributes.
            </p>
          </div>

          {/* Consent, SLA & UTM Attribution */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-bg-soft p-4 space-y-2">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-fg">
                <ShieldCheck className="size-4 text-teal" /> Consent & SLA
              </p>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center gap-2">
                  {lead.consent ? (
                    <Badge tone="green">Consent recorded</Badge>
                  ) : (
                    <Badge tone="amber">No consent recorded</Badge>
                  )}
                </div>
                {lead.consent_at && (
                  <p className="text-[11px] text-muted">
                    Consented:{" "}
                    {formatDate(lead.consent_at, {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                )}
                {lead.sla_due_at && (
                  <p className={breached ? "text-[11px] font-medium text-rose" : "text-[11px] text-muted"}>
                    First-response SLA:{" "}
                    {formatDate(lead.sla_due_at, {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}{" "}
                    {breached ? "(Breached)" : lead.status === "new" ? "(Active)" : "(Closed)"}
                  </p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-bg-soft p-4 space-y-2">
              <p className="text-xs font-semibold text-fg">Source & UTM Attribution</p>
              <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                <dt className="text-muted">Source</dt>
                <dd className="font-medium text-fg capitalize">{lead.source.replace("_", " ")}</dd>
                <dt className="text-muted">utm_source</dt>
                <dd className="truncate text-fg">{lead.utm_source || "—"}</dd>
                <dt className="text-muted">utm_medium</dt>
                <dd className="truncate text-fg">{lead.utm_medium || "—"}</dd>
                <dt className="text-muted">utm_campaign</dt>
                <dd className="truncate text-fg">{lead.utm_campaign || "—"}</dd>
                <dt className="text-muted">utm_content</dt>
                <dd className="truncate text-fg">{lead.utm_content || "—"}</dd>
                <dt className="text-muted">Landing page</dt>
                <dd className="truncate font-mono text-fg">{lead.landing_page || "—"}</dd>
              </dl>
            </div>
          </div>

          {/* Pipeline Controls */}
          <div className="rounded-xl border border-line bg-bg-soft p-4 space-y-4">
            <p className="text-xs font-semibold text-fg">Pipeline Management</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Pipeline stage">
                <Select
                  value={lead.status}
                  disabled={!can.write || updatingField === "status"}
                  onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.charAt(0).toUpperCase() + s.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Assigned owner">
                <Select
                  value={lead.owner_id ?? ""}
                  disabled={!can.write || updatingField === "owner"}
                  onChange={(e) => handleOwnerChange(e.target.value)}
                >
                  <option value="">Unassigned</option>
                  {activeMembers.map((m) => (
                    <option key={m.user_id} value={m.user_id}>
                      {m.full_name || m.email} ({m.role})
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <form onSubmit={handleSaveDealValue} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Field label={`Estimated deal value (${tenant.default_currency})`} className="flex-1">
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!can.write}
                  placeholder="Enter expected deal value"
                  value={dealInput}
                  onChange={(e) => setDealInput(e.target.value)}
                />
              </Field>
              <Button
                type="submit"
                variant="secondary"
                loading={updatingField === "deal"}
                disabled={!can.write}
              >
                Update value
              </Button>
            </form>
          </div>
        </div>

        {/* Right column: Live Activity Timeline + Add Note */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          <form onSubmit={handleAddNote} className="rounded-xl border border-line bg-bg-soft p-4 space-y-3">
            <Field label="Add activity note">
              <Textarea
                rows={3}
                disabled={!can.write}
                placeholder="Log a call summary, customer objection, or follow-up reminder..."
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
              />
            </Field>
            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                icon={<MessageSquarePlus className="size-3.5" />}
                loading={updatingField === "note"}
                disabled={!can.write || !noteInput.trim()}
              >
                Add note
              </Button>
            </div>
          </form>

          <div className="flex-1 rounded-xl border border-line bg-bg-soft p-4">
            <p className="mb-3 text-xs font-semibold text-fg">Activity Timeline</p>
            {eventsLoading && <LoadingBlock rows={3} />}
            {eventsErr && <ErrorState message={eventsErr} onRetry={() => reloadEvents()} />}
            {!eventsLoading && !eventsErr && (
              <>
                {!events || events.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted">No activity logged yet.</p>
                ) : (
                  <ol className="space-y-3">
                    {events.map((ev) => {
                      const actor = ev.actor_id ? memberMap.get(ev.actor_id) : null;
                      return (
                        <li key={ev.id} className="relative border-l border-line-strong pl-4">
                          <span className="absolute -left-[5px] top-1.5 size-2 rounded-full bg-violet" />
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <Badge tone="neutral" className="text-[10px]">
                              {ev.event_type.replace(/_/g, " ")}
                            </Badge>
                            <span className="text-[10px] text-muted" title={formatDate(ev.created_at)}>
                              {timeAgo(ev.created_at)}
                            </span>
                          </div>
                          {ev.note && <p className="mt-1 whitespace-pre-wrap text-xs text-fg">{ev.note}</p>}
                          <p className="mt-0.5 text-[10px] text-muted">
                            {actor ? actor.full_name || actor.email : "System"}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

type CreateLeadForm = {
  full_name: string;
  email: string;
  phone: string;
  city: string;
  interest: string;
  source: LeadSource;
  message: string;
  deal_value: string;
  consent: boolean;
};

const EMPTY_CREATE_LEAD: CreateLeadForm = {
  full_name: "",
  email: "",
  phone: "",
  city: "",
  interest: "",
  source: "manual",
  message: "",
  deal_value: "",
  consent: false,
};

function LeadsContent() {
  const { supabase, tenant, businessId, can } = useWorkspace();
  const toast = useToast();
  const searchParams = useSearchParams();
  const leadParam = searchParams.get("lead");

  const [stageFilter, setStageFilter] = useState<"all" | LeadStatus>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [dismissedParam, setDismissedParam] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<CreateLeadForm>(EMPTY_CREATE_LEAD);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const { data, error, loading, reload } = useAsync(async () => {
    const [leadsRes, dirRes, expRes] = await Promise.all([
      scoped(supabase.from("leads").select("*"), tenant.id, businessId).order("created_at", { ascending: false }),
      supabase.rpc("tenant_directory", { p_tenant: tenant.id }),
      supabase.from("validation_experiments").select("id, name").eq("tenant_id", tenant.id),
    ]);

    const leads = must<LeadRow[]>(leadsRes) ?? [];
    const members = (dirRes.data as DirectoryMember[] | null) ?? [];
    const experiments = (expRes.data as ExperimentRef[] | null) ?? [];
    return { leads, members, experiments, fetchedAt: Date.now() };
  }, [tenant.id, businessId]);

  const reloadRef = useRef(reload);
  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  // Supabase Realtime subscription for incoming public landing page / new leads
  useEffect(() => {
    const channel = supabase
      .channel(`leads-insert-${tenant.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "leads",
          filter: `tenant_id=eq.${tenant.id}`,
        },
        (payload: { new: Partial<LeadRow> }) => {
          const incoming = payload.new;
          if (businessId && incoming.business_id && incoming.business_id !== businessId) return;
          toastRef.current(
            "info",
            `New lead captured: ${incoming.full_name || "Lead"}${incoming.source ? ` (${incoming.source.replace("_", " ")})` : ""}`,
          );
          void reloadRef.current(true);
        },
      )
      .subscribe((status: string) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, tenant.id, businessId]);

  const leads = useMemo(() => data?.leads ?? [], [data]);
  const members = useMemo(() => data?.members ?? [], [data]);
  const nowMs = data?.fetchedAt ?? 0;

  const memberMap = useMemo(() => {
    const map = new Map<string, DirectoryMember>();
    for (const m of members) map.set(m.user_id, m);
    return map;
  }, [members]);

  const expNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const exp of data?.experiments ?? []) map.set(exp.id, exp.name);
    return map;
  }, [data]);

  const effectiveLeadId =
    selectedLeadId ?? (leadParam && dismissedParam !== leadParam ? leadParam : null);

  const activeLead = useMemo(
    () => (effectiveLeadId ? leads.find((l) => l.id === effectiveLeadId) ?? null : null),
    [effectiveLeadId, leads],
  );

  const stats = useMemo(() => {
    const stageCounts: Record<"all" | LeadStatus, number> = {
      all: leads.length,
      new: 0,
      contacted: 0,
      qualified: 0,
      proposal: 0,
      won: 0,
      lost: 0,
    };
    let wonValue = 0;
    let slaBreached = 0;
    for (const lead of leads) {
      stageCounts[lead.status] += 1;
      if (lead.status === "won" && lead.deal_value !== null) {
        wonValue += toNum(lead.deal_value);
      }
      if (isSlaBreached(lead, nowMs)) {
        slaBreached += 1;
      }
    }
    return {
      stageCounts,
      qualifiedOrProposal: stageCounts.qualified + stageCounts.proposal,
      wonValue,
      slaBreached,
    };
  }, [leads, nowMs]);

  const channelChartData = useMemo(() => {
    const map = new Map<string, { channel: string; total: number; qualifiedOrWon: number }>();
    for (const lead of leads) {
      const ch = (lead.utm_source?.trim() || lead.source).replace(/_/g, " ");
      let row = map.get(ch);
      if (!row) {
        row = { channel: ch, total: 0, qualifiedOrWon: 0 };
        map.set(ch, row);
      }
      row.total += 1;
      if (lead.status === "qualified" || lead.status === "proposal" || lead.status === "won") {
        row.qualifiedOrWon += 1;
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [leads]);

  const distinctSources = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      set.add(l.source);
      if (l.utm_source?.trim()) set.add(`utm:${l.utm_source.trim()}`);
    }
    return Array.from(set).sort();
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leads.filter((lead) => {
      if (stageFilter !== "all" && lead.status !== stageFilter) return false;
      if (sourceFilter !== "all") {
        if (sourceFilter.startsWith("utm:")) {
          const targetUtm = sourceFilter.slice(4);
          if ((lead.utm_source?.trim() || "") !== targetUtm) return false;
        } else if (lead.source !== sourceFilter) {
          return false;
        }
      }
      if (!q) return true;
      return [
        lead.full_name,
        lead.email,
        lead.phone,
        lead.city,
        lead.interest,
        lead.source,
        lead.utm_source,
        lead.utm_campaign,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [leads, stageFilter, sourceFilter, query]);

  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!can.write) return;
    if (!form.full_name.trim()) {
      setFormError("Full name is required.");
      return;
    }
    if (form.deal_value !== "" && (!Number.isFinite(Number(form.deal_value)) || Number(form.deal_value) < 0)) {
      setFormError("Deal value must be a valid non-negative number.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const { error: insertErr } = await supabase.from("leads").insert({
        tenant_id: tenant.id,
        business_id: businessId,
        full_name: form.full_name.trim(),
        email: form.email.trim().toLowerCase() || null,
        phone: form.phone.trim() || null,
        city: form.city.trim() || null,
        interest: form.interest.trim() || null,
        source: form.source,
        message: form.message.trim() || null,
        deal_value: form.deal_value !== "" ? Number(form.deal_value) : null,
        consent: form.consent,
        consent_at: form.consent ? new Date().toISOString() : null,
      });

      if (insertErr) {
        if (insertErr.code === "23505" || /uq_leads_dedupe|duplicate key/i.test(insertErr.message)) {
          const dupMsg = "A lead with this email or phone already exists in this workspace";
          setFormError(dupMsg);
          toast("error", dupMsg);
          return;
        }
        throw new Error(insertErr.message);
      }

      toast("success", `Lead "${form.full_name.trim()}" created.`);
      setCreateOpen(false);
      setForm(EMPTY_CREATE_LEAD);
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
        eyebrow="Stage 5 · Growth Engine"
        title="Lead Intelligence & CRM"
        description="Capture, score, assign, and follow up on real enquiries with transparent scoring rules, UTM attribution, and response SLA tracking."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={realtimeConnected ? "teal" : "neutral"}>
              <Radio className="size-3" />
              {realtimeConnected ? "Live feed" : "Connecting feed"}
            </Badge>
            <InlineAiAssist
              workflow="lead_summary"
              buttonLabel="AI Pipeline Insights"
              title="Gemini Lead Intelligence Insights"
            />
            <Button
              icon={<Plus className="size-4" />}
              onClick={() => {
                setForm(EMPTY_CREATE_LEAD);
                setFormError(null);
                setCreateOpen(true);
              }}
              disabled={!can.write}
              title={!can.write ? "Your role has read-only access" : undefined}
            >
              Add lead
            </Button>
          </div>
        }
      />

      {loading && <LoadingBlock rows={6} />}
      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {!loading && !error && (
        <>
          {/* Summary Stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Stat
              label="Total leads"
              value={formatNumber(stats.stageCounts.all)}
              hint={`${stats.stageCounts.contacted} contacted · ${stats.stageCounts.lost} lost`}
              icon={<Users className="size-4" />}
              tone="violet"
            />
            <Stat
              label="New leads"
              value={formatNumber(stats.stageCounts.new)}
              hint="Awaiting first response"
              icon={<Target className="size-4" />}
              tone="blue"
            />
            <Stat
              label="Qualified / Proposal"
              value={formatNumber(stats.qualifiedOrProposal)}
              hint={`${stats.stageCounts.qualified} qualified · ${stats.stageCounts.proposal} proposal`}
              icon={<UserCheck className="size-4" />}
              tone="teal"
            />
            <Stat
              label="Won"
              value={formatNumber(stats.stageCounts.won)}
              hint={`Won value: ${formatMoney(stats.wonValue, tenant.default_currency)}`}
              icon={<Trophy className="size-4" />}
              tone="green"
            />
            <Stat
              label="SLA breached"
              value={formatNumber(stats.slaBreached)}
              hint={stats.slaBreached > 0 ? "New leads past SLA deadline" : "All new leads within SLA"}
              icon={<AlertTriangle className="size-4" />}
              tone={stats.slaBreached > 0 ? "rose" : "amber"}
            />
          </div>

          {leads.length === 0 ? (
            <EmptyState
              icon={<Target className="size-5" />}
              title="No leads in your pipeline yet"
              description="Add your first lead manually or launch a Validation Lab test page to capture consented customer enquiries automatically."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    icon={<Plus className="size-4" />}
                    onClick={() => {
                      setForm(EMPTY_CREATE_LEAD);
                      setFormError(null);
                      setCreateOpen(true);
                    }}
                    disabled={!can.write}
                  >
                    Add manual lead
                  </Button>
                  <Link href="/app/validate">
                    <Button variant="secondary" icon={<FlaskConical className="size-4" />}>
                      Open Validation Lab
                    </Button>
                  </Link>
                </div>
              }
            />
          ) : (
            <>
              {/* Channel Attribution Chart */}
              <Card>
                <CardHeader
                  icon={<BarChart3 className="size-4" />}
                  title="Channel Attribution"
                  subtitle="Observed leads grouped by utm_source (or capture source when untagged)"
                  action={<EvidenceBadge value="observed" />}
                />
                <div className="h-[250px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={channelChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                      <XAxis dataKey="channel" tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--line-strong)",
                          borderRadius: "12px",
                          fontSize: "12px",
                          color: "var(--fg)",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar dataKey="total" name="Total leads" fill="var(--violet)" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="qualifiedOrWon" name="Qualified / Proposal / Won" fill="var(--teal)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              {/* Filters */}
              <div className="space-y-3">
                <Tabs
                  value={stageFilter}
                  onChange={setStageFilter}
                  tabs={[
                    { value: "all", label: "All", count: stats.stageCounts.all },
                    { value: "new", label: "New", count: stats.stageCounts.new },
                    { value: "contacted", label: "Contacted", count: stats.stageCounts.contacted },
                    { value: "qualified", label: "Qualified", count: stats.stageCounts.qualified },
                    { value: "proposal", label: "Proposal", count: stats.stageCounts.proposal },
                    { value: "won", label: "Won", count: stats.stageCounts.won },
                    { value: "lost", label: "Lost", count: stats.stageCounts.lost },
                  ]}
                />

                <div className="flex flex-col gap-3 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                    <Input
                      placeholder="Search by name, email, phone, city, interest, or UTM…"
                      className="pl-9"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <Select
                    aria-label="Filter by source"
                    className="sm:w-56"
                    value={sourceFilter}
                    onChange={(e) => setSourceFilter(e.target.value)}
                  >
                    <option value="all">All sources & UTMs</option>
                    {distinctSources.map((src) => (
                      <option key={src} value={src}>
                        {src.startsWith("utm:") ? `UTM: ${src.slice(4)}` : `Source: ${src.replace("_", " ")}`}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              {/* Leads Table */}
              {filteredLeads.length === 0 ? (
                <EmptyState
                  title="No leads match your current filter"
                  description="Try clearing your search query or switching pipeline stage filters."
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setStageFilter("all");
                        setSourceFilter("all");
                        setQuery("");
                      }}
                    >
                      Reset filters
                    </Button>
                  }
                />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <Th>Lead</Th>
                      <Th>Score</Th>
                      <Th>Status</Th>
                      <Th>Source / UTM</Th>
                      <Th>SLA</Th>
                      <Th>Owner</Th>
                      <Th className="text-right">Deal value</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLeads.map((lead) => {
                      const breached = isSlaBreached(lead, nowMs);
                      const owner = lead.owner_id ? memberMap.get(lead.owner_id) : null;
                      return (
                        <tr
                          key={lead.id}
                          onClick={() => setSelectedLeadId(lead.id)}
                          className="cursor-pointer transition hover:bg-surface-2/60"
                        >
                          <Td>
                            <div className="min-w-[180px]">
                              <p className="font-medium text-fg">{lead.full_name}</p>
                              <p className="mt-0.5 truncate text-xs text-muted">
                                {[lead.email, lead.phone, lead.city].filter(Boolean).join(" · ") || "No contact details"}
                              </p>
                              {lead.interest && (
                                <p className="mt-0.5 truncate text-[11px] text-violet">{lead.interest}</p>
                              )}
                            </div>
                          </Td>
                          <Td>
                            <Badge tone={scoreTone(lead.score)}>{lead.score} / 100</Badge>
                          </Td>
                          <Td>
                            <Badge tone={STATUS_TONE[lead.status]}>{lead.status}</Badge>
                          </Td>
                          <Td>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone="neutral">{lead.source.replace("_", " ")}</Badge>
                              {lead.utm_source && <Badge tone="blue">{lead.utm_source}</Badge>}
                            </div>
                          </Td>
                          <Td>
                            {lead.status === "new" && lead.sla_due_at ? (
                              breached ? (
                                <Badge tone="rose">
                                  <AlertTriangle className="size-3" /> Breached
                                </Badge>
                              ) : (
                                <Badge tone="teal">
                                  <Clock className="size-3" />{" "}
                                  {formatDate(lead.sla_due_at, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                                </Badge>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-muted">
                                <CheckCircle2 className="size-3.5 text-green" />
                                {timeAgo(lead.last_activity_at)}
                              </span>
                            )}
                          </Td>
                          <Td className="text-xs text-muted">
                            {owner ? owner.full_name || owner.email : "Unassigned"}
                          </Td>
                          <Td className="text-right font-medium text-fg">
                            {formatMoney(lead.deal_value, tenant.default_currency)}
                          </Td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
              )}
            </>
          )}
        </>
      )}

      {/* Manual Create Lead Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add manual lead"
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="create-lead-form" loading={saving} disabled={!can.write}>
              Save lead
            </Button>
          </>
        }
      >
        <form id="create-lead-form" onSubmit={handleCreateLead} className="space-y-4">
          {formError && <ErrorState message={formError} />}

          <Notice tone="blue">
            Lead score (0–100) and response SLA are computed automatically on save using explainable rules (contact
            details, consent, requirement depth, and source). Duplicate email or phone numbers in the same workspace are
            automatically blocked.
          </Notice>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name *" className="sm:col-span-2">
              <Input
                required
                placeholder="e.g. Priya Sharma"
                value={form.full_name}
                onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                placeholder="priya@example.com"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </Field>
            <Field label="Phone">
              <Input
                type="tel"
                placeholder="+91 98765 43210"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              />
            </Field>
            <Field label="City">
              <Input
                placeholder="e.g. Pune"
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
              />
            </Field>
            <Field label="Interest / Offering">
              <Input
                placeholder="e.g. Monthly subscription plan"
                value={form.interest}
                onChange={(e) => setForm((f) => ({ ...f, interest: e.target.value }))}
              />
            </Field>
            <Field label="Lead source">
              <Select
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value as LeadSource }))}
              >
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Estimated deal value (${tenant.default_currency})`}>
              <Input
                type="number"
                min="0"
                step="0.01"
                placeholder="e.g. 25000"
                value={form.deal_value}
                onChange={(e) => setForm((f) => ({ ...f, deal_value: e.target.value }))}
              />
            </Field>
            <Field label="Message / Requirement notes" className="sm:col-span-2">
              <Textarea
                placeholder="Capture customer needs, timeline, or context..."
                value={form.message}
                onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
              />
            </Field>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg-soft p-3 text-xs text-fg">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))}
              className="mt-0.5 size-4 accent-violet"
            />
            <span>
              Customer gave explicit consent to be contacted regarding this enquiry (records consent timestamp).
            </span>
          </label>
        </form>
      </Modal>

      {/* Lead Detail Modal */}
      {activeLead && (
        <LeadDetailModal
          key={activeLead.id}
          lead={activeLead}
          members={members}
          experimentName={activeLead.experiment_id ? expNameMap.get(activeLead.experiment_id) ?? null : null}
          nowMs={nowMs}
          onClose={() => {
            setSelectedLeadId(null);
            if (leadParam) setDismissedParam(leadParam);
          }}
          onRefresh={() => reload(true)}
        />
      )}
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={6} />}>
      <LeadsContent />
    </Suspense>
  );
}
