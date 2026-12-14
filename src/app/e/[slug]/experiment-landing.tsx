"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FlaskConical,
  Loader2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Tag,
  TrendingUp,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, errorMessage, formatMoney } from "@/lib/utils";

type PublicExperiment = {
  id: string;
  name: string;
  landing_headline: string | null;
  landing_subtext: string | null;
  cta_label: string | null;
  offer: string | null;
  price: number | string | null;
  currency: string | null;
  geography: string | null;
  business_name: string | null;
};

type LeadKind = "waitlist" | "enquiry" | "booking";

type UtmMeta = {
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  referrer: string | null;
};

function getOrCreateSessionId(slug: string): string {
  try {
    const key = `thryeve_exp_sid_${slug}`;
    const existing = window.sessionStorage.getItem(key);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 32)
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function readUtmMeta(): UtmMeta {
  if (typeof window === "undefined") {
    return { utm_source: null, utm_medium: null, utm_campaign: null, utm_content: null, referrer: null };
  }
  const sp = new URLSearchParams(window.location.search);
  return {
    utm_source: sp.get("utm_source") || null,
    utm_medium: sp.get("utm_medium") || null,
    utm_campaign: sp.get("utm_campaign") || null,
    utm_content: sp.get("utm_content") || null,
    referrer: document.referrer || null,
  };
}

export function ExperimentLanding({ slug }: { slug: string }) {
  const [experiment, setExperiment] = useState<PublicExperiment | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable" | "error">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form state
  const [kind, setKind] = useState<LeadKind>("waitlist");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<"created" | "duplicate" | null>(null);

  const formSectionRef = useRef<HTMLDivElement>(null);
  const viewTrackedRef = useRef(false);
  const sessionIdRef = useRef<string>("");
  const utmRef = useRef<UtmMeta>({
    utm_source: null,
    utm_medium: null,
    utm_campaign: null,
    utm_content: null,
    referrer: null,
  });

  useEffect(() => {
    let active = true;
    const supabase = createClient();

    async function load() {
      try {
        const { data, error } = await supabase.rpc("get_public_experiment", { p_slug: slug });
        if (!active) return;
        if (error) {
          setLoadError(error.message);
          setStatus("error");
          return;
        }
        const rows = (Array.isArray(data) ? data : data ? [data] : []) as PublicExperiment[];
        const row = rows[0] ?? null;
        if (!row) {
          setStatus("unavailable");
          return;
        }

        setExperiment(row);
        setStatus("ready");

        const sid = getOrCreateSessionId(slug);
        const utm = readUtmMeta();
        sessionIdRef.current = sid;
        utmRef.current = utm;

        const viewedKey = `thryeve_exp_viewed_${slug}`;
        const alreadyViewed = (() => {
          try {
            return window.sessionStorage.getItem(viewedKey) === "1";
          } catch {
            return false;
          }
        })();

        if (!viewTrackedRef.current && !alreadyViewed) {
          viewTrackedRef.current = true;
          try {
            window.sessionStorage.setItem(viewedKey, "1");
          } catch {
            // ignore storage errors in private mode
          }
          void supabase.rpc("track_experiment_event", {
            p_slug: slug,
            p_event: "view",
            p_session: sid,
            p_utm_source: utm.utm_source,
            p_utm_medium: utm.utm_medium,
            p_utm_campaign: utm.utm_campaign,
            p_utm_content: utm.utm_content,
            p_referrer: utm.referrer,
          });
        }
      } catch (err) {
        if (!active) return;
        setLoadError(errorMessage(err));
        setStatus("error");
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleCtaClick = () => {
    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    const supabase = createClient();
    const sid = sessionIdRef.current || getOrCreateSessionId(slug);
    const utm = utmRef.current;
    void supabase.rpc("track_experiment_event", {
      p_slug: slug,
      p_event: "cta_click",
      p_session: sid,
      p_utm_source: utm.utm_source,
      p_utm_medium: utm.utm_medium,
      p_utm_campaign: utm.utm_campaign,
      p_utm_content: utm.utm_content,
      p_referrer: utm.referrer,
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!fullName.trim()) {
      setSubmitError("Please enter your full name.");
      return;
    }
    if (!email.trim() && !phone.trim()) {
      setSubmitError("Please provide at least an email address or a phone number so the team can reach you.");
      return;
    }
    if (!consent) {
      setSubmitError("Please check the consent box before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const sid = sessionIdRef.current || getOrCreateSessionId(slug);
      const utm = utmRef.current;
      const { data, error } = await supabase.rpc("submit_experiment_lead", {
        p_slug: slug,
        p_session: sid,
        p_kind: kind,
        p_name: fullName.trim(),
        p_email: email.trim() || null,
        p_phone: phone.trim() || null,
        p_message: message.trim() || null,
        p_consent: consent,
        p_utm_source: utm.utm_source,
        p_utm_medium: utm.utm_medium,
        p_utm_campaign: utm.utm_campaign,
        p_utm_content: utm.utm_content,
      });

      if (error) throw new Error(error.message);

      if (data === "duplicate") {
        setSubmitResult("duplicate");
      } else {
        setSubmitResult("created");
      }
    } catch (err) {
      setSubmitError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#070b1a] px-4 text-[#e8ecfb]">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative flex flex-col items-center gap-3 text-center">
          <Loader2 className="size-8 animate-spin text-[#8b5cf6]" />
          <p className="text-sm text-[#8f9bc2]">Loading validation offer…</p>
        </div>
      </div>
    );
  }

  if (status === "unavailable" || status === "error" || !experiment) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[#070b1a] px-4 py-16 text-[#e8ecfb]">
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="relative w-full max-w-md rounded-2xl border border-[#94a3d6]/20 bg-[#0f1730]/95 p-8 text-center shadow-2xl backdrop-blur">
          <div className="mx-auto mb-4 grid size-12 place-items-center rounded-2xl bg-[#8b5cf6]/15 text-[#a78bfa]">
            <FlaskConical className="size-6" />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight">Experiment unavailable</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8f9bc2]">
            {status === "error"
              ? loadError || "We could not load this page right now. Please try again shortly."
              : "This validation page is either no longer accepting responses or the link does not match an active offer."}
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-[#94a3d6]/25 bg-[#141e3d] px-4 py-2.5 text-sm font-medium text-[#e8ecfb] transition hover:border-[#8b5cf6]/50"
            >
              Visit Thryeve OS
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currency = experiment.currency || "INR";
  const headline = experiment.landing_headline || experiment.name;
  const ctaLabel = experiment.cta_label || "Join the waitlist";

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#070b1a] text-[#e8ecfb]">
      {/* Ambient lighting & grid */}
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 h-[480px] w-[780px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(139,92,246,0.28),rgba(20,184,166,0.12)_50%,transparent_72%)] blur-2xl"
      />

      {/* Top bar */}
      <header className="relative z-10 mx-auto flex max-w-5xl items-center justify-between px-4 py-6 sm:px-6">
        <div className="flex items-center gap-2.5">
          <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#8b5cf6] via-[#3b82f6] to-[#14b8a6] shadow-lg shadow-[#8b5cf6]/25">
            <Building2 className="size-4 text-white" />
          </div>
          <div className="leading-tight">
            <p className="font-display text-sm font-semibold text-white">
              {experiment.business_name || experiment.name}
            </p>
            <p className="text-[11px] text-[#8f9bc2]">Early Validation Offer</p>
          </div>
        </div>
        {experiment.geography && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#14b8a6]/30 bg-[#14b8a6]/10 px-3 py-1 text-xs font-medium text-[#2dd4bf]">
            <MapPin className="size-3.5" />
            {experiment.geography}
          </span>
        )}
      </header>

      {/* Hero + Offer + Form */}
      <main className="relative z-10 mx-auto max-w-5xl px-4 pb-20 pt-6 sm:px-6 lg:pt-12">
        <div className="grid items-start gap-10 lg:grid-cols-12">
          {/* Left column: Value proposition & offer card */}
          <div className="space-y-6 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#8b5cf6]/30 bg-[#8b5cf6]/12 px-3 py-1 text-xs font-medium text-[#c4b5fd]">
              <Sparkles className="size-3.5" />
              Limited early-interest release
            </div>

            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              {headline}
            </h1>

            {experiment.landing_subtext && (
              <p className="max-w-xl text-base leading-relaxed text-[#b7c1df] sm:text-lg">
                {experiment.landing_subtext}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleCtaClick}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8b5cf6] via-[#3b82f6] to-[#14b8a6] px-6 font-medium text-white shadow-xl shadow-[#8b5cf6]/25 transition hover:brightness-110 active:brightness-95"
              >
                {ctaLabel}
                <ArrowDown className="size-4" />
              </button>
              <span className="text-xs text-[#8f9bc2]">Takes under 30 seconds · No payment required today</span>
            </div>

            {/* Offer summary card */}
            <div className="rounded-2xl border border-[#94a3d6]/20 bg-[#0f1730]/85 p-5 shadow-xl backdrop-blur">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2dd4bf]">Offer overview</p>
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs text-[#8f9bc2]">
                    <Tag className="size-3.5 text-[#a78bfa]" /> What&apos;s included
                  </p>
                  <p className="text-sm font-medium text-white">{experiment.offer || experiment.name}</p>
                </div>

                <div className="space-y-1">
                  <p className="flex items-center gap-1.5 text-xs text-[#8f9bc2]">
                    <Clock className="size-3.5 text-[#2dd4bf]" /> Indicative price
                  </p>
                  <p className="font-display text-xl font-bold text-[#2dd4bf]">
                    {experiment.price !== null ? formatMoney(experiment.price, currency) : "Shared upon enquiry"}
                  </p>
                </div>

                {experiment.geography && (
                  <div className="space-y-1 sm:col-span-2">
                    <p className="flex items-center gap-1.5 text-xs text-[#8f9bc2]">
                      <MapPin className="size-3.5 text-[#60a5fa]" /> Service / Launch location
                    </p>
                    <p className="text-sm text-[#e8ecfb]">{experiment.geography}</p>
                  </div>
                )}
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#94a3d6]/15 bg-[#0b1124]/80 px-3.5 py-2.5 text-xs text-[#8f9bc2]">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[#2dd4bf]" />
                <span>
                  Registering your interest is non-binding and helps{" "}
                  <strong className="text-[#e8ecfb]">{experiment.business_name || "the team"}</strong> shape final
                  availability and pricing for your area.
                </span>
              </div>
            </div>
          </div>

          {/* Right column: Enquiry / Waitlist / Booking form */}
          <div ref={formSectionRef} id="interest-form" className="lg:col-span-5">
            <div className="rounded-2xl border border-[#94a3d6]/25 bg-[#0f1730]/95 p-6 shadow-2xl shadow-[#8b5cf6]/10 backdrop-blur">
              {submitResult ? (
                <div className="space-y-4 py-4 text-center">
                  <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#14b8a6]/15 text-[#2dd4bf]">
                    <CheckCircle2 className="size-7" />
                  </div>
                  <h2 className="font-display text-xl font-semibold text-white">
                    {submitResult === "duplicate" ? "We already have your details" : "You're registered!"}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#b7c1df]">
                    {submitResult === "duplicate"
                      ? `Thanks for checking back in, ${fullName.trim()}. We've noted your repeat ${kind} request and updated your latest message for ${experiment.business_name || "the team"}.`
                      : `Thank you, ${fullName.trim()}. Your ${kind} has been sent to ${experiment.business_name || "the team"} and they will follow up with you shortly.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitResult(null);
                      setMessage("");
                    }}
                    className="mt-2 inline-flex items-center justify-center rounded-xl border border-[#94a3d6]/25 bg-[#141e3d] px-4 py-2 text-xs font-medium text-[#e8ecfb] hover:border-[#8b5cf6]/50"
                  >
                    Submit another note
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">Register your interest</h2>
                    <p className="mt-0.5 text-xs text-[#8f9bc2]">
                      Choose how you&apos;d like to proceed and leave your preferred contact details.
                    </p>
                  </div>

                  {submitError && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-[#f43f5e]/35 bg-[#f43f5e]/10 p-3 text-xs text-[#fda4af]">
                      <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#f43f5e]" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  {/* Kind selector */}
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-[#b7c1df]">I would like to</span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: "waitlist", label: "Waitlist", icon: Sparkles },
                          { id: "enquiry", label: "Enquiry", icon: MessageSquare },
                          { id: "booking", label: "Booking", icon: CalendarCheck },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = kind === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setKind(opt.id)}
                            className={cn(
                              "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition",
                              active
                                ? "border-[#8b5cf6] bg-[#8b5cf6]/18 text-white shadow-sm"
                                : "border-[#94a3d6]/20 bg-[#0b1124] text-[#8f9bc2] hover:border-[#94a3d6]/40 hover:text-white",
                            )}
                          >
                            <Icon className={cn("size-4", active ? "text-[#2dd4bf]" : "text-[#8f9bc2]")} />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#b7c1df]">Full name *</span>
                    <input
                      required
                      type="text"
                      placeholder="Your full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-[#94a3d6]/20 bg-[#0b1124] px-3.5 py-2.5 text-sm text-white placeholder:text-[#8f9bc2]/60 outline-none transition focus:border-[#8b5cf6] focus:ring-2 focus:ring-[#8b5cf6]/25"
                    />
                  </label>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#b7c1df]">Email</span>
                      <input
                        type="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-xl border border-[#94a3d6]/20 bg-[#0b1124] px-3.5 py-2.5 text-sm text-white placeholder:text-[#8f9bc2]/60 outline-none transition focus:border-[#8b5cf6] focus:ring-2 focus:ring-[#8b5cf6]/25"
                      />
                    </label>
                    <label className="block space-y-1.5">
                      <span className="text-xs font-medium text-[#b7c1df]">Phone / WhatsApp</span>
                      <input
                        type="tel"
                        placeholder="+91 98765 43210"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-xl border border-[#94a3d6]/20 bg-[#0b1124] px-3.5 py-2.5 text-sm text-white placeholder:text-[#8f9bc2]/60 outline-none transition focus:border-[#8b5cf6] focus:ring-2 focus:ring-[#8b5cf6]/25"
                      />
                    </label>
                  </div>
                  <p className="text-[11px] text-[#8f9bc2]">Provide at least an email or phone number.</p>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#b7c1df]">Questions or requirements (optional)</span>
                    <textarea
                      rows={3}
                      placeholder="Share preferred timing, quantity, location, or any questions..."
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      className="w-full resize-y rounded-xl border border-[#94a3d6]/20 bg-[#0b1124] px-3.5 py-2.5 text-sm text-white placeholder:text-[#8f9bc2]/60 outline-none transition focus:border-[#8b5cf6] focus:ring-2 focus:ring-[#8b5cf6]/25"
                    />
                  </label>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#94a3d6]/15 bg-[#0b1124]/80 p-3 text-xs leading-relaxed text-[#b7c1df]">
                    <input
                      type="checkbox"
                      required
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 size-4 shrink-0 accent-[#8b5cf6]"
                    />
                    <span>
                      I consent to be contacted by{" "}
                      <strong className="text-white">{experiment.business_name || "this business"}</strong> regarding
                      this offer via the contact details provided above. *
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6] px-5 text-sm font-semibold text-white shadow-lg shadow-[#8b5cf6]/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="size-4 animate-spin" />}
                    {ctaLabel}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[#94a3d6]/15 bg-[#0b1124]/60 py-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 text-xs text-[#8f9bc2] sm:px-6">
          <span className="inline-flex items-center gap-2">
            <TrendingUp className="size-3.5 text-[#a78bfa]" />
            Powered by <strong className="text-[#e8ecfb]">Thryeve OS</strong> · Evidence-first validation
          </span>
          <span>Observed demand data · Consent-backed lead capture</span>
        </div>
      </footer>
    </div>
  );
}
