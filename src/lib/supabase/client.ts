import { createBrowserClient } from "@supabase/ssr";
import { getPublicSupabaseEnv } from "./env";

let client: ReturnType<typeof createBrowserClient> | null = null;

export function createClient() {
  if (!client) {
    const { url, anonKey } = getPublicSupabaseEnv();
    client = createBrowserClient(url, anonKey);
  }
  return client;
}
