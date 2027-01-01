// Sends GetIN emails for important personal notifications (test/interview reminders,
// follow-up nudges, mentor sessions, profile checks, CV reviews, the admin morning summary).
// Never emails the per-opening alerts. Runs from pg_cron with the shared x-run-key.
// Sends through Brevo when a Brevo key (xkeysib-…) and EMAIL_FROM are set, otherwise Resend.
// Does nothing until a Resend API key is set as the RESEND_API_KEY secret in Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://daniel-gua.github.io/getin/";
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const esc = (s: string) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

const CHIP: Record<string, [string, string, string]> = {
  deadline: ["Test & interview", "#FDEBDC", "#A64D0D"],
  follow_up: ["Follow-up", "#E3EEFB", "#1D5BB5"],
  identity: ["Profile check", "#E2F2EA", "#006A47"],
  verified: ["Verified", "#E2F2EA", "#006A47"],
  cv_review: ["CV review", "#E3EEFB", "#1D5BB5"],
  cv_shared: ["CV shared", "#E3EEFB", "#1D5BB5"],
  stats: ["Admin", "#EBEBEB", "#0A0A0A"],
  health: ["Admin", "#FCE7EC", "#B4234A"],
};
const chip = (k: string) => {
  const c = CHIP[k] || (/^(session|peer|match)/.test(k) ? ["Mentor session", "#ECE7FB", "#5B45B8"]
    : /^mentor/.test(k) ? ["Mentor", "#ECE7FB", "#5B45B8"] : ["Update", "#EBEBEB", "#0A0A0A"]);
  return `<span style="display:inline-block;background:${c[1]};color:${c[2]};font:600 11px/1 'Geist Mono',ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;text-transform:uppercase;padding:6px 10px;border-radius:999px">${esc(c[0])}</span>`;
};
const LEAD: Record<string, string> = { deadline: "Big day coming.", follow_up: "Still waiting?", identity: "Profile check.", verified: "Good news.", cv_review: "Feedback is in.", cv_shared: "CV shared.", stats: "Yesterday on GetIN.", health: "Heads up." };
const NEXT: Record<string, string> = { deadline: "Let’s get you ready.", follow_up: "A nudge can help.", identity: "Here’s the result.", verified: "You’re verified.", cv_review: "Take a look.", cv_shared: "Here’s the update.", stats: "Your numbers.", health: "Something needs a look." };
const F = `'Inter Tight',Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif`;

function html(first: string | null, items: any[]) {
  const head = items.length > 1 ? `You have ${items.length} updates` : esc(items[0].title);
  const cards = items.map((n) => {
    const url = SITE + (n.link && String(n.link).startsWith("#/") ? n.link : "#/");
    return `<tr><td style="padding:0 0 12px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border-radius:20px">
      <tr><td style="padding:22px 22px 24px">
        ${chip(n.kind)}
        <div style="font:700 20px/1.25 ${F};color:#0A0A0A;margin:14px 0 6px">${esc(n.title)}</div>
        <div style="font:400 15px/1.55 ${F};color:#666666;margin:0 0 18px">${esc(n.body || "")}</div>
        <a href="${esc(url)}" style="display:inline-block;background:#0A0A0A;color:#FFFFFF;font:600 14px/1 ${F};text-decoration:none;padding:13px 20px;border-radius:999px">Open in GetIN&nbsp;&rarr;</a>
      </td></tr></table></td></tr>`;
  }).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light only"><title>${head}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;600;700&family=Geist+Mono:wght@500;600&display=swap" rel="stylesheet"></head>
  <body style="margin:0;padding:0;background:#F5F5F5">
  <div style="display:none;max-height:0;overflow:hidden">${esc((items[0].body || "").slice(0, 110))}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F5"><tr><td align="center" style="padding:28px 14px 36px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
    <tr><td style="padding:0 4px 22px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle"><img src="${SITE}icon-192.png" width="36" height="36" alt="GetIN" style="display:block;border-radius:10px"></td>
        <td style="vertical-align:middle;padding-left:10px;font:700 18px/1 ${F};color:#0A0A0A">GetIN</td>
      </tr></table></td></tr>
    <tr><td style="padding:0 4px 18px">
      <div style="font:600 11px/1 'Geist Mono',ui-monospace,Menlo,Consolas,monospace;letter-spacing:.1em;text-transform:uppercase;color:#707070;margin-bottom:10px">Hi ${esc(first || "there")}</div>
      <div style="font:700 28px/1.12 ${F};color:#0A0A0A">${items.length > 1 ? `<span style="color:#8A8A8A">Here’s what’s new.</span><br>${head}` : `<span style="color:#8A8A8A">${esc(LEAD[items[0].kind] || (/^(session|peer|match|mentor)/.test(items[0].kind) ? "Mentor update." : "A quick update."))}</span><br>${esc(NEXT[items[0].kind] || "Here’s what to know.")}`}</div>
    </td></tr>
    ${cards}
    <tr><td style="padding:14px 6px 0;font:400 12px/1.6 ${F};color:#707070">
      GetIN by Team Eclipse · Putting you on, every step of the way.<br>
      You get these emails because you have a GetIN account. To stop them, open
      <a href="${SITE}#/" style="color:#707070">GetIN</a>, tap your profile picture and turn <b>Email updates</b> off.
    </td></tr>
  </table></td></tr></table></body></html>`;
}
function text(first: string | null, items: any[]) {
  return `Hi ${first || "there"},\n\n` + items.map((n) =>
    `${n.title}\n${n.body || ""}\n${SITE}${n.link && String(n.link).startsWith("#/") ? n.link : "#/"}`).join("\n\n") +
    `\n\nTo stop these emails, tap your profile picture in GetIN and turn Email updates off.`;
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfg } = await sb.from("checker_config").select("key,value").in("key", ["run_key", "email_from"]);
  const C: Record<string, string> = Object.fromEntries((cfg || []).map((r: any) => [r.key, r.value]));
  if (!C.run_key || req.headers.get("x-run-key") !== C.run_key) return json({ error: "Not allowed" }, 401);

  // Provider: Brevo if a Brevo key is set (free plan, needs only a verified sender address), otherwise Resend.
  const env = Deno.env.toObject();
  const brevoName = Object.keys(env).find((k) => /brevo|sendinblue/i.test(k) && /^xkeysib-/.test((env[k] || "").trim()))
    || Object.keys(env).find((k) => /^xkeysib-[A-Za-z0-9-]{20,}$/.test((env[k] || "").trim()));
  const brevoKey = brevoName ? env[brevoName].trim() : "";
  let key = (Deno.env.get("RESEND_API_KEY") || "").trim(), keyName = "RESEND_API_KEY";
  if (!key) {
    const hit = Object.keys(env).find((k) => /resend/i.test(k) && /^re_/.test((env[k] || "").trim()))
      || Object.keys(env).find((k) => /^re_[A-Za-z0-9_]{10,}$/.test((env[k] || "").trim()));
    if (hit) { key = env[hit].trim(); keyName = hit; }
  }
  const provider = brevoKey ? "brevo" : key ? "resend" : "";
  if (!provider) {
    const names = Object.keys(env).filter((k) => !/^(SUPABASE_|DENO_|SB_|PATH|HOME|HOSTNAME|LANG|PWD|TZ)/.test(k));
    return json({ skipped: "No Brevo or Resend key found", other_secret_names: names });
  }
  if (provider === "brevo") keyName = brevoName!;
  const from = Deno.env.get("EMAIL_FROM") || C.email_from || (provider === "resend" ? "GetIN <onboarding@resend.dev>" : "");
  const fm = from.match(/^\s*(.*?)\s*<\s*([^>]+)\s*>\s*$/);
  const sender = fm ? { name: fm[1] || "GetIN", email: fm[2] } : { name: "GetIN", email: from.trim() };
  if (provider === "brevo" && !/^[^@\s]+@[^@\s]+$/.test(sender.email))
    return json({ skipped: "Brevo needs a verified sender: set EMAIL_FROM (for example GetIN <your-verified-address>)" });
  const send = (to: string, subject: string, h: string, t: string) => provider === "brevo"
    ? fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": brevoKey, "Content-Type": "application/json", accept: "application/json" },
        body: JSON.stringify({ sender, to: [{ email: to }], subject, htmlContent: h, textContent: t }),
      })
    : fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, html: h, text: t }),
      });

  const { data: rows, error } = await sb.rpc("email_batch", { p_limit: 60 });
  if (error) return json({ error: error.message }, 500);
  if (!rows?.length) return json({ sent: 0, provider, key_name: keyName });

  const byEmail: Record<string, any[]> = {};
  for (const r of rows) (byEmail[r.email] ||= []).push(r);

  let sent = 0, failed = 0; const done: number[] = []; const errs: string[] = [];
  for (const [to, items] of Object.entries(byEmail)) {
    const first = items[0].first_name;
    const subject = items.length > 1 ? `${items[0].title} (+${items.length - 1} more)` : items[0].title;
    const r = await send(to, subject.slice(0, 140), html(first, items), text(first, items));
    if (r.ok) { sent++; done.push(...items.map((i) => i.id)); }
    else {
      failed++; errs.push(`${r.status}: ${(await r.text()).slice(0, 160)}`);
      if (r.status === 429) break; // rate limited: try the rest next run
    }
  }
  if (done.length) await sb.rpc("mark_emailed", { p_ids: done });
  return json({ sent, failed, provider, key_name: keyName, errors: errs.slice(0, 3) });
});
