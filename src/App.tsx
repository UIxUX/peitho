import { useState } from "react";
import { usePeitho } from "./lib/store";
import { APP_NAME } from "./lib/types";
import Dashboard from "./pages/Dashboard";
import Knowledge from "./pages/Knowledge";
import Autopilot from "./pages/Autopilot";
import Connect from "./pages/Connect";

const TABS = [
  { id: "dashboard", label: "Dashboard", icon: "◧" },
  { id: "knowledge", label: "Knowledge base", icon: "✎" },
  { id: "autopilot", label: "Autopilot", icon: "◔" },
  { id: "connect", label: "Meta connection", icon: "⇄" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const p = usePeitho();
  // Coming back from Facebook Login lands on ?code=..., which belongs to the connection tab.
  const [tab, setTab] = useState<TabId>(() => (new URLSearchParams(location.search).has("code") ? "connect" : "dashboard"));
  const review = p.comments.filter((c) => c.status === "needs_review").length;

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <span className="mark" aria-hidden="true">Π</span>
          <div>
            <strong>{APP_NAME}</strong>
            <small>goddess of persuasion</small>
          </div>
        </div>
        <nav aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "nav on" : "nav"} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}>
              <span aria-hidden="true">{t.icon}</span>
              {t.label}
              {t.id === "dashboard" && review > 0 && <em className="count">{review}</em>}
            </button>
          ))}
        </nav>
        <p className="side-note">
          {APP_NAME} answers the comments under your Meta ads like a helpful person on your team, grades each one by how much it could hurt your ROAS,
          and removes hate and spam.
        </p>
      </aside>

      <main className="main">
        {!p.live && (
          <div className="banner" role="status">
            <strong>Offline preview.</strong> No Supabase project is configured, so replies come from a keyword stand-in, not from the model.
          </div>
        )}
        {p.error && (
          <div className="banner bad" role="alert">
            <strong>Could not reach the backend.</strong> {p.error}
          </div>
        )}
        {p.loading || !p.ws ? (
          <div className="loading">{p.error ? "" : "Waking Peitho…"}</div>
        ) : tab === "dashboard" ? (
          <Dashboard p={p} />
        ) : tab === "knowledge" ? (
          <Knowledge p={p} />
        ) : tab === "autopilot" ? (
          <Autopilot p={p} />
        ) : (
          <Connect p={p} />
        )}
      </main>
    </div>
  );
}
