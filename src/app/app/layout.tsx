import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WorkspaceProvider } from "@/components/workspace";
import { AppShell } from "@/components/app-shell";
import { ToastProvider } from "@/components/hooks";
import type { Business, Membership, Profile } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/app");

  const [{ data: profile }, { data: memberships }, { data: adminRow }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", auth.user.id).single(),
    supabase
      .from("tenant_members")
      .select("tenant_id, role, tenants(id, name, slug, default_currency)")
      .eq("user_id", auth.user.id)
      .eq("status", "active"),
    supabase.from("platform_admins").select("role").eq("user_id", auth.user.id).maybeSingle(),
  ]);

  const ms = (memberships ?? []) as unknown as Membership[];
  if (!ms.length) redirect("/onboarding");

  const activeTenantId = ms.some((m) => m.tenant_id === profile?.active_tenant_id) ? (profile!.active_tenant_id as string) : ms[0].tenant_id;

  const { data: businesses } = await supabase.from("businesses").select("*").eq("tenant_id", activeTenantId).order("created_at");

  const safeProfile: Profile = profile ?? { id: auth.user.id, full_name: auth.user.email ?? null, phone: null, locale: "en", theme: "light", active_tenant_id: activeTenantId };
  const platformRole = (adminRow?.role as "super_admin" | "support" | undefined) ?? null;

  return (
    <ToastProvider>
      <WorkspaceProvider
        key={activeTenantId}
        user={auth.user}
        profile={safeProfile}
        memberships={ms}
        activeTenantId={activeTenantId}
        businesses={(businesses ?? []) as Business[]}
        platformRole={platformRole}
      >
        <AppShell>{children}</AppShell>
      </WorkspaceProvider>
    </ToastProvider>
  );
}
