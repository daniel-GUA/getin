// GetIN career-page checker. Runs every few minutes from pg_cron and checks a batch of companies.
import { UA, INTERN_RX, NG_RX, COMMON_PATHS, findAts, findCareerLink, pageOpenings, looksScriptOnly, parseWorkday, classify, atsOf, parseFeed, extractDates, findApplyLink, workdayJobApi, boardOf, confirmPage, findAdvertLink, titleMatch } from './core.js';

const SB_URL = Deno.env.get('SUPABASE_URL')!;
const LIST_URL = 'https://daniel-gua.github.io/getin/data/companies.json';
const BATCH = 30, PARALLEL = 6, BUDGET_MS = 110_000, MAIN_MS = 60_000;
// Hard stop for every web request in a run, so the run always finishes before the server's 150-second limit.
let DEADLINE = Date.now() + 120_000;
import { H, allowedCaller } from './env.ts';

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { ...init, headers: { ...H, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const q = encodeURIComponent;

type GetOpts = { method?: string; body?: string; json?: boolean; accept?: string };
async function get1(url: string, opts: GetOpts, ms: number) {
  const left = DEADLINE - Date.now(); if (left < 1500) throw new Error('run time used up');
  ms = Math.min(ms, left);
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { method: opts.method || 'GET', body: opts.body, redirect: 'follow', signal: ac.signal,
      headers: { 'User-Agent': UA, Accept: opts.accept || (opts.json ? 'application/json' : 'text/html,application/xhtml+xml'), 'Accept-Language': 'en-GB,en;q=0.9', ...(opts.body ? { 'Content-Type': 'application/json' } : {}) } });
    const text = (await r.text()).slice(0, 800_000);
    return { ok: r.ok, status: r.status, url: r.url || url, text };
  } finally { clearTimeout(t); }
}
// Slow sites get a second, longer try. Sites whose security certificate the checker can't verify get the plain http page.
async function get(url: string, opts: GetOpts = {}) {
  try { return await get1(url, opts, 15_000); }
  catch (e) {
    const m = String((e as Error)?.message || e);
    if (!/abort|timed out|connect|tls|certificate|error sending request|reset|closed/i.test(m)) throw e;
    if (DEADLINE - Date.now() < 20_000) throw e;
    await new Promise((res) => setTimeout(res, 1000));
    try { return await get1(url, opts, 15_000); }
    catch (e2) {
      if (url.startsWith('https://') && !opts.body && DEADLINE - Date.now() > 15_000) { try { return await get1('http://' + url.slice(8), opts, 10_000); } catch { /* keep the first error */ } }
      throw e2;
    }
  }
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
  const gu = new URL(url), board = gu.searchParams.get('for') || gu.pathname.split('/').filter(Boolean).filter(p => p !== 'embed')[0]; if (!board) return [];
  const r = await get(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs`, { json: true }); if (!r.ok) throw new Error('Greenhouse board not found');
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
    found = found.filter(f => f.title && (INTERN_RX.test(f.title + ' ' + (f.mention ? '' : f.url)) || (a !== 'page' && a !== 'feed' && /\bgraduates?\b/i.test(f.title))) || f.mention)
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

// Search a company's job board for the advert a post was about
async function searchBoard(ats: { ats: string; url: string }, postTitle: string) {
  let list: Found[] = [];
  try {
    if (ats.ats === 'workday') list = await fromWorkday(ats.url);
    else if (ats.ats === 'greenhouse') list = await fromGreenhouse(ats.url);
    else if (ats.ats === 'lever') list = await fromLever(ats.url);
    else if (ats.ats === 'smartrecruiters') list = await fromSmartRecruiters(ats.url);
  } catch { return null; }
  let host = ''; try { host = new URL(ats.url).hostname.split('.')[0]; } catch { /* none */ }
  const scored = list.map(f => ({ url: f.url, m: titleMatch(f.title, postTitle, [host]) })).filter(f => f.m >= 0.5).sort((a, b) => b.m - a.m);
  return scored.length && (scored.length === 1 || scored[0].m > scored[1].m) ? scored[0].url : null;
}

// Open the company's own page behind a link and confirm the advert: still up, its title, place and dates
async function confirmLink(url: string, postTitle: string, depth = 0): Promise<any> {
  const out: any = { link_status: 'unchecked', link_title: null, link_location: null, opens: null, closes: null, hint: null };
  const w = workdayJobApi(url);
  if (w) {
    let r: any = null;
    for (let i = 0; i < 2; i++) {
      try { r = await get(w.api, { json: true }); } catch { r = { ok: false, status: 0, text: '' }; }
      if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) break;
      await new Promise((res) => setTimeout(res, 2000));
    }
    // Workday answers 4xx (not only 404) once an advert is taken down
    if (r.status >= 400 && r.status < 500 && r.status !== 429) return { ...out, link_status: 'gone' };
    if (!r.ok) {
      // the API can refuse a busy caller; the public advert page still shows whether it is up
      try { const p = await get(url); if (p.ok && !/page you are looking for doesn|job posting is no longer/i.test(p.text)) return { ...out, link_status: 'live_unsure' }; } catch { /* fall through */ }
      return { ...out, link_status: 'error', error: `HTTP ${r.status}` };
    }
    const j = JSON.parse(r.text).jobPostingInfo || {}, d = extractDates(j.jobDescription || '');
    out.link_status = j.canApply === false || j.posted === false ? 'closed' : 'live';
    out.link_title = (j.title || '').slice(0, 200) || null; out.link_location = (j.location || j.jobRequisitionLocation?.descriptor || '').slice(0, 200) || null;
    out.closes = d.closes || (/^\d{4}-\d{2}-\d{2}/.test(j.endDate || '') ? j.endDate.slice(0, 10) : null);
    out.opens = d.opens || (/^\d{4}-\d{2}-\d{2}/.test(j.startDate || '') ? j.startDate.slice(0, 10) : null);
    out.hint = d.hint; out.org = JSON.parse(r.text).hiringOrganization?.name || null;
    return out;
  }
  if (!(await allowed(url))) return { ...out, link_status: 'blocked' };
  const r = await get(url);
  if (r.status === 404 || r.status === 410) return { ...out, link_status: 'gone' };
  if (r.status === 403 || r.status === 429) return { ...out, link_status: 'blocked' };
  if (!r.ok) return { ...out, link_status: 'error' };
  const c = confirmPage(r.text, postTitle, r.url), d = extractDates(r.text);
  if (depth === 0 && (c.state === 'generic' || c.state === 'partial')) {
    // a general careers page: look for the advert on it, or in the job board it links to
    let adv = findAdvertLink(r.text, r.url, postTitle), board: any = null;
    if (!adv) { board = findAts(r.text, r.url); if (board && ['workday', 'greenhouse', 'lever', 'smartrecruiters'].includes(board.ats)) adv = await searchBoard(board, postTitle); }
    if (adv) {
      const c2 = await confirmLink(adv, postTitle, 1);
      if (c2.link_status === 'live' || c2.link_status === 'live_unsure' || c2.link_status === 'closed') return { ...c2, found: adv, board: board?.url || null };
    }
    if (board) out.board = board.url;
  }
  return { ...out, link_status: c.state === 'partial' ? 'live_unsure' : c.state, link_title: c.title || null, opens: d.opens, closes: d.closes, hint: d.hint };
}

// A job board link (Workday, Greenhouse, Lever, SmartRecruiters) that GetIN doesn't watch yet: add it to the watch list
async function watchBoard(link: string, org: string | null) {
  const b = boardOf(link); if (!b) return false;
  const host = new URL(b.url).hostname, slug = b.url.split('/').pop() || '';
  const have: any[] = await rest(`companies?careers_url=ilike.${q('*' + (b.ats === 'workday' ? host : slug) + '*')}&select=id,careers_url&limit=20`);
  if (have.some(c => (boardOf(c.careers_url)?.key || '') === b.key)) return false;
  const name = (org || b.name.replace(/[-_]+/g, ' ').replace(/\b\w/g, m => m.toUpperCase())).slice(0, 120);
  await rest('companies?on_conflict=domain', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify([{ name, domain: (b.ats === 'workday' ? host : b.key).toLowerCase(), sector: 'Found via opportunity sites', careers_url: b.url, ats: b.ats, status: 'new' }]) });
  return true;
}

// Read dates (and for opportunity-site posts, the official apply link) from adverts found earlier
async function datePass(t0: number) {
  if (Date.now() - t0 > 95_000) return 0;
  const todo: any[] = await rest(`openings?dates_checked=is.null&status=in.(new,approved)&select=id,url,source,title&order=first_seen.desc&limit=8`);
  let n = 0;
  for (const o of todo) {
    if (Date.now() - t0 > 122_000) break;
    let d: any = { opens: null, closes: null, hint: null }, applyUrl: string | null = null, link: any = {};
    try {
      if (workdayJobApi(o.url)) { const c = await confirmLink(o.url, o.title); d = c; link = { link_status: c.link_status, link_title: c.link_title, link_location: c.link_location, link_checked: new Date().toISOString() }; }
      else if (await allowed(o.url)) {
        const r = await get(o.url);
        if (r.ok) {
          d = extractDates(r.text);
          if (o.source === 'feed') {
            applyUrl = findApplyLink(r.text, r.url);
            if (applyUrl) {
              // confirm on the company's own page; its dates win over the blog's
              const c = await confirmLink(applyUrl, o.title);
              link = { link_status: c.link_status, link_title: c.link_title, link_location: c.link_location, link_checked: new Date().toISOString() };
              if (c.found) applyUrl = String(c.found).slice(0, 1000);
              if (c.closes || c.opens) d = { opens: c.opens || d.opens, closes: c.closes || d.closes, hint: c.hint ? 'Company page: ' + c.hint : d.hint };
              try { await watchBoard(applyUrl, c.org); if (c.board) await watchBoard(c.board, null); } catch { /* already watched */ }
            }
          }
        }
      }
    } catch { /* leave the dates empty */ }
    await rest(`openings?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify({ auto_opens: d.opens, auto_closes: d.closes, date_hint: d.hint ? String(d.hint).slice(0, 220) : null, auto_url: applyUrl, dates_checked: new Date().toISOString(), ...link }) });
    n++;
  }
  return n;
}

// Every day, re-open the link of each live opening, so admins hear when an advert is taken down or closes
async function recheckPass(t0: number) {
  if (Date.now() - t0 > 110_000) return 0;
  const since = new Date(Date.now() - 24 * 3600e3).toISOString();
  const todo: any[] = await rest(`openings?status=eq.approved&or=(link_checked.is.null,link_checked.lt.${q(since)})&select=id,url,title,link_status&order=link_checked.asc.nullsfirst&limit=4`);
  let n = 0;
  for (const o of todo) {
    if (Date.now() - t0 > 125_000) break;
    let c: any = { link_status: 'error' };
    try { c = await confirmLink(o.url, o.title); } catch { /* keep error */ }
    // one failed attempt is not proof the advert is gone: keep the last good result and try again tomorrow
    if (c.link_status === 'error' && /^(live|live_unsure|closed)$/.test(o.link_status || '')) c = { link_status: o.link_status, keep: true };
    await rest(`openings?id=eq.${o.id}`, { method: 'PATCH', body: JSON.stringify(c.keep ? { link_checked: new Date().toISOString() } : { link_status: c.link_status, link_title: c.link_title || null, link_location: c.link_location || null, link_checked: new Date().toISOString() }) });
    n++;
  }
  return n;
}


// ---- Published HR / recruitment emails ----
// Only addresses a company publishes on its own website, on its own domain, and only role addresses
// (careers@, recruitment@, hr@ ...). Never named staff, never guessed. Saved hidden for a team member to check.
const GEN = /^(info|contact|contactus|enquir(y|ies)|inquir(y|ies)|hello|mail|office|admin)([._-][a-z0-9]+)?$/i;
const ROLE = /^(hr|hrm|hrd|humanresources?|human[._-]?resources?|careers?|career[._-]?opportunities|recruit(ment|ing|er|ers)?|talent([._-]?acquisition)?|jobs?|vacanc(y|ies)|siwes|it[._-]?students?|industrial[._-]?training|interns?(hips?)?|graduates?|graduate[._-]?trainees?|resourcing|hiring|employment|people([._-]?team)?|cv|apply|applications?)([._-][a-z0-9]+)?$/i;
function rootLabel(host: string) {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.');
  // drop public suffixes like com.ng, co.uk, gov.ng, org.ng
  while (parts.length > 2 && /^(com|co|org|gov|edu|net|ac|ltd|plc)$/.test(parts[parts.length - 2])) parts.splice(parts.length - 2, 1);
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0];
}
function emailsIn(html: string, domain: string) {
  const t = html.replace(/&#64;|&#x40;|%40/gi, '@').replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, '@').replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, '.');
  const want = rootLabel(domain), out = new Map<string, string>();
  for (const m of t.matchAll(/[A-Za-z0-9._%+-]{2,40}@[A-Za-z0-9.-]+\.[A-Za-z]{2,10}/g)) {
    const e = m[0].toLowerCase().replace(/\.+$/, ''); const [local, host] = e.split('@');
    if (/\.(png|jpe?g|gif|svg|webp)$/.test(host)) continue;
    if (rootLabel(host) !== want) continue;          // must be the company's own domain
    if (!ROLE.test(local)) { if (GEN.test(local) && !out.has(e)) out.set(e, 'general'); continue; } // role address only; general inbox kept as a fallback
    out.set(e, /siwes|intern|industrial|it[._-]?stud|graduate/.test(local) ? 'siwes' : /recruit|career|talent|job|vacanc|hiring|apply|application|cv|resourcing|employment/.test(local) ? 'careers' : 'hr');
  }
  return out;
}
async function findContacts(c: any) {
  const dom = String(c.domain || '').replace(/^www\./, '');
  if (!dom || /\.(jobs)$/.test(dom)) return [];
  const want = rootLabel(dom);
  const queue: string[] = [...new Set([c.ats === 'page' || !c.ats ? c.careers_url : null, `https://${dom}/careers`, `https://${dom}/`, `https://${dom}/contact-us`, `https://${dom}/contact`].filter(Boolean))] as string[];
  const seen = new Set<string>(), found: { email: string; kind: string; url: string }[] = [];
  let fetches = 0;
  while (queue.length && fetches < 11) {
    const u = queue.shift()!; if (seen.has(u)) continue; seen.add(u);
    if (Date.now() - DEADLINE > -25_000) break;
    try {
      if (!(await allowed(u))) continue;
      fetches++;
      const r = await get1(u, {}, 7_000); if (!r.ok) continue;
      for (const [email, kind] of emailsIn(r.text, dom)) if (!found.some((f) => f.email === email)) found.push({ email, kind, url: r.url || u });
      if (found.some((f) => f.kind === 'careers' || f.kind === 'siwes' || f.kind === 'hr')) break;
      // follow links on the company's own site that look like job, vacancy, SIWES or HR pages
      const base = r.url || u, links: string[] = [];
      for (const m of r.text.matchAll(/href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]{0,120}?)<\/a>/gi)) {
        const label = m[2].replace(/<[^>]+>/g, ' '), href = m[1];
        if (!/career|vacanc|recruit|job|siwes|intern|industrial|join[-_ ]?us|work[-_ ]?with[-_ ]?us|human[-_ ]?resource|\bhr\b|graduate|opportunit/i.test(href + ' ' + label)) continue;
        try { const abs = new URL(href, base); if (!/^https?:$/.test(abs.protocol) || rootLabel(abs.hostname) !== want || /\.(pdf|docx?|jpe?g|png)$/i.test(abs.pathname)) continue; links.push(abs.href.replace(/#.*$/, '')); } catch { /* bad link */ }
      }
      for (const l of links.slice(0, 6)) if (!seen.has(l) && !queue.includes(l)) queue.splice(0, 0, l);
    } catch { /* next page */ }
  }
  const best = found.filter((f) => f.kind !== 'general');
  return (best.length ? best : found.filter((f) => f.kind === 'general').slice(0, 1)).slice(0, 3);
}
async function contactPass(t0: number, limit = 8, startBy = 80_000, stopAt = 92_000) {
  let n = 0, saved = 0;
  if (Date.now() - t0 > startBy) return { n, saved };
  const due = await rest(`companies?active=eq.true&domain=not.is.null&contact_checked=is.null&select=id,name,domain,careers_url,ats&order=contact_priority.desc,id.asc&limit=${limit}`);
  await Promise.all(due.map(async (c: any) => {
    if (Date.now() - t0 > stopAt) return;
    const list = await findContacts(c); n++;
    for (const f of list) {
      const day = new Date().toISOString().slice(0, 10);
      try {
        await rest('company_contacts', { method: 'POST', body: JSON.stringify([{ company: c.name, company_id: c.id, email: f.email, url: f.url, kind: f.kind === 'siwes' ? 'careers' : f.kind, is_public: false, source: 'Auto: company website', note: `Found on ${f.url} on ${day}${f.kind === 'siwes' ? ' (SIWES / internship address)' : f.kind === 'general' ? ' (general inbox: no HR address published; ask them to forward to HR)' : ''}. Check the page, then publish.` }]) });
        saved++;
      } catch (e) { console.error('contact save', c.domain, String(e)); }
    }
    await rest(`companies?id=eq.${c.id}`, { method: 'PATCH', body: JSON.stringify({ contact_checked: new Date().toISOString() }) });
  }));
  return { n, saved };
}

Deno.serve(async (req) => {
  if (!(await allowedCaller(req, rest))) return new Response('Forbidden', { status: 403 });
  const t0 = Date.now(), body = await req.json().catch(() => ({}));
  DEADLINE = t0 + 120_000;
  if (body.action === 'contacts') { const r = await contactPass(t0, 24, 5_000, 100_000); console.log('GETIN_CONTACTS ' + JSON.stringify(r)); return Response.json(r); }
  // one run at a time
  const recent = await rest(`checker_runs?finished_at=is.null&started_at=gt.${q(new Date(Date.now() - 4 * 60e3).toISOString())}&select=id`);
  if (recent?.length) return Response.json({ skipped: 'another run is in progress' });
  const [run] = await rest('checker_runs', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ note: body.action || 'batch' }) });
  const summary: any = { run: run.id, checked: 0, found: 0, new_openings: 0, errors: 0, statuses: {} };
  try {
    if (body.action === 'sync' || (await rest('companies?select=id&limit=1')).length === 0) summary.synced = await syncList();
    const due = await rest(`companies?active=eq.true&contact_only=is.false&select=id,name,domain,sector,careers_url,ats,status&order=last_checked.asc.nullsfirst&limit=${BATCH}`);
    let i = 0;
    const worker = async () => {
      while (i < due.length && Date.now() - t0 < MAIN_MS) {
        const c = due[i++];
        const res = await checkCompany(c);
        try { summary.new_openings += await save(res); } catch (e) { summary.errors++; console.error('save', c.domain, String(e)); }
        summary.checked++; summary.found += res.found.length; if (!res.ok) summary.errors++;
        summary.statuses[res.info.status] = (summary.statuses[res.info.status] || 0) + 1;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    summary.contacts = await contactPass(t0);
    summary.dated = await datePass(t0);
    summary.rechecked = await recheckPass(t0);
  } catch (e) { summary.fatal = String(e); }
  await rest(`checker_runs?id=eq.${run.id}`, { method: 'PATCH', body: JSON.stringify({ finished_at: new Date().toISOString(), checked: summary.checked, found: summary.found, new_openings: summary.new_openings, errors: summary.errors, note: JSON.stringify(summary.statuses).slice(0, 300) }) });
  console.log('GETIN_RUN ' + JSON.stringify({ ...summary, ms: Date.now() - t0 }));
  return Response.json(summary);
});

