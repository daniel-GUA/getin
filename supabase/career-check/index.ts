// GetIN career-page checker. Runs every few minutes from pg_cron and checks a batch of companies.
import { UA, INTERN_RX, NG_RX, COMMON_PATHS, findAts, findCareerLink, pageOpenings, looksScriptOnly, parseWorkday, classify, atsOf, parseFeed, extractDates, findApplyLink } from './core.js';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const LIST_URL = 'https://daniel-gua.github.io/getin/data/companies.json';
const BATCH = 30, PARALLEL = 6, BUDGET_MS = 115_000;
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' };

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const q = encodeURIComponent;

async function get(url: string, opts: { method?: string; body?: string; json?: boolean; accept?: string } = {}) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 12_000);
  try {
    const r = await fetch(url, { method: opts.method || 'GET', body: opts.body, redirect: 'follow', signal: ac.signal,
      headers: { 'User-Agent': UA, Accept: opts.accept || (opts.json ? 'application/json' : 'text/html,application/xhtml+xml'), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    const text = (await r.text()).slice(0, 800_000);
    return { ok: r.ok, status: r.status, url: r.url || url, text };
  } finally { clearTimeout(t); }
}

// robots.txt: skip paths that the site asks crawlers not to visit
const robotsCache = new Map<string, string[]>();
async function allowed(url: string) {
  const u = new URL(url);
  if (/myworkdayjobs|greenhouse|lever\.co|smartrecruiters|oraclecloud/.test(u.hostname)) return true;
  if (!robotsCache.has(u.origin)) {
    let rules: string[] = [];
    try {
      const r = await get(u.origin + '/robots.txt', { accept: 'text/plain' });
      if (r.ok) {
        let applies = false;
        for (const raw of r.text.split(/\r?\n/)) {
          const line = raw.replace(/#.*/, '').trim(); if (!line) continue;
          const [k, ...v] = line.split(':'); const val = v.join(':').trim();
          if (/^user-agent$/i.test(k)) applies = val === '*' || /getin/i.test(val);
          else if (applies && /^disallow$/i.test(k) && val) rules.push(val);
        }
      }
    } catch { /* no robots.txt: allowed */ }
    robotsCache.set(u.origin, rules);
  }
  return !robotsCache.get(u.origin)!.some(p => p === '/' || u.pathname.startsWith(p.replace(/\*.*$/, '')));
}

type Found = { title: string; url: string; location?: string; nigeria?: boolean; mention?: boolean };

async function fromWorkday(url: string): Promise<Found[]> {
  const w = parseWorkday(url); if (!w) return [];
  const out: Found[] = [], seen = new Set<string>(); let okAny = false;
  for (const term of ['intern', 'internship', 'graduate', 'trainee']) {
    const r = await get(`https://${w.host}/wday/cxs/${w.tenant}/${w.site}/jobs`, { method: 'POST', json: true, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: term }) });
    if (!r.ok) continue; okAny = true;
    for (const j of (JSON.parse(r.text).jobPostings || [])) {
      const link = w.base + j.externalPath; if (seen.has(link)) continue; seen.add(link);
      out.push({ title: j.title, url: link, location: j.locationsText || '', nigeria: NG_RX.test(`${j.locationsText} ${j.externalPath}`) });
    }
  }
  if (!okAny) throw new Error('Workday job board not found at this link');
  return out;
}
async function fromGreenhouse(url: string): Promise<Found[]> {
  const gu = new URL(url), token = gu.searchParams.get('for') || gu.pathname.split('/').filter(Boolean).filter(p => p !== 'embed')[0]; if (!token) return [];
  const r = await get(`https://boards-api.greenhouse.io/v1/boards/${token}/jobs`, { json: true }); if (!r.ok) throw new Error('Greenhouse board not found');
  return (JSON.parse(r.text).jobs || []).map((j: any) => ({ title: j.title, url: j.absolute_url, location: j.location?.name || '' }));
}
async function fromLever(url: string): Promise<Found[]> {
  const u = new URL(url), co = u.pathname.split('/').filter(Boolean)[0]; if (!co) return [];
  const api = u.hostname.includes('.eu.') ? 'https://api.eu.lever.co' : 'https://api.lever.co';
  const r = await get(`${api}/v0/postings/${co}?mode=json`, { json: true }); if (!r.ok) throw new Error('Lever board not found');
  return (JSON.parse(r.text) || []).map((j: any) => ({ title: j.text, url: j.hostedUrl, location: j.categories?.location || '' }));
}
async function fromSmartRecruiters(url: string): Promise<Found[]> {
  const id = new URL(url).pathname.split('/').filter(Boolean)[0]; if (!id) return [];
  const out: Found[] = [];
  for (const term of ['intern', 'graduate', 'trainee']) {
    const r = await get(`https://api.smartrecruiters.com/v1/companies/${id}/postings?q=${term}&limit=100`, { json: true }); if (!r.ok) continue;
    for (const j of (JSON.parse(r.text).content || [])) out.push({ title: j.name, url: `https://jobs.smartrecruiters.com/${id}/${j.id}`, location: [j.location?.city, j.location?.country].filter(Boolean).join(', '), nigeria: /^ng$/i.test(j.location?.country || '') });
  }
  return out;
}
async function fromOracle(url: string): Promise<Found[]> {
  const u = new URL(url), site = (u.pathname.match(/\/sites\/([^/]+)/) || [])[1]; if (!site) return [];
  const out: Found[] = [];
  for (const term of ['intern', 'graduate']) {
    const api = `https://${u.hostname}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList&finder=findReqs;siteNumber=${site},limit=50,keyword=%22${term}%22`;
    const r = await get(api, { json: true }); if (!r.ok) continue;
    for (const j of (JSON.parse(r.text).items?.[0]?.requisitionList || [])) out.push({ title: j.Title, url: `https://${u.hostname}/hcmUI/CandidateExperience/en/sites/${site}/job/${j.Id}`, location: j.PrimaryLocation || '' });
  }
  return out;
}
async function fromFeed(url: string): Promise<Found[]> {
  const r = await get(url, { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' });
  if (!r.ok) throw new Error(`Feed not found (HTTP ${r.status})`);
  if (!/<(rss|feed|rdf)/i.test(r.text.slice(0, 2000))) throw new Error('This link is not an RSS feed');
  return parseFeed(r.text).map((f: any) => ({ ...f, nigeria: NG_RX.test(f.title) }));
}
async function fromPage(url: string) {
  if (!(await allowed(url))) return { list: [] as Found[], status: 'blocked' };
  const r = await get(url); if (!r.ok) return { list: [] as Found[], status: r.status === 403 ? 'blocked' : 'error', error: `HTTP ${r.status}` };
  const list = pageOpenings(r.text, r.url) as Found[];
  return { list, status: !list.length && looksScriptOnly(r.text) ? 'needs_browser' : 'ok' };
}

// Find a company's careers page (and its hiring system) from its website
async function discover(domain: string) {
  let home: any = null;
  let blocked = false;
  for (const base of [`https://www.${domain}`, `https://${domain}`, `http://www.${domain}`]) {
    try { home = await get(base); if (home.ok) break; if (home.status === 403 || home.status === 429) blocked = true; } catch { home = null; }
  }
  if (!home || !home.ok) {
    // the main site may block automated visitors while its careers site is open
    for (const sub of [`https://careers.${domain}`, `https://jobs.${domain}`]) {
      try {
        const r = await get(sub);
        if (r.ok) { const ats = findAts(r.text, r.url); return ats ? { careers_url: ats.url, ats: ats.ats, status: 'ok' } : { careers_url: r.url, ats: 'page', status: 'ok' }; }
      } catch { /* try next */ }
    }
    return blocked ? { status: 'blocked', error: 'The website blocks automated visitors (HTTP 403). Paste the careers page link.' } : { status: 'unreachable', error: home ? `HTTP ${home.status}` : 'no response' };
  }
  let ats = findAts(home.text, home.url);
  if (ats) return { careers_url: ats.url, ats: ats.ats, status: 'ok' };
  let page = findCareerLink(home.text, home.url, domain);
  if (!page) {
    for (const p of COMMON_PATHS) {
      const u = new URL(p, home.url).href; if (!(await allowed(u))) continue;
      try { const r = await get(u); if (r.ok && /career|job|vacanc|recruit/i.test(r.text.slice(0, 50_000))) { page = r.url; break; } } catch { /* try next */ }
    }
  }
  if (!page) return { status: 'no_careers_page', error: 'No careers link found on the home page' };
  try {
    const r = await get(page);
    if (r.ok) { ats = findAts(r.text, r.url); if (ats) return { careers_url: ats.url, ats: ats.ats, status: 'ok' }; }
  } catch { /* keep the page itself */ }
  return { careers_url: page, ats: 'page', status: 'ok' };
}

async function checkCompany(c: any) {
  const now = new Date().toISOString();
  let info: any = { careers_url: c.careers_url, ats: c.ats, status: 'ok', error: null };
  try {
    if (!c.careers_url || ((c.status === 'unreachable' || c.status === 'no_careers_page' || c.status === 'blocked') && !c.ats)) info = { ...info, ...(await discover(c.domain)) };
    if (info.status !== 'ok') return { company: c, info, found: [] as Found[], ok: false };
    let found: Found[] = [];
    const a = info.ats;
    if (a === 'workday') found = await fromWorkday(info.careers_url);
    else if (a === 'greenhouse') found = await fromGreenhouse(info.careers_url);
    else if (a === 'lever') found = await fromLever(info.careers_url);
    else if (a === 'smartrecruiters') found = await fromSmartRecruiters(info.careers_url);
    else if (a === 'oracle') found = await fromOracle(info.careers_url);
    else if (a === 'feed') found = await fromFeed(info.careers_url);
    else { const p = await fromPage(info.careers_url); found = p.list; info.status = p.status; info.error = (p as any).error || null; }
    const local = /\.ng$/.test(c.domain) || c.sector === 'International programmes' || a === 'feed';
    found = found.filter(f => f.title && INTERN_RX.test(f.title + ' ' + (f.mention ? '' : f.url)) || f.mention)
      .filter(f => f.mention || local || f.nigeria || NG_RX.test(`${f.location} ${f.title}`) || a === 'page');
    return { company: c, info, found, ok: info.status === 'ok' || info.status === 'needs_browser' };
  } catch (e) {
    return { company: c, info: { ...info, status: 'error', error: String((e as Error).message || e).slice(0, 280) }, found: [] as Found[], ok: false };
  }
}

async function save(res: any) {
  const { company: c, info, found, ok } = res, now = new Date().toISOString();
  let added = 0;
  if (ok) {
    const existing: any[] = await rest(`openings?company_id=eq.${c.id}&select=id,found_url,status,gone_at`);
    const byUrl = new Map(existing.map(o => [o.found_url, o]));
    const fresh = found.filter((f: Found) => !byUrl.has(f.url));
    if (fresh.length) {
      const rows = fresh.map((f: Found) => ({ company_id: c.id, title: f.title.slice(0, 300), url: f.url.slice(0, 1000), found_url: f.url.slice(0, 1000), location: (f.location || '').slice(0, 200), source: info.ats || 'page', ...classify(f, c.sector) }));
      await rest('openings?on_conflict=found_url', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify(rows) });
      added = rows.length;
    }
    const seenIds = existing.filter(o => found.some((f: Found) => f.url === o.found_url)).map(o => o.id);
    if (seenIds.length) await rest(`openings?id=in.(${seenIds.join(',')})`, { method: 'PATCH', body: JSON.stringify({ last_seen: now, gone_at: null }) });
    for (const o of existing.filter(o => !seenIds.includes(o.id))) {
      if (!o.gone_at) await rest(`openings?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify({ gone_at: now }) });
      else if (o.status === 'approved' && Date.now() - Date.parse(o.gone_at) > 48 * 3600e3) await rest(`openings?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'closed' }) });
    }
  }
  await rest(`companies?id=eq.${c.id}`, { method: 'PATCH', body: JSON.stringify({
    careers_url: info.careers_url || null, ats: info.ats || null, status: info.status, error: info.error || null,
    last_checked: now, ...(ok ? { last_ok: now, openings_seen: found.length } : {}) }) });
  return added;
}

async function syncList() {
  const r = await get(LIST_URL, { json: true }); if (!r.ok) throw new Error('list ' + r.status);
  const all = JSON.parse(r.text) as string[][];
  // rows with a known careers link also set that link (and its hiring system); the rest keep what the checker found
  const plain = all.filter(x => !x[3]).map(([name, domain, sector]) => ({ name, domain, sector }));
  const linked = all.filter(x => x[3]).map(([name, domain, sector, careers_url]) => ({ name, domain, sector, careers_url, ats: atsOf(careers_url) }));
  for (const rows of [plain, linked])
    for (let i = 0; i < rows.length; i += 250)
      await rest('companies?on_conflict=domain', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(rows.slice(i, i + 250)) });
  const rows = all;
  return rows.length;
}

// Read opening and closing dates from adverts found earlier, so the admin form can suggest them
async function datePass(t0: number) {
  if (Date.now() - t0 > 95_000) return 0;
  const todo: any[] = await rest(`openings?dates_checked=is.null&status=in.(new,approved)&select=id,url,source&order=first_seen.desc&limit=8`);
  let n = 0;
  for (const o of todo) {
    if (Date.now() - t0 > 125_000) break;
    let d: any = { opens: null, closes: null, hint: null }, applyUrl: string | null = null;
    try {
      const w = o.source === 'workday' ? parseWorkday(o.url) : null;
      if (w && o.url.startsWith(w.base + '/')) {
        const r = await get(`https://${w.host}/wday/cxs/${w.tenant}/${w.site}${o.url.slice(w.base.length)}`, { json: true });
        if (r.ok) { const j = JSON.parse(r.text).jobPostingInfo || {}; d = extractDates(j.jobDescription || '');
          if (!d.closes && /^\d{4}-\d{2}-\d{2}/.test(j.endDate || '')) d.closes = j.endDate.slice(0, 10);
          if (!d.opens && /^\d{4}-\d{2}-\d{2}/.test(j.startDate || '')) d.opens = j.startDate.slice(0, 10); }
      } else if (await allowed(o.url)) {
        const r = await get(o.url); if (r.ok) { d = extractDates(r.text); if (o.source === 'feed') applyUrl = findApplyLink(r.text, r.url); }
      }
    } catch { /* leave the dates empty */ }
    await rest(`openings?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify({ auto_opens: d.opens, auto_closes: d.closes, date_hint: d.hint, auto_url: applyUrl, dates_checked: new Date().toISOString() }) });
    n++;
  }
  return n;
}

Deno.serve(async (req) => {
  const cfg = await rest(`checker_config?key=eq.run_key&select=value`);
  if (!cfg?.[0] || req.headers.get('x-run-key') !== cfg[0].value) return new Response('Forbidden', { status: 403 });
  const t0 = Date.now(), body = await req.json().catch(() => ({}));
  // one run at a time
  const recent = await rest(`checker_runs?finished_at=is.null&started_at=gt.${q(new Date(Date.now() - 4 * 60e3).toISOString())}&select=id`);
  if (recent?.length) return Response.json({ skipped: 'another run is in progress' });
  const [run] = await rest('checker_runs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ note: body.action || 'batch' }) });
  const summary: any = { run: run.id, checked: 0, found: 0, new_openings: 0, errors: 0, statuses: {} };
  try {
    if (body.action === 'sync' || (await rest('companies?select=id&limit=1')).length === 0) summary.synced = await syncList();
    const due = await rest(`companies?active=eq.true&select=id,name,domain,sector,careers_url,ats,status&order=last_checked.asc.nullsfirst&limit=${BATCH}`);
    let i = 0;
    const worker = async () => {
      while (i < due.length && Date.now() - t0 < BUDGET_MS) {
        const c = due[i++];
        const res = await checkCompany(c);
        try { summary.new_openings += await save(res); } catch (e) { summary.errors++; console.error('save', c.domain, String(e)); }
        summary.checked++; summary.found += res.found.length; if (!res.ok) summary.errors++;
        summary.statuses[res.info.status] = (summary.statuses[res.info.status] || 0) + 1;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    summary.dated = await datePass(t0);
  } catch (e) { summary.fatal = String(e); }
  await rest(`checker_runs?id=eq.${run.id}`, { method: 'PATCH', body: JSON.stringify({ finished_at: new Date().toISOString(), checked: summary.checked, found: summary.found, new_openings: summary.new_openings, errors: summary.errors, note: JSON.stringify(summary.statuses).slice(0, 300) }) });
  console.log('GETIN_RUN ' + JSON.stringify({ ...summary, ms: Date.now() - t0 }));
  return Response.json(summary);
});

