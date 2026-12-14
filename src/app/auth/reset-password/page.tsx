"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CheckCircle2, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input } from "@/components/ui";
import { errorMessage } from "@/lib/utils";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) throw err;
      setDone(true);
      setTimeout(() => router.replace("/app"), 1500);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="card glow w-full max-w-md p-6 sm:p-8">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/thryeve-mark.png" alt="Thryeve OS logo" className="size-9 rounded-xl bg-[#f7f7f7] object-cover shadow-xs ring-1 ring-line" />
          <span className="font-display text-base font-bold">Thryeve OS</span>
        </Link>
        {done ? (
          <div className="rounded-2xl border border-green/30 bg-green/8 p-5 text-sm">
            <CheckCircle2 className="size-6 text-green" />
            <p className="mt-2 font-semibold">Password updated</p>
            <p className="mt-1 text-xs text-muted">Redirecting you to your workspace…</p>
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold">Set a new password</h1>
            <p className="mt-1 text-sm text-muted">Choose a strong password for your Thryeve OS account.</p>
            <form onSubmit={onSubmit} className="mt-6 space-y-4">
              <Field label="New password">
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Minimum 8 characters" required />
              </Field>
              <Field label="Confirm password">
                <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Re-enter password" required />
              </Field>
              {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
              <Button type="submit" loading={loading} className="w-full" icon={<Lock className="size-4" />}>
                Update password
              </Button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
