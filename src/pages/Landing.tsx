import { useEffect, useRef } from "react";
import { Icon, Mesh, Star } from "../components/Art";

/** Fades sections in as they scroll into view. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const els = root.current?.querySelectorAll<HTMLElement>("[data-reveal]") ?? [];
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return root;
}

const STEPS = [
  {
    n: "01",
    title: "Reads",
    text: "Every few minutes Peitho pulls the new comments under your live Facebook and Instagram ads through Meta’s official API.",
  },
  {
    n: "02",
    title: "Grades",
    text: "Each comment gets a 0–100 score for how much it could hurt your return on ad spend, with the reason spelled out.",
  },
  {
    n: "03",
    title: "Answers",
    text: "Questions get a helpful reply written from your knowledge base. Hate, spam and scams are removed. You can approve everything first.",
  },
];

const FEATURES = [
  { icon: "knowledge", title: "Speaks from your knowledge base", text: "You write the facts, the voice and the rules. Peitho never promises what you haven’t." },
  { icon: "target", title: "ROAS risk on every comment", text: "See which comments are costing you conversions before your customers do." },
  { icon: "shield", title: "Removes what hurts", text: "Hate, spam and scams are deleted. Damaging but civil comments are hidden, reversibly." },
  { icon: "autopilot", title: "Paced like a person", text: "Random delays, quiet hours and an hourly cap. Never a burst, never the same wording twice." },
  { icon: "connect", title: "Official Meta login only", text: "No browser bots, no scraping, no shared passwords. Peitho stops itself if Meta says slow down." },
  { icon: "sparkle", title: "You stay in charge", text: "Approval mode holds every reply for one click. Edit, hide or dismiss anything." },
];

const STACK = ["Supabase Edge Functions", "Postgres + pg_cron", "Supabase Auth & Realtime", "OpenAI", "Meta Graph API"];

export default function Landing({ onEnter }: { onEnter: () => void }) {
  const root = useReveal();
  const video = useRef<HTMLDivElement>(null);

  return (
    <div className="lp" ref={root}>
      <header className="lp-nav">
        <div className="lp-brand">
          <span className="mark">
            <Star size={30} />
          </span>
          Peitho
        </div>
        <nav aria-label="Page">
          <a href="#demo">Demo</a>
          <a href="#how">How it works</a>
          <a href="#safety">Safety</a>
        </nav>
        <button className="btn" onClick={onEnter}>
          Open the app
        </button>
      </header>

      <section className="lp-hero">
        <Mesh />
        <div className="lp-orb" aria-hidden="true">
          <div className="lp-sphere">
            <Star size={86} />
          </div>
          <span className="fpill">answered</span>
          <span className="fpill">graded</span>
          <span className="fpill">protected</span>
        </div>
        <span className="pill on">
          <i />
          Live on real Meta ads
        </span>
        <h1>
          Every ad comment,
          <br />
          answered beautifully.
        </h1>
        <p>
          Peitho is an AI community manager for your Meta ads. It answers the questions under your ads like someone on your team, and removes the comments that
          quietly kill your ROAS.
        </p>
        <div className="lp-cta">
          <button className="btn big" onClick={onEnter}>
            Open the app
            <span aria-hidden="true"> →</span>
          </button>
          <button className="btn big glass" onClick={() => video.current?.scrollIntoView({ behavior: "smooth", block: "center" })}>
            Watch the 20-second demo
          </button>
        </div>
        <div className="lp-word" aria-hidden="true">
          Peitho
        </div>
      </section>

      <section className="lp-demo" id="demo" ref={video} data-reveal>
        <div className="lp-frame">
          <video src="/demo.mp4" poster="/demo-poster.jpg" autoPlay muted loop playsInline controls preload="metadata" aria-label="Twenty-second demo: Peitho answers a real comment on a live Meta ad" />
        </div>
        <div className="lp-proof">
          <div>
            <small>The comment</small>
            <b>“Does this work on Android too?”</b>
          </div>
          <div>
            <small>Peitho’s reply, posted as the Page</small>
            <b>“Not on Android, Julian. Gradr is available for iPhone and iPad.”</b>
          </div>
          <div>
            <small>Time to answer</small>
            <b>36 seconds, on a live ad</b>
          </div>
        </div>
      </section>

      <section className="lp-sec" id="how">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">How it works</span>
          <h2>From a stranger’s comment to a helpful answer, on its own.</h2>
        </div>
        <div className="lp-steps">
          {STEPS.map((s, i) => (
            <article key={s.n} className="lp-step" data-reveal style={{ transitionDelay: `${i * 90}ms` }}>
              <span>{s.n}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="lp-sec" id="safety">
        <div className="lp-head" data-reveal>
          <span className="lp-eyebrow">Built to be trusted with your ad account</span>
          <h2>Persuasive with customers. Careful with Meta.</h2>
        </div>
        <div className="lp-grid">
          {FEATURES.map((f, i) => (
            <article key={f.title} className="lp-feat" data-reveal style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
              <span className="lp-ico">
                <Icon name={f.icon} size={22} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="lp-stack" data-reveal>
        <span>Built in a day on</span>
        {STACK.map((s) => (
          <b key={s}>{s}</b>
        ))}
      </section>

      <section className="lp-end" data-reveal>
        <Mesh />
        <Star size={54} />
        <h2>
          Named after the Greek goddess of persuasion.
          <br />
          Working the comment section so you don’t have to.
        </h2>
        <button className="btn big" onClick={onEnter}>
          Open the app
          <span aria-hidden="true"> →</span>
        </button>
        <small>Try it on the demo ad in seconds. No sign-up.</small>
      </section>

      <footer className="lp-foot">
        <span>Peitho · built at Supabase Builder Day</span>
        <a href="https://github.com/UIxUX/peitho" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}
