// cv-tailor: suggests how to tailor a student's CV to one internship advert.
// Never adds facts: it may only reword, reorder and emphasise what the CV already says.
// Uses Claude (ANTHROPIC_API_KEY) first. If Claude fails (for example no credit) or has no key, it falls back
// to Google Gemini's free tier (GEMINI_API_KEY). With neither key it answers {error:"not_configured"} and the
// site falls back to its built-in keyword matcher.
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
  const gkey = Deno.env.get("GEMINI_API_KEY");
  if (!key && !gkey) return j({ error: "not_configured" });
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

  const prompt = `Role: ${role || "(see advert)"}\n\nAdvert:\n${advert}\n\nCV (JSON):\n${cvText}`;
  let result: Record<string, unknown> | null = null;
  let via = "";
  if (key) {
    try { result = await viaClaude(key, prompt); via = "claude"; } catch (e) { console.error("claude failed:", String(e).slice(0, 300)); }
  }
  if (!result && gkey) {
    try { result = await viaGemini(gkey, prompt); via = "gemini"; } catch (e) { console.error("gemini failed:", String(e).slice(0, 300)); }
  }
  if (!result) return j({ error: "The AI isn’t available right now." }, 502);
  return j({ ai: true, via, left, ...result });
});

async function viaClaude(key: string, prompt: string): Promise<Record<string, unknown>> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("CV_MODEL") || "claude-haiku-5-5",
      max_tokens: 2000,
      system: SYSTEM,
      tools: [TOOL],
      tool_choice: { type: "tool", name: "tailor" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status} ${(await r.text()).slice(0, 300)}`);
  const out = await r.json();
  const use = (out.content || []).find((c: { type: string }) => c.type === "tool_use");
  if (!use) throw new Error("anthropic: no tool_use");
  return use.input;
}

// Gemini: same rules and output shape. Model aliases first, so a renamed model doesn't break it.
async function viaGemini(key: string, prompt: string): Promise<Record<string, unknown>> {
  const models = [Deno.env.get("GEMINI_MODEL"), "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean) as string[];
  const sys = SYSTEM + `\nReturn only JSON matching this schema: ${JSON.stringify(TOOL.input_schema)}`;
  let last = "";
  for (const m of models) {
    for (const withSchema of [true, false]) {
      const gen: Record<string, unknown> = { responseMimeType: "application/json", maxOutputTokens: 4000 };
      if (withSchema) gen.responseJsonSchema = TOOL.input_schema;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: gen }),
      });
      if (!r.ok) {
        last = `gemini ${m} ${r.status} ${(await r.text()).slice(0, 200)}`;
        if (r.status === 400 && withSchema) continue; // schema not accepted: retry without it
        break; // try the next model
      }
      const out = await r.json();
      const text = (out.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
      const clean = tidy(JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()));
      if (clean) return clean;
      last = `gemini ${m}: bad shape`;
      break;
    }
  }
  throw new Error(last || "gemini: no model worked");
}

// Keep only what the site expects, so a loose answer can't break the page.
function tidy(o: Record<string, any>): Record<string, unknown> | null {
  if (!o || typeof o !== "object" || !o.fit || typeof o.summary !== "string") return null;
  const n = (x: unknown) => Number.isInteger(x) ? x as number : parseInt(String(x), 10);
  const score = Math.max(0, Math.min(100, n(o.fit.score) || 0));
  const bullets = (Array.isArray(o.bullets) ? o.bullets : []).filter((b: any) => b && ["exp", "proj", "lead"].includes(b.sec) && Number.isFinite(n(b.i)) && Number.isFinite(n(b.line)) && typeof b.text === "string")
    .slice(0, 12).map((b: any) => ({ sec: b.sec, i: n(b.i), line: n(b.line), text: b.text, why: typeof b.why === "string" ? b.why : "" }));
  const missing = (Array.isArray(o.missing) ? o.missing : []).filter((x: any) => x && typeof x.skill === "string" && typeof x.tip === "string").slice(0, 8);
  const skills = o.skills && typeof o.skills === "object" ? { tech: String(o.skills.tech || ""), sw: String(o.skills.sw || "") } : undefined;
  return { fit: { score, summary: String(o.fit.summary || "") }, summary: o.summary, bullets, missing, ...(skills ? { skills } : {}) };
}
