"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export const DEFAULT_WHATSAPP_NUMBER = "919906192798";
export const DEFAULT_SUPPORT_EMAIL = "thryeve@gmail.com";
export const DEFAULT_WHATSAPP_LABEL = "Chat on WhatsApp";
export const DEFAULT_WHATSAPP_MESSAGE =
  "Hello Dear Thryeve, I would like to connect regarding starting and growing my business with Thryeve OS.";

export type SiteContactConfig = {
  whatsapp_number: string;
  whatsapp_label: string;
  whatsapp_default_message: string;
  whatsapp_enabled: boolean;
  support_email: string;
};

const CONTACT_UPDATED_EVENT = "thryeve-contact-config-updated";
const CACHE_TTL_MS = 20_000;

let cachedConfig: SiteContactConfig | null = null;
let cachedAt = 0;
let inflight: Promise<SiteContactConfig> | null = null;

export function cleanWhatsappDigits(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function formatWhatsappPhone(raw: string): string {
  const digits = cleanWhatsappDigits(raw || DEFAULT_WHATSAPP_NUMBER);
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return digits ? `+${digits}` : "+91 99061 92798";
}

export function clearContactConfigCache() {
  cachedConfig = null;
  cachedAt = 0;
  inflight = null;
}

export function notifyContactConfigUpdated(partial?: Partial<SiteContactConfig>) {
  if (partial && cachedConfig) {
    cachedConfig = { ...cachedConfig, ...partial };
    cachedAt = Date.now();
  } else {
    clearContactConfigCache();
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(CONTACT_UPDATED_EVENT));
  }
}

export async function loadSiteContactConfig(force = false): Promise<SiteContactConfig> {
  if (!force && cachedConfig && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedConfig;
  }
  if (!force && inflight) return inflight;

  inflight = (async () => {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("homepage_settings")
        .select("whatsapp_number,whatsapp_label,whatsapp_default_message,whatsapp_enabled,support_email")
        .eq("id", "default")
        .maybeSingle();

      const cfg: SiteContactConfig = {
        whatsapp_number: cleanWhatsappDigits(String(data?.whatsapp_number ?? "")) || DEFAULT_WHATSAPP_NUMBER,
        whatsapp_label: String(data?.whatsapp_label ?? "").trim() || DEFAULT_WHATSAPP_LABEL,
        whatsapp_default_message: String(data?.whatsapp_default_message ?? "").trim() || DEFAULT_WHATSAPP_MESSAGE,
        whatsapp_enabled: data?.whatsapp_enabled !== false,
        support_email: String(data?.support_email ?? "").trim() || DEFAULT_SUPPORT_EMAIL,
      };
      cachedConfig = cfg;
      cachedAt = Date.now();
      return cfg;
    } catch {
      return (
        cachedConfig ?? {
          whatsapp_number: DEFAULT_WHATSAPP_NUMBER,
          whatsapp_label: DEFAULT_WHATSAPP_LABEL,
          whatsapp_default_message: DEFAULT_WHATSAPP_MESSAGE,
          whatsapp_enabled: true,
          support_email: DEFAULT_SUPPORT_EMAIL,
        }
      );
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

export function useSiteContactConfig(initial?: Partial<SiteContactConfig>): SiteContactConfig {
  const [cfg, setCfg] = useState<SiteContactConfig>(() => ({
    whatsapp_number: cleanWhatsappDigits(initial?.whatsapp_number ?? "") || cachedConfig?.whatsapp_number || DEFAULT_WHATSAPP_NUMBER,
    whatsapp_label: initial?.whatsapp_label?.trim() || cachedConfig?.whatsapp_label || DEFAULT_WHATSAPP_LABEL,
    whatsapp_default_message:
      initial?.whatsapp_default_message?.trim() || cachedConfig?.whatsapp_default_message || DEFAULT_WHATSAPP_MESSAGE,
    whatsapp_enabled: initial?.whatsapp_enabled ?? cachedConfig?.whatsapp_enabled ?? true,
    support_email: initial?.support_email?.trim() || cachedConfig?.support_email || DEFAULT_SUPPORT_EMAIL,
  }));

  useEffect(() => {
    let active = true;
    const sync = (force = false) => {
      loadSiteContactConfig(force).then((next) => {
        if (active) setCfg(next);
      });
    };
    sync(false);
    const onUpdate = () => sync(true);
    window.addEventListener(CONTACT_UPDATED_EVENT, onUpdate);
    return () => {
      active = false;
      window.removeEventListener(CONTACT_UPDATED_EVENT, onUpdate);
    };
  }, []);

  return cfg;
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = cleanWhatsappDigits(phone) || DEFAULT_WHATSAPP_NUMBER;
  const encoded = encodeURIComponent(message.trim());
  return `https://wa.me/${digits}?text=${encoded}`;
}

export async function openWhatsappWithLog(params: {
  stage: string;
  title?: string;
  message?: string;
  tenantId?: string | null;
  businessId?: string | null;
  userId?: string | null;
}) {
  const cfg = await loadSiteContactConfig();
  const finalMsg = (params.message?.trim() || cfg.whatsapp_default_message || DEFAULT_WHATSAPP_MESSAGE).trim();
  const targetPhone = cleanWhatsappDigits(cfg.whatsapp_number) || DEFAULT_WHATSAPP_NUMBER;

  // Best-effort A-to-Z database log of every WhatsApp click
  try {
    const supabase = createClient();
    if (params.userId) {
      await supabase.from("whatsapp_interactions").insert({
        tenant_id: params.tenantId ?? null,
        business_id: params.businessId ?? null,
        user_id: params.userId,
        source_platform: "web",
        context_stage: params.stage,
        context_title: params.title ?? null,
        target_phone: targetPhone || null,
        prefilled_message: finalMsg.slice(0, 1000),
      });
    } else {
      await supabase.rpc("log_public_whatsapp_click", {
        p_platform: "web",
        p_stage: params.stage,
        p_title: params.title ?? null,
        p_phone: targetPhone || null,
        p_message: finalMsg.slice(0, 1000),
      });
    }
  } catch {
    // Never block user from opening WhatsApp if analytics log fails
  }

  const url = buildWhatsappUrl(targetPhone, finalMsg);
  window.open(url, "_blank", "noopener,noreferrer");
}

export function WhatsAppChatButton({
  stage,
  title,
  message,
  label = "Chat on WhatsApp",
  tenantId,
  businessId,
  userId,
  className,
  compact = false,
}: {
  stage: string;
  title?: string;
  message?: string;
  label?: string;
  tenantId?: string | null;
  businessId?: string | null;
  userId?: string | null;
  className?: string;
  compact?: boolean;
}) {
  const [busy, setBusy] = useState(false);

  const handleClick = async () => {
    setBusy(true);
    try {
      await openWhatsappWithLog({ stage, title, message, tenantId, businessId, userId });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] font-semibold text-white shadow-sm transition hover:bg-[#1ebe5d] disabled:opacity-60",
        compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-xs sm:text-sm",
        className,
      )}
    >
      <MessageCircle className={compact ? "size-3.5" : "size-4"} />
      <span>{busy ? "Opening…" : label}</span>
    </button>
  );
}

export function FloatingWhatsAppWidget({
  stage = "public_home",
  tenantId = null,
  businessId = null,
  userId = null,
  contextLabel,
}: {
  stage?: string;
  tenantId?: string | null;
  businessId?: string | null;
  userId?: string | null;
  contextLabel?: string;
}) {
  const cfg = useSiteContactConfig();

  if (!cfg.whatsapp_enabled) return null;

  const baseMessage = cfg.whatsapp_default_message || DEFAULT_WHATSAPP_MESSAGE;
  const msg = contextLabel ? `${baseMessage}\n(Workspace: ${contextLabel})` : baseMessage;

  return (
    <button
      type="button"
      onClick={() =>
        openWhatsappWithLog({
          stage,
          title: contextLabel ?? "Floating WhatsApp Support",
          message: msg,
          tenantId,
          businessId,
          userId,
        })
      }
      aria-label="Chat with Thryeve on WhatsApp"
      className="fixed bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.75rem))] right-[max(1rem,calc(env(safe-area-inset-right)+0.75rem))] z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-xl shadow-[#25D366]/30 ring-2 ring-white/80 transition hover:scale-[1.03] hover:bg-[#1ebe5d]"
    >
      <MessageCircle className="size-5 fill-white/15" />
      <span className="hidden sm:inline">{cfg.whatsapp_label || DEFAULT_WHATSAPP_LABEL}</span>
    </button>
  );
}
