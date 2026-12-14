import { createClient } from "@/lib/supabase/server";
import { PublicShell } from "@/components/public-shell";
import { ServiceProviderHub } from "@/components/service-provider-hub";

export const dynamic = "force-dynamic";

export default async function PublicServicesPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();

  return (
    <PublicShell isSignedIn={Boolean(data.user)}>
      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
        <ServiceProviderHub mode="public" userId={data.user?.id ?? null} />
      </div>
    </PublicShell>
  );
}
