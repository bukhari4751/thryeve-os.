"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, ArrowRight, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, LoadingBlock } from "@/components/ui";
import { errorMessage } from "@/lib/utils";

export default function AcceptInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }: { data: { user: { email?: string } | null } }) => {
      setUserEmail(data.user?.email ?? null);
      setChecking(false);
    });
  }, []);

  const accept = async () => {
    setError(null);
    setAccepting(true);
    try {
      const supabase = createClient();
      const { error: rpcErr } = await supabase.rpc("accept_invitation", { p_token: token });
      if (rpcErr) throw rpcErr;
      setAccepted(true);
      setTimeout(() => {
        router.replace("/app");
        router.refresh();
      }, 1200);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-60" />
      <div className="card glow relative w-full max-w-md p-6 sm:p-8">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/thryeve-mark.png" alt="Thryeve OS logo" className="size-9 rounded-xl bg-[#f7f7f7] object-cover shadow-xs ring-1 ring-line" />
          <span className="font-display text-base font-bold">Thryeve OS</span>
        </Link>

        {checking ? (
          <LoadingBlock rows={3} />
        ) : accepted ? (
          <div className="rounded-2xl border border-green/30 bg-green/8 p-5 text-center">
            <CheckCircle2 className="mx-auto size-10 text-green" />
            <h1 className="mt-3 font-display text-xl font-bold">Invitation accepted</h1>
            <p className="mt-1 text-sm text-muted">Opening your organization workspace…</p>
          </div>
        ) : !userEmail ? (
          <div className="space-y-4">
            <div className="grid size-12 place-items-center rounded-2xl bg-violet/15 text-violet">
              <Users className="size-6" />
            </div>
            <h1 className="font-display text-2xl font-bold">You&apos;ve been invited</h1>
            <p className="text-sm text-muted">
              Sign in or create an account using the invited email address to join this Thryeve OS workspace.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Link
                href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                className="rounded-xl border border-line-strong py-2.5 text-center text-sm font-medium hover:bg-surface-2"
              >
                Sign in
              </Link>
              <Link
                href={`/signup?next=${encodeURIComponent(`/invite/${token}`)}`}
                className="rounded-xl bg-gradient-to-r from-violet to-blue py-2.5 text-center text-sm font-medium text-white"
              >
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid size-12 place-items-center rounded-2xl bg-violet/15 text-violet">
              <Users className="size-6" />
            </div>
            <h1 className="font-display text-2xl font-bold">Join workspace</h1>
            <p className="text-sm text-muted">
              Signed in as <span className="font-medium text-fg">{userEmail}</span>. Single-use invitations match your verified email address.
            </p>
            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose/30 bg-rose/10 p-3 text-xs text-rose">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <Button onClick={accept} loading={accepting} className="w-full" icon={<ArrowRight className="size-4" />}>
              Accept invitation
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
