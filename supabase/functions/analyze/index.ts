// A comment typed on the demo ad: store it, let the model grade it and draft a reply,
// schedule the action. Real Meta comments take the same path from the `meta` function.
import { admin, HttpError, json, requireWorkspace, serve } from "../_shared/core.ts";
import { processComment } from "../_shared/pipeline.ts";

const HOURLY_LIMIT = 40; // per workspace, so a public demo cannot run up the OpenAI bill

serve(async (req) => {
  const db = admin();
  const ws = await requireWorkspace(req, db);
  const body = await req.json().catch(() => ({}));
  const message = String(body.message ?? "").trim().slice(0, 500);
  const author = String(body.author_name ?? "Guest").trim().slice(0, 40) || "Guest";
  if (!message) throw new HttpError(400, "Write a comment first.");

  const { data: ad } = await db.from("ads").select("*").eq("id", body.ad_id).eq("workspace_id", ws.id).maybeSingle();
  if (!ad) throw new HttpError(404, "Ad not found.");

  const since = new Date(Date.now() - 3600000).toISOString();
  const { count } = await db
    .from("comments")
    .select("id", { count: "exact", head: true })
    .eq("workspace_id", ws.id)
    .eq("source", "demo")
    .gte("created_at", since);
  if ((count ?? 0) >= HOURLY_LIMIT) throw new HttpError(429, "Demo limit reached for this hour. Try again later.");

  const { data: row, error } = await db
    .from("comments")
    .insert({ workspace_id: ws.id, ad_id: ad.id, source: "demo", platform: ad.platform, author_name: author, message, status: "analyzing" })
    .select("*")
    .single();
  if (error) throw error;

  return json({ comment: await processComment(db, ws, ad, row) });
});
