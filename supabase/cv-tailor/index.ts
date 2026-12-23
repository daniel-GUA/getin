// cv-tailor: suggests how to tailor a student's CV to one internship advert.
// Never adds facts: it may only reword, reorder and emphasise what the CV already says.
// Needs the ANTHROPIC_API_KEY secret. Without it, it answers {error:"not_configured"} and the site
// falls back to its built-in keyword matcher.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DAILY = 5;
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = `You help Nigerian engineering students tailor their CV to one internship advert.
Hard rules:
- Never add experience, employers, projects, tools, skills, grades, numbers or results that are not already in the CV. You may only reword, reorder, shorten and emphasise what is there.
- Keep every number exactly as written.
- Bullets: one line each, start with a strong past-tense verb, British English, no "responsible for".
- Skills: reorder the student's own skills so the ones the advert asks for come first. Do not add any.
- If the advert wants something the CV doesn't show, put it in "missing" with a short tip on how the student could honestly show it if they really have it. Do not put it in the CV.
- Profile: at most 2 sentences and 45 words, built only from facts in the CV, naming the role.
- Only return bullets you actually changed. Refer to a bullet by section ("exp", "proj" or "lead"), entry index "i" (0-based) and line index "line" (0-based, lines of that entry's "b" text).`;

const TOOL = {
  name: "tailor",
  description: "Return tailoring suggestions for the CV.",
  input_schema: {
    type: "object",
    properties: {
      fit: { type: "object", properties: { score: { type: "integer", minimum: 0, maximum: 100 }, summary: { type: "string" } }, required: ["score", "summary"] },
      summary: { type: "string", description: "Suggested 1-2 sentence profile, facts from the CV only" },
      bullets: {
        type: "array", maxItems: 12,
        items: { type: "object", properties: { sec: { type: "string", enum: ["exp", "proj", "lead"] }, i: { type: "integer" }, line: { type: "integer" }, text: { type: "string" }, why: { type: "string" } }, required: ["sec", "i", "line", "text"] },
      },
      skills: { type: "object", properties: { tech: { type: "string" }, sw: { type: "string" } } },
      missing: { type: "array", maxItems: 8, items: { type: "object", properties: { skill: { type: "string" }, tip: { type: "string" } }, required: ["skill", "tip"] } },
    },
    required: ["fit", "summary", "bullets", "missing"],
  },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "Use POST" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return j({ error: "not_configured" });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return j({ error: "Log in to use AI tailoring" }, 401);
  let body: { cv?: Record<string, unknown>; advert?: string; role?: string };
  try { body = await req.json(); } catch { return j({ error: "Bad request" }, 400); }
  const cv = body.cv;
  const advert = String(body.advert || "").slice(0, 6000).trim();
  const role = String(body.role || "").slice(0, 200).trim();
  if (!cv || typeof cv !== "object") return j({ error: "Add your CV first" }, 400);
  if (advert.length < 40) return j({ error: "Paste more of the advert" }, 400);
  const clean = { sum: cv.sum, edu: cv.edu, exp: cv.exp, proj: cv.proj, lead: cv.lead, sk: cv.sk, cert: cv.cert };
  const cvText = JSON.stringify(clean);
  if (cvText.length > 30000) return j({ error: "Your CV is too long" }, 400);
  const { data: left, error } = await sb.rpc("ai_take", { p_limit: DAILY });
  if (error) return j({ error: error.message }, 400);
  if (left < 0) return j({ error: "limit", message: `You’ve used today’s ${DAILY} AI tailorings. Try again tomorrow.` }, 429);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("CV_MODEL") || "claude-haiku-5-5",
      max_tokens: 2000,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "tool", name: "tailor" },
      messages: [{ role: "user", content: `Role: ${role || "(see advert)"}\n\nAdvert:\n${advert}\n\nCV (JSON):\n${cvText}` }],
    }),
  });
  if (!r.ok) { console.error("anthropic", r.status, (await r.text()).slice(0, 300)); return j({ error: "The AI is busy. Try again in a minute." }, 502); }
  const out = await r.json();
  const use = (out.content || []).find((c: { type: string }) => c.type === "tool_use");
  if (!use) return j({ error: "No suggestions came back. Try again." }, 502);
  return j({ ai: true, left, ...use.input });
});
