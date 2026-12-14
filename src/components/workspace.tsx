"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { translate, type Locale, type TKey } from "@/lib/i18n";
import { ADMIN_ROLES, APPROVER_ROLES, FINANCE_ROLES, WRITE_ROLES, type AppRole, type Business, type Membership, type Profile, type Tenant } from "@/lib/types";

type Ctx = {
  user: User;
  profile: Profile;
  tenant: Tenant;
  role: AppRole;
  memberships: Membership[];
  businesses: Business[];
  businessId: string | null; // null = all
  business: Business | null;
  setBusinessId: (id: string | null) => void;
  switchTenant: (id: string) => Promise<void>;
  refreshBusinesses: () => Promise<void>;
  setLocale: (l: Locale) => Promise<void>;
  t: (k: TKey) => string;
  platformRole: "super_admin" | "support" | null;
  isPlatformAdmin: boolean;
  can: { write: boolean; finance: boolean; approve: boolean; admin: boolean };
  supabase: ReturnType<typeof createClient>;
};

const WorkspaceCtx = createContext<Ctx | null>(null);

function subscribeBiz(cb: () => void) {
  window.addEventListener("thryeve-biz-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("thryeve-biz-change", cb);
    window.removeEventListener("storage", cb);
  };
}

export function WorkspaceProvider(props: {
  user: User;
  profile: Profile;
  memberships: Membership[];
  activeTenantId: string;
  businesses: Business[];
  platformRole: "super_admin" | "support" | null;
  children: ReactNode;
}) {
  const supabase = createClient();
  const router = useRouter();
  const [profile, setProfile] = useState(props.profile);
  const [refreshedBusinesses, setRefreshedBusinesses] = useState<Business[] | null>(null);
  const businesses = refreshedBusinesses ?? props.businesses;
  const membership = props.memberships.find((m) => m.tenant_id === props.activeTenantId) ?? props.memberships[0];
  const storageKey = `thryeve-business-${membership.tenant_id}`;

  const rawSavedId = useSyncExternalStore(
    subscribeBiz,
    () => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => "__unset__",
  );

  const businessId = useMemo(() => {
    if (rawSavedId === "__all__") return null;
    if (rawSavedId && rawSavedId !== "__unset__" && businesses.some((b) => b.id === rawSavedId)) return rawSavedId;
    return businesses[0]?.id ?? null;
  }, [rawSavedId, businesses]);

  const setBusinessId = useCallback(
    (id: string | null) => {
      try {
        localStorage.setItem(storageKey, id ?? "__all__");
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new Event("thryeve-biz-change"));
    },
    [storageKey],
  );

  const switchTenant = useCallback(
    async (id: string) => {
      await supabase.from("profiles").update({ active_tenant_id: id }).eq("id", props.user.id);
      router.refresh();
    },
    [supabase, props.user.id, router],
  );

  const refreshBusinesses = useCallback(async () => {
    const { data } = await supabase.from("businesses").select("*").eq("tenant_id", membership.tenant_id).order("created_at");
    if (data) setRefreshedBusinesses(data as Business[]);
  }, [supabase, membership.tenant_id]);

  const setLocale = useCallback(
    async (l: Locale) => {
      setProfile((p) => ({ ...p, locale: l }));
      await supabase.from("profiles").update({ locale: l }).eq("id", props.user.id);
    },
    [supabase, props.user.id],
  );

  const role = membership.role;
  const value = useMemo<Ctx>(
    () => ({
      user: props.user,
      profile,
      tenant: membership.tenants,
      role,
      memberships: props.memberships,
      businesses,
      businessId,
      business: businesses.find((b) => b.id === businessId) ?? null,
      setBusinessId,
      switchTenant,
      refreshBusinesses,
      setLocale,
      t: (k: TKey) => translate(profile.locale ?? "en", k),
      platformRole: props.platformRole,
      isPlatformAdmin: Boolean(props.platformRole),
      can: {
        write: WRITE_ROLES.includes(role),
        finance: FINANCE_ROLES.includes(role),
        approve: APPROVER_ROLES.includes(role),
        admin: ADMIN_ROLES.includes(role),
      },
      supabase,
    }),
    [props.user, profile, membership, role, props.memberships, businesses, businessId, setBusinessId, switchTenant, refreshBusinesses, setLocale, props.platformRole, supabase],
  );

  return <WorkspaceCtx.Provider value={value}>{props.children}</WorkspaceCtx.Provider>;
}

export function useWorkspace() {
  const c = useContext(WorkspaceCtx);
  if (!c) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return c;
}

/** Applies tenant + optional business filter to a Supabase query builder. */
export function scoped<Q extends { eq: (col: string, v: string) => Q }>(q: Q, tenantId: string, businessId: string | null, businessCol = "business_id"): Q {
  let out = q.eq("tenant_id", tenantId);
  if (businessId) out = out.eq(businessCol, businessId);
  return out;
}
