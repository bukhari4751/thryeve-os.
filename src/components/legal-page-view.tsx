"use client";

import Link from "next/link";
import { AlertTriangle, Calendar, FileText, Mail, Phone, Printer, ShieldCheck } from "lucide-react";
import {
  cleanWhatsappDigits,
  formatWhatsappPhone,
  useSiteContactConfig,
  WhatsAppChatButton,
} from "@/components/whatsapp-button";

export type LegalSection = {
  heading: string;
  body: string;
};

export type LegalDocumentRecord = {
  slug: string;
  title: string;
  subtitle: string;
  version: string;
  effective_date: string;
  contact_email: string;
  grievance_officer: string;
  sections: LegalSection[];
  updated_at?: string;
};

export function LegalPageView({
  doc,
  secondaryDoc,
}: {
  doc: LegalDocumentRecord;
  secondaryDoc?: LegalDocumentRecord | null;
}) {
  const contact = useSiteContactConfig();
  const liveEmail = doc.contact_email?.trim() || contact.support_email;
  const phoneDigits = cleanWhatsappDigits(contact.whatsapp_number);
  const formattedPhone = formatWhatsappPhone(phoneDigits);
  const sections = Array.isArray(doc.sections) ? doc.sections : [];
  const secSections = secondaryDoc && Array.isArray(secondaryDoc.sections) ? secondaryDoc.sections : [];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <div className="rounded-3xl border border-line bg-gradient-to-br from-[#0d1839] via-[#132556] to-[#0f3d4c] p-5 text-white shadow-xl sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-teal-200 sm:text-xs">
            <ShieldCheck className="size-3.5 shrink-0" /> Thryeve Pvt. Ltd. · Legal Policy (Web, Android &amp; iOS)
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-white/12 px-2.5 py-1 font-semibold">v{doc.version}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-1 text-slate-200">
              <Calendar className="size-3" /> Effective {doc.effective_date}
            </span>
          </div>
        </div>

        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight sm:text-4xl">{doc.title}</h1>
        <p className="mt-2 max-w-2xl text-xs leading-relaxed text-slate-200 sm:text-sm">{doc.subtitle}</p>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <Printer className="size-3.5" /> Print / Save PDF
          </button>
          <WhatsAppChatButton
            compact
            stage={`legal_${doc.slug}`}
            title={doc.title}
            label="Questions? Chat on WhatsApp"
            message={`${contact.whatsapp_default_message}\n(Regarding: ${doc.title} v${doc.version})`}
          />
          <Link
            href={doc.slug === "privacy-policy" ? "/terms" : "/privacy"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-3.5 py-2 text-xs font-semibold text-teal-200 hover:bg-white/10"
          >
            <FileText className="size-3.5" />
            {doc.slug === "privacy-policy" ? "View Terms & Conditions" : "View Privacy Policy"}
          </Link>
        </div>
      </div>

      {/* Non-Government Private Company Disclosure Banner */}
      <div className="rounded-2xl border border-amber/35 bg-amber/8 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber" />
          <div className="space-y-1.5 text-xs leading-relaxed text-fg sm:text-sm">
            <p className="font-display font-bold text-fg">
              Important Disclaimer: Thryeve OS (Thryeve Pvt. Ltd.) Does NOT Represent a Government Entity
            </p>
            <p className="text-muted">
              Thryeve OS is owned and operated by <strong className="text-fg">Thryeve Pvt. Ltd.</strong>, a privately registered company in India.{" "}
              <strong className="text-fg">Thryeve OS does NOT represent a government entity</strong> and is not affiliated with, endorsed by, or an official portal of the Government of India or any State Government. We provide private business consulting and assisted filing services — when you request a service, our customer support team connects via{" "}
              <strong className="text-fg">WhatsApp ({formattedPhone})</strong> to collect your requirements and consent-based documents before applying on your behalf.{" "}
              <Link href="/sources" className="font-semibold text-blue underline">
                View all verified official .gov.in source links →
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Quick Section Index */}
      {sections.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Quick Contents</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {sections.map((s, idx) => (
              <a
                key={idx}
                href={`#sec-${idx + 1}`}
                className="rounded-lg border border-line bg-bg-soft px-2.5 py-1 text-xs font-medium text-fg transition hover:border-blue hover:text-blue"
              >
                {s.heading}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Main Legal Sections */}
      <div className="space-y-4">
        {sections.map((s, idx) => (
          <section
            key={idx}
            id={`sec-${idx + 1}`}
            className="rounded-2xl border border-line bg-surface p-5 shadow-2xs sm:p-6"
          >
            <h2 className="font-display text-lg font-bold text-fg">{s.heading}</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{s.body}</p>
          </section>
        ))}
      </div>

      {/* Secondary Policy (e.g. Service Delivery & Refund Policy attached to Terms) */}
      {secondaryDoc && secSections.length > 0 && (
        <div className="space-y-4 pt-4">
          <div className="rounded-2xl border border-blue/25 bg-blue/6 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-blue">Addendum · v{secondaryDoc.version}</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-fg">{secondaryDoc.title}</h2>
            <p className="mt-1 text-xs text-muted">{secondaryDoc.subtitle}</p>
          </div>
          {secSections.map((s, idx) => (
            <section key={idx} className="rounded-2xl border border-line bg-surface p-5 shadow-2xs sm:p-6">
              <h3 className="font-display text-base font-bold text-fg">{s.heading}</h3>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted">{s.body}</p>
            </section>
          ))}
        </div>
      )}

      {/* Grievance Officer & Account Deletion Box */}
      <div className="rounded-2xl border border-teal/30 bg-teal/6 p-5 sm:p-6">
        <p className="font-display text-base font-bold text-fg">Contact, Grievance Officer &amp; Data Deletion</p>
        <p className="mt-1.5 text-sm text-muted">
          <strong>Designated Officer:</strong> {doc.grievance_officer}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <Mail className="size-4 text-teal" />
          <strong>Official Email:</strong>{" "}
          <a href={`mailto:${liveEmail}`} className="font-semibold text-blue underline">
            {liveEmail}
          </a>
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
          <Phone className="size-4 text-[#16a34a]" />
          <strong>Phone &amp; WhatsApp:</strong>{" "}
          <a href={`tel:+${phoneDigits}`} className="font-semibold text-blue underline">
            {formattedPhone}
          </a>
        </p>
        <p className="mt-2 text-xs text-muted">
          To request permanent account &amp; data deletion or raise a privacy/compliance concern, email us from your registered account email or message our verified WhatsApp desk.
        </p>
      </div>
    </div>
  );
}
