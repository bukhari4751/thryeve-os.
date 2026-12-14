"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  KeyRound,
  Link2,
  Lock,
  Mail,
  Plus,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Shield,
  Trash2,
  User as UserIcon,
  UserMinus,
  UserPlus,
  Users,
} from "lucide-react";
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
  Notice,
  PageHeader,
  Select,
  Table,
  Tabs,
  Td,
  Textarea,
  Th,
  type Tone,
} from "@/components/ui";
import { must, useAsync, useToast } from "@/components/hooks";
import { useWorkspace } from "@/components/workspace";
import { ROLE_LABEL, type AppRole, type Business } from "@/lib/types";
import { cn, errorMessage, formatDate, timeAgo } from "@/lib/utils";

type SettingsTab = "profile" | "workspace" | "businesses" | "team" | "audit";

const VALID_TABS: SettingsTab[] = ["profile", "workspace", "businesses", "team", "audit"];
const CURRENCIES = [
  { code: "INR", label: "INR — Indian Rupee (₹)" },
  { code: "USD", label: "USD — US Dollar ($)" },
  { code: "EUR", label: "EUR — Euro (€)" },
  { code: "GBP", label: "GBP — British Pound (£)" },
  { code: "AED", label: "AED — UAE Dirham (AED)" },
];

const BUSINESS_STAGES: { value: Business["stage"]; label: string; tone: Tone }[] = [
  { value: "idea", label: "Idea", tone: "neutral" },
  { value: "validating", label: "Validating", tone: "blue" },
  { value: "funding", label: "Funding", tone: "amber" },
  { value: "launching", label: "Launching", tone: "violet" },
  { value: "operating", label: "Operating", tone: "teal" },
  { value: "scaling", label: "Scaling", tone: "green" },
];

const ALL_ROLES: AppRole[] = [
  "owner",
  "admin",
  "business_owner",
  "executive",
  "analyst",
  "finance",
  "marketing",
  "content_creator",
  "operations",
  "viewer",
  "partner",
];

type DirectoryMember = {
  user_id: string;
  full_name: string | null;
  email: string;
  role: AppRole;
  status: string;
  joined_at: string;
};

type InvitationRow = {
  id: string;
  tenant_id: string;
  email: string;
  role: AppRole;
  token: string;
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  accepted_by: string | null;
  created_at: string;
};

type AuditLogRow = {
  id: number;
  tenant_id: string;
  actor_id: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
};

type BusinessForm = {
  id: string | null;
  name: string;
  category: string;
  stage: Business["stage"];
  city: string;
  state: string;
  description: string;
  goals: string;
};

const EMPTY_BIZ_FORM: BusinessForm = {
  id: null,
  name: "",
  category: "",
  stage: "idea",
  city: "",
  state: "",
  description: "",
  goals: "",
};

function isSettingsTab(v: string | null): v is SettingsTab {
  return Boolean(v && VALID_TABS.includes(v as SettingsTab));
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/* ------------------------------------------------------------------ Tab 1: Profile */
function ProfileSection() {
  const { supabase, user, profile, role, setLocale } = useWorkspace();
  const router = useRouter();
  const toast = useToast();

  const [fullName, setFullName] = useState(profile.full_name ?? "");
  const [phone, setPhone] = useState(profile.phone ?? "");
  const [locale, setLocaleState] = useState<"en" | "hi">(profile.locale ?? "en");
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
          locale,
        })
        .eq("id", user.id);
      if (res.error) throw res.error;
      await setLocale(locale);
      router.refresh();
      toast("success", "Profile saved.");
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Personal profile"
        subtitle="Manage your display name, contact number, and preferred interface language."
        icon={<UserIcon className="size-4" />}
        action={<Badge tone="violet">{ROLE_LABEL[role]}</Badge>}
      />

      <form onSubmit={handleSave} className="space-y-4">
        <Field label="Account email" hint="Managed by authentication provider.">
          <Input value={user.email ?? ""} disabled className="opacity-70" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
            />
          </Field>

          <Field label="Phone number">
            <Input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
            />
          </Field>
        </div>

        <Field
          label="Preferred language"
          hint="Immediately updates navigation and interface language."
        >
          <Select
            value={locale}
            onChange={(e) => setLocaleState(e.target.value as "en" | "hi")}
          >
            <option value="en">English (en)</option>
            <option value="hi">हिन्दी — Hindi (hi)</option>
          </Select>
        </Field>

        <div className="flex justify-end pt-2">
          <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ------------------------------------------------------------------ Tab 2: Workspace */
function WorkspaceSection() {
  const { supabase, tenant, role, can } = useWorkspace();
  const router = useRouter();
  const toast = useToast();

  const [name, setName] = useState(tenant.name);
  const [currency, setCurrency] = useState((tenant.default_currency || "INR").trim());
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can.admin) return;
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 120) {
      toast("error", "Workspace name must be between 2 and 120 characters.");
      return;
    }
    setSaving(true);
    try {
      const res = await supabase
        .from("tenants")
        .update({ name: trimmed, default_currency: currency })
        .eq("id", tenant.id);
      if (res.error) throw res.error;
      router.refresh();
      toast("success", "Workspace settings updated.");
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader
        title="Workspace settings"
        subtitle="Tenant name and default reporting currency used across finance and funding modules."
        icon={<Building2 className="size-4" />}
      />

      {!can.admin ? (
        <div className="space-y-4">
          <Notice tone="amber" icon={<Lock className="mt-0.5 size-4 shrink-0 text-amber" />}>
            Only Tenant Owners and Tenant Admins can modify workspace settings. Your current role is{" "}
            <strong className="text-fg">{ROLE_LABEL[role]}</strong>.
          </Notice>

          <dl className="grid gap-3 rounded-xl border border-line bg-bg-soft p-4 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted">Workspace name</dt>
              <dd className="mt-0.5 font-medium text-fg">{tenant.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Default currency</dt>
              <dd className="mt-0.5 font-medium text-fg">{tenant.default_currency}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Workspace slug</dt>
              <dd className="mt-0.5 font-mono text-xs text-muted">{tenant.slug}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Workspace ID</dt>
              <dd className="mt-0.5 truncate font-mono text-xs text-muted">{tenant.id}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <Field
            label="Workspace name *"
            hint="2 to 120 characters."
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your company or venture workspace"
            />
          </Field>

          <Field
            label="Default currency"
            hint="Used for formatting monetary metrics across the workspace."
          >
            <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>

          <div className="grid gap-3 rounded-xl border border-line bg-bg-soft p-3.5 text-xs sm:grid-cols-2">
            <div>
              <span className="text-muted">Workspace slug</span>
              <p className="mt-0.5 font-mono text-fg">{tenant.slug}</p>
            </div>
            <div>
              <span className="text-muted">Workspace ID</span>
              <p className="mt-0.5 truncate font-mono text-fg">{tenant.id}</p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" loading={saving} icon={<Save className="size-4" />}>
              Save workspace
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ Tab 3: Businesses */
function BusinessesSection() {
  const { supabase, tenant, businesses, businessId, setBusinessId, refreshBusinesses, can } = useWorkspace();
  const toast = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<BusinessForm>(EMPTY_BIZ_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Business | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setForm(EMPTY_BIZ_FORM);
    setModalOpen(true);
  };

  const openEdit = (b: Business) => {
    setForm({
      id: b.id,
      name: b.name,
      category: b.category ?? "",
      stage: b.stage,
      city: b.city ?? "",
      state: b.state ?? "",
      description: b.description ?? "",
      goals: b.goals ?? "",
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast("error", "Business name is required.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim() || null,
        stage: form.stage,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        description: form.description.trim() || null,
        goals: form.goals.trim() || null,
      };

      if (form.id) {
        const res = await supabase
          .from("businesses")
          .update(payload)
          .eq("id", form.id)
          .eq("tenant_id", tenant.id);
        if (res.error) throw res.error;
        toast("success", "Business updated.");
      } else {
        const res = await supabase
          .from("businesses")
          .insert({ ...payload, tenant_id: tenant.id })
          .select("id")
          .single();
        if (res.error) throw res.error;
        toast("success", "Business created.");
      }

      await refreshBusinesses();
      setModalOpen(false);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await supabase
        .from("businesses")
        .delete()
        .eq("id", deleteTarget.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      if (businessId === deleteTarget.id) {
        setBusinessId(null);
      }
      await refreshBusinesses();
      toast("success", `Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold">Businesses in {tenant.name}</h2>
          <p className="text-xs text-muted">
            Organize ventures, branches, or product lines under your workspace. Switch active scope from the top bar.
          </p>
        </div>
        <Button
          icon={<Plus className="size-4" />}
          disabled={!can.write}
          onClick={openCreate}
        >
          Add business
        </Button>
      </div>

      {businesses.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="size-5" />}
          title="No businesses added yet"
          description="Create your first business profile to scope roadmaps, funding checklists, documents, and content."
          action={
            can.write ? (
              <Button icon={<Plus className="size-4" />} onClick={openCreate}>
                Create first business
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {businesses.map((b) => {
            const stageMeta = BUSINESS_STAGES.find((s) => s.value === b.stage) ?? BUSINESS_STAGES[0];
            const isSelected = businessId === b.id;
            const loc = [b.city, b.state].filter(Boolean).join(", ");
            return (
              <Card key={b.id} className={cn("flex flex-col justify-between gap-4", isSelected && "border-violet/50")}>
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-display text-base font-semibold text-fg">{b.name}</h3>
                        {isSelected && <Badge tone="violet">Active scope</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {[b.category || "General", loc].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <Badge tone={stageMeta.tone}>{stageMeta.label}</Badge>
                  </div>

                  {b.description && (
                    <p className="text-xs leading-relaxed text-muted">{b.description}</p>
                  )}

                  {b.goals && (
                    <div className="rounded-xl border border-line bg-bg-soft px-3 py-2 text-xs">
                      <span className="font-semibold text-fg">Goals: </span>
                      <span className="text-muted">{b.goals}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <Button
                    size="sm"
                    variant={isSelected ? "secondary" : "ghost"}
                    onClick={() => {
                      setBusinessId(b.id);
                      toast("info", `Switched active business to ${b.name}.`);
                    }}
                  >
                    {isSelected ? "Active" : "Switch scope"}
                  </Button>
                  {can.write && (
                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="secondary" icon={<Edit3 className="size-3.5" />} onClick={() => openEdit(b)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Trash2 className="size-3.5 text-rose" />}
                        onClick={() => setDeleteTarget(b)}
                        aria-label={`Delete ${b.name}`}
                      />
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Business Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.id ? "Edit business" : "Add business"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button loading={saving} icon={<Save className="size-4" />} onClick={handleSave}>
              {form.id ? "Save changes" : "Create business"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Business name *">
            <Input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., FreshCraft Foods Pvt Ltd"
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category / Industry">
              <Input
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="e.g., D2C Food, Manufacturing, Retail"
              />
            </Field>

            <Field label="Current stage">
              <Select
                value={form.stage}
                onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as Business["stage"] }))}
              >
                {BUSINESS_STAGES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="City">
              <Input
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                placeholder="e.g., Jaipur"
              />
            </Field>
            <Field label="State">
              <Input
                value={form.state}
                onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                placeholder="e.g., Rajasthan"
              />
            </Field>
          </div>

          <Field label="Description">
            <Textarea
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="What products/services do you offer and who are your customers?"
            />
          </Field>

          <Field label="Goals">
            <Textarea
              value={form.goals}
              onChange={(e) => setForm((f) => ({ ...f, goals: e.target.value }))}
              placeholder="12-month revenue, launch, or funding milestones…"
            />
          </Field>
        </div>
      </Modal>

      {/* Delete Business Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        size="sm"
        title="Delete business?"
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
          Deleting <strong className="text-fg">{deleteTarget?.name}</strong> also removes business-scoped roadmap tasks,
          funding checklist items, competitors, and observations linked via cascade rules. Other records (such as
          documents and cash-flow entries) will be unlinked. Continue?
        </p>
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ Tab 4: Team & Invitations */
function TeamSection() {
  const { supabase, tenant, user, role, can } = useWorkspace();
  const toast = useToast();

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AppRole>("executive");
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestInvite, setLatestInvite] = useState<InvitationRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const { data, error, loading, reload } = useAsync<{
    members: DirectoryMember[];
    invitations: InvitationRow[];
  }>(async () => {
    const dirRes = await supabase.rpc("tenant_directory", { p_tenant: tenant.id });
    const members = (must(dirRes) ?? []) as DirectoryMember[];

    let invitations: InvitationRow[] = [];
    if (can.admin) {
      const invRes = await supabase
        .from("tenant_invitations")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false });
      invitations = (must(invRes) ?? []) as InvitationRow[];
    }
    return { members, invitations };
  }, [supabase, tenant.id, can.admin]);

  const members = useMemo(() => data?.members ?? [], [data]);
  const invitations = useMemo(() => data?.invitations ?? [], [data]);

  const copyInviteUrl = async (inv: InvitationRow) => {
    const url = `${window.location.origin}/invite/${inv.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(inv.id);
      toast("success", "Invite URL copied to clipboard.");
      setTimeout(() => setCopiedId((prev) => (prev === inv.id ? null : prev)), 2500);
    } catch {
      toast("info", url);
    }
  };

  const handleUpdateMember = async (member: DirectoryMember, nextRole: AppRole, nextStatus: string) => {
    if (!can.admin || member.user_id === user.id) return;
    setBusyUserId(member.user_id);
    try {
      const res = await supabase.rpc("set_member_role", {
        p_tenant: tenant.id,
        p_user: member.user_id,
        p_role: nextRole,
        p_status: nextStatus,
      });
      if (res.error) throw res.error;
      toast(
        "success",
        nextStatus === "removed"
          ? `Removed ${member.full_name || member.email} from workspace.`
          : `Updated ${member.full_name || member.email} to ${ROLE_LABEL[nextRole]}.`,
      );
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setBusyUserId(null);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!can.admin) return;
    const normalized = inviteEmail.trim().toLowerCase();
    if (!isValidEmail(normalized)) {
      toast("error", "Enter a valid teammate email address.");
      return;
    }
    setCreatingInvite(true);
    try {
      const res = await supabase
        .from("tenant_invitations")
        .insert({
          tenant_id: tenant.id,
          email: normalized,
          role: inviteRole,
          invited_by: user.id,
        })
        .select("*")
        .single();
      if (res.error) throw res.error;
      const created = res.data as InvitationRow;
      setLatestInvite(created);
      setInviteEmail("");
      toast("success", "Invitation link created. Share it directly with your teammate.");
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (inv: InvitationRow) => {
    if (!can.admin) return;
    setRevokingId(inv.id);
    try {
      const res = await supabase
        .from("tenant_invitations")
        .delete()
        .eq("id", inv.id)
        .eq("tenant_id", tenant.id);
      if (res.error) throw res.error;
      if (latestInvite?.id === inv.id) setLatestInvite(null);
      toast("success", `Revoked invitation for ${inv.email}.`);
      await reload(true);
    } catch (err) {
      toast("error", errorMessage(err));
    } finally {
      setRevokingId(null);
    }
  };

  const inviteRoleChoices = role === "owner" ? ALL_ROLES : ALL_ROLES.filter((r) => r !== "owner");

  if (loading) return <LoadingBlock rows={5} />;
  if (error) return <ErrorState message={error} onRetry={() => reload()} />;

  return (
    <div className="space-y-6">
      {/* Members Directory */}
      <Card className="overflow-hidden p-0">
        <div className="p-5 pb-3">
          <CardHeader
            title="Workspace members"
            subtitle={`${members.filter((m) => m.status === "active").length} active member(s) in ${tenant.name}.`}
            icon={<Users className="size-4" />}
          />
        </div>
        <Table>
          <thead>
            <tr>
              <Th>Member</Th>
              <Th>Email</Th>
              <Th>Role</Th>
              <Th>Status</Th>
              <Th>Joined</Th>
              {can.admin && <Th className="text-right">Actions</Th>}
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const isSelf = m.user_id === user.id;
              const lockedOwner = m.role === "owner" && role !== "owner";
              const canEditRow = can.admin && !isSelf && !lockedOwner;
              const isBusy = busyUserId === m.user_id;

              return (
                <tr key={m.user_id} className="transition hover:bg-surface-2/40">
                  <Td>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-fg">{m.full_name || "Unnamed member"}</span>
                      {isSelf && <Badge tone="violet">You</Badge>}
                    </div>
                  </Td>
                  <Td className="text-muted">{m.email}</Td>
                  <Td>
                    {canEditRow && m.status === "active" ? (
                      <Select
                        value={m.role}
                        disabled={isBusy}
                        onChange={(e) => handleUpdateMember(m, e.target.value as AppRole, m.status)}
                        className="h-8 max-w-[200px] py-1 text-xs"
                        aria-label={`Change role for ${m.email}`}
                      >
                        {inviteRoleChoices.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <Badge tone={m.role === "owner" ? "violet" : m.role === "admin" ? "blue" : "neutral"}>
                        {ROLE_LABEL[m.role] ?? m.role}
                      </Badge>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={m.status === "active" ? "green" : "rose"}>{m.status}</Badge>
                  </Td>
                  <Td className="whitespace-nowrap text-muted">{formatDate(m.joined_at)}</Td>
                  {can.admin && (
                    <Td className="text-right">
                      {isSelf ? (
                        <span className="text-xs text-muted">Self (protected)</span>
                      ) : lockedOwner ? (
                        <span className="text-xs text-muted">Owner only</span>
                      ) : m.status === "active" ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          loading={isBusy}
                          icon={<UserMinus className="size-3.5 text-rose" />}
                          onClick={() => handleUpdateMember(m, m.role, "removed")}
                        >
                          Remove
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={isBusy}
                          onClick={() => handleUpdateMember(m, m.role, "active")}
                        >
                          Restore
                        </Button>
                      )}
                    </Td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Card>

      {/* Invitations */}
      {can.admin ? (
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Invite a teammate"
              subtitle="Generate a single-use, 7-day expiring invitation link tied to the invitee's email address."
              icon={<UserPlus className="size-4" />}
            />

            <Notice
              tone="amber"
              title="Direct link sharing required"
              icon={<AlertCircle className="mt-0.5 size-4 shrink-0 text-amber" />}
            >
              Automated invitation email delivery is not configured yet. After generating an invitation, copy the invite
              link below and send it directly to your teammate via email or chat.
            </Notice>

            <form onSubmit={handleCreateInvite} className="mt-4 grid gap-3 md:grid-cols-[1fr_220px_auto] md:items-end">
              <Field label="Teammate email *">
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                />
              </Field>
              <Field label="Assigned role">
                <Select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as AppRole)}>
                  {inviteRoleChoices.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button type="submit" loading={creatingInvite} icon={<Link2 className="size-4" />}>
                Create invite link
              </Button>
            </form>

            {latestInvite && (
              <div className="mt-4 rounded-xl border border-teal/30 bg-teal/8 p-3.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-teal">
                      Invitation ready for {latestInvite.email} ({ROLE_LABEL[latestInvite.role]})
                    </p>
                    <p className="mt-1 truncate font-mono text-xs text-fg">
                      {`${typeof window !== "undefined" ? window.location.origin : ""}/invite/${latestInvite.token}`}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    icon={copiedId === latestInvite.id ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    onClick={() => copyInviteUrl(latestInvite)}
                  >
                    {copiedId === latestInvite.id ? "Copied" : "Copy link"}
                  </Button>
                </div>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="p-5 pb-3">
              <CardHeader
                title="Invitations"
                subtitle="Pending and recent single-use workspace invitations."
                icon={<Mail className="size-4" />}
              />
            </div>

            {invitations.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState
                  icon={<Mail className="size-5" />}
                  title="No invitations created yet"
                  description="Use the form above to create a single-use invite link for a teammate."
                />
              </div>
            ) : (
              <Table>
                <thead>
                  <tr>
                    <Th>Email</Th>
                    <Th>Role</Th>
                    <Th>Status</Th>
                    <Th>Expires</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {invitations.map((inv) => {
                    const isAccepted = Boolean(inv.accepted_at);
                    const isExpired = !isAccepted && new Date(inv.expires_at) < new Date();
                    const isPending = !isAccepted && !isExpired;
                    return (
                      <tr key={inv.id} className="transition hover:bg-surface-2/40">
                        <Td className="font-medium text-fg">{inv.email}</Td>
                        <Td>
                          <Badge tone="neutral">{ROLE_LABEL[inv.role] ?? inv.role}</Badge>
                        </Td>
                        <Td>
                          {isAccepted ? (
                            <Badge tone="green">
                              <CheckCircle2 className="size-3" /> Accepted
                            </Badge>
                          ) : isExpired ? (
                            <Badge tone="rose">Expired</Badge>
                          ) : (
                            <Badge tone="amber">Pending</Badge>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap text-muted">{formatDate(inv.expires_at)}</Td>
                        <Td className="text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isPending && (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={copiedId === inv.id ? <Check className="size-3.5 text-green" /> : <Copy className="size-3.5" />}
                                onClick={() => copyInviteUrl(inv)}
                              >
                                {copiedId === inv.id ? "Copied" : "Copy link"}
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={revokingId === inv.id}
                              icon={<Trash2 className="size-3.5 text-rose" />}
                              onClick={() => handleRevokeInvite(inv)}
                            >
                              Revoke
                            </Button>
                          </div>
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            )}
          </Card>
        </div>
      ) : (
        <Notice tone="blue" icon={<Shield className="mt-0.5 size-4 shrink-0 text-blue" />}>
          Only Tenant Owners and Tenant Admins can manage member roles or create team invitations.
        </Notice>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ Tab 5: Audit Logs */
function AuditLogsSection() {
  const { supabase, tenant, can } = useWorkspace();

  const [actionFilter, setActionFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, error, loading, reload } = useAsync<{
    logs: AuditLogRow[];
    actors: Record<string, string>;
  }>(async () => {
    if (!can.admin) return { logs: [], actors: {} };
    const [logsRes, dirRes] = await Promise.all([
      supabase
        .from("audit_logs")
        .select("*")
        .eq("tenant_id", tenant.id)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase.rpc("tenant_directory", { p_tenant: tenant.id }),
    ]);

    const logs = (must(logsRes) ?? []) as AuditLogRow[];
    const dir = (dirRes.data ?? []) as DirectoryMember[];
    const actors: Record<string, string> = {};
    for (const m of dir) {
      actors[m.user_id] = m.full_name ? `${m.full_name} (${m.email})` : m.email;
    }
    return { logs, actors };
  }, [supabase, tenant.id, can.admin]);

  const logs = useMemo(() => data?.logs ?? [], [data]);
  const actors = useMemo(() => data?.actors ?? {}, [data]);

  const actions = useMemo(() => {
    const set = new Set<string>();
    for (const row of logs) set.add(row.action);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((row) => {
      if (actionFilter !== "all" && row.action !== actionFilter) return false;
      if (!q) return true;
      return (
        row.action.toLowerCase().includes(q) ||
        row.entity.toLowerCase().includes(q) ||
        (row.entity_id ?? "").toLowerCase().includes(q) ||
        JSON.stringify(row.meta ?? {}).toLowerCase().includes(q)
      );
    });
  }, [logs, actionFilter, search]);

  if (!can.admin) {
    return (
      <Card>
        <div className="flex items-start gap-3 rounded-xl border border-rose/25 bg-rose/8 p-4 text-sm">
          <Lock className="mt-0.5 size-5 shrink-0 text-rose" />
          <div>
            <p className="font-display font-semibold text-fg">Permission denied</p>
            <p className="mt-1 text-xs text-muted">
              Audit logs contain sensitive workspace activity and are restricted to Tenant Owners and Tenant Admins via
              row-level security.
            </p>
          </div>
        </div>
      </Card>
    );
  }

  if (loading) return <LoadingBlock rows={5} />;
  if (error) return <ErrorState message={error} onRetry={() => reload()} />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="h-10 sm:w-56"
            aria-label="Filter audit logs by action"
          >
            <option value="all">All actions ({logs.length})</option>
            {actions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </Select>

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action, entity, meta…"
              className="h-10 pl-9"
            />
          </div>
        </div>

        <Button size="sm" variant="secondary" icon={<RefreshCw className="size-3.5" />} onClick={() => reload()}>
          Refresh
        </Button>
      </div>

      {logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="size-5" />}
          title="No audit events recorded yet"
          description="Security-sensitive events such as workspace creation, role updates, content approvals, and campaign approvals appear here automatically."
        />
      ) : filteredLogs.length === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title="No matching audit logs"
          description="Clear the action filter or search term to see the last 100 audit events."
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <Table>
            <thead>
              <tr>
                <Th>Timestamp</Th>
                <Th>Action</Th>
                <Th>Entity</Th>
                <Th>Actor</Th>
                <Th>Metadata</Th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((row) => {
                const isExpanded = expandedId === row.id;
                const metaJson = JSON.stringify(row.meta ?? {}, null, 2);
                const compactMeta = JSON.stringify(row.meta ?? {});
                const actorLabel = row.actor_id
                  ? actors[row.actor_id] ?? `${row.actor_id.slice(0, 8)}…`
                  : "System";

                return (
                  <tr key={row.id} className="transition hover:bg-surface-2/40">
                    <Td className="whitespace-nowrap">
                      <p className="text-xs font-medium text-fg">
                        {formatDate(row.created_at, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                      <p className="text-[10px] text-muted">{timeAgo(row.created_at)}</p>
                    </Td>
                    <Td>
                      <Badge tone={row.action.includes("approved") || row.action.includes("published") ? "green" : row.action.includes("member") ? "amber" : "violet"}>
                        {row.action}
                      </Badge>
                    </Td>
                    <Td>
                      <p className="text-xs font-medium text-fg">{row.entity}</p>
                      {row.entity_id && (
                        <p className="font-mono text-[10px] text-muted">{row.entity_id.slice(0, 12)}…</p>
                      )}
                    </Td>
                    <Td className="max-w-[200px] truncate text-xs text-muted">{actorLabel}</Td>
                    <Td className="max-w-[300px]">
                      {compactMeta === "{}" ? (
                        <span className="font-mono text-xs text-muted">{"{}"}</span>
                      ) : (
                        <div>
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : row.id)}
                            className="text-left font-mono text-[11px] text-violet hover:underline"
                          >
                            {isExpanded ? "Hide JSON" : compactMeta.slice(0, 48) + (compactMeta.length > 48 ? "…" : "")}
                          </button>
                          {isExpanded && (
                            <pre className="scrollbar-thin mt-2 max-h-48 overflow-auto rounded-lg border border-line bg-bg-soft p-2.5 font-mono text-[11px] text-fg">
                              {metaJson}
                            </pre>
                          )}
                        </div>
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
  );
}

/* ------------------------------------------------------------------ Main Inner Component */
function SettingsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { tenant, profile, businesses, can } = useWorkspace();

  const rawTab = searchParams.get("tab");
  const activeTab: SettingsTab = isSettingsTab(rawTab) ? rawTab : "profile";

  const handleTabChange = (next: SettingsTab) => {
    router.replace(next === "profile" ? "/app/settings" : `/app/settings?tab=${next}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        description="Configure your personal profile, workspace currency, business entities, team access, and security audit trail."
      />

      <Tabs
        value={activeTab}
        onChange={handleTabChange}
        tabs={[
          { value: "profile", label: <span className="inline-flex items-center gap-1.5"><UserIcon className="size-3.5" /> Profile</span> },
          { value: "workspace", label: <span className="inline-flex items-center gap-1.5"><Building2 className="size-3.5" /> Workspace</span> },
          {
            value: "businesses",
            label: <span className="inline-flex items-center gap-1.5"><Briefcase className="size-3.5" /> Businesses</span>,
            count: businesses.length,
          },
          { value: "team", label: <span className="inline-flex items-center gap-1.5"><Users className="size-3.5" /> Team &amp; Invitations</span> },
          {
            value: "audit",
            label: (
              <span className="inline-flex items-center gap-1.5">
                {can.admin ? <ScrollText className="size-3.5" /> : <KeyRound className="size-3.5" />} Audit Logs
              </span>
            ),
          },
        ]}
      />

      {activeTab === "profile" && <ProfileSection key={profile.id} />}
      {activeTab === "workspace" && <WorkspaceSection key={tenant.id} />}
      {activeTab === "businesses" && <BusinessesSection />}
      {activeTab === "team" && <TeamSection key={`team-${tenant.id}`} />}
      {activeTab === "audit" && <AuditLogsSection key={`audit-${tenant.id}`} />}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<LoadingBlock rows={5} />}>
      <SettingsContent />
    </Suspense>
  );
}
