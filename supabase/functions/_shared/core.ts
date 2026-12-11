import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** Server-side key: the new secret key if the project has one, else the legacy service role key. */
export function secretKey(): string {
  try {
    const named = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    if (named.default) return named.default;
  } catch {
    /* fall through */
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get("SUPABASE_URL")!, secretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Resolve the signed-in user from the request's session token. */
export async function requireUser(req: Request, db: SupabaseClient) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Not signed in.");
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Session expired. Reload the page.");
  // Private mode: only the one account in app_owner may use anything.
  const { data: owner } = await db.from("app_owner").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!owner) throw new HttpError(403, "This Peitho is private.");
  return data.user;
}

/** The password kept in Supabase Auth: HMAC(server pepper, what the owner types). */
export async function derivePassword(pepper: string, typed: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(pepper), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(typed)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

// deno-lint-ignore no-explicit-any
export type Row = Record<string, any>;

export async function requireWorkspace(req: Request, db: SupabaseClient): Promise<Row> {
  const user = await requireUser(req, db);
  const { data } = await db.from("workspaces").select("*").eq("owner", user.id).maybeSingle();
  if (!data) throw new HttpError(404, "No workspace yet. Reload the page.");
  return data;
}

/** True when the call comes from pg_cron carrying the Vault-held secret. */
export async function isCron(req: Request, db: SupabaseClient): Promise<boolean> {
  const candidate = req.headers.get("x-cron-secret");
  if (!candidate) return false;
  const { data } = await db.rpc("peitho_check_cron", { candidate });
  return data === true;
}

export function serve(fn: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    try {
      return await fn(req);
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      console.error(e);
      return json({ error: (e as Error).message ?? "Something went wrong." }, status);
    }
  });
}

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
