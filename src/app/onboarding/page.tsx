"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Building2, Check, Copy, Globe, Rocket, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { errorMessage } from "@/lib/utils";
import type { AppRole } from "@/lib/types";

const DRAFT_KEY = "thryeve-onboarding-draft-v1";

type Draft = {
  orgName: string;
  locale: "en" | "hi";
  businessName: string;
  category: string;
  stage: "idea" | "validating" | "funding" | "launching" | "operating" | "scaling";
  city: string;
  state: string;
  goals: string;
};

function OnboardingWizard() {
  const router = useRouter();
  const params = useSearchParams();
  const interest = params.get("interest") || "";
  const initialCity = params.get("city") || "";
  const isNewWorkspace = params.get("new") === "1";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [draft, setDraft] = useState<Draft>(() => {
    const base: Draft = {
      orgName: "",
      locale: "en",
      businessName: interest,
      category: "",
      stage: "idea",
      city: initialCity,
      state: "",
      goals: "",
    };
    if (typeof window === "undefined") return base;
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Draft>;
        return { ...base, ...parsed, businessName: parsed.businessName || interest || base.businessName };
      }
    } catch {
      // ignore storage errors
    }
    return base;
  });

  const [createdTenantId, setCreatedTenantId] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AppRole>("operations");
  const [invites, setInvites] = useState<{ email: string; role: string; link: string }[]>([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = (patch: Partial<Draft>) => {
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleStep1 = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (draft.orgName.trim().length < 2) return setError("Organization / workspace name must be at least 2 characters.");
    setStep(2);
  };

  const handleCreateAll = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!draft.businessName.trim()) return setError("Enter your first business or venture name.");
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        router.replace("/login?next=/onboarding");
        return;
      }

      // 1. Create tenant via security-definer RPC (makes caller owner & sets active_tenant_id)
      const { data: tenantId, error: tErr } = await supabase.rpc("create_tenant", { p_name: draft.orgName.trim() });
      if (tErr || !tenantId) throw tErr ?? new Error("Could not create workspace.");

      // 2. Save user's preferred language
      await supabase.from("profiles").update({ locale: draft.locale }).eq("id", userRes.user.id);

      // 3. Create first business inside this tenant
      const { error: bErr } = await supabase.from("businesses").insert({
        tenant_id: tenantId,
        name: draft.businessName.trim(),
        category: draft.category.trim() || null,
        stage: draft.stage,
        city: draft.city.trim() || null,
        state: draft.state.trim() || null,
        goals: draft.goals.trim() || null,
      });
      if (bErr) throw bErr;

      // 4. If an initial business interest was passed from homepage, capture it in entrepreneur_profiles too
      if (interest) {
        await supabase.from("entrepreneur_profiles").upsert(
          {
            tenant_id: tenantId,
            user_id: userRes.user.id,
            interests: [interest],
            location: [draft.city.trim(), draft.state.trim()].filter(Boolean).join(", ") || null,
          },
          { onConflict: "tenant_id,user_id" },
        );
      }

      localStorage.removeItem(DRAFT_KEY);
      setCreatedTenantId(tenantId as string);
      setStep(3);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!createdTenantId || !inviteEmail.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: userRes } = await supabase.auth.getUser();
      const { data, error: invErr } = await supabase
        .from("tenant_invitations")
        .insert({
          tenant_id: createdTenantId,
          email: inviteEmail.trim().toLowerCase(),
          role: inviteRole,
          invited_by: userRes.user?.id,
        })
        .select("token, email, role")
        .single();
      if (invErr || !data) throw invErr ?? new Error("Could not create invitation.");
      setInvites((prev) => [...prev, { email: data.email, role: data.role, link: `${window.location.origin}/invite/${data.token}` }]);
      setInviteEmail("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const copyLink = async (link: string, idx: number) => {
    await navigator.clipboard.writeText(link);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="card glow relative w-full max-w-xl p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/thryeve-mark.png" alt="Thryeve OS logo" className="size-9 rounded-xl bg-[#f7f7f7] object-cover shadow-xs ring-1 ring-line" />
            <div>
              <p className="font-display text-base font-bold">Thryeve OS</p>
              <p className="text-[10px] uppercase tracking-[0.16em] text-muted">{isNewWorkspace ? "New Workspace" : "Workspace Onboarding"}</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`grid size-7 place-items-center rounded-full font-semibold ${
                  step === n ? "bg-violet text-white" : step > n ? "bg-teal/20 text-teal" : "border border-line text-muted"
                }`}
              >
                {step > n ? <Check className="size-3.5" /> : n}
              </span>
            ))}
          </div>
        </div>

        {step === 1 && (
          <form onSubmit={handleStep1} className="space-y-5">
            <div>
              <h1 className="font-display text-2xl font-bold">Name your organization</h1>
              <p className="mt-1 text-sm text-muted">Each organization is a strictly isolated tenant with its own businesses, team roles and private vault.</p>
            </div>
            <Field label="Organization / Workspace Name *">
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <Input value={draft.orgName} onChange={(e) => update({ orgName: e.target.value })} className="pl-9" placeholder="e.g. Sharma Ventures Pvt Ltd" required />
              </div>
            </Field>
            <Field label="Preferred Language">
              <div className="grid grid-cols-2 gap-3">
                {([
                  { id: "en", label: "English", sub: "Default UI & reports" },
                  { id: "hi", label: "हिन्दी (Hindi)", sub: "द्विभाषी इंटरफ़ेस" },
                ] as const).map((l) => (
                  <button
                    type="button"
                    key={l.id}
                    onClick={() => update({ locale: l.id })}
                    className={`rounded-xl border p-3 text-left transition ${
                      draft.locale === l.id ? "border-violet bg-violet/12" : "border-line bg-bg-soft hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <Globe className="size-4 text-violet" /> {l.label}
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">{l.sub}</p>
                  </button>
                ))}
              </div>
            </Field>
            {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
            <div className="flex items-center justify-between pt-2">
              {isNewWorkspace ? (
                <Link href="/app" className="text-xs text-muted hover:text-fg">Cancel</Link>
              ) : (
                <span className="text-[11px] text-muted">Progress saves automatically</span>
              )}
              <Button type="submit" icon={<ArrowRight className="size-4" />}>Continue</Button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleCreateAll} className="space-y-4">
            <div>
              <h1 className="font-display text-2xl font-bold">Add your first business</h1>
              <p className="mt-1 text-sm text-muted">You can add more businesses or locations later from Workspace Settings.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Business / Venture Name *">
                <Input value={draft.businessName} onChange={(e) => update({ businessName: e.target.value })} placeholder="e.g. FreshRoast Café" required />
              </Field>
              <Field label="Category / Industry">
                <Input value={draft.category} onChange={(e) => update({ category: e.target.value })} placeholder="e.g. Food & Beverage, Retail, D2C" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Current Stage">
                <Select value={draft.stage} onChange={(e) => update({ stage: e.target.value as Draft["stage"] })}>
                  <option value="idea">Idea / Discovery</option>
                  <option value="validating">Validating Demand</option>
                  <option value="funding">Funding Readiness</option>
                  <option value="launching">Preparing Launch</option>
                  <option value="operating">Operating</option>
                  <option value="scaling">Scaling</option>
                </Select>
              </Field>
              <Field label="City">
                <Input value={draft.city} onChange={(e) => update({ city: e.target.value })} placeholder="e.g. Jaipur" />
              </Field>
              <Field label="State">
                <Input value={draft.state} onChange={(e) => update({ state: e.target.value })} placeholder="e.g. Rajasthan" />
              </Field>
            </div>
            <Field label="90-Day Goals">
              <Textarea value={draft.goals} onChange={(e) => update({ goals: e.target.value })} placeholder="e.g. Validate 50 pre-orders, complete Udyam registration, launch first outlet" />
            </Field>
            {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
            <div className="flex items-center justify-between pt-2">
              <Button type="button" variant="ghost" onClick={() => setStep(1)} icon={<ArrowLeft className="size-4" />}>Back</Button>
              <Button type="submit" loading={loading} icon={<Rocket className="size-4" />}>Create Workspace</Button>
            </div>
          </form>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-green/30 bg-green/10 px-2.5 py-0.5 text-xs font-medium text-green">
                <Check className="size-3.5" /> Workspace &amp; business created
              </span>
              <h1 className="mt-3 font-display text-2xl font-bold">Invite teammates (optional)</h1>
              <p className="mt-1 text-sm text-muted">
                Generate expiring single-use invite links with specific roles. Automated email sending is not configured yet, so share the copied link directly.
              </p>
            </div>
            <form onSubmit={handleInvite} className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <Input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="teammate@company.com" required />
              </div>
              <div className="sm:col-span-4">
                <Select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as AppRole)}>
                  <option value="admin">Admin</option>
                  <option value="business_owner">Business Owner</option>
                  <option value="executive">Executive / RM</option>
                  <option value="finance">Finance Manager</option>
                  <option value="marketing">Marketing Manager</option>
                  <option value="content_creator">Content Creator</option>
                  <option value="operations">Operations</option>
                  <option value="viewer">Viewer</option>
                  <option value="partner">Partner</option>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Button type="submit" loading={loading} className="w-full" icon={<Users className="size-4" />}>Add</Button>
              </div>
            </form>
            {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}

            {invites.length > 0 && (
              <div className="space-y-2">
                {invites.map((inv, idx) => (
                  <div key={inv.link} className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg-soft p-3 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-fg">{inv.email} <span className="text-muted">({inv.role})</span></p>
                      <p className="truncate text-muted">{inv.link}</p>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => copyLink(inv.link, idx)} icon={copiedIdx === idx ? <Check className="size-3.5 text-green" /> : <Copy className="size-3.5" />}>
                      {copiedIdx === idx ? "Copied" : "Copy"}
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button
                onClick={() => {
                  router.replace("/app");
                  router.refresh();
                }}
                icon={<ArrowRight className="size-4" />}
              >
                Enter Thryeve OS
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <OnboardingWizard />
    </Suspense>
  );
}
