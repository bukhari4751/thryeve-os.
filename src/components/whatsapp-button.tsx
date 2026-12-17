"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type WhatsappConfig = {
  whatsapp_number: string;
  whatsapp_label: string;
  whatsapp_default_message: string;
  whatsapp_enabled: boolean;
};

let cachedConfig: WhatsappConfig | null = null;
let inflight: Promise<WhatsappConfig> | null = null;

async function loadWhatsappConfig(): Promise<WhatsappConfig> {
  if (cachedConfig) return cachedConfig;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("homepage_settings")
        .select("whatsapp_number,whatsapp_label,whatsapp_default_message,whatsapp_enabled")
        .eq("id", "default")
        .maybeSingle();
      const cfg: WhatsappConfig = {
        whatsapp_number: String(data?.whatsapp_number ?? "").trim() || "919906192798",
        whatsapp_label: String(data?.whatsapp_label ?? "Chat on WhatsApp"),
        whatsapp_default_message: String(
          data?.whatsapp_default_message ??
            "Hi Thryeve Team! I want help with my business idea, government schemes, loan subsidies & launch roadmap.",
        ),
        whatsapp_enabled: data?.whatsapp_enabled !== false,
      };
      cachedConfig = cfg;
      return cfg;
    } catch {
      return {
        whatsapp_number: "919906192798",
        whatsapp_label: "Chat on WhatsApp",
        whatsapp_default_message: "Hi Thryeve Team! I want help with my business idea, government schemes & loan subsidies.",
        whatsapp_enabled: true,
      };
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export function cleanWhatsappDigits(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

export function buildWhatsappUrl(phone: string, message: string): string {
  const digits = cleanWhatsappDigits(phone);
  const encoded = encodeURIComponent(message.trim());
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export async function openWhatsappWithLog(params: {
  stage: string;
  title?: string;
  message?: string;
  tenantId?: string | null;
  businessId?: string | null;
  userId?: string | null;
}) {
  const cfg = await loadWhatsappConfig();
  const finalMsg = (params.message?.trim() || cfg.whatsapp_default_message).trim();
  const targetPhone = cleanWhatsappDigits(cfg.whatsapp_number);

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
  const [cfg, setCfg] = useState<WhatsappConfig | null>(null);

  useEffect(() => {
    loadWhatsappConfig().then(setCfg);
  }, []);

  if (cfg && !cfg.whatsapp_enabled) return null;

  const msg = contextLabel
    ? `Hi Thryeve Team! I am working on "${contextLabel}" and want guidance on business setup, government schemes & loan subsidies.`
    : cfg?.whatsapp_default_message;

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
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-xl shadow-[#25D366]/30 ring-2 ring-white/80 transition hover:scale-[1.03] hover:bg-[#1ebe5d]"
    >
      <MessageCircle className="size-5 fill-white/15" />
      <span className="hidden sm:inline">{cfg?.whatsapp_label || "WhatsApp Support"}</span>
    </button>
  );
}
