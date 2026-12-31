// Sends GetIN emails for important personal notifications (test/interview reminders,
// follow-up nudges, mentor sessions, profile checks, CV reviews, the admin morning summary).
// Never emails the per-opening alerts. Runs from pg_cron with the shared x-run-key.
// Does nothing until a Resend API key is set as the RESEND_API_KEY secret in Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://daniel-gua.github.io/getin/";
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const esc = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

function html(first: string | null, items: any[]) {
  const rows = items.map((n) => {
    const url = SITE + (n.link && String(n.link).startsWith("#/") ? n.link : "#/");
    return `<tr><td style="padding:14px 0;border-top:1px solid #e6eaf2">
      <div style="font:600 16px/1.35 Arial,sans-serif;color:#0b1b3f">${esc(n.title)}</div>
      <div style="font:14px/1.5 Arial,sans-serif;color:#3b4a66;margin:4px 0 8px">${esc(n.body || "")}</div>
      <a href="${esc(url)}" style="font:600 14px Arial,sans-serif;color:#1d4ed8;text-decoration:none">Open in GetIN &rarr;</a></td></tr>`;
  }).join("");
  return `<!doctype html><html><body style="margin:0;background:#f4f7fc;padding:24px 12px">
  <table role="presentation" width="100%" style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;padding:24px">
  <tr><td style="font:700 20px Arial,sans-serif;color:#1d4ed8;padding-bottom:6px">GetIN</td></tr>
  <tr><td style="font:15px/1.5 Arial,sans-serif;color:#0b1b3f;padding-bottom:6px">Hi ${esc(first || "there")},</td></tr>
  ${rows}
  <tr><td style="font:12px/1.5 Arial,sans-serif;color:#6b7891;padding-top:18px;border-top:1px solid #e6eaf2">
  You get these emails because you have a GetIN account. To stop them, open
  <a href="${SITE}#/profile" style="color:#6b7891">your profile</a> and turn off email updates.</td></tr>
  </table></body></html>`;
}
function text(first: string | null, items: any[]) {
  return `Hi ${first || "there"},\n\n` + items.map((n) =>
    `${n.title}\n${n.body || ""}\n${SITE}${n.link && String(n.link).startsWith("#/") ? n.link : "#/"}`).join("\n\n") +
    `\n\nTo stop these emails, turn off email updates in your GetIN profile.`;
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("checker_config").select("key,value").in("key", ["run_key", "email_from"]);
  const C: Record<string, string> = Object.fromEntries((cfg || []).map((r: any) => [r.key, r.value]));
  if (!C.run_key || req.headers.get("x-run-key") !== C.run_key) return json({ error: "Not allowed" }, 401);

  let key = Deno.env.get("RESEND_API_KEY") || "", keyName = "RESEND_API_KEY";
  if (!key) {
    const env = Deno.env.toObject();
    const hit = Object.keys(env).find((k) => /resend/i.test(k) && /^re_/.test((env[k] || "").trim()))
      || Object.keys(env).find((k) => /^re_[A-Za-z0-9_]{10,}$/.test((env[k] || "").trim()));
    if (hit) { key = env[hit].trim(); keyName = hit; }
  }
  key = key.trim();
  if (!key) {
    const names = Object.keys(Deno.env.toObject()).filter((k) => !/^(SUPABASE_|DENO_|SB_|PATH|HOME|HOSTNAME|LANG|PWD|TZ)/.test(k));
    return json({ skipped: "No Resend key found", other_secret_names: names });
  }
  const from = Deno.env.get("EMAIL_FROM") || C.email_from || "GetIN <onboarding@resend.dev>";

  const { data: rows, error } = await sb.rpc("email_batch", { p_limit: 60 });
  if (error) return json({ error: error.message }, 500);
  if (!rows?.length) return json({ sent: 0, key_name: keyName });

  const byEmail: Record<string, any[]> = {};
  for (const r of rows) (byEmail[r.email] ||= []).push(r);

  let sent = 0, failed = 0; const done: number[] = []; const errs: string[] = [];
  for (const [to, items] of Object.entries(byEmail)) {
    const first = items[0].first_name;
    const subject = items.length > 1 ? `${items[0].title} (+${items.length - 1} more)` : items[0].title;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: subject.slice(0, 140), html: html(first, items), text: text(first, items) }),
    });
    if (r.ok) { sent++; done.push(...items.map((i) => i.id)); }
    else {
      failed++; errs.push(`${r.status}: ${(await r.text()).slice(0, 160)}`);
      if (r.status === 429) break; // rate limited: try the rest next run
    }
  }
  if (done.length) await sb.rpc("mark_emailed", { p_ids: done });
  return json({ sent, failed, key_name: keyName, errors: errs.slice(0, 3) });
});
