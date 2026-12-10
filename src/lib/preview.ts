// Offline preview. Only used when no Supabase env vars are set (e.g. a fresh clone
// before the backend is deployed). It shows the UI with the demo data and a crude
// keyword stand-in for the model, clearly labelled as a preview in the header.
import { buildSeedComments, DEMO_AD, DEMO_KB } from "../../supabase/functions/_shared/seed";
import type { Ad, Comment, Workspace } from "./types";

export function previewWorkspace(): Workspace {
  return {
    id: "preview",
    ...DEMO_KB,
    reply_signature: "",
    autopilot: true,
    demo_speed: true,
    min_delay_s: 180,
    max_delay_s: 1500,
    quiet_start: 23,
    quiet_end: 7,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    max_replies_per_hour: 12,
    risk_threshold: 70,
    abuse_action: "delete",
    risk_action: "hide",
  };
}

export function previewAds(): Ad[] {
  return [{ id: "demo-ad", source: "demo", permalink: null, ...DEMO_AD }];
}

export function previewComments(): Comment[] {
  return buildSeedComments()
    .map((c, i) => ({
      id: "seed-" + i,
      ad_id: "demo-ad",
      source: "demo" as const,
      platform: "facebook" as const,
      scheduled_for: null,
      error: null,
      ...c,
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at)) as Comment[];
}

export function previewAnalyze(message: string, author: string, ws: Workspace): Partial<Comment> {
  const m = message.toLowerCase();
  const soon = (s: number) => new Date(Date.now() + s * 1000).toISOString();
  const first = author.split(" ")[0];
  if (/(idiot|stupid|trash|subhuman|kill|hate you)/.test(m))
    return { category: "hate", sentiment: "negative", risk_score: 95, risk_reason: "Abusive language (preview heuristic).", action: ws.abuse_action, status: "scheduled", scheduled_for: soon(4) };
  if (/(https?:|bit\.ly|\.example|free money|\$\d+\/day)/.test(m))
    return { category: "spam", sentiment: "negative", risk_score: 88, risk_reason: "Looks like a spam link (preview heuristic).", action: ws.abuse_action, status: "scheduled", scheduled_for: soon(4) };
  if (/(scam|fraud|fake|charged me|rip ?off)/.test(m))
    return { category: "complaint", sentiment: "negative", risk_score: 82, risk_reason: "Accusation next to the install button (preview heuristic).", action: ws.risk_action === "review" ? "hide" : ws.risk_action, status: ws.risk_action === "review" ? "needs_review" : "scheduled", scheduled_for: soon(4) };
  const question = m.includes("?");
  return {
    category: question ? "question" : "praise",
    sentiment: question ? "neutral" : "positive",
    risk_score: question ? 20 : 4,
    risk_reason: question ? "Open question from a likely buyer (preview heuristic)." : "Positive comment (preview heuristic).",
    action: "reply",
    status: ws.autopilot ? "scheduled" : "needs_review",
    scheduled_for: ws.autopilot ? soon(12) : null,
    reply_text: question
      ? `Good question, ${first}. This is the offline preview, so there is no model behind this answer yet. Connect Supabase and OpenAI to get a real reply from the knowledge base.`
      : `Thanks, ${first}. Glad you like ${ws.product_name}.`,
  };
}
