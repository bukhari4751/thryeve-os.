"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, Lock, Mail, User } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/utils";

function SignupForm() {
  const params = useSearchParams();
  const next = params.get("next");
  const interest = params.get("interest") || "";
  const city = params.get("city") || "";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifySent, setVerifySent] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    setLoading(true);
    try {
      const supabase = createClient();
      const qs = new URLSearchParams();
      if (interest) qs.set("interest", interest);
      if (city) qs.set("city", city);
      const onboardTarget = qs.toString() ? `/onboarding?${qs.toString()}` : "/onboarding";
      const targetAfterAuth = next && next.startsWith("/") ? next : onboardTarget;
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { full_name: fullName.trim() },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(targetAfterAuth)}`,
        },
      });
      if (signUpErr) throw signUpErr;

      if (data.session) {
        window.location.assign(targetAfterAuth);
        return;
      } else {
        setVerifySent(true);
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="card glow relative w-full max-w-md p-6 sm:p-8">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/thryeve-mark.png" alt="Thryeve OS logo" className="size-9 rounded-xl bg-[#f7f7f7] object-cover shadow-xs ring-1 ring-line" />
          <div>
            <p className="font-display text-base font-bold">Thryeve OS</p>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Create Workspace</p>
          </div>
        </Link>

        {verifySent ? (
          <div className="rounded-2xl border border-teal/30 bg-teal/8 p-5">
            <CheckCircle2 className="size-8 text-teal" />
            <h1 className="mt-3 font-display text-xl font-bold">Verify your email</h1>
            <p className="mt-2 text-sm text-muted">
              We sent a confirmation link to <span className="font-medium text-fg">{email}</span>. Click it to verify your account and launch onboarding.
            </p>
            <Link href="/login" className="mt-4 inline-block text-xs font-medium text-violet hover:underline">
              Already verified? Sign in →
            </Link>
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Start with real data</h1>
            <p className="mt-1 text-sm text-muted">
              {interest ? `Create your account to evaluate “${interest}” inside Thryeve OS.` : "Set up your private business workspace in under two minutes."}
            </p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <Field label="Full name">
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input value={fullName} onChange={(e) => setFullName(e.target.value)} className="pl-9" placeholder="Your full name" required autoComplete="name" />
                </div>
              </Field>
              <Field label="Work email">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" placeholder="you@company.com" required autoComplete="email" />
                </div>
              </Field>
              <Field label="Password" hint="Minimum 8 characters">
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" placeholder="Create a strong password" required autoComplete="new-password" />
                </div>
              </Field>
              {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
              <Button type="submit" loading={loading} className="w-full" icon={<ArrowRight className="size-4" />}>
                Create account
              </Button>
            </form>
            <p className="mt-5 text-center text-[11px] text-muted">
              By creating an account you agree to our{" "}
              <Link href="/terms" className="underline">Terms</Link> and <Link href="/privacy" className="underline">Privacy Policy</Link>.
            </p>
            <p className="mt-4 text-center text-xs text-muted">
              Already have an account?{" "}
              <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-violet hover:underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <SignupForm />
    </Suspense>
  );
}
