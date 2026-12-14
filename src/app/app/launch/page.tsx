"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Kanban,
  List,
  ListChecks,
  Lock,
  OctagonAlert,
  PlayCircle,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Trash2,
  User,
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
  Progress,
  Select,
  Stat,
  Table,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { scoped, useWorkspace } from "@/components/workspace";
import { cn, errorMessage, formatDate, formatNumber, pct } from "@/lib/utils";
import type { AppRole } from "@/lib/types";

/* ------------------------------------------------------------------ Types */

type JourneyStage = "discover" | "validate" | "funding" | "launch" | "grow" | "repay" | "scale";
type TaskStatus = "todo" | "in_progress" | "blocked" | "done";
type Horizon = 30 | 60 | 90;

type RoadmapTask = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  title: string;
  description: string | null;
  journey_stage: JourneyStage;
  horizon: Horizon | null;
  due_date: string | null;
  status: TaskStatus;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
};

type DirectoryMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: AppRole;
  status: string;
  joined_at: string;
};

type LaunchPayload = {
  tasks: RoadmapTask[];
  members: DirectoryMember[];
};

const JOURNEY_STAGES: { value: JourneyStage; label: string; tone: Tone }[] = [
  { value: "discover", label: "Discover", tone: "violet" },
  { value: "validate", label: "Validate", tone: "blue" },
  { value: "funding", label: "Funding", tone: "amber" },
  { value: "launch", label: "Launch", tone: "teal" },
  { value: "grow", label: "Grow", tone: "green" },
  { value: "repay", label: "Repay", tone: "blue" },
  { value: "scale", label: "Scale", tone: "violet" },
];

const STAGE_MAP: Record<JourneyStage, { label: string; tone: Tone }> = Object.fromEntries(
  JOURNEY_STAGES.map((s) => [s.value, { label: s.label, tone: s.tone }]),
) as Record<JourneyStage, { label: string; tone: Tone }>;

const STATUS_META: Record<TaskStatus, { label: string; tone: Tone; next: TaskStatus; nextLabel: string }> = {
  todo: { label: "To Do", tone: "neutral", next: "in_progress", nextLabel: "Start" },
  in_progress: { label: "In Progress", tone: "blue", next: "done", nextLabel: "Complete" },
  blocked: { label: "Blocked", tone: "rose", next: "in_progress", nextLabel: "Unblock" },
  done: { label: "Done", tone: "green", next: "todo", nextLabel: "Reopen" },
};

const HORIZONS: { value: Horizon; title: string; subtitle: string; tone: "violet" | "blue" | "teal" }[] = [
  { value: 30, title: "30-Day Horizon", subtitle: "Brand, compliance & core foundation", tone: "violet" },
  { value: 60, title: "60-Day Horizon", subtitle: "Digital presence & vendor readiness", tone: "blue" },
  { value: 90, title: "90-Day Horizon", subtitle: "Inventory, SOPs & go-to-market launch", tone: "teal" },
];

type ChecklistTemplateItem = {
  title: string;
  description: string;
  horizon: Horizon;
  journey_stage: JourneyStage;
};

const STANDARD_LAUNCH_CHECKLIST: ChecklistTemplateItem[] = [
  {
    title: "Brand name & positioning",
    description: "Finalize brand name availability, target customer segment, and clear positioning statement.",
    horizon: 30,
    journey_stage: "launch",
  },
  {
    title: "Logo & visual brief",
    description: "Prepare logo direction, color palette, typography, and packaging/collateral design brief.",
    horizon: 30,
    journey_stage: "launch",
  },
  {
    title: "Business registration / Udyam & GST check",
    description: "Verify entity registration, Udyam MSME filing, GST threshold applicability, and local licenses.",
    horizon: 30,
    journey_stage: "launch",
  },
  {
    title: "Website & domain setup",
    description: "Register domain, publish core storefront or landing page, contact details, and basic analytics.",
    horizon: 60,
    journey_stage: "launch",
  },
  {
    title: "Social media profiles setup",
    description: "Claim official handles, update bios, contact links, and baseline visual profile assets.",
    horizon: 60,
    journey_stage: "launch",
  },
  {
    title: "Supplier & vendor shortlist",
    description: "Compare shortlisted suppliers on unit cost, minimum order quantity, lead time, and sample quality.",
    horizon: 60,
    journey_stage: "launch",
  },
  {
    title: "Initial inventory & pricing sheet",
    description: "Finalize opening SKUs, landed unit cost, gross margin targets, and initial stock order.",
    horizon: 90,
    journey_stage: "launch",
  },
  {
    title: "Core SOPs & fulfilment workflow",
    description: "Document order intake, quality checks, packaging, dispatch, and customer support/returns flow.",
    horizon: 90,
    journey_stage: "launch",
  },
  {
    title: "Launch campaign plan",
    description: "Outline opening offer, waitlist outreach, marketing channels, budget approval, and launch date.",
    horizon: 90,
    journey_stage: "launch",
  },
];

/* ------------------------------------------------------------------ Helpers */

function localTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function isOverdue(task: RoadmapTask, today: string): boolean {
  return Boolean(task.due_date && task.status !== "done" && task.due_date < today);
}

function memberLabel(m: DirectoryMember): string {
  return m.full_name?.trim() || m.email;
}

/* ------------------------------------------------------------------ Page */

export default function PrepareLaunchPage() {
  const { supabase, tenant, businessId, business, businesses, can, t } = useWorkspace();
  const toast = useToast();
  const today = useMemo(() => localTodayIso(), []);

  const [view, setView] = useState<"board" | "list">("board");
  const [stageFilter, setStageFilter] = useState<"all" | JourneyStage>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [searchText, setSearchText] = useState("");

  // Modals & action states
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<RoadmapTask | null>(null);
  const [defaultHorizon, setDefaultHorizon] = useState<Horizon>(30);
  const [deleteTarget, setDeleteTarget] = useState<RoadmapTask | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [checklistModalOpen, setChecklistModalOpen] = useState(false);
  const [addingChecklist, setAddingChecklist] = useState(false);
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync<LaunchPayload>(async () => {
    const [tasksRes, dirRes] = await Promise.all([
      scoped(supabase.from("roadmap_tasks").select("*"), tenant.id, businessId)
        .order("due_date", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true }),
      supabase.rpc("tenant_directory", { p_tenant: tenant.id }),
    ]);

    return {
      tasks: (must(tasksRes) ?? []) as RoadmapTask[],
      members: (must(dirRes) ?? []) as DirectoryMember[],
    };
  }, [tenant.id, businessId]);

  const tasks = useMemo(() => data?.tasks ?? [], [data?.tasks]);
  const members = useMemo(() => data?.members ?? [], [data?.members]);
  const activeMembers = useMemo(() => members.filter((m) => m.status === "active"), [members]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.user_id, m])), [members]);
  const businessMap = useMemo(() => new Map(businesses.map((b) => [b.id, b])), [businesses]);

  // Summary metrics (real rows only)
  const summary = useMemo(() => {
    let done = 0;
    let inProgress = 0;
    let blocked = 0;
    let overdue = 0;
    for (const tk of tasks) {
      if (tk.status === "done") done += 1;
      if (tk.status === "in_progress") inProgress += 1;
      if (tk.status === "blocked") blocked += 1;
      if (isOverdue(tk, today)) overdue += 1;
    }
    return { total: tasks.length, done, inProgress, blocked, overdue };
  }, [tasks, today]);

  // Horizon progress
  const horizonStats = useMemo(
    () =>
      HORIZONS.map((h) => {
        const list = tasks.filter((tk) => tk.horizon === h.value);
        const doneCount = list.filter((tk) => tk.status === "done").length;
        const overdueCount = list.filter((tk) => isOverdue(tk, today)).length;
        return {
          ...h,
          total: list.length,
          done: doneCount,
          overdue: overdueCount,
          ratio: list.length ? (doneCount / list.length) * 100 : 0,
        };
      }),
    [tasks, today],
  );

  const filteredTasks = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return tasks.filter((tk) => {
      if (stageFilter !== "all" && tk.journey_stage !== stageFilter) return false;
      if (statusFilter !== "all" && tk.status !== statusFilter) return false;
      if (q) {
        const owner = tk.owner_id ? memberMap.get(tk.owner_id) : null;
        const haystack = [tk.title, tk.description, tk.journey_stage, owner?.full_name, owner?.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, stageFilter, statusFilter, searchText, memberMap]);

  const unscheduledTasks = useMemo(
    () => filteredTasks.filter((tk) => tk.horizon !== 30 && tk.horizon !== 60 && tk.horizon !== 90),
    [filteredTasks],
  );

  const existingTitleSet = useMemo(
    () => new Set(tasks.map((tk) => tk.title.trim().toLowerCase())),
    [tasks],
  );

  const missingChecklistItems = useMemo(
    () => STANDARD_LAUNCH_CHECKLIST.filter((item) => !existingTitleSet.has(item.title.toLowerCase())),
    [existingTitleSet],
  );

  const hasActiveFilters = stageFilter !== "all" || statusFilter !== "all" || searchText.trim() !== "";

  function openCreateTask(horizon: Horizon = 30) {
    setEditingTask(null);
    setDefaultHorizon(horizon);
    setTaskModalOpen(true);
  }

  function openEditTask(task: RoadmapTask) {
    setEditingTask(task);
    setTaskModalOpen(true);
  }

  async function cycleStatus(task: RoadmapTask) {
    if (!can.write) {
      toast("error", "Your role does not have permission to update tasks.");
      return;
    }
    const nextStatus = STATUS_META[task.status].next;
    setUpdatingTaskId(task.id);
    try {
      const res = await supabase
        .from("roadmap_tasks")
        .update({ status: nextStatus })
        .eq("id", task.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", `"${task.title}" moved to ${STATUS_META[nextStatus].label}.`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function assignOwner(task: RoadmapTask, ownerId: string) {
    if (!can.write) return;
    setUpdatingTaskId(task.id);
    try {
      const res = await supabase
        .from("roadmap_tasks")
        .update({ owner_id: ownerId || null })
        .eq("id", task.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", "Task owner updated.");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setUpdatingTaskId(null);
    }
  }

  async function handleDeleteTask() {
    if (!deleteTarget || !can.write) return;
    setDeleting(true);
    try {
      const res = await supabase
        .from("roadmap_tasks")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw new Error(res.error.message);
      toast("success", `Deleted task "${deleteTarget.title}".`);
      setDeleteTarget(null);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setDeleting(false);
    }
  }

  async function handleInsertStandardChecklist(onlyMissing: boolean) {
    if (!can.write) {
      toast("error", "Your role does not have permission to add checklist tasks.");
      return;
    }
    const items = onlyMissing ? missingChecklistItems : STANDARD_LAUNCH_CHECKLIST;
    if (items.length === 0) {
      toast("info", "All 9 standard launch checklist tasks are already in your roadmap.");
      setChecklistModalOpen(false);
      return;
    }

    setAddingChecklist(true);
    try {
      const rows = items.map((item) => ({
        tenant_id: tenant.id,
        business_id: businessId,
        title: item.title,
        description: item.description,
        journey_stage: item.journey_stage,
        horizon: item.horizon,
        status: "todo" as const,
      }));
      const res = await supabase.from("roadmap_tasks").insert(rows);
      if (res.error) throw new Error(res.error.message);
      toast("success", `Added ${rows.length} standard launch task${rows.length === 1 ? "" : "s"} to your roadmap.`);
      setChecklistModalOpen(false);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setAddingChecklist(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Stage 5 · 30 / 60 / 90-Day Roadmap"
        title={t("nav.launch")}
        description={
          business
            ? `Plan and track launch milestones for ${business.name} across 30, 60, and 90-day horizons with real owners and deadlines.`
            : "Plan and track launch milestones across 30, 60, and 90-day horizons for your workspace."
        }
        actions={
          <>
            <InlineAiAssist
              workflow="discover_opportunities"
              buttonLabel="AI Launch & Brand Ideas"
              title="Gemini Launch & Brand Co-Pilot"
              defaultPrompt="Suggest brand positioning, opening offers, and immediate launch priorities based on my workspace."
            />
            <Button
              variant="secondary"
              icon={<ListChecks className="size-4" />}
              disabled={!can.write}
              onClick={() => setChecklistModalOpen(true)}
              title={!can.write ? "Read-only role" : "Optional 9-task launch template"}
            >
              Add standard launch checklist
            </Button>
            <Button
              icon={<Plus className="size-4" />}
              disabled={!can.write}
              onClick={() => openCreateTask(30)}
              title={!can.write ? "Read-only role" : undefined}
            >
              New task
            </Button>
          </>
        }
      />

      {!can.write && (
        <Notice tone="amber" title="Read-only access" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
          Your workspace role can view roadmap tasks and progress, but cannot create, update, assign, or delete tasks.
        </Notice>
      )}

      {error && <ErrorState message={error} onRetry={() => reload()} />}

      {loading && !data ? (
        <LoadingBlock rows={5} />
      ) : (
        <>
          {/* Summary Stats */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat
              label="Total tasks"
              value={formatNumber(summary.total)}
              hint={business ? business.name : "All workspace businesses"}
              icon={<Rocket className="size-4" />}
              tone="violet"
            />
            <Stat
              label="Completion"
              value={pct(summary.done, summary.total, 0)}
              hint={summary.total > 0 ? `${summary.done} of ${summary.total} done` : "No tasks yet"}
              icon={<CheckCircle2 className="size-4" />}
              tone="green"
            />
            <Stat
              label="In progress"
              value={formatNumber(summary.inProgress)}
              hint={summary.blocked > 0 ? `${summary.blocked} blocked` : "Active workstreams"}
              icon={<PlayCircle className="size-4" />}
              tone="blue"
            />
            <Stat
              label="Overdue"
              value={formatNumber(summary.overdue)}
              hint={summary.overdue > 0 ? "Past due date & not done" : "None past due"}
              icon={<AlertTriangle className="size-4" />}
              tone={summary.overdue > 0 ? "rose" : "teal"}
            />
          </div>

          {/* Progress bar per horizon (30 / 60 / 90-day) */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {horizonStats.map((h) => (
              <Card key={h.value} className="space-y-2.5 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-semibold text-fg">{h.title}</h2>
                    <p className="text-[11px] text-muted">{h.subtitle}</p>
                  </div>
                  <Badge tone={h.tone}>{pct(h.done, h.total, 0)}</Badge>
                </div>
                <Progress value={h.ratio} tone={h.tone} />
                <div className="flex items-center justify-between text-[11px] text-muted">
                  <span>
                    {h.done} / {h.total} completed
                  </span>
                  {h.overdue > 0 && <span className="font-medium text-rose">{h.overdue} overdue</span>}
                </div>
              </Card>
            ))}
          </div>

          {/* Controls: View toggle + Filters */}
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5 lg:flex-row lg:items-center lg:justify-between">
            {/* View toggle */}
            <div className="inline-flex w-fit items-center gap-1 rounded-xl border border-line bg-bg-soft p-1">
              <button
                type="button"
                onClick={() => setView("board")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  view === "board" ? "bg-surface-2 text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                <Kanban className="size-3.5" />
                30/60/90 Board
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  view === "list" ? "bg-surface-2 text-fg shadow-sm" : "text-muted hover:text-fg",
                )}
              >
                <List className="size-3.5" />
                Filterable List
              </button>
            </div>

            {/* Filters */}
            <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
              <div className="relative min-w-[180px] flex-1 sm:max-w-[240px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
                <Input
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search tasks or owner…"
                  className="h-9 py-1 pl-8 text-xs"
                />
              </div>

              <Select
                aria-label="Filter by journey stage"
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value as "all" | JourneyStage)}
                className="h-9 w-40 py-1 text-xs"
              >
                <option value="all">All stages</option>
                {JOURNEY_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    Stage: {s.label}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "all" | TaskStatus)}
                className="h-9 w-36 py-1 text-xs"
              >
                <option value="all">All statuses</option>
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="blocked">Blocked</option>
                <option value="done">Done</option>
              </Select>

              {hasActiveFilters && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setStageFilter("all");
                    setStatusFilter("all");
                    setSearchText("");
                  }}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>

          {/* Empty state vs Views */}
          {tasks.length === 0 ? (
            <EmptyState
              icon={<Rocket className="size-5" />}
              title="No launch roadmap tasks yet"
              description="Create your first real milestone or opt in to add the 9-step standard launch checklist template to jumpstart your 30/60/90-day plan."
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button icon={<Plus className="size-4" />} disabled={!can.write} onClick={() => openCreateTask(30)}>
                    Add first task
                  </Button>
                  <Button
                    variant="secondary"
                    icon={<ListChecks className="size-4" />}
                    disabled={!can.write}
                    onClick={() => setChecklistModalOpen(true)}
                  >
                    Add standard launch checklist
                  </Button>
                </div>
              }
            />
          ) : filteredTasks.length === 0 ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="No tasks match your filters"
              description="Try adjusting the journey stage, status, or search filter above."
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setStageFilter("all");
                    setStatusFilter("all");
                    setSearchText("");
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          ) : view === "board" ? (
            /* -------------------------------------------------------- 30/60/90 BOARD */
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {HORIZONS.map((col) => {
                  const colTasks = filteredTasks.filter((tk) => tk.horizon === col.value);
                  return (
                    <div key={col.value} className="flex flex-col rounded-2xl border border-line bg-bg-soft/60 p-3.5">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-semibold text-fg">{col.title}</h3>
                            <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                              {colTasks.length}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted">{col.subtitle}</p>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Plus className="size-3.5" />}
                          disabled={!can.write}
                          onClick={() => openCreateTask(col.value)}
                          aria-label={`Add task to ${col.title}`}
                        />
                      </div>

                      {colTasks.length === 0 ? (
                        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line px-4 py-8 text-center">
                          <p className="text-xs text-muted">No tasks in this horizon.</p>
                          {can.write && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="mt-2"
                              icon={<Plus className="size-3.5" />}
                              onClick={() => openCreateTask(col.value)}
                            >
                              Add {col.value}-day task
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {colTasks.map((task) => (
                            <TaskCard
                              key={task.id}
                              task={task}
                              today={today}
                              owner={task.owner_id ? memberMap.get(task.owner_id) ?? null : null}
                              businessName={!businessId && task.business_id ? businessMap.get(task.business_id)?.name ?? null : null}
                              activeMembers={activeMembers}
                              canWrite={can.write}
                              busy={updatingTaskId === task.id}
                              onCycleStatus={() => cycleStatus(task)}
                              onAssignOwner={(ownerId) => assignOwner(task, ownerId)}
                              onEdit={() => openEditTask(task)}
                              onDelete={() => setDeleteTarget(task)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {unscheduledTasks.length > 0 && (
                <div className="rounded-2xl border border-line bg-bg-soft/60 p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <h3 className="font-display text-sm font-semibold text-fg">No horizon assigned</h3>
                    <Badge tone="neutral">{unscheduledTasks.length}</Badge>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {unscheduledTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        today={today}
                        owner={task.owner_id ? memberMap.get(task.owner_id) ?? null : null}
                        businessName={!businessId && task.business_id ? businessMap.get(task.business_id)?.name ?? null : null}
                        activeMembers={activeMembers}
                        canWrite={can.write}
                        busy={updatingTaskId === task.id}
                        onCycleStatus={() => cycleStatus(task)}
                        onAssignOwner={(ownerId) => assignOwner(task, ownerId)}
                        onEdit={() => openEditTask(task)}
                        onDelete={() => setDeleteTarget(task)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* -------------------------------------------------------- FILTERABLE LIST */
            <Table>
              <thead>
                <tr>
                  <Th>Task</Th>
                  <Th>Horizon</Th>
                  <Th>Stage</Th>
                  <Th>Status</Th>
                  <Th>Owner</Th>
                  <Th>Due date</Th>
                  <Th className="text-right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filteredTasks.map((task) => {
                  const overdue = isOverdue(task, today);
                  const owner = task.owner_id ? memberMap.get(task.owner_id) ?? null : null;
                  const meta = STATUS_META[task.status];
                  const stageMeta = STAGE_MAP[task.journey_stage];
                  const busy = updatingTaskId === task.id;
                  const bizName = !businessId && task.business_id ? businessMap.get(task.business_id)?.name : null;

                  return (
                    <tr key={task.id} className={cn(overdue && "bg-rose/4")}>
                      <Td className="max-w-xs">
                        <p className={cn("font-medium text-fg", task.status === "done" && "line-through text-muted")}>
                          {task.title}
                        </p>
                        {task.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{task.description}</p>}
                        {bizName && (
                          <p className="mt-1 text-[11px] text-violet">{bizName}</p>
                        )}
                      </Td>
                      <Td>
                        {task.horizon ? <Badge tone="neutral">{task.horizon}-day</Badge> : <span className="text-xs text-muted">—</span>}
                      </Td>
                      <Td>
                        <Badge tone={stageMeta.tone}>{stageMeta.label}</Badge>
                      </Td>
                      <Td>
                        <div className="flex items-center gap-1.5">
                          <Badge tone={meta.tone}>{meta.label}</Badge>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!can.write || busy}
                            loading={busy}
                            icon={<RefreshCw className="size-3" />}
                            onClick={() => cycleStatus(task)}
                            title={`Move to ${STATUS_META[meta.next].label}`}
                          >
                            {meta.nextLabel}
                          </Button>
                        </div>
                      </Td>
                      <Td>
                        {can.write ? (
                          <Select
                            aria-label={`Assign owner for ${task.title}`}
                            value={task.owner_id ?? ""}
                            disabled={busy}
                            onChange={(e) => assignOwner(task, e.target.value)}
                            className="h-8 min-w-[140px] py-0.5 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {activeMembers.map((m) => (
                              <option key={m.user_id} value={m.user_id}>
                                {memberLabel(m)}
                              </option>
                            ))}
                            {owner && owner.status !== "active" && (
                              <option value={owner.user_id}>{memberLabel(owner)} (inactive)</option>
                            )}
                          </Select>
                        ) : (
                          <span className="text-xs text-muted">{owner ? memberLabel(owner) : "Unassigned"}</span>
                        )}
                      </Td>
                      <Td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={cn("text-xs", overdue ? "font-semibold text-rose" : "text-muted")}>
                            {task.due_date ? formatDate(task.due_date) : "—"}
                          </span>
                          {overdue && <Badge tone="rose">Overdue</Badge>}
                        </div>
                      </Td>
                      <Td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={<Edit3 className="size-3.5" />}
                            disabled={!can.write}
                            onClick={() => openEditTask(task)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Trash2 className="size-3.5 text-rose" />}
                            disabled={!can.write}
                            onClick={() => setDeleteTarget(task)}
                            aria-label={`Delete ${task.title}`}
                          />
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </>
      )}

      {/* Create / Edit Task Modal */}
      <TaskModal
        key={taskModalOpen ? (editingTask ? `task-${editingTask.id}-${editingTask.updated_at}` : `task-new-${defaultHorizon}`) : "task-closed"}
        open={taskModalOpen}
        task={editingTask}
        defaultHorizon={defaultHorizon}
        activeMembers={activeMembers}
        allMembers={members}
        tenantId={tenant.id}
        businessId={businessId}
        canWrite={can.write}
        onClose={() => setTaskModalOpen(false)}
        onSaved={async () => {
          setTaskModalOpen(false);
          await reload(true);
        }}
      />

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete roadmap task"
        size="sm"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" loading={deleting} onClick={handleDeleteTask}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Permanently remove <span className="font-semibold text-fg">{deleteTarget?.title}</span> from your roadmap?
        </p>
      </Modal>

      {/* Optional Standard Launch Checklist confirmation modal */}
      <Modal
        open={checklistModalOpen}
        onClose={() => !addingChecklist && setChecklistModalOpen(false)}
        title="Add standard launch checklist"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setChecklistModalOpen(false)} disabled={addingChecklist}>
              Cancel
            </Button>
            {missingChecklistItems.length > 0 && missingChecklistItems.length < STANDARD_LAUNCH_CHECKLIST.length && (
              <Button
                variant="outline"
                loading={addingChecklist}
                disabled={!can.write}
                onClick={() => handleInsertStandardChecklist(false)}
              >
                Add all 9 tasks
              </Button>
            )}
            <Button
              loading={addingChecklist}
              disabled={!can.write || missingChecklistItems.length === 0}
              icon={<ListChecks className="size-4" />}
              onClick={() => handleInsertStandardChecklist(true)}
            >
              {missingChecklistItems.length === STANDARD_LAUNCH_CHECKLIST.length
                ? "Add 9 checklist tasks"
                : missingChecklistItems.length === 0
                  ? "All 9 already added"
                  : `Add ${missingChecklistItems.length} missing task${missingChecklistItems.length === 1 ? "" : "s"}`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Notice tone="teal" title="Optional checklist template">
            This inserts real editable tasks into your{" "}
            <span className="font-medium text-fg">{business ? business.name : "workspace"}</span> roadmap. You can customize owners, horizons, and due dates or delete any item afterward.
          </Notice>

          <div className="space-y-2">
            {STANDARD_LAUNCH_CHECKLIST.map((item) => {
              const alreadyExists = existingTitleSet.has(item.title.toLowerCase());
              return (
                <div
                  key={item.title}
                  className={cn(
                    "flex items-start justify-between gap-3 rounded-xl border border-line bg-bg-soft p-3 text-xs",
                    alreadyExists && "opacity-60",
                  )}
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-fg">{item.title}</p>
                    <p className="text-muted">{item.description}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge tone={item.horizon === 30 ? "violet" : item.horizon === 60 ? "blue" : "teal"}>
                      {item.horizon}-day
                    </Badge>
                    {alreadyExists && <Badge tone="green">Already added</Badge>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ Task Card (Board View) */

function TaskCard({
  task,
  today,
  owner,
  businessName,
  activeMembers,
  canWrite,
  busy,
  onCycleStatus,
  onAssignOwner,
  onEdit,
  onDelete,
}: {
  task: RoadmapTask;
  today: string;
  owner: DirectoryMember | null;
  businessName: string | null;
  activeMembers: DirectoryMember[];
  canWrite: boolean;
  busy: boolean;
  onCycleStatus: () => void;
  onAssignOwner: (ownerId: string) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const overdue = isOverdue(task, today);
  const statusMeta = STATUS_META[task.status];
  const stageMeta = STAGE_MAP[task.journey_stage];

  const StatusIcon =
    task.status === "done"
      ? CheckCircle2
      : task.status === "in_progress"
        ? Clock
        : task.status === "blocked"
          ? OctagonAlert
          : Circle;

  return (
    <Card className={cn("space-y-3 p-4 transition", overdue && "border-rose/40", task.status === "done" && "opacity-80")}>
      {/* Badges */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={statusMeta.tone}>
            <StatusIcon className="size-3" />
            {statusMeta.label}
          </Badge>
          <Badge tone={stageMeta.tone}>{stageMeta.label}</Badge>
          {overdue && <Badge tone="rose">Overdue</Badge>}
        </div>

        <Button
          size="sm"
          variant="outline"
          disabled={!canWrite || busy}
          loading={busy}
          icon={<RefreshCw className="size-3" />}
          onClick={onCycleStatus}
          className="h-7 px-2 text-[11px]"
          title={`Cycle status to ${STATUS_META[statusMeta.next].label}`}
        >
          {statusMeta.nextLabel}
        </Button>
      </div>

      {/* Title & Description */}
      <div>
        <h4 className={cn("font-display text-sm font-semibold text-fg", task.status === "done" && "line-through text-muted")}>
          {task.title}
        </h4>
        {task.description && <p className="mt-1 text-xs leading-relaxed text-muted">{task.description}</p>}
        {businessName && <p className="mt-1 text-[11px] font-medium text-violet">{businessName}</p>}
      </div>

      {/* Due date & owner */}
      <div className="space-y-2 border-t border-line pt-2.5 text-xs">
        <div className="flex items-center justify-between gap-2 text-muted">
          <span className={cn("inline-flex items-center gap-1", overdue && "font-medium text-rose")}>
            <Calendar className="size-3.5" />
            {task.due_date ? formatDate(task.due_date) : "No due date"}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canWrite}
              onClick={onEdit}
              className="rounded-lg p-1 text-muted transition hover:bg-surface-2 hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={`Edit ${task.title}`}
            >
              <Edit3 className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={!canWrite}
              onClick={onDelete}
              className="rounded-lg p-1 text-muted transition hover:bg-surface-2 hover:text-rose disabled:cursor-not-allowed disabled:opacity-40"
              aria-label={`Delete ${task.title}`}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <User className="size-3.5 shrink-0 text-muted" />
          {canWrite ? (
            <Select
              aria-label={`Owner for ${task.title}`}
              value={task.owner_id ?? ""}
              disabled={busy}
              onChange={(e) => onAssignOwner(e.target.value)}
              className="h-8 py-0.5 text-xs"
            >
              <option value="">Unassigned</option>
              {activeMembers.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {memberLabel(m)}
                </option>
              ))}
              {owner && owner.status !== "active" && (
                <option value={owner.user_id}>{memberLabel(owner)} (inactive)</option>
              )}
            </Select>
          ) : (
            <span className="truncate text-muted">{owner ? memberLabel(owner) : "Unassigned"}</span>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ Task Create / Edit Modal */

function TaskModal({
  open,
  task,
  defaultHorizon,
  activeMembers,
  allMembers,
  tenantId,
  businessId,
  canWrite,
  onClose,
  onSaved,
}: {
  open: boolean;
  task: RoadmapTask | null;
  defaultHorizon: Horizon;
  activeMembers: DirectoryMember[];
  allMembers: DirectoryMember[];
  tenantId: string;
  businessId: string | null;
  canWrite: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { supabase } = useWorkspace();
  const toast = useToast();

  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [journeyStage, setJourneyStage] = useState<JourneyStage>(task?.journey_stage ?? "launch");
  const [horizon, setHorizon] = useState<string>(task ? (task.horizon ? String(task.horizon) : "") : String(defaultHorizon));
  const [dueDate, setDueDate] = useState(task?.due_date ?? "");
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? "todo");
  const [ownerId, setOwnerId] = useState(task?.owner_id ?? "");
  const [saving, setSaving] = useState(false);

  const existingOwner = ownerId ? allMembers.find((m) => m.user_id === ownerId) : null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canWrite) {
      toast("error", "Your role does not have permission to save tasks.");
      return;
    }
    if (!title.trim()) {
      toast("error", "Task title is required.");
      return;
    }

    const parsedHorizon = horizon === "30" ? 30 : horizon === "60" ? 60 : horizon === "90" ? 90 : null;

    setSaving(true);
    try {
      const payload = {
        tenant_id: tenantId,
        business_id: task ? task.business_id : businessId,
        title: title.trim(),
        description: description.trim() || null,
        journey_stage: journeyStage,
        horizon: parsedHorizon,
        due_date: dueDate.trim() || null,
        status,
        owner_id: ownerId || null,
      };

      const res = task
        ? await supabase.from("roadmap_tasks").update(payload).eq("id", task.id).eq("tenant_id", tenantId)
        : await supabase.from("roadmap_tasks").insert(payload);

      if (res.error) throw new Error(res.error.message);
      toast("success", task ? "Task updated." : "Task added to roadmap.");
      await onSaved();
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={task ? "Edit roadmap task" : "New roadmap task"}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="roadmap-task-form" loading={saving} disabled={!canWrite}>
            {task ? "Save changes" : "Create task"}
          </Button>
        </>
      }
    >
      <form id="roadmap-task-form" onSubmit={handleSubmit} className="space-y-4">
        <Field label="Task title *">
          <Input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Register Udyam MSME & verify GST applicability"
          />
        </Field>

        <Field label="Description & acceptance criteria">
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does done look like? Include deliverables or dependencies."
          />
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Horizon">
            <Select value={horizon} onChange={(e) => setHorizon(e.target.value)}>
              <option value="30">30-Day Horizon</option>
              <option value="60">60-Day Horizon</option>
              <option value="90">90-Day Horizon</option>
              <option value="">No horizon</option>
            </Select>
          </Field>

          <Field label="Journey stage">
            <Select value={journeyStage} onChange={(e) => setJourneyStage(e.target.value as JourneyStage)}>
              {JOURNEY_STAGES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)}>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="blocked">Blocked</option>
              <option value="done">Done</option>
            </Select>
          </Field>

          <Field label="Due date">
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Owner" hint="Populated from active teammates in your workspace">
          <Select value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Unassigned</option>
            {activeMembers.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {memberLabel(m)} ({m.role.replace("_", " ")})
              </option>
            ))}
            {existingOwner && existingOwner.status !== "active" && (
              <option value={existingOwner.user_id}>{memberLabel(existingOwner)} (inactive)</option>
            )}
          </Select>
        </Field>
      </form>
    </Modal>
  );
}
