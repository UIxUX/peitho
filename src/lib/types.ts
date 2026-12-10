export const APP_NAME = "Peitho";

export type Workspace = {
  id: string;
  product_name: string;
  kb_product: string;
  kb_voice: string;
  kb_rules: string;
  reply_signature: string;
  autopilot: boolean;
  demo_speed: boolean;
  min_delay_s: number;
  max_delay_s: number;
  quiet_start: number;
  quiet_end: number;
  timezone: string;
  max_replies_per_hour: number;
  risk_threshold: number;
  abuse_action: "hide" | "delete";
  risk_action: "hide" | "delete" | "review";
};

export type Ad = {
  id: string;
  source: "demo" | "meta";
  platform: "facebook" | "instagram";
  name: string;
  headline: string | null;
  body: string | null;
  cta: string | null;
  permalink: string | null;
};

export type CommentStatus =
  | "analyzing"
  | "scheduled"
  | "needs_review"
  | "replied"
  | "hidden"
  | "deleted"
  | "ignored"
  | "failed";

export type Comment = {
  id: string;
  ad_id: string;
  source: "demo" | "meta";
  platform: "facebook" | "instagram";
  author_name: string;
  message: string;
  created_at: string;
  category: string | null;
  sentiment: string | null;
  risk_score: number | null;
  risk_reason: string | null;
  action: "reply" | "hide" | "delete" | "none" | null;
  status: CommentStatus;
  reply_text: string | null;
  scheduled_for: string | null;
  acted_at: string | null;
  error: string | null;
};

export type MetaStatus = {
  configured: boolean;
  connected: boolean;
  user_name?: string | null;
  ad_account_id?: string | null;
  ad_accounts?: { id: string; name: string }[];
  pages?: { id: string; name: string; instagram: string | null }[];
  last_synced_at?: string | null;
  last_error?: string | null;
};

export type RiskLevel = { key: "low" | "medium" | "high" | "critical"; label: string; icon: string };

export function riskLevel(score: number | null): RiskLevel {
  const s = score ?? 0;
  if (s >= 75) return { key: "critical", label: "Critical", icon: "▲" };
  if (s >= 50) return { key: "high", label: "High", icon: "◆" };
  if (s >= 25) return { key: "medium", label: "Medium", icon: "●" };
  return { key: "low", label: "Low", icon: "✓" };
}
