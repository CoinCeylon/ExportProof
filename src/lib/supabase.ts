import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class SupabaseConfigError extends Error {
  readonly code = "SUPABASE_UNCONFIGURED" as const;

  constructor(message: string) {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

function trimEnv(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function readSupabaseUrl(): string | null {
  const url = trimEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return url && isValidHttpUrl(url) ? url : null;
}

function readAnonKey(): string | null {
  return trimEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

function readServiceRoleKey(): string | null {
  return trimEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isSupabaseConfigured(): boolean {
  return Boolean(readSupabaseUrl() && (readServiceRoleKey() ?? readAnonKey()));
}

export function isSupabaseServerConfigured(): boolean {
  return Boolean(readSupabaseUrl() && (readServiceRoleKey() ?? readAnonKey()));
}

/**
 * Returns a browser/anon Supabase client using public env variables.
 * Throws a SupabaseConfigError if Supabase has not been configured.
 */
export function getSupabaseClient(): SupabaseClient {
  const url = readSupabaseUrl();
  const anonKey = readAnonKey();

  if (!url || !anonKey) {
    throw new SupabaseConfigError(
      "Supabase client is not configured with a valid project URL and anon key."
    );
  }

  return createClient(url, anonKey);
}

/**
 * Returns a server-side Supabase client. Uses SUPABASE_SERVICE_ROLE_KEY when present,
 * falling back to NEXT_PUBLIC_SUPABASE_ANON_KEY for MVP local development.
 */
export function getSupabaseServerClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error(
      "getSupabaseServerClient() must only be called on the server."
    );
  }

  const url = readSupabaseUrl();
  const key = readServiceRoleKey() ?? readAnonKey();

  if (!url || !key) {
    throw new SupabaseConfigError(
      "Supabase server client is not configured with a valid project URL and API key."
    );
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
