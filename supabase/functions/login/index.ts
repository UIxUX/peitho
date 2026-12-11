// The only way in. Checks the owner's email and password and hands back a session.
// Wrong attempts are counted per address and for everyone together; after a few, sign-in
// is refused for a cool-off that doubles with every further miss.
import { admin, derivePassword, HttpError, json, secretKey, serve } from "../_shared/core.ts";

const PER_ADDRESS = 5; // misses before one address has to wait
const EVERYONE = 15; // misses before all sign-ins pause (covers attackers rotating addresses)
const DAY = 86400000;

serve(async (req) => {
  const db = admin();
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || "unknown";

  const { data: rows } = await db.from("login_attempts").select("*").in("ip", [ip, "*"]);
  const now = Date.now();
  const locked = Math.max(0, ...(rows ?? []).map((r) => (r.locked_until ? Date.parse(r.locked_until) - now : 0)));
  if (locked > 0) {
    return json({ error: "Too many wrong attempts. Sign-in is paused.", retry_in_s: Math.ceil(locked / 1000) }, 429);
  }
  if (!email || !password || password.length > 200) throw new HttpError(400, "Enter your email and password.");

  let session: { access_token: string; refresh_token: string } | null = null;
  const { data: owner } = await db.from("app_owner").select("user_id,pepper").limit(1).maybeSingle();
  if (owner) {
    // Always do the same work whether or not the email matches.
    const derived = await derivePassword(owner.pepper, password);
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: secretKey(), "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: derived }),
    });
    const out = await res.json().catch(() => null);
    if (res.ok && out?.access_token && out.user?.id === owner.user_id) session = { access_token: out.access_token, refresh_token: out.refresh_token };
  }

  if (session) {
    await db.from("login_attempts").delete().in("ip", [ip, "*"]);
    return json(session);
  }

  // Count the miss for this address and for everyone; old counts expire after a day.
  let wait = 0;
  for (const [key, limit] of [[ip, PER_ADDRESS], ["*", EVERYONE]] as const) {
    const prev = (rows ?? []).find((r) => r.ip === key);
    const fails = (prev && now - Date.parse(prev.updated_at) < DAY ? prev.fails : 0) + 1;
    const minutes = fails >= limit ? Math.min(60, 2 ** (fails - limit)) : 0;
    wait = Math.max(wait, minutes * 60);
    await db.from("login_attempts").upsert({
      ip: key,
      fails,
      locked_until: minutes ? new Date(now + minutes * 60000).toISOString() : null,
      updated_at: new Date(now).toISOString(),
    });
  }
  return json({ error: "Wrong email or password.", ...(wait ? { retry_in_s: wait } : {}) }, 401);
});
