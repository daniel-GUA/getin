// cv-improve: rewrites the points (bullets) of one CV entry so they read stronger.
// Hard rule: never adds facts. Where a number would help, it leaves a [placeholder] for the student to fill in.
// Uses Claude (ANTHROPIC_API_KEY) first, then Google Gemini (GEMINI_API_KEY). Own daily allowance (ai_take_kind 'improve').
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const DAILY = 20;
const j = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = `You improve the bullet points on a Nigerian engineering student's CV, one entry at a time.
Hard rules:
- Use only facts in the student's points and the entry details. Never add tools, employers, results, numbers, percentages, sizes or durations that are not written there.
- Keep every number exactly as written.
- Where a number would make a point much stronger and none is given, insert a short placeholder in square brackets for the student to fill in, such as [how many], [how often], [by what %] or [size]. At most one placeholder per point.
- Each point: one line, 8 to 22 words, starts with a strong past-tense verb (present tense only if the role end date is "Present" and the point is ongoing), British English, no "I", no "responsible for", "duties included" or "helped with".
- Lead with the action, then what it was, then the result or scale.
- If a point is already strong, return it unchanged with changed=false.
- "why" is at most 8 words explaining the change, e.g. "Starts with a verb; shows the result".
Return one item per input point, in the same order, using its index as "line".`;

const SCHEMA = {
  type: "object",
  properties: {
    points: {
      type: "array", maxItems: 8,
      items: { type: "object", properties: { line: { type: "integer" }, text: { type: "string" }, changed: { type: "boolean" }, why: { type: "string" } }, required: ["line", "text", "changed"] },
    },
  },
  required: ["points"],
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
  if (!u?.user) return j({ error: "Log in to use AI" }, 401);
  let body: { sec?: string; entry?: Record<string, unknown>; lines?: unknown };
  try { body = await req.json(); } catch { return j({ error: "Bad request" }, 400); }
  const sec = ["exp", "proj", "lead"].includes(String(body.sec)) ? String(body.sec) : "";
  const lines = (Array.isArray(body.lines) ? body.lines : []).map((x) => String(x || "").trim().slice(0, 300)).filter(Boolean).slice(0, 8);
  if (!sec || !lines.length) return j({ error: "Write a point first" }, 400);
  const e = body.entry && typeof body.entry === "object" ? body.entry : {};
  const pick = (k: string) => String((e as Record<string, unknown>)[k] || "").slice(0, 120);
  const entry = sec === "proj"
    ? { project: pick("name"), tools: pick("tools"), year: pick("date") }
    : { role: pick("role"), organisation: pick("org"), start: pick("start"), end: pick("end") };
  const { data: left, error } = await sb.rpc("ai_take_kind", { p_kind: "improve", p_limit: DAILY });
  if (error) return j({ error: error.message }, 400);
  if (left < 0) return j({ error: "limit", message: `You’ve used today’s ${DAILY} AI improvements. Try again tomorrow.` }, 429);

  const prompt = `Section: ${sec === "exp" ? "Experience" : sec === "proj" ? "Project" : "Leadership"}\nEntry: ${JSON.stringify(entry)}\nPoints:\n${lines.map((l, i) => `${i}. ${l}`).join("\n")}`;
  let result: Record<string, unknown> | null = null, via = "";
  if (key) { try { result = tidy(await viaClaude(key, prompt), lines); via = "claude"; } catch (err) { console.error("claude failed:", String(err).slice(0, 300)); } }
  if (!result && gkey) { try { result = await viaGemini(gkey, prompt, lines); via = "gemini"; } catch (err) { console.error("gemini failed:", String(err).slice(0, 300)); } }
  if (!result) return j({ error: "The AI isn’t available right now." }, 502);
  return j({ ai: true, via, left, ...result });
});

async function viaClaude(key: string, prompt: string): Promise<Record<string, any>> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("CV_MODEL") || "claude-haiku-5-5", max_tokens: 1200, system: SYSTEM,
      tools: [{ name: "improve", description: "Return the improved points.", input_schema: SCHEMA }],
      tool_choice: { type: "tool", name: "improve" },
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (!r.ok) throw new Error(`anthropic ${r.status} ${(await r.text()).slice(0, 300)}`);
  const out = await r.json();
  const use = (out.content || []).find((c: { type: string }) => c.type === "tool_use");
  if (!use) throw new Error("anthropic: no tool_use");
  return use.input;
}

async function viaGemini(key: string, prompt: string, lines: string[]): Promise<Record<string, unknown>> {
  const models = [Deno.env.get("GEMINI_MODEL"), "gemini-flash-latest", "gemini-flash-lite-latest"].filter(Boolean) as string[];
  const sys = SYSTEM + `\nReturn only JSON matching this schema: ${JSON.stringify(SCHEMA)}`;
  let last = "";
  for (const m of models) {
    for (const withSchema of [true, false]) {
      const gen: Record<string, unknown> = { responseMimeType: "application/json", maxOutputTokens: 2000 };
      if (withSchema) gen.responseJsonSchema = SCHEMA;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, {
        method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: gen }),
      });
      if (!r.ok) { last = `gemini ${m} ${r.status} ${(await r.text()).slice(0, 200)}`; if (r.status === 400 && withSchema) continue; break; }
      const out = await r.json();
      const text = (out.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
      const clean = tidy(JSON.parse(text.replace(/^```(?:json)?|```$/g, "").trim()), lines);
      if (clean) return clean;
      last = `gemini ${m}: bad shape`; break;
    }
  }
  throw new Error(last || "gemini: no model worked");
}

// Keep only well-formed answers, and drop any rewrite that adds a number the student didn't write.
function tidy(o: Record<string, any>, lines: string[]): Record<string, unknown> | null {
  if (!o || !Array.isArray(o.points)) return null;
  const nums = (s: string) => (s.replace(/\[[^\]]*\]/g, "").match(/\d+(?:[.,]\d+)?/g) || []);
  const pts = o.points.filter((p: any) => p && Number.isInteger(+p.line) && +p.line >= 0 && +p.line < lines.length && typeof p.text === "string" && p.text.trim())
    .map((p: any) => {
      const orig = lines[+p.line], text = p.text.trim().replace(/\s+/g, " ");
      const added = nums(text).filter((n) => !nums(orig).includes(n));
      if (added.length) return { line: +p.line, text: orig, changed: false, why: "" };
      return { line: +p.line, text, changed: !!p.changed && text !== orig, why: typeof p.why === "string" ? p.why.slice(0, 80) : "" };
    });
  return pts.length ? { points: pts } : null;
}
