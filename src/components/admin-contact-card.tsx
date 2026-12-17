"use client";

import { useState } from "react";
import { ExternalLink, Mail, MessageCircle, Phone, Save } from "lucide-react";
import { useWorkspace } from "@/components/workspace";
import { must, useAsync, useToast } from "@/components/hooks";
import { Badge, Button, Card, CardHeader, ErrorState, Field, Input, LoadingBlock, Textarea } from "@/components/ui";
import {
  buildWhatsappUrl,
  cleanWhatsappDigits,
  DEFAULT_SUPPORT_EMAIL,
  DEFAULT_WHATSAPP_LABEL,
  DEFAULT_WHATSAPP_MESSAGE,
  DEFAULT_WHATSAPP_NUMBER,
  formatWhatsappPhone,
  notifyContactConfigUpdated,
  type SiteContactConfig,
} from "@/components/whatsapp-button";
import { errorMessage } from "@/lib/utils";

export function AdminContactWhatsappCard({ onSaved }: { onSaved?: () => void }) {
  const { supabase } = useWorkspace();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [syncLegalEmail, setSyncLegalEmail] = useState(true);
  const [draft, setDraft] = useState<Partial<SiteContactConfig>>({});

  const { data, error, loading, reload } = useAsync(async () => {
    const res = await supabase
      .from("homepage_settings")
      .select("whatsapp_number,whatsapp_label,whatsapp_default_message,whatsapp_enabled,support_email")
      .eq("id", "default")
      .maybeSingle();
    const row = (must(res) ?? {}) as Partial<SiteContactConfig>;
    return {
      whatsapp_number: cleanWhatsappDigits(String(row?.whatsapp_number ?? "")) || DEFAULT_WHATSAPP_NUMBER,
      whatsapp_label: String(row?.whatsapp_label ?? "").trim() || DEFAULT_WHATSAPP_LABEL,
      whatsapp_default_message: String(row?.whatsapp_default_message ?? "").trim() || DEFAULT_WHATSAPP_MESSAGE,
      whatsapp_enabled: row?.whatsapp_enabled !== false,
      support_email: String(row?.support_email ?? "").trim() || DEFAULT_SUPPORT_EMAIL,
    } satisfies SiteContactConfig;
  }, []);

  if (error) return <ErrorState message={error} onRetry={() => reload()} />;
  if (loading && !data) return <LoadingBlock rows={2} />;
  if (!data) return null;

  const current: SiteContactConfig = { ...data, ...draft };
  const cleanDigits = cleanWhatsappDigits(current.whatsapp_number);
  const formattedPhone = formatWhatsappPhone(cleanDigits || DEFAULT_WHATSAPP_NUMBER);
  const previewMessage = current.whatsapp_default_message.trim() || DEFAULT_WHATSAPP_MESSAGE;

  async function save() {
    setSaving(true);
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc("admin_update_contact_settings", {
        p_whatsapp_number: current.whatsapp_number.trim(),
        p_whatsapp_label: current.whatsapp_label.trim(),
        p_whatsapp_default_message: current.whatsapp_default_message.trim(),
        p_whatsapp_enabled: current.whatsapp_enabled,
        p_support_email: current.support_email.trim(),
        p_sync_legal_email: syncLegalEmail,
      });
      if (rpcErr) throw rpcErr;

      const updated = (rpcData ?? {}) as Partial<SiteContactConfig>;
      notifyContactConfigUpdated({
        whatsapp_number: updated.whatsapp_number ?? (cleanDigits || DEFAULT_WHATSAPP_NUMBER),
        whatsapp_label: updated.whatsapp_label ?? current.whatsapp_label,
        whatsapp_default_message: updated.whatsapp_default_message ?? previewMessage,
        whatsapp_enabled: updated.whatsapp_enabled ?? current.whatsapp_enabled,
        support_email: updated.support_email ?? current.support_email.trim(),
      });
      setDraft({});
      toast(
        "success",
        syncLegalEmail
          ? "Live WhatsApp number, default message & support email updated across Website, Legal Policies & Mobile App!"
          : "Live WhatsApp & Contact settings updated across Website & Mobile App!",
      );
      await reload(true);
      onSaved?.();
    } catch (e) {
      toast("error", errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="border-teal/30">
      <CardHeader
        title="Live WhatsApp, Contact Number & Official Email Controls"
        subtitle="Changes apply immediately across Website Footer, Contact Page, Privacy/Terms, Floating WhatsApp Button, and Android/iOS Mobile App"
        icon={<MessageCircle className="size-4 text-[#25D366]" />}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildWhatsappUrl(cleanDigits || DEFAULT_WHATSAPP_NUMBER, previewMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/40 bg-[#25D366]/10 px-3 py-1.5 text-xs font-semibold text-[#15803d] transition hover:bg-[#25D366]/20"
            >
              Test WhatsApp <ExternalLink className="size-3.5" />
            </a>
            <Button size="sm" loading={saving} onClick={save} icon={<Save className="size-4" />}>
              Save Live Settings
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Field label="WhatsApp / Contact Phone Number (with country code)">
          <Input
            value={current.whatsapp_number}
            placeholder="919906192798"
            onChange={(e) => setDraft((p) => ({ ...p, whatsapp_number: e.target.value }))}
          />
          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-muted">
            <Phone className="size-3 text-teal" /> Live display: <strong className="text-fg">{formattedPhone}</strong>
          </p>
        </Field>

        <Field label="Official Support & Legal Email">
          <Input
            type="email"
            value={current.support_email}
            placeholder="thryeve@gmail.com"
            onChange={(e) => setDraft((p) => ({ ...p, support_email: e.target.value }))}
          />
          <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[11px] text-muted">
            <input
              type="checkbox"
              checked={syncLegalEmail}
              onChange={(e) => setSyncLegalEmail(e.target.checked)}
              className="size-3.5 accent-teal"
            />
            <span>Also sync this email to Privacy Policy, Terms &amp; Refund Policy</span>
          </label>
        </Field>

        <Field label="WhatsApp Floating Button Label">
          <Input
            value={current.whatsapp_label}
            placeholder="Chat on WhatsApp"
            onChange={(e) => setDraft((p) => ({ ...p, whatsapp_label: e.target.value }))}
          />
        </Field>

        <Field label="Floating WhatsApp Widget Status">
          <div className="flex h-10 items-center justify-between rounded-xl border border-line bg-bg-soft px-3.5">
            <span className="text-xs font-medium text-fg">
              {current.whatsapp_enabled ? "Active on Public Site & Workspace" : "Paused (Hidden)"}
            </span>
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, whatsapp_enabled: !current.whatsapp_enabled }))}
              className={`rounded-full px-3 py-1 text-[11px] font-bold text-white transition ${
                current.whatsapp_enabled ? "bg-[#16a34a] hover:bg-[#15803d]" : "bg-slate-500 hover:bg-slate-600"
              }`}
            >
              {current.whatsapp_enabled ? "Enabled" : "Paused"}
            </button>
          </div>
        </Field>

        <div className="md:col-span-2">
          <Field label="Default Pre-filled WhatsApp Message (appears in user's WhatsApp box on click)">
            <Textarea
              rows={3}
              value={current.whatsapp_default_message}
              placeholder="Hello Dear Thryeve, I would like to connect regarding..."
              onChange={(e) => setDraft((p) => ({ ...p, whatsapp_default_message: e.target.value }))}
            />
          </Field>
        </div>
      </div>

      {/* Live Preview Strip */}
      <div className="mt-4 rounded-2xl border border-[#25D366]/30 bg-[#f0fdf4] p-3.5 dark:bg-emerald-950/25">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#15803d] dark:text-emerald-300">
            <MessageCircle className="size-4" />
            <span>Live WhatsApp Chat Box Preview</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="green">{formattedPhone}</Badge>
            <Badge tone="blue">
              <Mail className="size-3" /> {current.support_email || DEFAULT_SUPPORT_EMAIL}
            </Badge>
          </div>
        </div>
        <p className="mt-2 rounded-xl border border-[#25D366]/20 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-slate-800 shadow-2xs dark:bg-slate-900 dark:text-slate-100">
          {previewMessage}
        </p>
      </div>
    </Card>
  );
}
