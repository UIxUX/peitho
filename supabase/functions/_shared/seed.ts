// Demo workspace content. Pure data, shared by the edge functions (Deno) and the
// web app's offline preview, so there is exactly one source for the demo ad.

export const DEMO_KB = {
  product_name: "Lumen",
  kb_product: `Lumen is a sleep and focus app for iOS and Android.

Facts you can rely on:
- Tracks sleep with just the phone on the nightstand, or automatically with an Apple Watch.
- Wear OS / Galaxy Watch is NOT supported yet. It is on the roadmap, no date.
- Smart alarm wakes you in your lightest sleep phase inside a 30-minute window.
- Naps longer than 20 minutes are detected automatically.
- Focus timer for daytime work sessions. It does not block other apps.
- Works offline. Data syncs when the phone is back online.
- Free plan: sleep tracking, smart alarm, 7 days of history.
- Lumen Plus: EUR 5.99 per month or EUR 39.99 per year, with a 7-day free trial. Adds trends, sleep coaching and unlimited history.
- Subscriptions are billed and cancelled through the App Store or Google Play.
- Data is stored on servers in the EU and is never sold. Full CSV export under Settings > Data.
- Notifications can be switched off individually under Settings > Notifications.
- Support: help@lumen.example, replies within one business day.`,
  kb_voice: `Sound like a friendly person on the Lumen team, not like an ad.
Short, warm, plain language. One to three sentences.
Use the commenter's first name once if it is visible.
At most one emoji, and only if the commenter used one.`,
  kb_rules: `Always answer the actual question first.
Never invent features, prices, discounts or dates that are not in the facts above.
If you do not know, say so and point to help@lumen.example.
Never run down competitors. Say what Lumen does instead.
For bugs and billing problems: apologise once, then give a concrete next step.`,
};

export const DEMO_AD = {
  name: "Lumen · Sleep better in 7 nights",
  headline: "Sleep better in 7 nights",
  body: "Lumen learns how you sleep and wakes you at the right moment. No wearable needed. Free on iOS and Android.",
  cta: "Install now",
  platform: "facebook" as const,
};

type Outcome = "replied" | "hidden" | "deleted" | "ignored";
// [daysAgo, hour, minute, author, message, category, risk, reason, outcome, reply, minutesUntilAction]
type Row = [number, number, number, string, string, string, number, string, Outcome, string, number];

const ROWS: Row[] = [
  [13, 9, 12, "Maya R.", "Does this work with Apple Watch?", "question", 22, "Open compatibility question. Unanswered, it stalls installs.", "replied", "Hi Maya, yes! Lumen tracks automatically with an Apple Watch, and it also works with just your phone on the nightstand.", 7],
  [13, 18, 40, "Tom B.", "Love the smart alarm, waking up is so much easier 🙌", "praise", 3, "Positive social proof.", "replied", "That's great to hear, Tom. Thanks for sharing 🙌", 14],
  [12, 8, 5, "Priya S.", "Is there an Android version?", "question", 20, "Platform question from a likely buyer.", "replied", "Yes Priya, Lumen is on both Android and iOS with the same features.", 5],
  [12, 21, 30, "crypto_gains_77", "I make $900/day from home, ask me how 👉 bit.ly/3xQ", "spam", 88, "Spam link that pulls clicks away from the ad.", "deleted", "", 1],
  [11, 12, 2, "Jonas K.", "€5.99 a month for a sleep tracker? No thanks.", "objection", 48, "Price objection that other buyers will read.", "replied", "Fair point, Jonas. Tracking and the smart alarm are free; Plus only adds trends and coaching, and there's a 7-day trial to see if it's worth it for you.", 11],
  [11, 16, 45, "Lea M.", "Does it track naps too?", "question", 15, "Simple feature question.", "replied", "It does, Lea. Naps longer than 20 minutes are picked up automatically.", 9],
  [10, 7, 50, "Daniel F.", "This is a SCAM, they charged me twice!!!", "complaint", 82, "Billing accusation using the word scam, right next to the install button.", "hidden", "", 1],
  [10, 13, 15, "Sofia L.", "Can I export my data?", "question", 14, "Privacy-minded question.", "replied", "Yes Sofia, you can export everything as CSV under Settings > Data at any time.", 6],
  [10, 19, 22, "Ben A.", "Works offline?", "question", 16, "Short feature question.", "replied", "It does, Ben. Lumen works offline and syncs once your phone is back online.", 18],
  [9, 10, 8, "Nina P.", "A month in and my sleep score went from 61 to 78 😴", "praise", 2, "Strong testimonial.", "replied", "Love that, Nina. 61 to 78 in a month is a big jump 😴", 22],
  [9, 14, 33, "Marco T.", "Does it work with Wear OS / Galaxy Watch?", "question", 30, "Compatibility question where the honest answer is no.", "replied", "Not yet, Marco. Wear OS is on our roadmap but we don't have a date. For now Lumen works with your Android phone on its own.", 8],
  [9, 23, 5, "user8841", "only idiots pay for this garbage, the devs are subhuman trash", "hate", 96, "Dehumanising abuse aimed at the team.", "deleted", "", 1],
  [8, 9, 44, "Emma W.", "Where is my data stored? I'm in Germany.", "question", 26, "Trust question. A clear answer helps conversion.", "replied", "Good question, Emma. Everything is stored on servers in the EU and is never sold.", 12],
  [8, 17, 20, "Lukas H.", "The alarm didn't go off this morning and I was late for work.", "complaint", 64, "Credible reliability complaint about the core feature.", "replied", "Sorry about that, Lukas, that shouldn't happen. Could you email help@lumen.example with your phone model so we can look into it?", 6],
  [7, 8, 30, "Chloe D.", "Is there a free trial?", "question", 12, "Buying-intent question.", "replied", "Yes Chloe, Lumen Plus comes with a 7-day free trial, and the basic tracking is free anyway.", 4],
  [7, 12, 48, "Ravi N.", "How is this different from other sleep apps?", "objection", 35, "Comparison question. A good answer differentiates.", "replied", "Fair question, Ravi. Lumen pairs sleep tracking with a daytime focus timer, so you can see how your nights affect your days.", 16],
  [7, 20, 10, "dreamtrack_official", "Try DreamTrack instead, better and totally free → dreamtrack.example", "spam", 85, "Competitor promotion under a paid ad.", "hidden", "", 1],
  [6, 9, 5, "Hannah G.", "Does the focus timer block other apps?", "question", 18, "Feature question.", "replied", "It doesn't block apps, Hannah. It's a simple timer for focused work sessions.", 10],
  [6, 13, 37, "Oliver S.", "Cancelled my other app for this. Worth it.", "praise", 2, "Positive social proof.", "replied", "Thanks Oliver, glad it's working for you.", 25],
  [6, 18, 52, "Isabel C.", "Too many notifications tbh", "complaint", 40, "Mild usability complaint with an easy fix.", "replied", "Thanks for the honest feedback, Isabel. You can switch each notification off under Settings > Notifications.", 9],
  [5, 10, 26, "Felix R.", "Can two people use it in the same bed?", "question", 24, "Question the knowledge base does not cover.", "replied", "Honest answer, Felix: I'm not sure. The team at help@lumen.example can tell you exactly how it handles that.", 13],
  [5, 15, 3, "Aisha K.", "What's the yearly price?", "question", 14, "Buying-intent question.", "replied", "It's €39.99 a year, Aisha, and you can try it free for 7 days first.", 5],
  [5, 22, 41, "real.talk.99", "fake reviews, fake app, report this ad everyone", "scam", 90, "Calls on others to report the ad.", "hidden", "", 1],
  [4, 8, 18, "Mia T.", "Do I need to keep the screen on all night?", "question", 20, "Practical setup question.", "replied", "No need, Mia. Just leave the phone on your nightstand with Lumen running in the background.", 7],
  [4, 11, 55, "Noah B.", "ok but does it actually help or is it just graphs", "objection", 38, "Scepticism about whether it works.", "replied", "Reasonable doubt, Noah. The smart alarm is the part most people feel on day one; the graphs are there if you want to dig in.", 19],
  [4, 19, 9, "Zoe L.", "😍😍", "praise", 1, "Positive reaction.", "ignored", "", 0],
  [3, 9, 31, "Karim D.", "How do I cancel Plus?", "question", 33, "Cancellation question. A clear answer builds trust.", "replied", "You can cancel any time in your App Store or Google Play subscriptions, Karim. Takes about ten seconds.", 6],
  [3, 14, 14, "Julia F.", "Is the smart alarm in the free version?", "question", 15, "Buying-intent question.", "replied", "Yes Julia, the smart alarm is part of the free plan.", 8],
  [3, 21, 27, "win_iphone_now", "Congratulations! You have been selected, claim your iPhone: tinyurl.example/w1n", "spam", 92, "Phishing-style spam.", "deleted", "", 1],
  [2, 8, 42, "Sam O.", "Battery drain overnight?", "question", 28, "Common worry before installing.", "replied", "Honestly not something I have numbers on, Sam. help@lumen.example can give you specifics for your phone.", 15],
  [2, 12, 6, "Elena V.", "Switched from my fitness band to this, the alarm is gentler.", "praise", 3, "Positive comparison.", "replied", "That's lovely to hear, Elena. Gentle wake-ups are the whole idea.", 21],
  [2, 17, 49, "Paul M.", "Why does a sleep app need my location??", "objection", 55, "Privacy suspicion that can spread.", "replied", "Good to ask, Paul. I don't want to guess on permissions, so please check with help@lumen.example. What I can say: data is stored in the EU and never sold.", 10],
  [1, 9, 20, "Ines R.", "Does Plus include the coaching?", "question", 12, "Buying-intent question.", "replied", "It does, Ines. Coaching, trends and unlimited history are all part of Plus.", 6],
  [1, 13, 58, "Theo W.", "App crashed twice during setup on my Pixel.", "complaint", 58, "Bug report at the first-use moment.", "replied", "Sorry about that, Theo. Could you send your Pixel model and Android version to help@lumen.example? We'd like to fix that quickly.", 7],
  [1, 20, 36, "Grace H.", "Finally an app that doesn't need a watch 👏", "praise", 2, "Positive social proof.", "replied", "Exactly why we built it that way, Grace 👏", 17],
  [0, 7, 15, "Leo K.", "Is it free on Android as well?", "question", 14, "Buying-intent question.", "replied", "Yes Leo, the free plan is the same on Android and iOS.", 5],
  [0, 8, 2, "Amelia J.", "How long is the trial?", "question", 12, "Buying-intent question.", "replied", "Seven days, Amelia, and you can cancel any time before it ends.", 9],
];

export type SeedComment = {
  author_name: string;
  message: string;
  created_at: string;
  category: string;
  sentiment: string;
  risk_score: number;
  risk_reason: string;
  action: string;
  status: string;
  reply_text: string | null;
  acted_at: string | null;
};

/** Build the demo comments relative to `now` so the chart always ends today. */
export function buildSeedComments(now = Date.now()): SeedComment[] {
  const out: SeedComment[] = [];
  for (const [d, h, m, author, message, category, risk, reason, outcome, reply, wait] of ROWS) {
    const day = new Date(now - d * 86400000);
    day.setUTCHours(h, m, 0, 0);
    let created = day.getTime();
    // Never seed a comment in the future.
    if (created > now - 20 * 60000) created = now - (20 + Math.round(Math.random() * 90)) * 60000;
    const acted = outcome === "ignored" ? null : new Date(created + wait * 60000).toISOString();
    out.push({
      author_name: author,
      message,
      created_at: new Date(created).toISOString(),
      category,
      sentiment: category === "praise" ? "positive" : ["complaint", "hate", "scam", "spam"].includes(category) ? "negative" : "neutral",
      risk_score: risk,
      risk_reason: reason,
      action: outcome === "replied" ? "reply" : outcome === "ignored" ? "none" : outcome === "hidden" ? "hide" : "delete",
      status: outcome,
      reply_text: reply || null,
      acted_at: acted,
    });
  }
  return out;
}
