"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Film,
  Globe,
  Hash,
  Image as ImageIcon,
  Kanban,
  Layers,
  Lock,
  Megaphone,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Video,
  XCircle,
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
  Select,
  Stat,
  Tabs,
  Textarea,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { InlineAiAssist } from "@/components/inline-ai-panel";
import { scoped, useWorkspace } from "@/components/workspace";
import type { AiDecisionOutput } from "@/lib/ai-gateway";
import { cn, errorMessage, formatDate } from "@/lib/utils";

type ContentChannel = "instagram" | "facebook" | "linkedin" | "youtube" | "whatsapp" | "x" | "blog" | "other";
type ContentFormat = "post" | "reel" | "story" | "carousel" | "video" | "article";
type ContentStatus = "brief" | "draft" | "in_review" | "approved" | "scheduled" | "published" | "rejected";
type ContentLanguage = "en" | "hi";

type ContentItem = {
  id: string;
  tenant_id: string;
  business_id: string | null;
  title: string;
  channel: ContentChannel;
  format: ContentFormat;
  language: string;
  audience: string | null;
  brief: string | null;
  caption: string | null;
  cta: string | null;
  status: ContentStatus;
  scheduled_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  published_url: string | null;
  review_notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

const CHANNELS: Record<ContentChannel, { label: string; limit: number; tone: Tone; handlePrefix: string }> = {
  instagram: { label: "Instagram", limit: 2200, tone: "rose", handlePrefix: "@" },
  facebook: { label: "Facebook", limit: 2000, tone: "blue", handlePrefix: "" },
  linkedin: { label: "LinkedIn", limit: 3000, tone: "blue", handlePrefix: "" },
  youtube: { label: "YouTube", limit: 5000, tone: "rose", handlePrefix: "@" },
  whatsapp: { label: "WhatsApp", limit: 1000, tone: "green", handlePrefix: "" },
  x: { label: "X", limit: 280, tone: "neutral", handlePrefix: "@" },
  blog: { label: "Blog", limit: 10000, tone: "violet", handlePrefix: "" },
  other: { label: "Other", limit: 2000, tone: "teal", handlePrefix: "" },
};

const FORMATS: { value: ContentFormat; label: string }[] = [
  { value: "post", label: "Post" },
  { value: "reel", label: "Reel" },
  { value: "story", label: "Story" },
  { value: "carousel", label: "Carousel" },
  { value: "video", label: "Video" },
  { value: "article", label: "Article" },
];

const PIPELINE_STAGES: { status: ContentStatus; label: string; tone: Tone; description: string }[] = [
  { status: "brief", label: "Brief", tone: "neutral", description: "Concept & messaging angle" },
  { status: "draft", label: "Draft", tone: "blue", description: "Copy & CTA in progress" },
  { status: "in_review", label: "In Review", tone: "amber", description: "Awaiting human approval" },
  { status: "approved", label: "Approved", tone: "teal", description: "Signed off to schedule" },
  { status: "scheduled", label: "Scheduled", tone: "violet", description: "Planned on editorial calendar" },
  { status: "published", label: "Published", tone: "green", description: "Verified live with URL" },
  { status: "rejected", label: "Changes Requested", tone: "rose", description: "Needs writer revisions" },
];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type FormState = {
  id: string | null;
  title: string;
  channel: ContentChannel;
  format: ContentFormat;
  language: ContentLanguage;
  audience: string;
  brief: string;
  caption: string;
  cta: string;
  scheduled_at: string;
  status: ContentStatus;
};

const EMPTY_FORM: FormState = {
  id: null,
  title: "",
  channel: "instagram",
  format: "post",
  language: "en",
  audience: "",
  brief: "",
  caption: "",
  cta: "",
  scheduled_at: "",
  status: "brief",
};

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeInput(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function localDateKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function FormatIcon({ format, className }: { format: ContentFormat; className?: string }) {
  switch (format) {
    case "reel":
      return <Film className={className} />;
    case "video":
      return <Video className={className} />;
    case "carousel":
      return <Layers className={className} />;
    case "article":
      return <FileText className={className} />;
    case "story":
      return <Clock className={className} />;
    default:
      return <ImageIcon className={className} />;
  }
}

function PostPreviewCard({
  form,
  brandName,
}: {
  form: FormState;
  brandName: string;
}) {
  const channelMeta = CHANNELS[form.channel];
  const slugHandle = brandName.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 18) || "thryeve";
  const handle = channelMeta.handlePrefix ? `${channelMeta.handlePrefix}${slugHandle}` : brandName;
  const captionLen = form.caption.length;
  const overLimit = captionLen > channelMeta.limit;

  return (
    <div className="flex flex-col rounded-2xl border border-line bg-bg-soft p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
          <Eye className="size-3.5 text-violet" /> Live post preview
        </span>
        <Badge tone={channelMeta.tone}>{channelMeta.label}</Badge>
      </div>

      {form.channel === "whatsapp" ? (
        <div className="rounded-2xl border border-green/25 bg-surface p-3.5">
          <div className="mb-2 flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-full bg-green/20 text-xs font-bold text-green">
              {brandName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-fg">{brandName}</p>
              <p className="text-[10px] text-muted">WhatsApp Business · {form.language === "hi" ? "हिन्दी" : "English"}</p>
            </div>
          </div>
          <div className="rounded-xl rounded-tl-none bg-green/12 p-3 text-xs leading-relaxed text-fg">
            {form.title && <p className="mb-1 font-semibold">{form.title}</p>}
            <p className="whitespace-pre-wrap break-words text-fg/90">
              {form.caption.trim() || "Write a message caption to preview how it will appear in WhatsApp."}
            </p>
            {form.cta.trim() && (
              <div className="mt-2.5 border-t border-green/20 pt-2 text-center font-medium text-green">
                {form.cta}
              </div>
            )}
          </div>
        </div>
      ) : form.channel === "blog" || form.format === "article" ? (
        <div className="rounded-2xl border border-line bg-surface p-4">
          <div className="mb-2 flex items-center gap-2 text-[11px] text-muted">
            <Globe className="size-3.5 text-violet" />
            <span className="truncate font-medium text-fg">{brandName}</span>
            <span>·</span>
            <span>{form.language === "hi" ? "हिन्दी" : "English"}</span>
          </div>
          <h4 className="font-display text-base font-semibold leading-snug text-fg">
            {form.title.trim() || "Article headline preview"}
          </h4>
          {form.audience.trim() && (
            <p className="mt-1 text-[11px] text-muted">For: {form.audience}</p>
          )}
          <p className="mt-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted">
            {form.caption.trim() || "Add your article excerpt or summary copy to preview it here."}
          </p>
          {form.cta.trim() && (
            <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-violet/15 px-3 py-1.5 text-xs font-semibold text-violet">
              {form.cta} <ExternalLink className="size-3" />
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center gap-2.5 border-b border-line px-3.5 py-2.5">
            <div className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-blue text-xs font-bold text-white">
              {brandName.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-fg">{handle}</p>
              <p className="truncate text-[10px] text-muted">
                {channelMeta.label} · {FORMATS.find((f) => f.value === form.format)?.label} · {form.language === "hi" ? "हिन्दी" : "EN"}
              </p>
            </div>
          </div>

          {form.channel !== "x" && (
            <div
              className={cn(
                "flex flex-col items-center justify-center border-b border-line bg-gradient-to-br from-violet/12 via-blue/8 to-teal/10 px-4 text-center",
                form.format === "reel" || form.format === "story" ? "aspect-[4/5] max-h-56" : "aspect-[16/9] max-h-44",
              )}
            >
              <div className="mb-2 grid size-10 place-items-center rounded-xl bg-surface/80 text-violet">
                <FormatIcon format={form.format} className="size-5" />
              </div>
              <p className="line-clamp-2 max-w-[240px] font-display text-xs font-semibold text-fg">
                {form.title.trim() || "Creative asset placeholder"}
              </p>
              <p className="mt-0.5 text-[10px] uppercase tracking-wider text-muted">
                {form.format} creative frame
              </p>
            </div>
          )}

          <div className="space-y-2.5 p-3.5">
            <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-fg/95">
              {form.caption.trim() || "Start typing your caption to preview how your post copy reads on this channel…"}
            </p>
            {form.cta.trim() && (
              <div className="flex items-center justify-between rounded-xl border border-violet/25 bg-violet/10 px-3 py-2">
                <span className="text-xs font-semibold text-violet">{form.cta}</span>
                <ExternalLink className="size-3.5 text-violet" />
              </div>
            )}
          </div>
        </div>
      )}

      <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-[11px] text-muted">
        <div className="flex items-center justify-between">
          <span>Caption length</span>
          <span className={cn("font-mono font-medium", overLimit ? "text-rose" : captionLen > channelMeta.limit * 0.85 ? "text-amber" : "text-fg")}>
            {captionLen} / {channelMeta.limit}
          </span>
        </div>
        {form.audience.trim() && (
          <div className="flex items-center justify-between gap-2">
            <span>Audience</span>
            <span className="truncate text-fg">{form.audience}</span>
          </div>
        )}
        {form.scheduled_at && (
          <div className="flex items-center justify-between gap-2">
            <span>Target slot</span>
            <span className="text-fg">{formatDate(fromLocalDatetimeInput(form.scheduled_at), { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        )}
        <p className="pt-1 text-[10px] text-muted/80">
          Visual mockup for editorial review only. Final platform rendering may vary.
        </p>
      </div>
    </div>
  );
}

export default function ContentStudioPage() {
  const { supabase, tenant, businessId, business, can } = useWorkspace();
  const toast = useToast();

  const [view, setView] = useState<"board" | "calendar">("board");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  // Create / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Workflow modals
  const [rejectTarget, setRejectTarget] = useState<ContentItem | null>(null);
  const [rejectNotes, setRejectNotes] = useState("");

  const [scheduleTarget, setScheduleTarget] = useState<ContentItem | null>(null);
  const [scheduleDate, setScheduleDate] = useState("");

  const [publishTarget, setPublishTarget] = useState<ContentItem | null>(null);
  const [publishUrl, setPublishUrl] = useState("");
  const [publishConfirmed, setPublishConfirmed] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<ContentItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: items, error, loading, reload } = useAsync<ContentItem[]>(async () => {
    const q = scoped(
      supabase.from("content_items").select("*"),
      tenant.id,
      businessId,
    ).order("updated_at", { ascending: false });
    return must(await q) as ContentItem[];
  }, [supabase, tenant.id, businessId]);

  const allItems = useMemo(() => items ?? [], [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allItems.filter((it) => {
      if (channelFilter !== "all" && it.channel !== channelFilter) return false;
      if (!q) return true;
      return (
        it.title.toLowerCase().includes(q) ||
        (it.caption ?? "").toLowerCase().includes(q) ||
        (it.brief ?? "").toLowerCase().includes(q) ||
        (it.audience ?? "").toLowerCase().includes(q)
      );
    });
  }, [allItems, channelFilter, search]);

  const counts = useMemo(() => {
    const byStatus: Record<ContentStatus, number> = {
      brief: 0,
      draft: 0,
      in_review: 0,
      approved: 0,
      scheduled: 0,
      published: 0,
      rejected: 0,
    };
    for (const item of allItems) {
      if (item.status in byStatus) byStatus[item.status] += 1;
    }
    return byStatus;
  }, [allItems]);

  const openCreate = (presetDate?: string) => {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM,
      scheduled_at: presetDate ?? "",
    });
    setEditorOpen(true);
  };

  const openEdit = (item: ContentItem) => {
    setEditingItem(item);
    setForm({
      id: item.id,
      title: item.title,
      channel: item.channel,
      format: item.format,
      language: item.language === "hi" ? "hi" : "en",
      audience: item.audience ?? "",
      brief: item.brief ?? "",
      caption: item.caption ?? "",
      cta: item.cta ?? "",
      scheduled_at: toLocalDatetimeInput(item.scheduled_at),
      status: item.status,
    });
    setEditorOpen(true);
  };

  const canEditCurrent = editingItem
    ? editingItem.status === "brief" || editingItem.status === "draft" || editingItem.status === "rejected"
      ? can.write
      : can.approve
    : can.write;

  const handleSave = async (submitForReview = false) => {
    if (!form.title.trim()) {
      toast("error", "Title is required.");
      return;
    }
    setSaving(true);
    try {
      const nextStatus: ContentStatus = submitForReview
        ? "in_review"
        : editingItem
          ? editingItem.status === "rejected" && form.status === "rejected"
            ? "draft"
            : form.status
          : form.status === "draft"
            ? "draft"
            : "brief";

      const payload = {
        title: form.title.trim(),
        channel: form.channel,
        format: form.format,
        language: form.language,
        audience: form.audience.trim() || null,
        brief: form.brief.trim() || null,
        caption: form.caption.trim() || null,
        cta: form.cta.trim() || null,
        scheduled_at: fromLocalDatetimeInput(form.scheduled_at),
        status: nextStatus,
        ...(submitForReview ? { review_notes: null } : {}),
      };

      if (editingItem) {
        const res = await supabase
          .from("content_items")
          .update(payload)
          .eq("id", editingItem.id)
          .eq("tenant_id", tenant.id);
        if (res.error) throw res.error;
        toast("success", submitForReview ? "Submitted for editorial review." : "Content item updated.");
      } else {
        const res = await supabase.from("content_items").insert({
          ...payload,
          tenant_id: tenant.id,
          business_id: businessId,
        });
        if (res.error) throw res.error;
        toast("success", submitForReview ? "Created and submitted for review." : "Content item created.");
      }
      setEditorOpen(false);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const transitionStatus = async (item: ContentItem, status: ContentStatus, extra?: Record<string, unknown>, successMsg?: string) => {
    setBusyId(item.id);
    try {
      const res = await supabase
        .from("content_items")
        .update({ status, ...extra })
        .eq("id", item.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", successMsg ?? `Moved to ${status.replace("_", " ")}.`);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectTarget) return;
    if (!rejectNotes.trim()) {
      toast("error", "Please enter review notes explaining what needs to change.");
      return;
    }
    setSaving(true);
    try {
      const res = await supabase
        .from("content_items")
        .update({ status: "rejected", review_notes: rejectNotes.trim() })
        .eq("id", rejectTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Changes requested and review notes saved.");
      setRejectTarget(null);
      setRejectNotes("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleSubmit = async () => {
    if (!scheduleTarget) return;
    const iso = fromLocalDatetimeInput(scheduleDate);
    if (!iso) {
      toast("error", "Choose a valid schedule date and time.");
      return;
    }
    setSaving(true);
    try {
      const res = await supabase
        .from("content_items")
        .update({ status: "scheduled", scheduled_at: iso })
        .eq("id", scheduleTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Item scheduled on editorial calendar.");
      setScheduleTarget(null);
      setScheduleDate("");
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handlePublishSubmit = async () => {
    if (!publishTarget) return;
    if (!isValidHttpUrl(publishUrl)) {
      toast("error", "Enter a valid public http:// or https:// URL.");
      return;
    }
    if (!publishConfirmed) {
      toast("error", "Please confirm the post has been verified live on the platform.");
      return;
    }
    setSaving(true);
    try {
      const res = await supabase
        .from("content_items")
        .update({ status: "published", published_url: publishUrl.trim() })
        .eq("id", publishTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Marked as published with verified URL.");
      setPublishTarget(null);
      setPublishUrl("");
      setPublishConfirmed(false);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await supabase
        .from("content_items")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      toast("success", "Content item deleted.");
      setDeleteTarget(null);
      setEditorOpen(false);
      await reload(true);
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  // Calendar math
  const calendarDays = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, idx) => {
      const date = new Date(year, month, idx - startOffset + 1);
      return {
        date,
        key: localDateKey(date),
        inMonth: date.getMonth() === month,
      };
    });
  }, [monthCursor]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ContentItem[]>();
    for (const item of filteredItems) {
      if (!item.scheduled_at) continue;
      const d = new Date(item.scheduled_at);
      if (Number.isNaN(d.getTime())) continue;
      const key = localDateKey(d);
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [filteredItems]);

  const unscheduledItems = useMemo(
    () => filteredItems.filter((i) => !i.scheduled_at),
    [filteredItems],
  );

  const handleApplyAiDraft = async (output: AiDecisionOutput) => {
    if (!can.write) {
      throw new Error("Your role has read-only access and cannot create content drafts.");
    }
    const draft = output.draft;
    const title = (draft?.title || draft?.headline || output.recommendations[0]?.title || "AI Content Draft").trim();
    const caption = (draft?.caption || draft?.subtext || output.recommendations[0]?.detail || "").trim() || null;
    const cta = (draft?.cta || "").trim() || null;
    const brief = (output.summary || "").trim() || null;
    const combinedText = `${title} ${caption ?? ""} ${brief ?? ""}`;
    const language: ContentLanguage = /[\u0900-\u097F]/.test(combinedText) ? "hi" : "en";
    const channel: ContentChannel =
      channelFilter !== "all" && channelFilter in CHANNELS ? (channelFilter as ContentChannel) : "instagram";

    const res = await supabase.from("content_items").insert({
      tenant_id: tenant.id,
      business_id: businessId,
      title,
      channel,
      format: "post",
      language,
      brief,
      caption,
      cta,
      status: "draft",
    });
    if (res.error) throw new Error(res.error.message);
    toast("success", `Saved "${title}" as a draft for human review.`);
    await reload(true);
  };

  const todayKey = localDateKey(new Date());
  const channelLimit = CHANNELS[form.channel].limit;
  const captionLen = form.caption.length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Growth engine"
        title="Content Studio"
        description="Plan briefs, draft channel-ready copy, route posts through human approval, and track your editorial calendar."
        actions={
          <>
            <InlineAiAssist
              workflow="content_draft"
              buttonLabel="Draft with Gemini AI"
              title="Gemini Bilingual Content Drafter"
              options={channelFilter !== "all" ? { channel: channelFilter } : undefined}
              applyLabel="Save as Draft in Content Studio"
              onApply={can.write ? handleApplyAiDraft : undefined}
            />
            <Button
              icon={<Plus className="size-4" />}
              disabled={!can.write}
              title={!can.write ? "Your role has read-only access" : undefined}
              onClick={() => openCreate()}
            >
              New content item
            </Button>
          </>
        }
      />

      <Notice
        tone="amber"
        title="Editorial workflow only — social publishing APIs are not connected yet"
        icon={<AlertCircle className="mt-0.5 size-4 shrink-0 text-amber" />}
      >
        Direct integrations with Meta / Instagram, LinkedIn, and YouTube are not connected yet. Scheduling tracks your
        internal editorial calendar, and marking an item Published requires entering and confirming a live public URL.
        Approvals and publishing transitions are enforced both in the UI and by database triggers (Owner, Admin, or
        Marketing roles only).
      </Notice>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total content items" value={allItems.length} hint={business ? business.name : "All businesses"} icon={<Megaphone className="size-4" />} tone="violet" />
        <Stat label="Awaiting review" value={counts.in_review} hint={can.approve ? "Ready for your sign-off" : "Pending approver"} icon={<ShieldCheck className="size-4" />} tone="amber" />
        <Stat label="Scheduled" value={counts.scheduled} hint="On editorial calendar" icon={<CalendarIcon className="size-4" />} tone="blue" />
        <Stat label="Published" value={counts.published} hint="Verified with live URL" icon={<CheckCircle2 className="size-4" />} tone="green" />
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs
          value={view}
          onChange={setView}
          tabs={[
            { value: "board", label: <span className="inline-flex items-center gap-1.5"><Kanban className="size-3.5" /> Pipeline Board</span>, count: filteredItems.length },
            { value: "calendar", label: <span className="inline-flex items-center gap-1.5"><CalendarIcon className="size-3.5" /> Monthly Calendar</span> },
          ]}
        />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, caption, brief…"
              className="h-10 pl-9 sm:w-56"
            />
          </div>
          <Select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value)}
            className="h-10 sm:w-44"
            aria-label="Filter by channel"
          >
            <option value="all">All channels</option>
            {(Object.keys(CHANNELS) as ContentChannel[]).map((ch) => (
              <option key={ch} value={ch}>
                {CHANNELS[ch].label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {loading ? (
        <LoadingBlock rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => reload()} />
      ) : allItems.length === 0 ? (
        <EmptyState
          icon={<Megaphone className="size-5" />}
          title="No content items yet"
          description="Create your first content brief or draft to start building your approval-gated editorial pipeline."
          action={
            can.write ? (
              <Button icon={<Plus className="size-4" />} onClick={() => openCreate()}>
                Create first content item
              </Button>
            ) : undefined
          }
        />
      ) : view === "board" ? (
        <div className="scrollbar-thin flex gap-4 overflow-x-auto pb-4">
          {PIPELINE_STAGES.map((stage) => {
            const colItems = filteredItems.filter((i) => i.status === stage.status);
            return (
              <div
                key={stage.status}
                className="flex w-[310px] shrink-0 flex-col rounded-2xl border border-line bg-bg-soft/70 p-3"
              >
                <div className="mb-3 flex items-center justify-between gap-2 px-1">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge tone={stage.tone}>{stage.label}</Badge>
                      <span className="text-xs font-semibold text-muted">{colItems.length}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-muted">{stage.description}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {colItems.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-xs text-muted">
                      No items in {stage.label.toLowerCase()}
                    </div>
                  ) : (
                    colItems.map((item) => {
                      const ch = CHANNELS[item.channel] ?? CHANNELS.other;
                      const isBusy = busyId === item.id;
                      const writerEditable =
                        item.status === "brief" || item.status === "draft" || item.status === "rejected";

                      return (
                        <div
                          key={item.id}
                          className="card space-y-2.5 p-3.5 transition hover:border-line-strong"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={ch.tone}>{ch.label}</Badge>
                              <Badge tone="neutral">{item.format}</Badge>
                              <Badge tone="neutral">{item.language === "hi" ? "हिं" : "EN"}</Badge>
                            </div>
                            <button
                              onClick={() => openEdit(item)}
                              className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-fg"
                              aria-label="Inspect or edit item"
                            >
                              <Edit3 className="size-3.5" />
                            </button>
                          </div>

                          <button
                            onClick={() => openEdit(item)}
                            className="block w-full text-left font-display text-sm font-semibold text-fg hover:text-violet"
                          >
                            {item.title}
                          </button>

                          {(item.caption || item.brief) && (
                            <p className="line-clamp-3 text-xs leading-relaxed text-muted">
                              {item.caption || item.brief}
                            </p>
                          )}

                          {item.cta && (
                            <p className="inline-flex items-center gap-1 text-[11px] font-medium text-violet">
                              <Hash className="size-3" /> CTA: {item.cta}
                            </p>
                          )}

                          {item.scheduled_at && (
                            <div className="flex items-center gap-1.5 text-[11px] text-muted">
                              <CalendarIcon className="size-3 text-blue" />
                              <span>
                                {formatDate(item.scheduled_at, {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </div>
                          )}

                          {item.approved_at && (
                            <div className="flex items-center gap-1.5 text-[11px] text-teal">
                              <ShieldCheck className="size-3" />
                              <span>Approved {formatDate(item.approved_at)}</span>
                            </div>
                          )}

                          {item.review_notes && (
                            <div className="rounded-lg border border-rose/25 bg-rose/8 p-2 text-[11px] text-rose">
                              <span className="font-semibold">Review note: </span>
                              {item.review_notes}
                            </div>
                          )}

                          {item.published_url && (
                            <a
                              href={item.published_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs font-medium text-green hover:underline"
                            >
                              <ExternalLink className="size-3" /> View published post
                            </a>
                          )}

                          {/* Workflow Actions */}
                          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
                            {writerEditable && can.write && (
                              <>
                                {item.status === "brief" && (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    loading={isBusy}
                                    onClick={() => transitionStatus(item, "draft", undefined, "Moved to draft.")}
                                  >
                                    Start draft
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="primary"
                                  loading={isBusy}
                                  icon={<Send className="size-3" />}
                                  onClick={() =>
                                    transitionStatus(
                                      item,
                                      "in_review",
                                      { review_notes: null },
                                      "Submitted for approval.",
                                    )
                                  }
                                >
                                  Submit for review
                                </Button>
                              </>
                            )}

                            {item.status === "in_review" && (
                              can.approve ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    loading={isBusy}
                                    icon={<CheckCircle2 className="size-3" />}
                                    onClick={() =>
                                      transitionStatus(
                                        item,
                                        "approved",
                                        { review_notes: null },
                                        "Content approved.",
                                      )
                                    }
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={isBusy}
                                    icon={<XCircle className="size-3 text-rose" />}
                                    onClick={() => {
                                      setRejectTarget(item);
                                      setRejectNotes(item.review_notes ?? "");
                                    }}
                                  >
                                    Request changes
                                  </Button>
                                </>
                              ) : (
                                <div className="flex w-full items-center justify-between gap-2 text-[11px] text-muted">
                                  <span className="inline-flex items-center gap-1">
                                    <Lock className="size-3 text-amber" /> Approver role required
                                  </span>
                                  {can.write && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      loading={isBusy}
                                      onClick={() =>
                                        transitionStatus(item, "draft", undefined, "Pulled back to draft.")
                                      }
                                    >
                                      Pull to draft
                                    </Button>
                                  )}
                                </div>
                              )
                            )}

                            {item.status === "approved" && (
                              can.approve ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={isBusy}
                                    icon={<CalendarIcon className="size-3" />}
                                    onClick={() => {
                                      setScheduleTarget(item);
                                      setScheduleDate(toLocalDatetimeInput(item.scheduled_at));
                                    }}
                                  >
                                    Schedule
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={isBusy}
                                    icon={<ExternalLink className="size-3" />}
                                    onClick={() => {
                                      setPublishTarget(item);
                                      setPublishUrl(item.published_url ?? "");
                                      setPublishConfirmed(false);
                                    }}
                                  >
                                    Mark published
                                  </Button>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                                  <Lock className="size-3 text-teal" /> Only approvers may schedule or publish
                                </span>
                              )
                            )}

                            {item.status === "scheduled" && (
                              can.approve ? (
                                <>
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    disabled={isBusy}
                                    icon={<CheckCircle2 className="size-3" />}
                                    onClick={() => {
                                      setPublishTarget(item);
                                      setPublishUrl(item.published_url ?? "");
                                      setPublishConfirmed(false);
                                    }}
                                  >
                                    Mark published
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    disabled={isBusy}
                                    onClick={() => {
                                      setScheduleTarget(item);
                                      setScheduleDate(toLocalDatetimeInput(item.scheduled_at));
                                    }}
                                  >
                                    Reschedule
                                  </Button>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                                  <Lock className="size-3 text-violet" /> Scheduled by approver
                                </span>
                              )
                            )}

                            {item.status === "published" && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-green">
                                <CheckCircle2 className="size-3" /> Verified live
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">
                  {new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(monthCursor)}
                </h2>
                <p className="text-xs text-muted">
                  Items plotted by their scheduled date &amp; time.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ChevronLeft className="size-4" />}
                  onClick={() => setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1))}
                  aria-label="Previous month"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const now = new Date();
                    setMonthCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                  }}
                >
                  Today
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<ChevronRight className="size-4" />}
                  onClick={() => setMonthCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1))}
                  aria-label="Next month"
                />
              </div>
            </div>

            <div className="scrollbar-thin overflow-x-auto">
              <div className="min-w-[680px]">
                <div className="grid grid-cols-7 gap-1.5 pb-2">
                  {WEEKDAYS.map((day) => (
                    <div key={day} className="px-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {calendarDays.map(({ date, key, inMonth }) => {
                    const dayItems = itemsByDate.get(key) ?? [];
                    const isToday = key === todayKey;
                    const preset = `${key}T10:00`;
                    return (
                      <div
                        key={key}
                        className={cn(
                          "group flex min-h-[112px] flex-col rounded-xl border p-2 transition",
                          inMonth ? "border-line bg-bg-soft/60" : "border-line/50 bg-bg/40 opacity-50",
                          isToday && "border-violet/60 ring-1 ring-violet/30",
                        )}
                      >
                        <div className="mb-1.5 flex items-center justify-between">
                          <span
                            className={cn(
                              "grid size-6 place-items-center rounded-md text-xs font-semibold",
                              isToday ? "bg-violet text-white" : "text-muted",
                            )}
                          >
                            {date.getDate()}
                          </span>
                          {can.write && (
                            <button
                              onClick={() => openCreate(preset)}
                              className="rounded p-0.5 text-muted opacity-0 transition hover:bg-surface-2 hover:text-fg group-hover:opacity-100"
                              title={`Create content for ${key}`}
                              aria-label={`Create content for ${key}`}
                            >
                              <Plus className="size-3.5" />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1">
                          {dayItems.map((it) => {
                            const stageMeta = PIPELINE_STAGES.find((s) => s.status === it.status);
                            const timeStr = it.scheduled_at
                              ? new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(
                                  new Date(it.scheduled_at),
                                )
                              : "";
                            return (
                              <button
                                key={it.id}
                                onClick={() => openEdit(it)}
                                className="block w-full rounded-lg border border-line bg-surface px-2 py-1 text-left transition hover:border-violet/50"
                              >
                                <div className="flex items-center justify-between gap-1 text-[10px] text-muted">
                                  <span className="truncate font-medium text-fg">{CHANNELS[it.channel].label}</span>
                                  <span>{timeStr}</span>
                                </div>
                                <p className="truncate text-[11px] font-medium text-fg">{it.title}</p>
                                <span className="text-[9px] uppercase tracking-wider text-muted">
                                  {stageMeta?.label ?? it.status}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {unscheduledItems.length > 0 && (
            <Card>
              <h3 className="mb-3 font-display text-sm font-semibold">
                Unscheduled items ({unscheduledItems.length})
              </h3>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {unscheduledItems.map((it) => {
                  const stageMeta = PIPELINE_STAGES.find((s) => s.status === it.status);
                  return (
                    <button
                      key={it.id}
                      onClick={() => openEdit(it)}
                      className="flex items-start justify-between gap-2 rounded-xl border border-line bg-bg-soft p-3 text-left transition hover:border-line-strong"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-fg">{it.title}</p>
                        <p className="mt-0.5 text-xs text-muted">
                          {CHANNELS[it.channel].label} · {it.format}
                        </p>
                      </div>
                      <Badge tone={stageMeta?.tone ?? "neutral"}>{stageMeta?.label ?? it.status}</Badge>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Create / Edit Content Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        size="xl"
        title={editingItem ? `Edit content · ${editingItem.title}` : "Create content item"}
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <div>
              {editingItem && can.write && (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<Trash2 className="size-3.5" />}
                  onClick={() => setDeleteTarget(editingItem)}
                >
                  Delete
                </Button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" onClick={() => setEditorOpen(false)}>
                Cancel
              </Button>
              {canEditCurrent && (
                <>
                  <Button variant="secondary" loading={saving} onClick={() => handleSave(false)}>
                    {editingItem ? "Save changes" : "Save"}
                  </Button>
                  {(!editingItem ||
                    editingItem.status === "brief" ||
                    editingItem.status === "draft" ||
                    editingItem.status === "rejected") && (
                    <Button loading={saving} icon={<Send className="size-3.5" />} onClick={() => handleSave(true)}>
                      Save &amp; submit for review
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        }
      >
        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="space-y-4">
            {!canEditCurrent && (
              <Notice tone="amber" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
                This item is in <strong>{editingItem?.status.replace("_", " ")}</strong> state and can only be modified
                by an Owner, Admin, or Marketing Manager.
              </Notice>
            )}

            <Field label="Title *">
              <Input
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g., Festive launch reel — 3 customer pain points"
                disabled={!canEditCurrent}
              />
            </Field>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Channel">
                <Select
                  value={form.channel}
                  onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value as ContentChannel }))}
                  disabled={!canEditCurrent}
                >
                  {(Object.keys(CHANNELS) as ContentChannel[]).map((ch) => (
                    <option key={ch} value={ch}>
                      {CHANNELS[ch].label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Format">
                <Select
                  value={form.format}
                  onChange={(e) => setForm((f) => ({ ...f, format: e.target.value as ContentFormat }))}
                  disabled={!canEditCurrent}
                >
                  {FORMATS.map((fmt) => (
                    <option key={fmt.value} value={fmt.value}>
                      {fmt.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Language">
                <Select
                  value={form.language}
                  onChange={(e) => setForm((f) => ({ ...f, language: e.target.value as ContentLanguage }))}
                  disabled={!canEditCurrent}
                >
                  <option value="en">English (en)</option>
                  <option value="hi">हिन्दी (hi)</option>
                </Select>
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Target audience">
                <Input
                  value={form.audience}
                  onChange={(e) => setForm((f) => ({ ...f, audience: e.target.value }))}
                  placeholder="e.g., Tier-2 MSME founders, local shoppers"
                  disabled={!canEditCurrent}
                />
              </Field>

              <Field
                label="Target publish slot"
                hint="Sets planned date on calendar; formal scheduling requires approval."
              >
                <Input
                  type="datetime-local"
                  value={form.scheduled_at}
                  onChange={(e) => setForm((f) => ({ ...f, scheduled_at: e.target.value }))}
                  disabled={!canEditCurrent}
                />
              </Field>
            </div>

            {(!editingItem || editingItem.status === "brief" || editingItem.status === "draft") && (
              <Field label="Working stage">
                <Select
                  value={form.status === "draft" ? "draft" : "brief"}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ContentStatus }))}
                  disabled={!canEditCurrent}
                >
                  <option value="brief">Brief (idea &amp; outline)</option>
                  <option value="draft">Draft (copy ready for polish)</option>
                </Select>
              </Field>
            )}

            <Field label="Editorial brief">
              <Textarea
                value={form.brief}
                onChange={(e) => setForm((f) => ({ ...f, brief: e.target.value }))}
                placeholder="Objective, key message, visual shot notes, or proof points…"
                disabled={!canEditCurrent}
              />
            </Field>

            <Field
              label={
                <span className="flex items-center justify-between">
                  <span>Caption / Post copy</span>
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      captionLen > channelLimit
                        ? "text-rose"
                        : captionLen > channelLimit * 0.85
                          ? "text-amber"
                          : "text-muted",
                    )}
                  >
                    {captionLen} / {channelLimit} chars ({CHANNELS[form.channel].label} recommended)
                  </span>
                </span>
              }
              error={
                captionLen > channelLimit
                  ? `Caption exceeds ${CHANNELS[form.channel].label} recommended limit of ${channelLimit} characters.`
                  : null
              }
            >
              <Textarea
                value={form.caption}
                onChange={(e) => setForm((f) => ({ ...f, caption: e.target.value }))}
                placeholder="Write the full post caption, hashtags, or message body…"
                className="min-h-[120px]"
                disabled={!canEditCurrent}
              />
            </Field>

            <Field label="Call to action (CTA)">
              <Input
                value={form.cta}
                onChange={(e) => setForm((f) => ({ ...f, cta: e.target.value }))}
                placeholder="e.g., Book a free demo on WhatsApp"
                disabled={!canEditCurrent}
              />
            </Field>
          </div>

          <PostPreviewCard form={form} brandName={business?.name ?? tenant.name} />
        </div>
      </Modal>

      {/* Request Changes Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Request changes"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={saving} icon={<MessageSquare className="size-3.5" />} onClick={handleRejectSubmit}>
              Send back to writer
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Provide clear feedback for <strong className="text-fg">{rejectTarget?.title}</strong>. The item will move to{" "}
            <strong>Changes Requested</strong> so the writer can revise and resubmit.
          </p>
          <Field label="Review notes *">
            <Textarea
              value={rejectNotes}
              onChange={(e) => setRejectNotes(e.target.value)}
              placeholder="Explain what needs to be updated (tone, claims, CTA, compliance, etc.)…"
            />
          </Field>
        </div>
      </Modal>

      {/* Schedule Modal */}
      <Modal
        open={Boolean(scheduleTarget)}
        onClose={() => setScheduleTarget(null)}
        title="Schedule approved content"
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleTarget(null)}>
              Cancel
            </Button>
            <Button loading={saving} icon={<CalendarIcon className="size-3.5" />} onClick={handleScheduleSubmit}>
              Confirm schedule
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Notice tone="blue" icon={<CalendarIcon className="mt-0.5 size-4 shrink-0 text-blue" />}>
            Scheduling places this approved item on your internal editorial calendar. Automated social posting is not
            enabled yet.
          </Notice>
          <p className="text-sm text-muted">
            Item: <strong className="text-fg">{scheduleTarget?.title}</strong>
          </p>
          <Field label="Publish date & time *">
            <Input
              type="datetime-local"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
            />
          </Field>
        </div>
      </Modal>

      {/* Mark Published Confirmation Modal */}
      <Modal
        open={Boolean(publishTarget)}
        onClose={() => setPublishTarget(null)}
        title="Confirm published post"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPublishTarget(null)}>
              Cancel
            </Button>
            <Button
              loading={saving}
              disabled={!publishConfirmed || !isValidHttpUrl(publishUrl)}
              icon={<CheckCircle2 className="size-3.5" />}
              onClick={handlePublishSubmit}
            >
              Mark published
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Notice tone="teal" icon={<ShieldCheck className="mt-0.5 size-4 shrink-0 text-teal" />}>
            Because social APIs are not connected yet, marking <strong className="text-fg">{publishTarget?.title}</strong>{" "}
            as Published requires a valid live URL and human verification.
          </Notice>

          <Field
            label="Public post URL *"
            error={publishUrl.trim() && !isValidHttpUrl(publishUrl) ? "URL must start with http:// or https://" : null}
          >
            <Input
              type="url"
              value={publishUrl}
              onChange={(e) => setPublishUrl(e.target.value)}
              placeholder="https://www.instagram.com/p/..."
            />
          </Field>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg-soft p-3 text-xs text-fg">
            <input
              type="checkbox"
              checked={publishConfirmed}
              onChange={(e) => setPublishConfirmed(e.target.checked)}
              className="mt-0.5 size-4 accent-violet"
            />
            <span>
              I confirm this post is live on{" "}
              <strong>{publishTarget ? CHANNELS[publishTarget.channel].label : "the platform"}</strong> and I have
              verified the public URL above.
            </span>
          </label>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        size="sm"
        title="Delete content item?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={saving} onClick={handleDelete}>
              Delete permanently
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Are you sure you want to delete <strong className="text-fg">{deleteTarget?.title}</strong>? This action
          cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
