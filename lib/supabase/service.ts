import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseServiceConfig } from "@/lib/env";
import type { Database } from "@/lib/supabase/types";

export function createServiceClient(): SupabaseClient<Database> {
  const { url, serviceRoleKey } = getSupabaseServiceConfig();
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
