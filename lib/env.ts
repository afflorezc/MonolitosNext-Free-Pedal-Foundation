import { ConfigurationError } from "@/lib/errors";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new ConfigurationError("La aplicación");
  return value;
}

function httpUrl(name: string): string {
  const value = required(name);
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Unsupported protocol");
    }
    return url.toString().replace(/\/$/, "");
  } catch {
    throw new ConfigurationError("La aplicación");
  }
}

export function getSupabasePublicConfig() {
  return {
    url: httpUrl("NEXT_PUBLIC_SUPABASE_URL"),
    anonKey: required("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  };
}

export function getSupabaseServiceConfig() {
  return {
    url: httpUrl("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: required("SUPABASE_SERVICE_ROLE_KEY"),
  };
}
