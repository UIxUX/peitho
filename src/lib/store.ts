import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import type { Ad, Comment, MetaStatus, Workspace } from "./types";
import { previewAds, previewAnalyze, previewComments, previewWorkspace } from "./preview";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY) as string | undefined;

export const supabase = url && key ? createClient(url, key) : null;

type State = {
  loading: boolean;
  error: string | null;
  ws: Workspace | null;
  ads: Ad[];
  comments: Comment[];
  /** when the dashboard last reloaded from the server */
  refreshedAt: number | null;
  /** "checking" while the saved session is looked up, "out" when a sign-in is needed */
  auth: "checking" | "out" | "in";
  /** signed in on this browser without an email and password yet */
  needsSetup: boolean;
};

export class LoginError extends Error {
  constructor(message: string, public retryInS = 0) {
    super(message);
  }
}

export type Peitho = State & {
  /** true when talking to Supabase, false in the offline preview */
  live: boolean;
  simulate: (author: string, message: string) => Promise<void>;
  saveWorkspace: (patch: Partial<Workspace>) => Promise<void>;
  approve: (c: Comment, text: string) => Promise<void>;
  moderate: (c: Comment, action: "hide" | "delete" | "none") => Promise<void>;
  meta: (action: string, extra?: Record<string, unknown>) => Promise<MetaStatus>;
  login: (email: string, password: string) => Promise<void>;
  secure: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

async function call<T>(fn: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(fn, { body });
  if (error) {
    let message = error.message;
    try {
      const detail = await (error as { context?: Response }).context?.json();
      if (detail?.error) message = detail.error;
    } catch {
      /* keep the generic message */
    }
    throw new Error(message);
  }
  return data as T;
}

const byNewest = (a: Comment, b: Comment) => b.created_at.localeCompare(a.created_at);

export function usePeitho(): Peitho {
  const [state, setState] = useState<State>({ loading: true, error: null, ws: null, ads: [], comments: [], refreshedAt: null, auth: "checking", needsSetup: false });
  const ref = useRef(state);
  ref.current = state;
  const busy = useRef(false);

  const upsert = useCallback((c: Comment) => {
    setState((s) => ({ ...s, comments: [c, ...s.comments.filter((x) => x.id !== c.id)].sort(byNewest) }));
  }, []);

  const loadComments = useCallback(async (wsId: string) => {
    const since = new Date(Date.now() - 15 * 86400000).toISOString();
    const { data, error } = await supabase!
      .from("comments")
      .select("*")
      .eq("workspace_id", wsId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(600);
    if (error) throw error;
    setState((s) => ({
      ...s,
      // keep optimistic rows that the server has not seen yet
      comments: [...s.comments.filter((c) => c.id.startsWith("tmp-")), ...(data as Comment[])].sort(byNewest),
    }));
  }, []);

  // Boot: private mode. Use the saved session if there is one, otherwise ask for a sign-in.
  useEffect(() => {
    if (!supabase) {
      setState({ loading: false, error: null, ws: previewWorkspace(), ads: previewAds(), comments: previewComments(), refreshedAt: null, auth: "in", needsSetup: false });
      return;
    }
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        if (!sess.session) {
          if (!cancelled) setState((s) => ({ ...s, loading: false, auth: "out" }));
          return;
        }
        let boot: { workspace: Workspace; ads: Ad[] };
        try {
          boot = await call<{ workspace: Workspace; ads: Ad[] }>("bootstrap", { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone });
        } catch (e) {
          // A session that is not the owner's (or has expired) is of no use here.
          if (/private|expired|signed in/i.test((e as Error).message)) {
            await supabase.auth.signOut({ scope: "local" });
            if (!cancelled) setState((s) => ({ ...s, loading: false, auth: "out" }));
            return;
          }
          throw e;
        }
        if (cancelled) return;
        const u = sess.session.user;
        setState((s) => ({ ...s, ws: boot.workspace, ads: boot.ads, auth: "in", needsSetup: !!u.is_anonymous || !u.email }));
        await loadComments(boot.workspace.id);
        setState((s) => ({ ...s, loading: false, refreshedAt: Date.now() }));
        channel = supabase
          .channel("comments-" + boot.workspace.id)
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "comments", filter: `workspace_id=eq.${boot.workspace.id}` },
            (payload) => {
              if (payload.eventType !== "DELETE") upsert(payload.new as Comment);
            },
          )
          .subscribe();
      } catch (e) {
        if (!cancelled) setState((s) => ({ ...s, loading: false, auth: s.auth === "checking" ? "in" : s.auth, error: (e as Error).message }));
      }
    })();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadComments, upsert]);

  // Heartbeat: when something is due, ask the dispatcher to act on it.
  // In production pg_cron does this every minute; the heartbeat just makes an open tab feel live.
  useEffect(() => {
    const t = setInterval(async () => {
      const s = ref.current;
      const due = s.comments.filter((c) => c.status === "scheduled" && c.scheduled_for && Date.parse(c.scheduled_for) <= Date.now());
      if (!due.length || busy.current || !s.ws) return;
      if (!supabase) {
        for (const c of due) {
          const status = c.action === "hide" ? "hidden" : c.action === "delete" ? "deleted" : "replied";
          upsert({ ...c, status, acted_at: new Date().toISOString() });
        }
        return;
      }
      busy.current = true;
      try {
        await call("dispatch");
        await loadComments(s.ws.id);
      } catch {
        /* next tick retries */
      } finally {
        busy.current = false;
      }
    }, 3000);
    return () => clearInterval(t);
  }, [loadComments, upsert]);

  // With a real Meta account connected, look for new ad comments every 20 s while this
  // tab is visible, and with demo speed on also while it sits in the background (a live
  // demo usually has the ad in front). pg_cron does the same every five minutes regardless.
  const metaOn = useRef<boolean | null>(null);
  useEffect(() => {
    if (!supabase) return;
    let running = false;
    const t = setInterval(async () => {
      const ws = ref.current.ws;
      if (!ws || running || metaOn.current === false) return;
      if (document.visibilityState !== "visible" && !ws.demo_speed) return;
      running = true;
      try {
        const st = await call<MetaStatus>("meta", { action: metaOn.current ? "sync" : "status" });
        metaOn.current = st.connected && !!st.ad_account_id;
        if (metaOn.current) {
          const { data } = await supabase.from("ads").select("*").eq("workspace_id", ws.id).order("created_at");
          if (data) setState((s) => ({ ...s, ads: data as Ad[] }));
          await loadComments(ws.id);
        }
      } catch {
        /* next tick retries */
      } finally {
        running = false;
      }
    }, 20000);
    return () => clearInterval(t);
  }, [loadComments]);

  // Refresh the dashboard every 30 s while it is on screen, and as soon as it comes back into view.
  useEffect(() => {
    if (!supabase) return;
    const refresh = async () => {
      const ws = ref.current.ws;
      if (!ws || document.visibilityState !== "visible") return;
      try {
        const { data } = await supabase.from("ads").select("*").eq("workspace_id", ws.id).order("created_at");
        if (data) setState((s) => ({ ...s, ads: data as Ad[] }));
        await loadComments(ws.id);
        setState((s) => ({ ...s, refreshedAt: Date.now() }));
      } catch {
        /* next tick retries */
      }
    };
    const t = setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loadComments]);

  const simulate = useCallback(
    async (author: string, message: string) => {
      const s = ref.current;
      const ad = s.ads.find((a) => a.source === "demo") ?? s.ads[0];
      if (!ad || !s.ws) return;
      const tmp: Comment = {
        id: "tmp-" + Date.now(),
        ad_id: ad.id,
        source: "demo",
        platform: ad.platform,
        author_name: author,
        message,
        created_at: new Date().toISOString(),
        category: null,
        sentiment: null,
        risk_score: null,
        risk_reason: null,
        action: null,
        status: "analyzing",
        reply_text: null,
        scheduled_for: null,
        acted_at: null,
        error: null,
      };
      upsert(tmp);
      const drop = () => setState((x) => ({ ...x, comments: x.comments.filter((c) => c.id !== tmp.id) }));
      if (!supabase) {
        await new Promise((r) => setTimeout(r, 1100));
        drop();
        upsert({ ...tmp, id: "p-" + Date.now(), ...previewAnalyze(message, author, s.ws) });
        return;
      }
      try {
        const { comment } = await call<{ comment: Comment }>("analyze", { ad_id: ad.id, author_name: author, message });
        drop();
        upsert(comment);
      } catch (e) {
        drop();
        upsert({ ...tmp, id: "err-" + Date.now(), status: "failed", error: (e as Error).message });
      }
    },
    [upsert],
  );

  const saveWorkspace = useCallback(async (patch: Partial<Workspace>) => {
    const ws = ref.current.ws;
    if (!ws) return;
    setState((s) => ({ ...s, ws: { ...ws, ...patch } }));
    if (!supabase) return;
    const { error } = await supabase.from("workspaces").update(patch).eq("id", ws.id);
    if (error) throw error;
  }, []);

  const patchComment = useCallback(
    async (c: Comment, patch: Partial<Comment>) => {
      upsert({ ...c, ...patch });
      if (!supabase) return;
      const { error } = await supabase.from("comments").update(patch).eq("id", c.id);
      if (error) throw error;
    },
    [upsert],
  );

  const approve = useCallback(
    (c: Comment, text: string) =>
      patchComment(c, { reply_text: text, action: "reply", status: "scheduled", scheduled_for: new Date().toISOString() }),
    [patchComment],
  );

  const moderate = useCallback(
    (c: Comment, action: "hide" | "delete" | "none") =>
      action === "none"
        ? patchComment(c, { action: "none", status: "ignored", scheduled_for: null })
        : patchComment(c, { action, status: "scheduled", scheduled_for: new Date().toISOString() }),
    [patchComment],
  );

  const meta = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    if (!supabase) return { configured: false, connected: false } as MetaStatus;
    const st = await call<MetaStatus>("meta", { action, ...extra });
    metaOn.current = st.connected && !!st.ad_account_id;
    return st;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await fetch(`${url}/functions/v1/login`, {
      method: "POST",
      headers: { apikey: key!, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.access_token) throw new LoginError(out.error ?? "Sign-in failed.", out.retry_in_s ?? 0);
    const { error } = await supabase!.auth.setSession({ access_token: out.access_token, refresh_token: out.refresh_token });
    if (error) throw new LoginError(error.message);
    location.reload();
  }, []);

  /** Give this browser's account an email and password, then prove the sign-in works. */
  const secure = useCallback(
    async (email: string, password: string) => {
      await call("bootstrap", { action: "secure", email, password });
      await login(email, password);
    },
    [login],
  );

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut({ scope: "local" });
    location.reload();
  }, []);

  return { ...state, live: !!supabase, simulate, saveWorkspace, approve, moderate, meta, login, secure, signOut };
}

/** Re-render every `ms` so countdowns and "x min ago" stay fresh. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
