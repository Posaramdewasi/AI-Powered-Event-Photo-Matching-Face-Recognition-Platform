import { createClient } from "@supabase/supabase-js";
import { config } from "../config.js";

let _serviceClient = null;

/**
 * Return the elevated Supabase client using the service_role secret.
 * Never share this instance for user password signIn calls so its auth header stays clean.
 */
export function getSupabaseAdmin() {
  if (_serviceClient) return _serviceClient;

  if (!config.supabaseUrl || !config.supabaseServiceRoleKey) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in backend/.env"
    );
  }

  _serviceClient = createClient(config.supabaseUrl, config.supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return _serviceClient;
}

/**
 * Create a short-lived Supabase client for end-user signInWithPassword calls.
 */
export function createSupabaseAuthClient() {
  const key = config.supabaseAnonKey || config.supabaseServiceRoleKey;
  if (!config.supabaseUrl || !key) {
    throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured");
  }
  return createClient(config.supabaseUrl, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

// Lazy proxy export for convenience in route modules
export const supabase = new Proxy(
  {},
  {
    get(_target, prop) {
      const client = getSupabaseAdmin();
      const value = client[prop];
      return typeof value === "function" ? value.bind(client) : value;
    },
  }
);

