import { useEffect, useState, type FormEvent } from "react";
import { Mesh, Star } from "../components/Art";
import { LoginError, type Peitho } from "../lib/store";
import { APP_NAME } from "../lib/types";

function Shell({ title, lead, children }: { title: string; lead: string; children: React.ReactNode }) {
  return (
    <div className="gate">
      <Mesh />
      <section className="gate-card">
        <span className="mark">
          <Star size={40} />
        </span>
        <h1>{title}</h1>
        <p>{lead}</p>
        {children}
      </section>
    </div>
  );
}

/** Seconds left of a server-imposed cool-off, counting down. */
function useCooldown() {
  const [until, setUntil] = useState(0);
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [until]);
  return { left, start: (s: number) => setUntil(Date.now() + s * 1000) };
}

const wait = (s: number) => (s >= 90 ? `${Math.ceil(s / 60)} min` : `${s} s`);

export function Login({ p }: { p: Peitho }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cool = useCooldown();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || cool.left > 0) return;
    setBusy(true);
    setError(null);
    try {
      await p.login(email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof LoginError && err.retryInS > 0) cool.start(err.retryInS);
      setBusy(false);
    }
  };

  return (
    <Shell title={APP_NAME} lead="This workspace is private. Sign in to continue.">
      <form className="form" onSubmit={submit}>
        <label>
          <span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} required />
        </label>
        <label>
          <span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} required />
        </label>
        {error && (
          <p className="gate-error" role="alert">
            {error}
            {cool.left > 0 && ` Try again in ${wait(cool.left)}.`}
          </p>
        )}
        <button className="btn big" disabled={busy || cool.left > 0}>
          {cool.left > 0 ? `Wait ${wait(cool.left)}` : busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </Shell>
  );
}

/** Shown once, in the browser that already holds the workspace: choose the email and password. */
export function Setup({ p, onLater }: { p: Peitho; onLater: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (password.length < 12) return setError("Use a password of at least 12 characters.");
    if (password !== again) return setError("The two passwords do not match.");
    setBusy(true);
    setError(null);
    try {
      await p.secure(email.trim(), password);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <Shell title="Set your login" lead="Peitho is now private to you. Choose the email and password you will sign in with, on this and any other device.">
      <form className="form" onSubmit={submit}>
        <label>
          <span>Email</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} required />
        </label>
        <label>
          <span>Password</span>
          <small>At least 12 characters. A password manager is the easiest way.</small>
          <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} maxLength={200} required />
        </label>
        <label>
          <span>Password again</span>
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} maxLength={200} required />
        </label>
        {error && (
          <p className="gate-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn big" disabled={busy}>
          {busy ? "Saving…" : "Save and sign in"}
        </button>
        <button type="button" className="gate-later" onClick={onLater}>
          Not now
        </button>
      </form>
    </Shell>
  );
}
