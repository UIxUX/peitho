// A comment typed on the demo ad: store it, let the model grade it and draft a reply,
// schedule the action. Real Meta comments take the same path from the `meta` function.
import { admin, HttpError, json, requireWorkspace, serve } from "../_shared/core.ts";
import { processComment } from "../_shared/pipeline.ts";

// The demo is open to anyone, so it is fenced three ways: per visitor per hour, per visitor
// per day, and one ceiling for all visitors together. Real ad comments are budgeted separately.
const HOURLY_LIMIT = 15;
const DAILY_LIMIT = 40;
const GLOBAL_DAILY_LIMIT = 600;

serve(async (req) => {
  const db = admin();
  const ws = await requireWorkspace(req, db);
  const body = await req.json().catch(() => ({}));
  const message = String(body.message ?? "").trim().slice(0, 500);
  const author = String(body.author_name ?? "Guest").trim().slice(0, 40) || "Guest";
  if (!message) throw new HttpError(400, "Write a comment first.");

  const { data: ad } = await db.from("ads").select("*").eq("id", body.ad_id).eq("workspace_id", ws.id).maybeSingle();
  if (!ad) throw new HttpError(404, "Ad not found.");

  // Seeded history is back-dated before the workspace existed, so it never counts here.
  const made = (sinceMs: number) =>
    db
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", ws.id)
      .eq("source", "demo")
      .gte("created_at", new Date(Math.max(Date.now() - sinceMs, Date.parse(ws.created_at))).toISOString());
  const [{ count: hour }, { count: day }] = await Promise.all([made(3600000), made(86400000)]);
  if ((hour ?? 0) >= HOURLY_LIMIT) throw new HttpError(429, "Demo limit reached for this hour. Try again later.");
  if ((day ?? 0) >= DAILY_LIMIT) throw new HttpError(429, "Demo limit reached for today. Try again tomorrow.");

  // One shared ceiling for the whole public demo. The counter is atomic in Postgres.
  const { data: slot, error: slotError } = await db.rpc("peitho_demo_slot", { cap: GLOBAL_DAILY_LIMIT });
  if (slotError) console.error("demo ceiling unavailable", slotError.message);
  else if (slot === false) throw new HttpError(429, "The public demo has reached today's limit. Try again tomorrow.");

  const { data: row, error } = await db
    .from("comments")
    .insert({ workspace_id: ws.id, ad_id: ad.id, source: "demo", platform: ad.platform, author_name: author, message, status: "analyzing" })
    .select("*")
    .single();
  if (error) throw error;

  return json({ comment: await processComment(db, ws, ad, row) });
});
