"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore, useState, type ReactNode } from "react";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import {
  cleanWhatsappDigits,
  FloatingWhatsAppWidget,
  formatWhatsappPhone,
  useSiteContactConfig,
} from "@/components/whatsapp-button";
import { cn } from "@/lib/utils";

const PRIMARY_LINKS = [
  { href: "/", label: "Home" },
  { href: "/services", label: "Service Provide" },
  { href: "/entrepreneurs", label: "For Entrepreneurs" },
  { href: "/customers", label: "For Customers" },
  { href: "/partners", label: "For Partners" },
  { href: "/about", label: "About Us" },
];

const EXTRA_LINKS = [
  { href: "/how-it-works", label: "How It Works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact" },
];

function subscribeTheme(cb: () => void) {
  window.addEventListener("thryeve-theme-change", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("thryeve-theme-change", cb);
    window.removeEventListener("storage", cb);
  };
}
function getDarkSnapshot() {
  return document.documentElement.dataset.theme === "dark";
}

export function ThryeveLogoMark({ className = "size-8" }: { className?: string }) {
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src="/images/thryeve-mark.png"
      alt="Thryeve logo"
      className={cn("rounded-lg bg-[#f7f7f7] object-cover shadow-xs ring-1 ring-white/20", className)}
    />
  );
}

export type PublicShellProps = {
  children: ReactNode;
  brandName?: string;
  brandTagline?: string;
  footerTagline?: string;
  footerScriptNote?: string;
  whatsappNumber?: string;
  supportEmail?: string;
  isSignedIn?: boolean;
};

export function PublicHeader({
  brandName = "Thryeve OS",
  brandTagline = "Dream · Build · Grow · Repay",
  isSignedIn = false,
}: Pick<PublicShellProps, "brandName" | "brandTagline" | "isSignedIn">) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const dark = useSyncExternalStore(subscribeTheme, getDarkSnapshot, () => false);

  const toggleTheme = () => {
    const nextDark = !dark;
    if (nextDark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("thryeve-theme", nextDark ? "dark" : "light");
    window.dispatchEvent(new Event("thryeve-theme-change"));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0d1839] text-white shadow-md">
      <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <ThryeveLogoMark className="size-9 text-white" />
          <div className="leading-tight">
            <p className="font-display text-xl font-extrabold tracking-tight text-white">{brandName}</p>
            <p className="text-[10px] font-medium tracking-[0.08em] text-slate-300/90">{brandTagline}</p>
          </div>
        </Link>

        <nav className="hidden items-center gap-3.5 lg:flex xl:gap-6">
          {PRIMARY_LINKS.map((l) => {
            const active = pathname === l.href;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "relative whitespace-nowrap py-2 text-[13px] font-medium transition xl:text-[14px]",
                  active ? "text-white" : "text-slate-300 hover:text-white",
                )}
              >
                {l.label}
                {active && <span className="absolute inset-x-0 -bottom-0.5 h-[2.5px] rounded-full bg-teal-400" />}
              </Link>
            );
          })}
        </nav>

        <div className="hidden shrink-0 items-center gap-2 lg:flex xl:gap-2.5">
          <button
            onClick={toggleTheme}
            className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/5 text-slate-200 transition hover:bg-white/12 hover:text-white"
            aria-label="Toggle theme"
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          {isSignedIn ? (
            <Link
              href="/app"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#0ea5a0] to-[#10b981] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-teal-600/25 transition hover:brightness-110 xl:px-5 xl:text-sm"
            >
              Open Workspace <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className="whitespace-nowrap rounded-full border border-white/30 bg-white/5 px-4 py-2 text-xs font-medium text-white transition hover:bg-white/12 xl:px-5 xl:text-sm"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-[#0ea5a0] to-[#10b981] px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-teal-600/25 transition hover:brightness-110 xl:px-5 xl:text-sm"
              >
                Get Started <ArrowRight className="size-4" />
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 lg:hidden">
          <button
            onClick={toggleTheme}
            className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/8 text-slate-200"
            aria-label="Toggle theme"
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            className="grid size-9 place-items-center rounded-full border border-white/15 bg-white/8 text-slate-200"
            aria-label="Menu"
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="max-h-[calc(100dvh-68px)] overflow-y-auto border-t border-white/10 bg-[#101c44] px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-1">
            {[...PRIMARY_LINKS, ...EXTRA_LINKS].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className={cn(
                  "rounded-xl px-3 py-2.5 text-sm",
                  pathname === l.href ? "bg-white/12 font-semibold text-white" : "text-slate-300 hover:bg-white/8",
                )}
              >
                {l.label}
              </Link>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
            {isSignedIn ? (
              <Link
                href="/app"
                onClick={() => setOpen(false)}
                className="col-span-2 rounded-full bg-gradient-to-r from-[#0ea5a0] to-[#10b981] py-2.5 text-center text-sm font-semibold text-white"
              >
                Open Workspace →
              </Link>
            ) : (
              <>
                <Link href="/login" onClick={() => setOpen(false)} className="rounded-full border border-white/25 py-2.5 text-center text-sm font-medium text-white">
                  Sign In
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setOpen(false)}
                  className="rounded-full bg-gradient-to-r from-[#0ea5a0] to-[#10b981] py-2.5 text-center text-sm font-semibold text-white"
                >
                  Get Started →
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export function PublicFooter({
  brandName = "Thryeve OS",
  footerTagline = "Local Businesses | Stronger Communities | A Better Tomorrow",
  footerScriptNote = "Your idea. Our platform. Real growth.",
  whatsappNumber,
  supportEmail,
}: Pick<PublicShellProps, "brandName" | "footerTagline" | "footerScriptNote" | "whatsappNumber" | "supportEmail">) {
  const osBrand = /\bos$/i.test(brandName.trim()) ? brandName.trim() : `${brandName.trim()} OS`;
  const contact = useSiteContactConfig({
    whatsapp_number: whatsappNumber,
    support_email: supportEmail,
  });
  const phoneDigits = cleanWhatsappDigits(contact.whatsapp_number);
  const formattedPhone = formatWhatsappPhone(phoneDigits);
  const email = contact.support_email;
  return (
    <footer className="border-t border-white/10 bg-[#0d1839] text-slate-300">
      {/* Top Signature Navy Banner (Matches Reference Mockup) */}
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-4 border-b border-white/10 px-4 py-5 sm:px-6 md:flex-row lg:px-8">
        <div className="flex flex-wrap items-center justify-center gap-3 md:justify-start">
          <Link href="/" className="flex items-center gap-2">
            <ThryeveLogoMark className="size-7 text-white" />
            <span className="font-display text-lg font-extrabold tracking-tight text-white">{brandName}</span>
          </Link>
          <span className="hidden text-white/25 md:inline">|</span>
          <p className="text-center text-xs font-medium tracking-wide text-slate-300/95 sm:text-sm md:text-left">
            {footerTagline}
          </p>
        </div>

        <p className="font-script text-xl font-semibold tracking-wide text-slate-100/95 sm:text-2xl">
          {footerScriptNote}
        </p>
      </div>

      {/* Structured Multi-Column Website Footer */}
      <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-12 lg:px-8">
        <div className="lg:col-span-4">
          <p className="font-display text-sm font-bold text-white">About {osBrand}</p>
          <p className="mt-2.5 max-w-sm text-xs leading-relaxed text-slate-300/85">
            An evidence-first Business Operating System helping founders and MSMEs discover ideas with real Google Trends &amp; AI, validate demand before investing, prepare loan DPRs, launch faster, and repay loans ahead of schedule.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#0ea5a0] to-[#10b981] px-4 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Get Started Free <ArrowRight className="size-3.5" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center rounded-full border border-white/20 px-4 py-1.5 text-xs font-medium text-white transition hover:bg-white/10"
            >
              Sign In
            </Link>
          </div>
        </div>

        <div className="lg:col-span-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">Platform</p>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li><Link href="/" className="hover:text-white">Home</Link></li>
            <li><Link href="/how-it-works" className="hover:text-white">How It Works</Link></li>
            <li><Link href="/pricing" className="hover:text-white">Pricing</Link></li>
            <li><Link href="/app/discover" className="hover:text-white">6-Step Discovery</Link></li>
            <li><Link href="/app/repay" className="hover:text-white">Repay Loan Faster</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">Solutions</p>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li><Link href="/entrepreneurs" className="hover:text-white">For Entrepreneurs</Link></li>
            <li><Link href="/customers" className="hover:text-white">For Customers</Link></li>
            <li><Link href="/partners" className="hover:text-white">For Partners &amp; Advisors</Link></li>
            <li><Link href="/app/funding" className="hover:text-white">MSME Loan Support</Link></li>
            <li><Link href="/services" className="hover:text-white">Service Provide (GST · PAN · Reg)</Link></li>
          </ul>
        </div>

        <div className="lg:col-span-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">Company &amp; Legal</p>
          <ul className="mt-3 space-y-2 text-xs text-slate-300">
            <li><Link href="/about" className="hover:text-white">About Us</Link></li>
            <li><Link href="/faq" className="hover:text-white">FAQ</Link></li>
            <li><Link href="/contact" className="hover:text-white">Contact &amp; Support</Link></li>
            <li><Link href="/privacy" className="hover:text-white">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-white">Terms of Service</Link></li>
            <li><Link href="/sources" className="font-medium text-amber-300 hover:text-white">Official Govt Sources (.gov.in)</Link></li>
            <li><a href={`tel:+${phoneDigits}`} className="font-medium text-teal-300 hover:text-white">{formattedPhone}</a></li>
            <li><a href={`mailto:${email}`} className="text-slate-200 hover:text-white">{email}</a></li>
          </ul>
        </div>
      </div>

      {/* Bottom Copyright & Non-Government Disclosure Strip */}
      <div className="border-t border-white/10 bg-[#0a132e]">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] pt-3.5 text-center text-[11px] text-slate-400 sm:flex-row sm:px-6 sm:pb-4 sm:text-left lg:px-8">
          <p className="max-w-3xl leading-relaxed">
            © {new Date().getFullYear()} {osBrand} · Operated by <strong className="text-slate-200">Thryeve Pvt. Ltd.</strong> (Registered Private Company, India).{" "}
            <strong className="text-amber-300">Thryeve OS does NOT represent a government entity.</strong> Assisted business registration services are provided privately with user consent;{" "}
            <Link href="/sources" className="text-amber-200 underline hover:text-white">view all official .gov.in source links</Link>.
          </p>
          <div className="flex shrink-0 items-center gap-4">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/contact" className="hover:text-white">Support</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function PublicShell({
  children,
  brandName,
  brandTagline,
  footerTagline,
  footerScriptNote,
  whatsappNumber,
  supportEmail,
  isSignedIn,
}: PublicShellProps) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-fg">
      <PublicHeader brandName={brandName} brandTagline={brandTagline} isSignedIn={isSignedIn} />
      <main className="flex-1">{children}</main>
      <PublicFooter
        brandName={brandName}
        footerTagline={footerTagline}
        footerScriptNote={footerScriptNote}
        whatsappNumber={whatsappNumber}
        supportEmail={supportEmail}
      />
      <FloatingWhatsAppWidget stage="public_site" />
    </div>
  );
}
