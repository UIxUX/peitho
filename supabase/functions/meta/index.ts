// Meta connection: Facebook Login, choosing the ad account, and pulling new comments
// from the ads' underlying Page posts and Instagram media.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { admin, HttpError, isCron, json, requireWorkspace, serve, type Row } from "../_shared/core.ts";
import { dialogUrl, exchangeCode, graph } from "../_shared/meta.ts";
import { processComment } from "../_shared/pipeline.ts";

const appId = () => Deno.env.get("META_APP_ID");
const appSecret = () => Deno.env.get("META_APP_SECRET");
const MAX_NEW_PER_RUN = 12;
const MAX_NEW_PER_HOUR = 120; // a comment flood on an ad cannot turn into an OpenAI bill

/** Facebook may only send people back to the app itself. */
const RETURN_TO = (Deno.env.get("APP_URLS") ?? "https://peitho-tau.vercel.app/").split(",").map((u) => u.trim());
function returnAddress(value: unknown): string {
  const uri = String(value ?? "");
  if (!RETURN_TO.includes(uri)) throw new HttpError(400, "Sign-in can only be started from the Peitho site.");
  return uri;
}
const MAX_AGE_MS = 7 * 86400000;

async function status(db: SupabaseClient, ws: Row, extra: Row = {}) {
  const { data: c } = await db.from("meta_connections").select("*").eq("workspace_id", ws.id).maybeSingle();
  return json({
    configured: !!(appId() && appSecret()),
    connected: !!c,
    user_name: c?.fb_user_name ?? null,
    ad_account_id: c?.ad_account_id ?? null,
    ad_accounts: c?.ad_accounts ?? [],
    // never send tokens to the browser
    pages: (c?.pages ?? []).map((p: Row) => ({ id: p.id, name: p.name, instagram: p.ig_username ?? null })),
    last_synced_at: c?.last_synced_at ?? null,
    last_error: c?.last_error ?? null,
    ...extra,
  });
}

async function sync(db: SupabaseClient, ws: Row, conn: Row) {
  try {
    if (!conn.ad_account_id) throw new Error("Choose an ad account first.");
    const ads = await graph(`${conn.ad_account_id}/ads`, conn.user_token, {
      fields: "id,name,effective_status,creative{effective_object_story_id,effective_instagram_media_id,instagram_permalink_url,title,body}",
      limit: "50",
    });

    const fresh: { ad: Row; row: Row }[] = [];
    // What each ad's comment list looked like on Meta this run, to notice comments removed there.
    const seenOnMeta: { adId: string; ids: Set<string>; complete: boolean; since: string | null }[] = [];
    const { data: known_ads } = await db.from("ads").select("meta_ad_id,platform,permalink").eq("workspace_id", ws.id).eq("source", "meta");
    const savedLink = new Map((known_ads ?? []).map((k) => [`${k.meta_ad_id}:${k.platform}`, k.permalink as string | null]));
    for (const a of (ads.data ?? []).filter((x: Row) => x.effective_status === "ACTIVE").slice(0, 25)) {
      const story: string | undefined = a.creative?.effective_object_story_id; // "<pageId>_<postId>"
      const page = (conn.pages ?? []).find((p: Row) => story && p.id === story.split("_")[0]);
      if (!page) continue;

      const targets = [{ platform: "facebook", object: story! }];
      if (a.creative?.effective_instagram_media_id && page.ig_id) targets.push({ platform: "instagram", object: a.creative.effective_instagram_media_id });

      for (const t of targets) {
        // Facebook: ask once for the post's real address (reels and videos have their own), then keep it.
        let link: string | null = t.platform === "instagram" ? a.creative?.instagram_permalink_url ?? null : savedLink.get(`${a.id}:facebook`) ?? null;
        if (t.platform === "facebook" && (!link || link === `https://www.facebook.com/${t.object}`)) {
          const post = await graph(t.object, page.access_token, { fields: "permalink_url" }).catch(() => null);
          link = post?.permalink_url ?? `https://www.facebook.com/${t.object}`;
        }
        const { data: ad, error } = await db
          .from("ads")
          .upsert(
            {
              workspace_id: ws.id,
              source: "meta",
              platform: t.platform,
              name: a.name,
              headline: a.creative?.title ?? a.name,
              body: a.creative?.body ?? null,
              permalink: link,
              meta_ad_id: a.id,
              meta_object_id: t.object,
              page_id: page.id,
            },
            { onConflict: "workspace_id,meta_ad_id,platform" },
          )
          .select("*")
          .single();
        if (error) throw error;

        // Comment edges only return data with a Page token.
        const res =
          t.platform === "facebook"
            ? await graph(`${t.object}/comments`, page.access_token, { fields: "id,from,message,created_time", filter: "stream", order: "reverse_chronological", limit: "50" })
            : await graph(`${t.object}/comments`, page.access_token, { fields: "id,text,timestamp,username,hidden", limit: "50" });

        const listed = (res.data ?? []) as Row[];
        const times = listed.map((c) => (t.platform === "facebook" ? c.created_time : c.timestamp)).filter(Boolean).sort();
        seenOnMeta.push({
          adId: ad.id,
          ids: new Set(listed.map((c) => String(c.id))),
          // Complete when Meta has no further page. Facebook is newest first, so a partial list still
          // covers everything newer than its oldest entry; for Instagram only a complete list counts.
          complete: !res.paging?.next,
          since: t.platform === "facebook" && times.length ? new Date(times[0]).toISOString() : null,
        });

        for (const c of listed) {
          const mine = t.platform === "facebook" ? c.from?.id === page.id : c.username === page.ig_username;
          const message = t.platform === "facebook" ? c.message : c.text;
          const created = t.platform === "facebook" ? c.created_time : c.timestamp;
          if (mine || !message || c.hidden || Date.now() - Date.parse(created) > MAX_AGE_MS) continue;
          fresh.push({
            ad,
            row: {
              workspace_id: ws.id,
              ad_id: ad.id,
              source: "meta",
              platform: t.platform,
              meta_comment_id: c.id,
              author_name: (t.platform === "facebook" ? c.from?.name : c.username) ?? "Someone",
              message: String(message).slice(0, 2000),
              created_at: new Date(created).toISOString(),
              status: "analyzing",
            },
          });
        }
      }
    }

    // Only comments we have not seen, newest first, a few per run so nothing arrives in a burst.
    const ids = fresh.map((f) => f.row.meta_comment_id);
    const { data: known } = ids.length ? await db.from("comments").select("meta_comment_id").eq("workspace_id", ws.id).in("meta_comment_id", ids) : { data: [] };
    const seen = new Set((known ?? []).map((k) => k.meta_comment_id));
    const { count: lastHour } = await db
      .from("comments")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", ws.id)
      .eq("source", "meta")
      .gte("created_at", new Date(Date.now() - 3600000).toISOString());
    const todo = fresh
      .filter((f) => !seen.has(f.row.meta_comment_id))
      .sort((a, b) => b.row.created_at.localeCompare(a.row.created_at))
      .slice(0, Math.max(0, Math.min(MAX_NEW_PER_RUN, MAX_NEW_PER_HOUR - (lastHour ?? 0))));

    for (const f of todo) {
      const { data: row, error } = await db.from("comments").insert(f.row).select("*").single();
      if (error) continue; // raced with another run
      // Comments that were already there when the account was connected are held for review.
      await processComment(db, ws, f.ad, row, Date.parse(f.row.created_at) < Date.parse(conn.created_at));
    }
    await markRemoved(db, ws, seenOnMeta);
    await db.from("meta_connections").update({ last_synced_at: new Date().toISOString(), last_error: null }).eq("workspace_id", ws.id);
    return todo.length;
  } catch (e) {
    await db.from("meta_connections").update({ last_synced_at: new Date().toISOString(), last_error: (e as Error).message.slice(0, 300) }).eq("workspace_id", ws.id);
    return 0;
  }
}

/**
 * A comment Peitho knows about that Meta no longer lists was deleted on Facebook or Instagram
 * (by the advertiser, the author, or Meta). Mark it so it leaves the dashboard and no queued
 * reply goes out to it. Comments Peitho itself hid or deleted are left alone.
 */
async function markRemoved(db: SupabaseClient, ws: Row, lists: { adId: string; ids: Set<string>; complete: boolean; since: string | null }[]) {
  if (!lists.length) return;
  const { data: rows } = await db
    .from("comments")
    .select("id,ad_id,meta_comment_id,created_at")
    .eq("workspace_id", ws.id)
    .eq("source", "meta")
    .in("ad_id", lists.map((l) => l.adId))
    .in("status", ["needs_review", "ignored", "replied", "scheduled", "failed"])
    .not("meta_comment_id", "is", null);
  const gone = (rows ?? []).filter((r) => {
    const l = lists.find((x) => x.adId === r.ad_id);
    if (!l || l.ids.has(r.meta_comment_id)) return false;
    return l.complete || (l.since !== null && r.created_at >= l.since);
  });
  if (!gone.length) return;
  await db
    .from("comments")
    .update({ status: "deleted", action: "none", scheduled_for: null, acted_at: new Date().toISOString() })
    .in("id", gone.map((r) => r.id))
    .neq("status", "analyzing");
}

serve(async (req) => {
  const db = admin();
  const body = await req.json().catch(() => ({}));

  // pg_cron: sync every connected workspace.
  if (body.action === "sync_all") {
    if (!(await isCron(req, db))) throw new HttpError(403, "Not allowed.");
    const { data: conns } = await db.from("meta_connections").select("*, ws:workspaces(*)").not("ad_account_id", "is", null).limit(50);
    let found = 0;
    for (const c of conns ?? []) found += await sync(db, c.ws, c);
    return json({ workspaces: conns?.length ?? 0, new_comments: found });
  }

  const ws = await requireWorkspace(req, db);

  switch (body.action) {
    case "status":
      return status(db, ws);

    case "login_url": {
      if (!appId() || !appSecret()) return status(db, ws);
      const redirect = returnAddress(body.redirect_uri);
      const state = crypto.randomUUID();
      await db.from("oauth_states").insert({ state, workspace_id: ws.id });
      return status(db, ws, { url: dialogUrl(appId()!, redirect, state) });
    }

    case "exchange": {
      if (!appId() || !appSecret()) throw new HttpError(400, "Meta app credentials are not configured.");
      const { data: st } = await db.from("oauth_states").delete().eq("state", String(body.state)).eq("workspace_id", ws.id).select("*").maybeSingle();
      if (!st || Date.now() - Date.parse(st.created_at) > 15 * 60000) throw new HttpError(400, "That sign-in link expired. Please connect again.");

      const token = await exchangeCode(appId()!, appSecret()!, returnAddress(body.redirect_uri), String(body.code));
      const [me, pages, accounts] = await Promise.all([
        graph("me", token.access_token, { fields: "id,name" }),
        graph("me/accounts", token.access_token, { fields: "id,name,access_token,instagram_business_account{id,username}", limit: "100" }),
        graph("me/adaccounts", token.access_token, { fields: "id,name", limit: "100" }),
      ]);
      const adAccounts = (accounts.data ?? []).map((a: Row) => ({ id: a.id, name: a.name ?? a.id }));
      const { error } = await db.from("meta_connections").upsert({
        workspace_id: ws.id,
        fb_user_id: me.id,
        fb_user_name: me.name,
        user_token: token.access_token,
        token_expires_at: token.expires_in ? new Date(Date.now() + token.expires_in * 1000).toISOString() : null,
        ad_accounts: adAccounts,
        ad_account_id: adAccounts.length === 1 ? adAccounts[0].id : null,
        pages: (pages.data ?? []).map((p: Row) => ({
          id: p.id,
          name: p.name,
          access_token: p.access_token,
          ig_id: p.instagram_business_account?.id ?? null,
          ig_username: p.instagram_business_account?.username ?? null,
        })),
        last_error: null,
      });
      if (error) throw error;
      // A real account is connected now: switch from demo pacing to human pacing.
      await db.from("workspaces").update({ demo_speed: false }).eq("id", ws.id);
      return status(db, ws);
    }

    case "select": {
      const { data: c } = await db.from("meta_connections").select("ad_accounts").eq("workspace_id", ws.id).maybeSingle();
      if (!(c?.ad_accounts ?? []).some((a: Row) => a.id === body.ad_account_id)) throw new HttpError(400, "Unknown ad account.");
      await db.from("meta_connections").update({ ad_account_id: body.ad_account_id }).eq("workspace_id", ws.id);
      return status(db, ws);
    }

    case "sync": {
      const { data: c } = await db.from("meta_connections").select("*").eq("workspace_id", ws.id).maybeSingle();
      if (!c) throw new HttpError(400, "Connect Meta first.");
      await sync(db, ws, c);
      return status(db, ws);
    }

    case "disconnect": {
      const { data: c } = await db.from("meta_connections").select("user_token").eq("workspace_id", ws.id).maybeSingle();
      // Revoke Peitho's access on Meta's side too, then forget the tokens.
      if (c) await graph("me/permissions", c.user_token, {}, "DELETE").catch(() => null);
      await db.from("meta_connections").delete().eq("workspace_id", ws.id);
      return status(db, ws);
    }

    default:
      throw new HttpError(400, "Unknown action.");
  }
});
