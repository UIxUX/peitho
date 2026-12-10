// First visit: make sure the signed-in (anonymous) user has a workspace, seeded with
// the demo ad, its comment history and a starter knowledge base.
import { admin, json, requireUser, serve } from "../_shared/core.ts";
import { buildSeedComments, DEMO_AD, DEMO_KB } from "../_shared/seed.ts";

serve(async (req) => {
  const db = admin();
  const user = await requireUser(req, db);
  const body = await req.json().catch(() => ({}));
  const timezone = typeof body.timezone === "string" && body.timezone.length < 64 ? body.timezone : "UTC";

  // Insert-if-missing, so two tabs opening at once cannot create two workspaces.
  const { data: created } = await db
    .from("workspaces")
    .upsert({ owner: user.id, timezone, ...DEMO_KB }, { onConflict: "owner", ignoreDuplicates: true })
    .select("*");

  if (created?.length) {
    const ws = created[0];
    const { data: ad, error } = await db.from("ads").insert({ workspace_id: ws.id, source: "demo", ...DEMO_AD }).select("*").single();
    if (error) throw error;
    const rows = buildSeedComments().map((c) => ({ ...c, workspace_id: ws.id, ad_id: ad.id, source: "demo", platform: "facebook" }));
    const { error: seedError } = await db.from("comments").insert(rows);
    if (seedError) throw seedError;
  }

  const { data: workspace, error } = await db.from("workspaces").select("*").eq("owner", user.id).single();
  if (error) throw error;
  const { data: ads } = await db.from("ads").select("*").eq("workspace_id", workspace.id).order("created_at");
  return json({ workspace, ads: ads ?? [] });
});
