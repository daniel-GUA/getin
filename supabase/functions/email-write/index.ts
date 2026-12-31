// email-write: writes the two personal paragraphs of a student's placement email to one company.
// The fixed parts (greeting, introduction, attachments, sign-off) stay in the site's template.
// Hard rules: formal British English, no contractions or abbreviations, only facts the student gave.
// Uses Claude (ANTHROPIC_API_KEY) first, then Google Gemini (GEMINI_API_KEY). Daily allowance: ai_take_kind 'email'.
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DAILY = 30;
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = `You write two short paragraphs for a Nigerian engineering student's email asking a company for an industrial training (SIWES) placement.
The email around your paragraphs already greets the reader, introduces the student and closes politely. Do not repeat any of that.

Paragraph "why" (2 sentences, 30 to 60 words): why this student wants a placement at this company in particular. Use the company's line of work and site when given. Connect it to something real about the student (an interest, project, course subject or experience from the facts).
Paragraph "fit" (2 or 3 sentences, 40 to 80 words): what the student brings and hopes to learn. Mention one or two specific things from the student's facts (a project, skill, tool or experience). If the facts are thin, use the course subjects given.

Hard rules:
- Strictly formal British English, as in a formal letter. First person ("I", "my").
- No contractions of any kind: write "I am", "I would", "do not", "it is".
- No abbreviations or acronyms except SIWES and names exactly as given (company names, tool names such as AutoCAD or MATLAB). Write "curriculum vitae", "for example", "and so on" in full; never "CV", "e.g.", "etc.", "approx.".
- When the student's own answers are given, they come first: "why" must reflect their area of interest and their career aim; "fit" must describe the project or achievement they are proud of (in formal terms) and what they want to learn. Use curriculum vitae facts only to add detail.
- Use only facts given. Never invent projects, grades, tools, employers, awards, numbers or dates. Never claim experience the facts do not show.
- Never write "I would like"; use "I wish to", "I hope to" or "I am keen to".
- No flattery clichés: avoid "esteemed", "reputable", "prestigious", "world-class", "I am writing to", "I trust", "dynamic", "passionate".
- Vary sentence openings; do not start both paragraphs the same way.
- Plain text only, no lists, no quotation marks around names.`;

const SCHEMA = {
  type: "object",
  properties: { why: { type: "string" }, fit: { type: "string" } },
  required: ["why", "fit"],
};

const CONTRACTION = /\b(i'm|i've|i'd|i'll|it's|that's|there's|don't|doesn't|didn't|can't|couldn't|won't|wouldn't|shouldn't|isn't|aren't|wasn't|weren't|haven't|hasn't|hadn't|let's|you're|we're|they're|we've|they've|you've|we'll|they'll|what's|who's)\b/i;
const ABBREV = /\b(cv|e\.g|i\.e|etc|approx|dept|govt|info|asap|n\/a|w\/)\b|\be\.g\.|\bi\.e\./i;
const BANNED = /\b(esteemed|reputable|prestigious|world-class|I am writing to|I trust|passionate|dynamic|would like)\b/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return j({ error: "Use POST" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  const gkey = Deno.env.get("GEMINI_API_KEY");
  if (!key && !gkey) return j({ error: "not_configured" });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") || "" } },
  });
  // Quality checks from the team's scheduler use the private run key and skip the daily allowance.
  const runKey = req.headers.get("x-run-key") || "";
  let trusted = false;
  if (runKey) {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: cfg } = await admin.from("checker_config").select("value").eq("key", "run_key").maybeSingle();
    trusted = !!cfg?.value && cfg.value === runKey;
  }
  if (!trusted) {
    const { data: u } = await sb.auth.getUser();
    if (!u?.user) return j({ error: "Log in to use AI" }, 401);
  }
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return j({ error: "Bad request" }, 400); }
  const s = (k: string, n = 160) => String(b[k] ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const company = s("company", 120);
  if (!company) return j({ error: "No company" }, 400);
  const facts = String(b.facts ?? "").slice(0, 1800);
  const answers = String(b.answers ?? "").slice(0, 1400);
  const input = {
    company, site: s("site", 80), line_of_work: s("field", 120), what_to_learn_there: s("work", 160),
    course: s("course", 80), level: s("level", 40), course_subjects: s("subjects", 200), practical_skills_hoped_for: s("skills", 200),
  };
  if (!trusted) {
    const { data: left, error } = await sb.rpc("ai_take_kind", { p_kind: "email", p_limit: DAILY });
    if (error) return j({ error: error.message }, 400);
    if (left < 0) return j({ error: "limit" }, 429);
  }

  const prompt = `Company and student:\n${JSON.stringify(input, null, 1)}\n\nStudent's own answers to our fixed questions (may be informal; use their meaning, rewrite in formal English, never copy slang):\n${answers || "(none given)"}\n\nStudent facts (from their own curriculum vitae; use only these):\n${facts || "(none given)"}\n\nVariation seed: ${s("seed", 40)}`;
  const allowNums = (company + " " + facts + " " + answers + " " + input.level + " " + input.site).match(/\d+/g) || [];
  let out: { why: string; fit: string } | null = null, via = "";
  for (let attempt = 0; attempt < 2 && !out; attempt++) {
    if (key) { try { out = check(await viaClaude(key, prompt), allowNums); via = "claude"; } catch (err) { console.error("claude:", String(err).slice(0, 300)); } }
    if (!out && gkey) { try { out = check(await viaGemini(gkey, prompt), allowNums); via = "gemini"; } catch (err) { console.error("gemini:", String(err).slice(0, 300)); } }
  }
  if (!out) return j({ error: "The AI isn’t available right now." }, 502);
  return j({ ai: true, via, ...out });
});

// Reject anything that breaks the house rules; the site then keeps its own template.
function check(o: Record<string, unknown>, allowNums: string[]): { why: string; fit: string } | null {
  const clean = (x: unknown) => String(x ?? "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ").replace(/^["']|["']$/g, "").trim();
  const why = clean(o?.why), fit = clean(o?.fit);
  for (const p of [why, fit]) {
    const w = p.split(" ").length;
    if (w < 18 || w > 95) throw new Error("length " + w);
    if (CONTRACTION.test(p)) throw new Error("contraction: " + p.match(CONTRACTION)?.[0]);
    if (ABBREV.test(p)) throw new Error("abbreviation: " + p.match(ABBREV)?.[0]);
    if (BANNED.test(p)) throw new Error("banned: " + p.match(BANNED)?.[0]);
    if (/[•\n*#]/.test(p)) throw new Error("formatting");
    const extra = (p.match(/\d+/g) || []).filter((n) => !allowNums.includes(n));
    if (extra.length) throw new Error("invented number " + extra[0]);
  }
  return { why, fit };
}

async function viaClaude(key: string, prompt: string): Promise<Record<string, unknown>> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("CV_MODEL") || "claude-haiku-5-5", max_tokens: 700, temperature: 0.9, system: SYSTEM,
      tools: [{ name: "write", description: "Return the two paragraphs.", input_schema: SCHEMA }],
      tool_choice: { type: "tool", name: "write" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status} ${(await r.text()).slice(0, 300)}`);
  const out = await r.json();
  const use = (out.content || []).find((c: { type: string }) => c.type === "tool_use");
  if (!use) throw new Error("anthropic: no tool_use");
  return use.input;
}

async function viaGemini(key: string, prompt: string): Promise<Record<string, unknown>> {
  const models = [Deno.env.get("GEMINI_MODEL"), "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean) as string[];
  const sys = SYSTEM + `\nReturn only JSON matching this schema: ${JSON.stringify(SCHEMA)}`;
  let last = "";
  for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", maxOutputTokens: 1200, temperature: 0.9 } }),
    });
    if (!r.ok) { last = `gemini ${m} ${r.status}`; continue; }
    const out = await r.json();
    const text = (out.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
    try { return JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()); } catch { last = `gemini ${m}: bad json`; }
  }
  throw new Error(last || "gemini: no model worked");
}
