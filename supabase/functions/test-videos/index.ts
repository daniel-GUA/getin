// Weekly YouTube search for videos about Nigerian internship tests.
// Results land in public.test_videos with status 'new' for admins to review.
// Runs from pg_cron with the shared x-run-key; never called from the website.
import { createClient } from "npm:@supabase/supabase-js@2";

const SEARCHES: [string, string][] = [
  ["shellsiwes", "Shell Nigeria internship aptitude test"],
  ["seplatint", "Seplat internship aptitude test"],
  ["mtnint", "MTN Nigeria internship aptitude test"],
  ["egbin", "Egbin PowerUp internship Nigeria"],
  ["kpmgint", "KPMG Nigeria aptitude test"],
  ["bakerhughes", "Baker Hughes HireVue interview internship"],
  ["chevron", "Chevron Nigeria internship aptitude test Dragnet"],
  ["nlng", "NLNG internship aptitude test"],
  ["nestle", "Nestle Nigeria internship test"],
  ["total", "TotalEnergies Nigeria internship aptitude test"],
  ["aradel", "Aradel internship interview"],
  ["renaissance", "Renaissance Africa Energy internship"],
  ["transcorp", "Transcorp Power internship Nigeria"],
];

const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("checker_config").select("value").eq("key", "run_key").maybeSingle();
  if (!cfg?.value || req.headers.get("x-run-key") !== cfg.value) return json({ error: "Not allowed" }, 401);

  const key = (Deno.env.get("YOUTUBE_API_KEY") || "").trim().replace(/^["']|["']$/g, "");
  if (!key) return json({ error: "YOUTUBE_API_KEY is not set" }, 500);

  const since = new Date(Date.now() - 2 * 365 * 864e5).toISOString();
  const report: Record<string, number | string> = {};
  for (const [guide, q] of SEARCHES) {
    const u = new URL("https://www.googleapis.com/youtube/v3/search");
    u.search = new URLSearchParams({
      part: "snippet", type: "video", q, maxResults: "6", regionCode: "NG",
      relevanceLanguage: "en", publishedAfter: since, safeSearch: "strict", key,
    }).toString();
    try {
      const r = await fetch(u);
      const d = await r.json();
      if (!r.ok) { report[guide] = "error " + (d?.error?.message || r.status); continue; }
      const rows = (d.items || []).filter((it: any) => it?.id?.videoId).map((it: any) => ({
        id: it.id.videoId,
        guide,
        query: q,
        title: String(it.snippet?.title || "").replace(/&amp;/g, "&").replace(/&#39;/g, "’").replace(/&quot;/g, "\"").slice(0, 300),
        channel: String(it.snippet?.channelTitle || "").slice(0, 120),
        published_at: it.snippet?.publishedAt || null,
        url: "https://www.youtube.com/watch?v=" + it.id.videoId,
        thumb: it.snippet?.thumbnails?.medium?.url || null,
        last_seen: new Date().toISOString(),
      }));
      if (rows.length) {
        // Keep any review decision already made: only refresh descriptive fields.
        const { error } = await sb.from("test_videos").upsert(rows, { onConflict: "id", ignoreDuplicates: false });
        if (error) { report[guide] = "db " + error.message; continue; }
      }
      report[guide] = rows.length;
    } catch (e) {
      report[guide] = "error " + String(e).slice(0, 120);
    }
  }
  return json({ ok: true, report });
});
