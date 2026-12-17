"use client";

import { Mail, MessageCircle, Phone } from "lucide-react";
import {
  formatWhatsappPhone,
  openWhatsappWithLog,
  useSiteContactConfig,
  type SiteContactConfig,
} from "@/components/whatsapp-button";

export function ContactChannels({ initial }: { initial?: Partial<SiteContactConfig> }) {
  const contact = useSiteContactConfig(initial);
  const formattedPhone = formatWhatsappPhone(contact.whatsapp_number);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <button
        type="button"
        onClick={() =>
          openWhatsappWithLog({
            stage: "contact_page",
            title: "Contact Page WhatsApp Card",
          })
        }
        className="card flex w-full items-center gap-3.5 p-4 text-left transition hover:border-teal"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#25D366]/15 text-[#16a34a]">
          <Phone className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Phone &amp; WhatsApp Support</p>
          <p className="font-display text-sm font-bold text-fg">{formattedPhone}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#16a34a]">
            <MessageCircle className="size-3" /> {contact.whatsapp_label || "Tap to chat on WhatsApp"}
          </p>
        </div>
      </button>

      <a
        href={`mailto:${contact.support_email}`}
        className="card flex items-center gap-3.5 p-4 transition hover:border-blue"
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue/12 text-blue">
          <Mail className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Official Support Email</p>
          <p className="truncate font-display text-sm font-bold text-fg">{contact.support_email}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-blue">Support, legal &amp; data requests</p>
        </div>
      </a>
    </div>
  );
}
