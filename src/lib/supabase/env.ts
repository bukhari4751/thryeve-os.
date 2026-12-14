export type PublicSupabaseEnv = {
  url: string;
  anonKey: string;
};

declare global {
  interface Window {
    __THRYEVE_PUBLIC_ENV__?: PublicSupabaseEnv;
  }
}

/**
 * Resolves the public Supabase URL and anon key safely in BOTH:
 * 1) Build-time static environments (Vercel / local dev), and
 * 2) Runtime-only container platforms (Coolify / Docker / VPS) where
 *    NEXT_PUBLIC_* variables may only be injected at container runtime.
 *
 * Uses dynamic bracket lookup on the server so bundlers never statically
 * replace runtime env vars with `undefined` during `next build`.
 */
export function getPublicSupabaseEnv(): PublicSupabaseEnv {
  if (typeof window === "undefined") {
    const env = process.env;
    const urlKey = ["NEXT_PUBLIC", "SUPABASE", "URL"].join("_");
    const anonKeyName = ["NEXT_PUBLIC", "SUPABASE", "ANON", "KEY"].join("_");
    const url = env[urlKey] || env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const anonKey = env[anonKeyName] || env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
    return { url: url.trim(), anonKey: anonKey.trim() };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || window.__THRYEVE_PUBLIC_ENV__?.url || "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || window.__THRYEVE_PUBLIC_ENV__?.anonKey || "";
  return { url: url.trim(), anonKey: anonKey.trim() };
}
