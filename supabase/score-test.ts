// score-test: GetIN aptitude tests and department matches are scored here, not in the browser.
// start:        creates a session with a random seed; the browser builds the questions from it.
// submit:       rebuilds the same questions from the seed, scores the answers, saves the result.
// submit_match: same for a department match, then records the score on the match.
import { createClient } from "npm:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SITE = "https://daniel-gua.github.io/getin/";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Bank = { AKIND: Record<string, any>; aBuild: (k: string, t?: number) => any[]; aRight: (q: any, v: any) => boolean; seeded: <T>(s: number, f: () => T) => T; FREE_A: number };
const banks = new Map<string, Bank>();
async function bank(v: string): Promise<Bank> {
  if (!/^[0-9a-f]{12}$/.test(v)) throw new Error("Unknown question set");
  const hit = banks.get(v);
  if (hit) return hit;
  let code = "";
  for (let i = 0; i < 3 && !code; i++) {
    const r = await fetch(`${SITE}qbank/${v}.js`, { cache: "no-store" });
    if (r.ok) code = await r.text();
    else await new Promise((res) => setTimeout(res, 800));
  }
  if (!code) throw new Error("The question set isn’t available yet. Refresh the page and try again.");
  const api = new Function(code + "\nreturn {AKIND,aBuild,aRight,seeded,FREE_A};")() as Bank;
  banks.set(v, api);
  return api;
}
const build = (B: Bank, kind: string, mode: string, seed: number, n: number) =>
  B.seeded(seed, () => (mode === "xprac" ? B.aBuild(kind, 40) : B.aBuild(kind))).slice(0, n);
const limitSecs = (B: Bank, kind: string, mode: string) => {
  const K = B.AKIND[kind];
  if (mode === "xprac") return 40 * 60;
  if (mode === "proc") return (K.pmin || 60) * 60;
  if (mode === "timed") return K.min * 60;
  return 0;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  // health check: GET ?ping=<question set version> loads that set and reports how many test types it has
  if (req.method === "GET") {
    const v = new URL(req.url).searchParams.get("ping") || "";
    try {
      const B = await bank(v);
      // fingerprint of the questions built from seed 12345, to check the server builds exactly what browsers build
      const fp = Object.keys(B.AKIND).map((k) => JSON.stringify(B.seeded(12345, () => B.aBuild(k)).map((q) => [q.a, (q.o || []).join("~")]))).join("|");
      const h = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(fp)))).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
      return json({ ok: true, kinds: Object.keys(B.AKIND).length, fp: h });
    }
    catch (e) { return json({ ok: false, error: (e as Error).message }, 500); }
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const auth = req.headers.get("Authorization") || "";
  const admin = createClient(SB_URL, SR, { auth: { persistSession: false } });
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  const user = u?.user;
  if (!user) return json({ error: "Log in first" }, 401);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad request" }, 400); }

  try {
    if (body.action === "start") {
      const { kind, mode, free, v } = body;
      if (!["practice", "timed", "xprac", "proc"].includes(mode)) return json({ error: "Unknown mode" }, 400);
      const B = await bank(String(v));
      if (!B.AKIND[kind] || kind === "match") return json({ error: "Unknown test" }, 400);
      // no more than 40 tests started an hour
      const { count } = await admin.from("test_sessions").select("id", { count: "exact", head: true })
        .eq("user_id", user.id).gte("started_at", new Date(Date.now() - 3600e3).toISOString());
      if ((count || 0) >= 40) return json({ error: "That’s a lot of tests in one hour. Take a short break and try again." }, 429);
      const seed = crypto.getRandomValues(new Uint32Array(1))[0] & 0x7fffffff;
      let n = build(B, kind, mode, seed, 200).length;
      if (mode === "practice" && free) n = Math.min(n, B.FREE_A);
      const { data, error } = await admin.from("test_sessions")
        .insert({ user_id: user.id, kind, mode, seed, n, qbank: v }).select("id").single();
      if (error) throw error;
      return json({ sid: data.id, seed, n });
    }

    if (body.action === "submit") {
      const { data: S } = await admin.from("test_sessions").select("*").eq("id", body.sid).eq("user_id", user.id).maybeSingle();
      if (!S) return json({ error: "Test not found" }, 404);
      if (S.submitted_at) return json({ error: "This test was already submitted" }, 409);
      const B = await bank(S.qbank);
      const qs = build(B, S.kind, S.mode, S.seed, S.n);
      const ans: unknown[] = Array.isArray(body.answers) ? body.answers.slice(0, qs.length) : [];
      const ok = qs.map((q, i) => B.aRight(q, ans[i] ?? null));
      const score = ok.filter(Boolean).length;
      const K = B.AKIND[S.kind];
      const sections = K.secs
        ? K.secs.map(([name]: [string], si: number) => {
            const idx = qs.map((q, i) => [q, i] as const).filter(([q]) => q.secI === si).map(([, i]) => i);
            return { name, score: idx.filter((i) => ok[i]).length, total: idx.length };
          }).filter((x: any) => x.total)
        : [];
      const used = Math.round((Date.now() - new Date(S.started_at).getTime()) / 1000);
      const lim = limitSecs(B, S.kind, S.mode);
      const clean = (a: unknown) => (Array.isArray(a) ? a.slice(0, 50) : []);
      let status = "completed";
      const flags = clean(body.flags);
      if (S.mode === "proc") {
        const late = used > lim + 900; // time to set up camera and microphone is included
        if (late) flags.push({ at: "end", why: "Submitted after the time limit" });
        status = flags.length || body.status === "not_successful" ? "not_successful" : "passed_rules";
      }
      if (body.status === "abandoned") status = "abandoned";
      const mode = S.mode === "proc" ? "proctored" : S.mode === "xprac" ? "practice_exam" : S.mode === "timed" ? "timed" : "practice";
      const { data: row, error } = await admin.from("test_attempts").insert({
        user_id: user.id, test: S.kind, mode, score, total: qs.length, sections, flags,
        warnings: clean(body.warnings), status, seconds_used: Math.min(used, 10800),
        device: String(body.device || "").slice(0, 40) || null,
      }).select("id,percent,status").single();
      if (error) throw error;
      await admin.from("test_sessions").update({ submitted_at: new Date().toISOString() }).eq("id", S.id);
      return json({ id: row.id, score, total: qs.length, percent: row.percent, status: row.status, right: ok });
    }

    if (body.action === "submit_match") {
      const { data: m } = await admin.from("matches").select("*").eq("id", body.match_id).maybeSingle();
      if (!m || (m.p1 !== user.id && m.p2 !== user.id)) return json({ error: "Match not found" }, 404);
      const v = m.qbank || String(body.v);
      const B = await bank(v);
      const qs = build(B, "match", "timed", m.seed, m.n);
      const ans: unknown[] = Array.isArray(body.answers) ? body.answers : [];
      const score = qs.filter((q, i) => B.aRight(q, ans[i] ?? null)).length;
      const { error } = await admin.rpc("submit_match_srv", { p_user: user.id, p_id: m.id, p_score: score });
      if (error) return json({ error: error.message }, 400);
      const asUser = createClient(SB_URL, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
      const { data: mj } = await asUser.rpc("match_json", { p_id: m.id });
      return json(mj);
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error("score-test", e);
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
