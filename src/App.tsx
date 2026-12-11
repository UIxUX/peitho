import { useEffect, useState } from "react";
import { Icon, Mesh, Star } from "./components/Art";
import { usePeitho, type Peitho } from "./lib/store";
import { APP_NAME } from "./lib/types";
import Dashboard from "./pages/Dashboard";
import Knowledge from "./pages/Knowledge";
import Autopilot from "./pages/Autopilot";
import Connect from "./pages/Connect";
import Landing from "./pages/Landing";
import { Login, Setup } from "./pages/Login";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "knowledge", label: "Knowledge base" },
  { id: "autopilot", label: "Autopilot" },
  { id: "connect", label: "Meta connection" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** The intro page comes first; the app sits behind #app. A return from Facebook Login goes straight in. */
const wantsApp = () => location.hash === "#app" || new URLSearchParams(location.search).has("code");

export default function App() {
  const p = usePeitho();
  const [inApp, setInApp] = useState(wantsApp);
  const [later, setLater] = useState(false);
  useEffect(() => {
    const sync = () => setInApp(wantsApp());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [inApp]);
  // Private: nothing is shown before the owner has signed in.
  if (p.auth === "checking")
    return (
      <div className="gate">
        <Mesh />
        <Star size={64} />
      </div>
    );
  if (p.auth === "out") return <Login p={p} />;
  if (p.needsSetup && !later) return <Setup p={p} onLater={() => setLater(true)} />;
  if (!inApp) return <Landing onEnter={() => (location.hash = "app")} />;
  return <Workspace p={p} />;
}

function Workspace({ p }: { p: Peitho }) {
  // Coming back from Facebook Login lands on ?code=..., which belongs to the connection tab.
  const [tab, setTab] = useState<TabId>(() => (new URLSearchParams(location.search).has("code") ? "connect" : "dashboard"));
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  const review = p.comments.filter((c) => c.status === "needs_review").length;

  return (
    <div className="app">
      <aside className="side">
        <a className="brand" href="#" title="Back to the intro">
          <span className="mark">
            <Star size={36} />
          </span>
          <div>
            <strong>{APP_NAME}</strong>
            <small>AI replies for ad comments</small>
          </div>
        </a>
        <nav aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? "nav on" : "nav"} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}>
              <Icon name={t.id} />
              {t.label}
              {t.id === "dashboard" && review > 0 && <em className="count">{review}</em>}
            </button>
          ))}
        </nav>
        {p.live && !p.needsSetup && (
          <button className="nav signout" onClick={() => p.signOut()}>
            Sign out
          </button>
        )}
        <div className="side-card">
          <Mesh />
          <b>Named after the Greek goddess of persuasion.</b>
          <small>Answers like a person on your team. Removes what hurts your ROAS.</small>
        </div>
      </aside>

      <main className="main">
        {!p.live && (
          <div className="notice" role="status">
            <strong>Offline preview.</strong> No Supabase project is configured, so replies come from a keyword stand-in, not from the model.
          </div>
        )}
        {p.error && (
          <div className="notice bad" role="alert">
            <strong>Could not reach the backend.</strong> {p.error}
          </div>
        )}
        {p.loading || !p.ws ? (
          p.error ? null : (
            <div className="loading">
              <Mesh />
              <Star size={64} />
              <span>Waking Peitho…</span>
            </div>
          )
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
