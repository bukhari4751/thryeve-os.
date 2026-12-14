"use client";

import { useWorkspace } from "@/components/workspace";
import { useToast } from "@/components/hooks";
import { ServiceProviderHub } from "@/components/service-provider-hub";

export default function WorkspaceServicesPage() {
  const { tenant, businessId, business, user, profile } = useWorkspace();
  const toast = useToast();

  return (
    <ServiceProviderHub
      mode="workspace"
      tenantId={tenant.id}
      businessId={businessId}
      userId={user.id}
      defaultName={profile.full_name ?? ""}
      defaultPhone={profile.phone ?? ""}
      defaultEmail={user.email ?? ""}
      defaultBusinessName={business?.name ?? tenant.name}
      defaultCity={[business?.city, business?.state].filter(Boolean).join(", ")}
      onNotify={(kind, msg) => toast(kind, msg)}
    />
  );
}
