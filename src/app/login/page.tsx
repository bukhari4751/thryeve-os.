"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, KeyRound, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/utils";

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") || "/app";
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  const onSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authErr) throw authErr;
      const target = next.startsWith("/") ? next : "/app";
      window.location.assign(target);
      return;
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  };

  const onForgot = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim()) return setError("Enter your account email.");
    setLoading(true);
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${origin}/auth/callback?next=/auth/reset-password`,
      });
      if (resetErr) throw resetErr;
      setResetSent(true);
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
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted">Portal Sign In</p>
          </div>
        </Link>

        {mode === "signin" ? (
          <>
            <h1 className="font-display text-2xl font-bold">Welcome back</h1>
            <p className="mt-1 text-sm text-muted">Sign in to access your Thryeve workspace.</p>
            <form onSubmit={onSignIn} className="mt-6 space-y-4">
              <Field label="Email address">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="pl-9" placeholder="you@company.com" required autoComplete="email" />
                </div>
              </Field>
              <Field
                label={
                  <span className="flex items-center justify-between">
                    <span>Password</span>
                    <button type="button" onClick={() => { setMode("forgot"); setError(null); setResetSent(false); }} className="text-violet hover:underline">
                      Forgot password?
                    </button>
                  </span>
                }
              >
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="pl-9" placeholder="••••••••" required autoComplete="current-password" />
                </div>
              </Field>
              {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
              <Button type="submit" loading={loading} className="w-full" icon={<ArrowRight className="size-4" />}>
                Sign in
              </Button>
            </form>
            <p className="mt-6 text-center text-xs text-muted">
              New to Thryeve OS?{" "}
              <Link href={next && next !== "/app" ? `/signup?next=${encodeURIComponent(next)}` : "/signup"} className="font-medium text-violet hover:underline">
                Create an account
              </Link>
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Reset your password</h1>
            <p className="mt-1 text-sm text-muted">We&apos;ll send a secure recovery link to your email.</p>
            {resetSent ? (
              <div className="mt-6 rounded-2xl border border-green/30 bg-green/8 p-4 text-sm">
                <CheckCircle2 className="size-5 text-green" />
                <p className="mt-2 font-medium">Check your inbox</p>
                <p className="mt-1 text-xs text-muted">If an account exists for {email}, a recovery link has been sent.</p>
                <Button variant="secondary" size="sm" className="mt-4" onClick={() => setMode("signin")}>
                  Back to sign in
                </Button>
              </div>
            ) : (
              <form onSubmit={onForgot} className="mt-6 space-y-4">
                <Field label="Email address">
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
                </Field>
                {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
                <Button type="submit" loading={loading} className="w-full" icon={<KeyRound className="size-4" />}>
                  Send recovery link
                </Button>
                <button type="button" onClick={() => { setMode("signin"); setError(null); }} className="w-full text-center text-xs text-muted hover:text-fg">
                  Back to sign in
                </button>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-bg" />}>
      <LoginForm />
    </Suspense>
  );
}
