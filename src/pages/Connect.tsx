import { useEffect, useState } from "react";
import type { Peitho } from "../lib/store";
import type { MetaStatus } from "../lib/types";

const redirectUri = () => location.origin + location.pathname;

export default function Connect({ p }: { p: Peitho }) {
  const [st, setSt] = useState<MetaStatus | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const run = async (label: string, action: string, extra: Record<string, unknown> = {}) => {
    setBusy(label);
    setErr("");
    try {
      const next = await p.meta(action, extra);
      setSt(next);
      return next;
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const code = q.get("code");
    const state = q.get("state");
    if (code && state) {
      history.replaceState(null, "", redirectUri());
      run("Finishing sign-in…", "exchange", { code, state, redirect_uri: redirectUri() });
    } else {
      run("", "status");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    const r = (await run("Opening Facebook…", "login_url", { redirect_uri: redirectUri() })) as (MetaStatus & { url?: string }) | undefined;
    if (r?.url) location.href = r.url;
  };

  return (
    <>
      <header className="head">
        <div>
          <h1>Meta connection</h1>
          <p>Connect your ad account and Pages through Meta’s official login. Peitho never sees your password.</p>
        </div>
        {st?.connected && <span className="pill on"><i />Connected{st.user_name ? ` as ${st.user_name}` : ""}</span>}
      </header>

      <div className="cols">
        <div className="col">
          <section className="card form">
            {!p.live && <p className="hint">The offline preview has no backend, so there is nothing to connect to yet.</p>}
            {err && <p className="err">{err}</p>}
            {st && !st.configured && p.live && (
              <div className="prose">
                <h2>One-time setup</h2>
                <p>This deployment has no Meta app credentials yet. Create a Business app at developers.facebook.com, add Facebook Login for Business, then set these Supabase secrets:</p>
                <pre>META_APP_ID{"\n"}META_APP_SECRET</pre>
                <p>
                  Add <code>{redirectUri()}</code> as a valid OAuth redirect URI. While the app is in development mode it works for your own Pages and
                  ad account; serving other businesses needs Meta’s App Review.
                </p>
              </div>
            )}
            {st?.configured && !st.connected && (
              <>
                <h2>Connect</h2>
                <p className="hint">
                  You will be asked for: reading your ads, reading comments on your Pages, replying to and moderating those comments, and the same for
                  a linked Instagram account.
                </p>
                <button className="btn" onClick={connect} disabled={!!busy}>
                  {busy || "Continue with Facebook"}
                </button>
              </>
            )}
            {st?.connected && (
              <>
                <h2>Ad account</h2>
                <label>
                  <span>Watch the ads in</span>
                  <select value={st.ad_account_id ?? ""} onChange={(e) => run("Saving…", "select", { ad_account_id: e.target.value })}>
                    <option value="" disabled>
                      Choose an ad account
                    </option>
                    {(st.ad_accounts ?? []).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.id})
                      </option>
                    ))}
                  </select>
                </label>
                <h2>Pages</h2>
                <ul className="plain">
                  {(st.pages ?? []).map((pg) => (
                    <li key={pg.id}>
                      {pg.name}
                      {pg.instagram ? ` · Instagram @${pg.instagram}` : ""}
                    </li>
                  ))}
                  {(st.pages ?? []).length === 0 && <li>No Pages were shared with Peitho.</li>}
                </ul>
                <p className="hint">
                  {st.last_synced_at ? `Last checked ${new Date(st.last_synced_at).toLocaleString()}.` : "Not checked yet."}
                  {st.last_error ? ` Last problem: ${st.last_error}` : ""}
                </p>
                <div className="actions">
                  <button className="btn" onClick={() => run("Checking ads…", "sync")} disabled={!!busy || !st.ad_account_id}>
                    {busy || "Check for new comments now"}
                  </button>
                  <button className="btn ghost" onClick={() => run("Disconnecting…", "disconnect")} disabled={!!busy}>
                    Disconnect
                  </button>
                </div>
              </>
            )}
          </section>
        </div>

        <aside className="col sim">
          <section className="card prose">
            <h2>How Peitho keeps your account safe</h2>
            <ul>
              <li>
                <b>Official API only.</b> Replies, hides and deletes go through Meta’s Graph API with the permissions you grant. No browser bots, no
                scraping, no shared passwords: those are what Meta’s terms forbid.
              </li>
              <li>
                <b>Posts as your Page,</b> the same way Meta’s own inbox and every approved social tool does.
              </li>
              <li>
                <b>Stays far below spam signals.</b> Meta restricts “very high frequencies” and repetitive content. Peitho paces replies, caps them per
                hour and never repeats wording.
              </li>
              <li>
                <b>Backs off.</b> On a rate-limit or “temporarily blocked” answer it pauses for six hours instead of retrying.
              </li>
              <li>
                <b>Tokens stay on the server,</b> in a table no browser can read. Disconnect deletes them.
              </li>
            </ul>
            <p className="hint">Meta can see that replies come from an app. That is expected and allowed; hiding it is what gets accounts restricted.</p>
          </section>
        </aside>
      </div>
    </>
  );
}
