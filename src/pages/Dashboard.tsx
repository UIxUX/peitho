import { useMemo, useState } from "react";
import { Icon, Mesh, Star } from "../components/Art";
import Chart, { type Day } from "../components/Chart";
import { useNow, type Peitho } from "../lib/store";
import { riskLevel, type Ad, type Comment } from "../lib/types";

const DAYS = 14;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

function ago(iso: string, now: number) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

/** Deleted on Facebook or Instagram outside Peitho (Peitho's own deletions carry action "delete"). */
const removedOnMeta = (c: Comment) => c.status === "deleted" && c.action === "none";

function span(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s} s`;
  if (s < 5400) return `${Math.round(s / 60)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

function countdown(iso: string | null, now: number) {
  if (!iso) return "soon";
  const s = Math.max(0, Math.ceil((Date.parse(iso) - now) / 1000));
  if (s === 0) return "now";
  if (s < 3600) return `in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  return `in ${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "review", label: "Needs review" },
  { id: "risky", label: "High risk" },
  { id: "removed", label: "Removed" },
] as const;

export default function Dashboard({ p }: { p: Peitho }) {
  const now = useNow(1000);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const ws = p.ws!;
  // Once a real Meta account is connected, the dashboard shows only real ad comments.
  const real = p.ads.some((a) => a.source === "meta");
  const all = useMemo(() => (real ? p.comments.filter((c) => c.source === "meta") : p.comments), [p.comments, real]);
  const adCount = real ? p.ads.filter((a) => a.source === "meta").length : p.ads.length;

  const { days, stats } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const list: Day[] = [];
    const index = new Map<string, Day>();
    for (let i = DAYS - 1; i >= 0; i--) {
      const date = new Date(today.getTime() - i * 86400000);
      const d = { date, received: 0, replied: 0 };
      list.push(d);
      index.set(dayKey(date), d);
    }
    const from = list[0].date.getTime();
    const win = all.filter((c) => Date.parse(c.created_at) >= from);
    const waits: number[] = [];
    for (const c of win) {
      const r = index.get(dayKey(new Date(c.created_at)));
      if (r) r.received++;
      if (c.status === "replied" && c.acted_at) {
        const a = index.get(dayKey(new Date(c.acted_at)));
        if (a) a.replied++;
        waits.push(Date.parse(c.acted_at) - Date.parse(c.created_at));
      }
    }
    waits.sort((a, b) => a - b);
    const replied = win.filter((c) => c.status === "replied").length;
    return {
      days: list,
      stats: {
        total: win.length,
        replied,
        rate: win.length ? Math.round((replied / win.length) * 100) : 0,
        hidden: win.filter((c) => c.status === "hidden").length,
        deleted: win.filter((c) => c.status === "deleted" && !removedOnMeta(c)).length,
        median: waits.length ? waits[Math.floor(waits.length / 2)] : null,
      },
    };
  }, [all]);

  const shown = all
    .filter((c) =>
      filter === "review"
        ? c.status === "needs_review"
        : filter === "risky"
          ? (c.risk_score ?? 0) >= 50
          : filter === "removed"
            ? c.status === "hidden" || c.status === "deleted"
            : !removedOnMeta(c),
    )
    .slice(0, 40);
  const ad = p.ads.find((a) => a.source === "demo") ?? p.ads[0];

  return (
    <>
      <section className="hero">
        <Mesh />
        <div className="orb" aria-hidden="true">
          <div className="drop" />
          <Star size={34} />
          <span className="fpill">
            <Icon name="sparkle" size={19} /> answered
          </span>
          <span className="fpill">
            <Icon name="target" size={19} /> graded
          </span>
          <span className="fpill">
            <Icon name="shield" size={19} /> protected
          </span>
        </div>
        <div className="hero-top">
          <span className={ws.autopilot ? "pill on" : "pill"}>
            <i />
            {ws.autopilot ? "Autopilot on" : "Approval mode: you post every reply"}
          </span>
          <span className="pill">{real ? `Listening to ${adCount} live ${adCount === 1 ? "ad" : "ads"}` : "Live demo workspace"}</span>
        </div>
        <h1>Every ad comment, answered beautifully.</h1>
        <p>
          Peitho reads the comments under your Meta ads, replies from your knowledge base after a human pause, grades each one by how much it could
          hurt your ROAS, and removes hate and spam.{real ? "" : " Post a comment on the demo ad and watch."}
        </p>
      </section>

      <section className="tiles" aria-label="Last 14 days">
        <div className="tile">
          <small>Comments · last 14 days</small>
          <b>{stats.total}</b>
          <span>across {adCount} {adCount === 1 ? (real ? "live ad" : "ad") : real ? "live ads" : "ads"}</span>
        </div>
        <div className="tile">
          <small>Replied</small>
          <b>{stats.replied}</b>
          <span>{stats.rate}% of all comments</span>
        </div>
        <div className="tile">
          <small>Removed</small>
          <b>{stats.hidden + stats.deleted}</b>
          <span>
            {stats.hidden} hidden · {stats.deleted} deleted
          </span>
        </div>
        <div className="tile">
          <small>Median time to reply</small>
          <b>{stats.median == null ? "–" : span(stats.median)}</b>
          <span>paced like a person, never instant</span>
        </div>
      </section>

      <div className={real ? "cols solo" : "cols"}>
        <div className="col">
          <section className="card">
            <h2>Comments received and replies posted, per day</h2>
            <Chart days={days} />
          </section>

          <section className="card">
            <div className="row-head">
              <h2>
                Recent comments
                {p.live && p.refreshedAt && <small className="fresh"> · updated {ago(new Date(p.refreshedAt).toISOString(), now)}, refreshes every 30 s</small>}
              </h2>
              <div className="chips" role="tablist" aria-label="Filter comments">
                {FILTERS.map((f) => (
                  <button key={f.id} role="tab" aria-selected={filter === f.id} className={filter === f.id ? "chip on" : "chip"} onClick={() => setFilter(f.id)}>
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="hint">Each comment is graded 0–100 for how much it could hurt your return on ad spend if left visible and unanswered.</p>
            <ul className="comments">
              {shown.length === 0 && <li className="empty">{real && filter === "all" ? "Listening to your live ads. New comments appear here within about 20 seconds." : "Nothing here."}</li>}
              {shown.map((c) => (
                <Row key={c.id} c={c} p={p} now={now} ad={c.source === "meta" ? p.ads.find((a) => a.id === c.ad_id) : undefined} />
              ))}
            </ul>
          </section>
        </div>

        {ad && !real && <Simulator ad={ad} p={p} />}
      </div>
    </>
  );
}

/** Deleting is permanent on Facebook and Instagram (replies under it go too), so ask first. */
function confirmDelete(c: Comment, p: Peitho) {
  const where = c.source === "meta" ? (c.platform === "instagram" ? " from Instagram" : " from Facebook") : "";
  const ok = window.confirm(`Delete this comment by ${c.author_name}${where}? Replies under it are deleted too. This can't be undone.`);
  if (ok) p.moderate(c, "delete");
}

function Row({ c, p, now, ad }: { c: Comment; p: Peitho; now: number; ad?: Ad }) {
  const [draft, setDraft] = useState<string | null>(null);
  const risk = riskLevel(c.risk_score);
  const text = draft ?? c.reply_text ?? "";
  const gone = c.status === "hidden" || c.status === "deleted";

  return (
    <li className={gone ? "comment gone" : "comment"}>
      <span className="avatar" aria-hidden="true">
        {c.author_name.slice(0, 1).toUpperCase()}
      </span>
      <div className="body">
        <div className="meta">
          <strong>{c.author_name}</strong>
          <span>{ago(c.created_at, now)}</span>
          {c.category && <span className="tag">{c.category}</span>}
          {c.source === "meta" && <span className="tag">{c.platform}</span>}
          {ad && <span className="tag src-tag" title={ad.name}>{ad.name}</span>}
          {ad?.permalink && (
            <a className="tag post-link" href={ad.permalink} target="_blank" rel="noopener noreferrer" title={`Open this ad on ${ad.platform === "instagram" ? "Instagram" : "Facebook"}`}>
              Open ad ↗
            </a>
          )}
        </div>
        <p className="msg">{c.message}</p>
        {c.risk_reason && <p className="reason">{c.risk_reason}</p>}

        {c.status === "analyzing" && <p className="state think">Reading the comment…</p>}
        {c.status === "failed" && <p className="state bad">Could not process: {c.error ?? "unknown error"}</p>}
        {c.status === "ignored" && <p className="state">No reply needed.</p>}
        {c.status === "hidden" && <p className="state">Hidden from the public{c.acted_at ? ` after ${span(Date.parse(c.acted_at) - Date.parse(c.created_at))}` : ""}. The author and their friends still see it.</p>}
        {removedOnMeta(c) && <p className="state">Removed on {c.platform === "instagram" ? "Instagram" : "Facebook"}, outside Peitho.</p>}
        {c.status === "deleted" && !removedOnMeta(c) && <p className="state">Deleted{c.acted_at ? ` after ${span(Date.parse(c.acted_at) - Date.parse(c.created_at))}` : ""}.</p>}
        {c.status === "scheduled" && c.action !== "reply" && (
          <p className="state think">
            {c.action === "delete" ? "Deleting" : "Hiding"} {countdown(c.scheduled_for, now)}
          </p>
        )}

        {c.status === "replied" && c.reply_text && (
          <div className="reply">
            <small>Peitho replied{c.acted_at ? ` after ${span(Date.parse(c.acted_at) - Date.parse(c.created_at))}` : ""}</small>
            <p>{c.reply_text}</p>
          </div>
        )}
        {c.status === "scheduled" && c.action === "reply" && (
          <div className="reply pending">
            <small>Reply goes out {countdown(c.scheduled_for, now)}</small>
            <p>{c.reply_text}</p>
          </div>
        )}
        {c.status === "needs_review" && (
          <div className="reply review">
            <small>{c.action === "reply" || c.reply_text ? "Draft reply, waiting for you" : "Flagged for your decision"}</small>
            {(c.action === "reply" || c.reply_text) && <textarea value={text} onChange={(e) => setDraft(e.target.value)} rows={3} aria-label="Reply draft" />}
            <div className="actions">
              {text.trim() && (
                <button className="btn small" onClick={() => p.approve(c, text.trim())}>
                  Approve and post
                </button>
              )}
              <button className="btn small ghost" onClick={() => p.moderate(c, "hide")}>
                Hide comment
              </button>
              <button className="btn small ghost danger" onClick={() => confirmDelete(c, p)}>
                Delete comment
              </button>
              <button className="btn small ghost" onClick={() => p.moderate(c, "none")}>
                Dismiss
              </button>
            </div>
          </div>
        )}
        {["replied", "ignored", "failed", "hidden"].includes(c.status) && !removedOnMeta(c) && (
          <div className="actions quiet">
            {c.status !== "hidden" && (
              <button className="btn small ghost" onClick={() => p.moderate(c, "hide")}>
                Hide comment
              </button>
            )}
            <button className="btn small ghost danger" onClick={() => confirmDelete(c, p)}>
              Delete comment
            </button>
          </div>
        )}
      </div>
      {c.risk_score != null && (
        <div className={"risk " + risk.key} title={`ROAS risk ${c.risk_score} of 100`}>
          <b>{c.risk_score}</b>
          <span>
            <i aria-hidden="true">{risk.icon}</i> {risk.label}
          </span>
          <small>ROAS risk</small>
        </div>
      )}
    </li>
  );
}

const IDEAS = ["Does it work with a Galaxy Watch?", "€5.99 a month is way too expensive", "Is my sleep data sold to advertisers?", "This app is a scam, don't install it", "You are all idiots"];

function Simulator({ ad, p }: { ad: Ad; p: Peitho }) {
  const [name, setName] = useState("Alex");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const post = async (message: string) => {
    if (!message.trim() || busy) return;
    setBusy(true);
    setText("");
    try {
      await p.simulate(name.trim() || "Guest", message.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="col sim">
      <section className="card">
        <h2>Try it on the demo ad</h2>
        <p className="hint">Leave a comment as a customer would. Peitho grades it, then answers, hides or deletes it using the knowledge base.</p>
        <div className="mock">
          <div className="mock-top">
            <span className="avatar brand-av" aria-hidden="true">{p.ws!.product_name.slice(0, 1)}</span>
            <div>
              <strong>{p.ws!.product_name}</strong>
              <small>Sponsored</small>
            </div>
          </div>
          <p>{ad.body}</p>
          <div className="mock-art">
            <Mesh />
            <Star size={26} />
            <span>{ad.headline}</span>
          </div>
          <div className="mock-cta">
            <small>{ad.name}</small>
            <span>{ad.cta ?? "Learn more"}</span>
          </div>
        </div>
        <form
          className="compose"
          onSubmit={(e) => {
            e.preventDefault();
            post(text);
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} aria-label="Your name" placeholder="Name" />
          <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={400} rows={2} aria-label="Your comment" placeholder="Write a comment…" />
          <button className="btn" disabled={busy || !text.trim()}>
            {busy ? "Reading…" : "Post comment"}
          </button>
        </form>
        <div className="ideas">
          {IDEAS.map((i) => (
            <button key={i} className="chip" disabled={busy} onClick={() => post(i)}>
              {i}
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}
