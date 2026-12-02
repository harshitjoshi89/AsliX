import { createClient } from "@supabase/supabase-js";
let client;
export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  try {
    client ??= createClient(url, key);
    return client;
  } catch {
    return null;
  }
}
