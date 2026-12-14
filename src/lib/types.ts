export type AppRole =
  | "owner" | "admin" | "business_owner" | "executive" | "analyst" | "finance"
  | "marketing" | "content_creator" | "operations" | "viewer" | "partner";

export type Profile = {
  id: string;
  full_name: string | null;
  phone: string | null;
  locale: "en" | "hi";
  theme: "dark" | "light" | "system";
  active_tenant_id: string | null;
};

export type Tenant = { id: string; name: string; slug: string; default_currency: string };

export type Membership = { tenant_id: string; role: AppRole; tenants: Tenant };

export type Business = {
  id: string;
  tenant_id: string;
  name: string;
  category: string | null;
  stage: "idea" | "validating" | "funding" | "launching" | "operating" | "scaling";
  city: string | null;
  state: string | null;
  country: string;
  description: string | null;
  goals: string | null;
  created_at: string;
};

export const ROLE_LABEL: Record<AppRole, string> = {
  owner: "Tenant Owner",
  admin: "Tenant Admin",
  business_owner: "Business Owner",
  executive: "Executive / RM",
  analyst: "Analyst",
  finance: "Finance Manager",
  marketing: "Marketing Manager",
  content_creator: "Content Creator",
  operations: "Operations / Delivery",
  viewer: "Viewer / Auditor",
  partner: "Partner / Advisor",
};

export const WRITE_ROLES: AppRole[] = ["owner", "admin", "business_owner", "executive", "analyst", "finance", "marketing", "content_creator", "operations"];
export const FINANCE_ROLES: AppRole[] = ["owner", "admin", "business_owner", "finance"];
export const APPROVER_ROLES: AppRole[] = ["owner", "admin", "marketing"];
export const ADMIN_ROLES: AppRole[] = ["owner", "admin"];
