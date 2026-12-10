// Carries out whatever is due: posts replies, hides, deletes. Called every minute by
// pg_cron for all workspaces, and by an open dashboard for its own workspace.
import { admin, isCron, json, requireWorkspace, serve, type Row } from "../_shared/core.ts";
import { BACKOFF_CODES, hide, MetaError, remove, reply } from "../_shared/meta.ts";

const DONE: Record<string, string> = { reply: "replied", hide: "hidden", delete: "deleted" };
const LEASE_MS = 3 * 60000;

serve(async (req) => {
  const db = admin();
  const only = (await isCron(req, db)) ? null : (await requireWorkspace(req, db)).id;

  let q = db
    .from("comments")
    .select("*, ad:ads(*), ws:workspaces(*)")
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for")
    .limit(25);
  if (only) q = q.eq("workspace_id", only);
  const { data: due, error } = await q;
  if (error) throw error;

  const connections = new Map<string, Row | null>();
  const paused = new Set<string>();
  let acted = 0;

  for (const c of due ?? []) {
    const finish = (patch: Row) => db.from("comments").update(patch).eq("id", c.id);
    const now = new Date().toISOString();

    // Claim the item before acting. The cron run and an open dashboard can both see it as due;
    // only the run whose conditional update matches goes on, so nothing is ever posted twice.
    // The claim is a short lease: if this run dies, the item becomes due again.
    const { data: claimed } = await db
      .from("comments")
      .update({ scheduled_for: new Date(Date.now() + LEASE_MS).toISOString() })
      .eq("id", c.id)
      .eq("status", "scheduled")
      .lte("scheduled_for", now)
      .select("id");
    if (!claimed?.length) continue;

    if (c.source !== "meta") {
      await finish({ status: DONE[c.action] ?? "ignored", acted_at: now });
      acted++;
      continue;
    }

    // Circuit breaker: after a rate-limit or spam warning, leave Meta alone for a while.
    if (paused.has(c.workspace_id) || (c.ws.paused_until && Date.parse(c.ws.paused_until) > Date.now())) continue;

    if (!connections.has(c.workspace_id)) {
      const { data } = await db.from("meta_connections").select("*").eq("workspace_id", c.workspace_id).maybeSingle();
      connections.set(c.workspace_id, data);
    }
    const page = (connections.get(c.workspace_id)?.pages ?? []).find((p: Row) => p.id === c.ad.page_id);
    if (!page?.access_token) {
      await finish({ status: "failed", error: "The Page for this ad is no longer connected." });
      continue;
    }

    try {
      if (c.action === "reply") {
        const res = await reply(c.platform, c.meta_comment_id, c.reply_text, page.access_token);
        await finish({ status: "replied", acted_at: now, meta_reply_id: res.id ?? null });
      } else if (c.action === "hide") {
        await hide(c.platform, c.meta_comment_id, page.access_token);
        await finish({ status: "hidden", acted_at: now });
      } else if (c.action === "delete") {
        await remove(c.meta_comment_id, page.access_token);
        await finish({ status: "deleted", acted_at: now });
      } else {
        await finish({ status: "ignored" });
      }
      acted++;
    } catch (e) {
      const code = e instanceof MetaError ? e.code : undefined;
      if (code && BACKOFF_CODES.has(code)) {
        // Do not retry into a warning. Pause the whole workspace and keep the item queued for a human.
        paused.add(c.workspace_id);
        await db.from("workspaces").update({ paused_until: new Date(Date.now() + 6 * 3600000).toISOString() }).eq("id", c.workspace_id);
        await finish({ status: "needs_review", error: `Meta asked us to slow down (code ${code}). Posting is paused for six hours.` });
      } else {
        await finish({ status: "failed", error: (e as Error).message.slice(0, 300) });
      }
    }
  }

  return json({ due: due?.length ?? 0, acted });
});
