import type { Peitho } from "../lib/store";
import type { Workspace } from "../lib/types";

export default function Autopilot({ p }: { p: Peitho }) {
  const ws = p.ws!;
  const save = (patch: Partial<Workspace>) => p.saveWorkspace(patch).catch(() => {});
  const num = (k: keyof Workspace, min: number, max: number, scale = 1) => ({
    type: "number" as const,
    min,
    max,
    defaultValue: Math.round((ws[k] as number) / scale),
    onBlur: (e: React.FocusEvent<HTMLInputElement>) => {
      const v = Math.min(max, Math.max(min, Number(e.target.value) || min));
      e.target.value = String(v);
      save({ [k]: v * scale } as Partial<Workspace>);
    },
  });

  return (
    <>
      <header className="head">
        <div>
          <h1>Autopilot</h1>
          <p>When Peitho answers on its own, how fast, and what it removes.</p>
        </div>
      </header>

      <div className="cols">
        <div className="col">
          <section className="card form">
            <h2>Replies</h2>
            <label className="switch">
              <input type="checkbox" checked={ws.autopilot} onChange={(e) => save({ autopilot: e.target.checked })} />
              <span>
                <b>Post replies automatically</b>
                <small>Off means every reply waits on the dashboard as a draft until you approve it.</small>
              </span>
            </label>
            <label className="switch">
              <input type="checkbox" checked={ws.demo_speed} onChange={(e) => save({ demo_speed: e.target.checked })} />
              <span>
                <b>Demo speed</b>
                <small>Replies go out after a few seconds so you can watch it work. Turn off for real ads.</small>
              </span>
            </label>
            <div className="grid2">
              <label>
                <span>Earliest reply (minutes)</span>
                <input {...num("min_delay_s", 1, 240, 60)} />
              </label>
              <label>
                <span>Latest reply (minutes)</span>
                <input {...num("max_delay_s", 2, 720, 60)} />
              </label>
              <label>
                <span>Quiet hours start (0–23)</span>
                <input {...num("quiet_start", 0, 23)} />
              </label>
              <label>
                <span>Quiet hours end (0–23)</span>
                <input {...num("quiet_end", 0, 23)} />
              </label>
              <label>
                <span>Time zone</span>
                <input defaultValue={ws.timezone} maxLength={64} onBlur={(e) => save({ timezone: e.target.value.trim() || "UTC" })} />
              </label>
              <label>
                <span>Most replies per hour</span>
                <input {...num("max_replies_per_hour", 1, 60)} />
              </label>
            </div>
          </section>

          <section className="card form">
            <h2>Removal</h2>
            <label>
              <span>Hate, threats, spam and scam links</span>
              <select value={ws.abuse_action} onChange={(e) => save({ abuse_action: e.target.value as Workspace["abuse_action"] })}>
                <option value="delete">Delete</option>
                <option value="hide">Hide</option>
              </select>
            </label>
            <label>
              <span>ROAS risk at or above {ws.risk_threshold}</span>
              <input type="range" min={40} max={95} step={5} value={ws.risk_threshold} onChange={(e) => save({ risk_threshold: Number(e.target.value) })} />
            </label>
            <label>
              <span>What to do with those</span>
              <select value={ws.risk_action} onChange={(e) => save({ risk_action: e.target.value as Workspace["risk_action"] })}>
                <option value="hide">Hide (reversible; the author still sees it)</option>
                <option value="delete">Delete (cannot be undone)</option>
                <option value="review">Ask me first</option>
              </select>
            </label>
          </section>
        </div>

        <aside className="col sim">
          <section className="card prose">
            <h2>Why the pacing</h2>
            <ul>
              <li>Each reply waits a random time between your earliest and latest setting, skewed towards the short end, plus reading and typing time.</li>
              <li>Replies never go out back to back, never during quiet hours, and never above the hourly cap.</li>
              <li>Hate and spam are removed within a minute, because every impression next to them costs you.</li>
              <li>If Meta answers with a rate-limit or spam warning, Peitho stops posting for six hours and tells you.</li>
            </ul>
            <h2>Hide or delete?</h2>
            <p>
              Hiding takes a comment out of public view while the author and their friends still see it, so nobody feels censored and you can undo a
              wrong call. Deleting is final. Peitho deletes abuse by default and hides risky but civil comments.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
