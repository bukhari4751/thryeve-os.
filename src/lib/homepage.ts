import { createClient } from "@/lib/supabase/server";

export type HeroHighlight = {
  icon: string;
  label: string;
};

export type HomepageSettings = {
  id: string;
  brand_name: string;
  brand_tagline: string;
  hero_callout: string;
  hero_headline: string;
  hero_subtitle: string;
  hero_card_title: string;
  hero_card_subtitle: string;
  hero_input_placeholder: string;
  hero_popular_categories: string[];
  hero_highlights: HeroHighlight[];
  hero_left_image_url: string;
  hero_right_image_url: string;
  hero_right_badge: string;
  journey_heading: string;
  journey_script_note: string;
  tools_heading: string;
  tools_subtitle: string;
  impact_heading: string;
  impact_subtitle: string;
  impact_cta_label: string;
  impact_cta_href: string;
  impact_cta_note: string;
  footer_tagline: string;
  footer_script_note: string;
  whatsapp_number?: string;
  whatsapp_label?: string;
  whatsapp_default_message?: string;
  whatsapp_enabled?: boolean;
  support_email?: string;
  updated_at?: string;
};

export type HomepageJourneyStep = {
  id: string;
  step_number: number;
  title: string;
  subtitle: string;
  bullets: string[];
  duration_label: string;
  theme_color: "blue" | "teal" | "amber" | "pink" | "purple" | "green" | "azure";
  image_url: string | null;
  target_route: string;
  is_active: boolean;
  sort_order: number;
};

export type HomepageTool = {
  id: string;
  slug: string;
  title: string;
  description: string;
  icon_key: string;
  accent_color: "blue" | "amber" | "pink" | "sky" | "purple" | "teal" | "indigo" | "green";
  target_route: string;
  is_active: boolean;
  sort_order: number;
};

export type CaseStudyMilestone = {
  icon_key: string;
  accent_color: string;
  label: string;
  detail: string;
};

export type HomepageCaseStudy = {
  id: string;
  slug: string;
  title: string;
  badge_label: string;
  image_url: string | null;
  milestones: CaseStudyMilestone[];
  is_featured: boolean;
  is_active: boolean;
  sort_order: number;
};

export type HomepageImpactMetric = {
  id: string;
  slug: string;
  metric_value: string;
  metric_label: string;
  icon_key: string;
  accent_color: "green" | "teal" | "blue" | "emerald";
  is_active: boolean;
  sort_order: number;
};

export type HomepageLiveStats = {
  businesses: number;
  opportunities: number;
  experiments: number;
  loans: number;
  strategies: number;
};

export type HomepageContent = {
  settings: HomepageSettings | null;
  journey_steps: HomepageJourneyStep[];
  tools: HomepageTool[];
  case_studies: HomepageCaseStudy[];
  impact_metrics: HomepageImpactMetric[];
  live_stats: HomepageLiveStats;
  error?: string;
};

export async function fetchHomepageContent(): Promise<{ content: HomepageContent; isSignedIn: boolean }> {
  const supabase = await createClient();
  const [{ data, error }, { data: authData }] = await Promise.all([
    supabase.rpc("get_homepage_content"),
    supabase.auth.getUser(),
  ]);

  const isSignedIn = Boolean(authData?.user);

  if (error || !data) {
    return {
      isSignedIn,
      content: {
        settings: null,
        journey_steps: [],
        tools: [],
        case_studies: [],
        impact_metrics: [],
        live_stats: { businesses: 0, opportunities: 0, experiments: 0, loans: 0, strategies: 0 },
        error: error?.message ?? "Unable to load homepage content right now.",
      },
    };
  }

  const raw = data as Partial<HomepageContent>;
  return {
    isSignedIn,
    content: {
      settings: raw.settings && Object.keys(raw.settings).length > 0 ? raw.settings : null,
      journey_steps: Array.isArray(raw.journey_steps) ? raw.journey_steps : [],
      tools: Array.isArray(raw.tools) ? raw.tools : [],
      case_studies: Array.isArray(raw.case_studies) ? raw.case_studies : [],
      impact_metrics: Array.isArray(raw.impact_metrics) ? raw.impact_metrics : [],
      live_stats: raw.live_stats ?? { businesses: 0, opportunities: 0, experiments: 0, loans: 0, strategies: 0 },
    },
  };
}
