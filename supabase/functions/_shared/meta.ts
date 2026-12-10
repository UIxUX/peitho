// Thin client for Meta's official Graph API. Everything Peitho does on Meta goes
// through here: no scraping, no browser automation, no personal-profile tokens.

const version = () => Deno.env.get("META_GRAPH_VERSION") ?? "v27.0";

export class MetaError extends Error {
  constructor(message: string, public code?: number, public subcode?: number) {
    super(message);
  }
}

/**
 * Codes that mean "slow down": app/page/ads rate limits (4, 17, 32, 613, 80001, 80002, 80004)
 * and 368 "temporarily blocked for policies violations". On any of these Peitho stops
 * posting for the workspace for six hours instead of retrying.
 */
export const BACKOFF_CODES = new Set([4, 17, 32, 368, 613, 80001, 80002, 80004]);

export async function graph(
  path: string,
  token: string,
  params: Record<string, string> = {},
  method: "GET" | "POST" | "DELETE" = "GET",
  // deno-lint-ignore no-explicit-any
): Promise<any> {
  const url = new URL(`https://graph.facebook.com/${version()}/${path}`);
  const init: RequestInit = { method, headers: { Authorization: `Bearer ${token}` } };
  if (method === "GET") for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  else init.body = new URLSearchParams(params);
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.error) {
    throw new MetaError(body.error?.message ?? `Meta API answered ${res.status}`, body.error?.code, body.error?.error_subcode);
  }
  return body;
}

/** Reply as the Page (Facebook) or the professional account (Instagram). */
export const reply = (platform: string, commentId: string, message: string, pageToken: string) =>
  platform === "instagram"
    ? graph(`${commentId}/replies`, pageToken, { message }, "POST")
    : graph(`${commentId}/comments`, pageToken, { message }, "POST");

/** Hide from the public. On Facebook the author and their friends still see it. */
export const hide = (platform: string, commentId: string, pageToken: string) =>
  graph(commentId, pageToken, platform === "instagram" ? { hide: "true" } : { is_hidden: "true" }, "POST");

export const remove = (commentId: string, pageToken: string) => graph(commentId, pageToken, {}, "DELETE");

export const SCOPES = [
  "ads_read", // list the ad account's ads and their creatives
  "pages_show_list", // list the Pages and get Page tokens
  "pages_read_engagement", // read Page posts
  "pages_read_user_content", // read comments people leave on the Page
  "pages_manage_engagement", // reply to, hide and delete those comments
  "instagram_basic",
  "instagram_manage_comments", // the same for the linked Instagram account
].join(",");

export const dialogUrl = (appId: string, redirectUri: string, state: string) => {
  const u = new URL(`https://www.facebook.com/${version()}/dialog/oauth`);
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("response_type", "code");
  // Facebook Login for Business uses a configuration id in place of a scope list.
  const config = Deno.env.get("META_LOGIN_CONFIG_ID");
  if (config) {
    u.searchParams.set("config_id", config);
    // Without this a user-token configuration answers with a token fragment, not a code.
    u.searchParams.set("override_default_response_type", "true");
  }
  else u.searchParams.set("scope", SCOPES);
  return u.toString();
};

/** Exchange the login code for a long-lived user token (about 60 days). */
export async function exchangeCode(appId: string, appSecret: string, redirectUri: string, code: string) {
  const call = async (params: Record<string, string>) => {
    const u = new URL(`https://graph.facebook.com/${version()}/oauth/access_token`);
    for (const [k, v] of Object.entries({ client_id: appId, client_secret: appSecret, ...params })) u.searchParams.set(k, v);
    const res = await fetch(u);
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.error) throw new MetaError(body.error?.message ?? "Meta login failed.", body.error?.code);
    return body as { access_token: string; expires_in?: number };
  };
  const short = await call({ redirect_uri: redirectUri, code });
  return call({ grant_type: "fb_exchange_token", fb_exchange_token: short.access_token });
}
