// GetIN career-page checker: shared logic (runs in Supabase Edge Functions and in local tests)
export const UA = 'GetIN-careers-checker/1.0 (+https://daniel-gua.github.io/getin/; internships for Nigerian engineering students)';
export const INTERN_RX = /\b(intern(ship)?s?|siwes|industrial (training|attachment)|it placement|placement student|graduate (trainee|programme|program|scheme|engineer)|trainee engineer|early careers?|student (programme|program|placement)|apprentice(ship)?|nysc|youth corps|young graduate|vacation (work|student|scheme)|co-?op)\b/i;
export const ENG_RX = /\b(engineer(ing)?|mechanical|electrical|electronics?|chemical|civil|structural|petroleum|process|automation|instrument(ation)?|maintenance|operations|technical|technician|field|drilling|production|reservoir|subsurface|geolog|geophysic|facilities|mechatronic|biomedical|metallurg|materials|manufactur|quality|hse|safety|software|data|computer|it\b|ict|network|telecom|power|energy|renewable|solar|project|construction|survey|plant|robotic|systems?)/i;
export const NG_RX = /\b(remote[\s,:/()–-]{1,5}(?:nigeria|africa|emea|worldwide|anywhere|global|international)|(?:nigeria|africa|emea|worldwide|anywhere)[\s,:/()–-]{1,5}remote|work from anywhere|nigeria|lagos|abuja|port[- ]harcourt|warri|onne|bonny|ibadan|kano|kaduna|enugu|benin city|calabar|uyo|ilorin|abeokuta|ota|ikeja|lekki|victoria island|apapa|eket|escravos|qua iboe|akwa ibom|rivers state|delta state|ogun|oyo)\b/i;
export const ATS = [
  ['workday', /https?:\/\/[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com\/[^\s"'<>]*/i],
  ['greenhouse', /https?:\/\/(boards|job-boards)\.(eu\.)?greenhouse\.io\/(embed\/job_board\?for=)?[a-z0-9_-]+/i],
  ['lever', /https?:\/\/jobs\.(eu\.)?lever\.co\/[a-z0-9_-]+/i],
  ['smartrecruiters', /https?:\/\/(careers|jobs)\.smartrecruiters\.com\/[a-z0-9_-]+/i],
  ['successfactors', /https?:\/\/[a-z0-9.-]*(successfactors\.(com|eu)|sapsf\.(com|eu))\/[^\s"'<>]*/i],
  ['taleo', /https?:\/\/[a-z0-9.-]+\.taleo\.net\/[^\s"'<>]*/i],
  ['oracle', /https?:\/\/[a-z0-9.-]+\.oraclecloud\.com\/hcmUI\/CandidateExperience[^\s"'<>]*/i],
  ['icims', /https?:\/\/[a-z0-9.-]+\.icims\.com\/[^\s"'<>]*/i],
  ['workable', /https?:\/\/apply\.workable\.com\/[a-z0-9_-]+/i],
  ['bamboohr', /https?:\/\/[a-z0-9-]+\.bamboohr\.com\/careers/i],
  ['recruitee', /https?:\/\/[a-z0-9-]+\.recruitee\.com/i],
  ['teamtailor', /https?:\/\/[a-z0-9-]+\.teamtailor\.com/i],
  ['zoho', /https?:\/\/[a-z0-9-]+\.zohorecruit\.(com|eu)\/[^\s"'<>]*/i],
  ['jobvite', /https?:\/\/jobs\.jobvite\.com\/[a-z0-9_-]+/i],
  ['eightfold', /https?:\/\/[a-z0-9-]+\.eightfold\.ai\/careers[^\s"'<>]*/i],
  ['breezy', /https?:\/\/[a-z0-9-]+\.breezy\.hr/i],
];
const CAREER_LINK_RX = /(careers?|jobs?|vacanc|opportunit|join[- ]?(us|our[- ]team|the[- ]team)|work[- ]with[- ]us|work[- ]at|recruit|talent|internships?)/i;
export const COMMON_PATHS = ['/careers', '/career', '/jobs', '/careers/', '/en/careers', '/about/careers', '/about-us/careers', '/join-us', '/work-with-us', '/vacancies', '/careers.html', '/career.html'];

const decode = s => s.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&#x2F;/g, '/').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
export const clean = s => decode(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export function links(html, base) {
  const out = [];
  const rx = /<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = rx.exec(html)) && out.length < 3000) {
    let href = decode(m[1].trim());
    if (/^(mailto:|tel:|javascript:)/i.test(href)) continue;
    try { href = new URL(href, base).href; } catch { continue; }
    out.push({ href, text: clean(m[2]).slice(0, 300) });
  }
  return out;
}

export function findAts(html, base) {
  const absolute = html + ' ' + links(html, base).map(l => l.href).join(' ');
  for (const [name, rx] of ATS) {
    const m = absolute.match(rx);
    if (m) return { ats: name, url: m[0].replace(/["'<>\\].*$/, '').replace(/&amp;/g, '&') };
  }
  return null;
}

export function findCareerLink(html, base, domain) {
  const ls = links(html, base);
  const host = h => { try { return new URL(h).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const own = ls.filter(l => { const h = host(l.href); return h === domain || h.endsWith('.' + domain) || h.endsWith(domain.split('.').slice(-2).join('.')); });
  const score = l => (CAREER_LINK_RX.test(l.text) ? 2 : 0) + (CAREER_LINK_RX.test(new URL(l.href).pathname) ? 2 : 0) + (/career/i.test(l.text + l.href) ? 1 : 0) - (/(blog|news|press|media|investor|story|stories|article|event)/i.test(new URL(l.href).pathname) ? 10 : 0);
  const best = own.map(l => [score(l), l]).filter(x => x[0] >= 2).sort((a, b) => b[0] - a[0])[0];
  return best ? best[1].href : null;
}

// Openings found on an ordinary careers page
export function pageOpenings(html, pageUrl) {
  const out = [], seen = new Set();
  for (const l of links(html, pageUrl)) {
    const t = l.text;
    if (!t || t.length < 6 || t.length > 200) continue;
    if (!INTERN_RX.test(t) && !INTERN_RX.test(decodeURIComponent(new URL(l.href).pathname.replace(/[-_/]/g, ' ')))) continue;
    if (/(policy|privacy|cookie|terms|blog|news|story|stories|faq|login|sign in|register)/i.test(t)) continue;
    if (seen.has(l.href)) continue; seen.add(l.href);
    out.push({ title: t, url: l.href, location: '' });
  }
  if (!out.length) {
    // The page talks about internships but has no separate link: note it once
    const text = clean(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' '));
    const m = text.match(new RegExp('[^.]{0,120}' + INTERN_RX.source + '[^.]{0,160}', 'i'));
    if (m && !/(cookie|privacy)/i.test(m[0])) out.push({ title: ('Careers page mentions: ' + m[0].trim()).slice(0, 280), url: pageUrl + '#getin-mention', location: '', mention: true });
  }
  return out.slice(0, 25);
}

export function looksScriptOnly(html) {
  const body = clean(html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' '));
  return body.length < 400 && /<script/i.test(html);
}

export function parseWorkday(url) {
  const u = new URL(url), tenant = u.hostname.split('.')[0];
  const parts = u.pathname.split('/').filter(Boolean).filter(p => !/^[a-z]{2}-[A-Z]{2}$/.test(p));
  const site = parts[0] && !['job', 'details', 'wday'].includes(parts[0]) ? parts[0] : null;
  return site ? { host: u.hostname, tenant, site, base: `https://${u.hostname}/${site}` } : null;
}

export function atsOf(url) { if (/\/feed\/?$|\/rss\/?$|\.xml$|[?&]feed=/i.test(url)) return 'feed'; for (const [name, rx] of ATS) if (rx.test(url)) return name; return 'page'; }

// RSS or Atom feed from an opportunity site: newest posts with title, link and date
export function parseFeed(xml, maxAgeDays = 45) {
  const out = [], now = Date.now();
  const tag = (blk, t) => { const m = blk.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`, 'i')); return m ? clean(m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')) : ''; };
  for (const m of xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
    const b = m[0];
    let link = tag(b, 'link'); if (!link) { const h = b.match(/<link[^>]*href=["']([^"']+)["']/i); link = h ? h[1] : ''; }
    const title = tag(b, 'title'), date = Date.parse(tag(b, 'pubDate') || tag(b, 'published') || tag(b, 'updated') || '');
    if (!title || !link) continue;
    if (date && now - date > maxAgeDays * 864e5) continue;
    out.push({ title: title.slice(0, 280), url: link, location: '', date: date ? new Date(date).toISOString() : null });
  }
  return out;
}

export function classify(o, sector) {
  const blob = `${o.title} ${o.location || ''}`;
  return { engineering: ENG_RX.test(blob), in_nigeria: NG_RX.test(blob) || !!o.nigeria };
}


// Read opening and closing dates from an advert. Returns { opens, closes, hint } (YYYY-MM-DD) or nulls.
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_RX = new RegExp([
  `(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?[\\s,.-]+${MON}[\\s,.-]+(\\d{4})`,      // 31st January, 2027
  `${MON}[\\s.]+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})`,                        // January 31, 2027
  `(\\d{4})-(\\d{2})-(\\d{2})`,                                                   // 2027-01-31
  `(\\d{1,2})[/.](\\d{1,2})[/.](\\d{4})`,                                         // 31/01/2027 (day first)
].join('|'), 'gi');
function toIso(y, m, d) { const t = new Date(Date.UTC(+y, +m, +d)); return t.getUTCMonth() === +m && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : null; }
function parseOne(m) {
  if (m[1]) return toIso(m[3], MONTHS[m[2].slice(0, 4).toLowerCase().replace(/(sept?).*/, '$1')] ?? MONTHS[m[2].slice(0, 3).toLowerCase()], m[1]);
  if (m[4]) return toIso(m[6], MONTHS[m[4].slice(0, 3).toLowerCase()], m[5]);
  if (m[7]) return toIso(m[7], +m[8] - 1, m[9]);
  if (m[10]) return +m[11] <= 12 ? toIso(m[12], +m[11] - 1, m[10]) : null;
  return null;
}
const CLOSE_RX = /(closing date|deadline|close[sd]?\b|closes on|apply (?:by|before|on or before)|applications? (?:will )?(?:close|end)|last date|end date|valid (?:through|until|till)|not later than|on or before)/i;
const OPEN_RX = /(opening date|opens?\b|opened on|applications? (?:are )?open|posted(?: on)?|date posted|published)/i;
export function extractDates(html, now = new Date()) {
  const out = { opens: null, closes: null, hint: null }; let hc = null, ho = null;
  const lo = new Date(now.getTime() - 365 * 864e5).toISOString().slice(0, 10), hi = new Date(now.getTime() + 2 * 365 * 864e5).toISOString().slice(0, 10);
  const ok = d => d && d >= lo && d <= hi;
  // 1. schema.org JobPosting data, when the site provides it
  for (const m of String(html || '').matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = x => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) return x.forEach(walk); if (x['@graph']) walk(x['@graph']);
        if (/JobPosting/i.test(String(x['@type']))) { const c = String(x.validThrough || '').slice(0, 10), o = String(x.datePosted || '').slice(0, 10);
          if (!out.closes && /^\d{4}-\d{2}-\d{2}$/.test(c) && ok(c)) out.closes = c; if (!out.opens && /^\d{4}-\d{2}-\d{2}$/.test(o) && ok(o)) out.opens = o; } };
      walk(JSON.parse(m[1]));
    } catch { /* not JSON */ }
  }
  // 2. dates written in the advert, next to words like "closing date" or "applications open"
  const text = clean(String(html || '').replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' '));
  for (const m of text.matchAll(DATE_RX)) {
    const d = parseOne(m); if (!ok(d)) continue;
    const before = text.slice(Math.max(0, m.index - 90), m.index), around = text.slice(Math.max(0, m.index - 70), m.index + m[0].length).trim();
    const near = s => { const all = [...before.matchAll(new RegExp(s.source, 'gi'))]; return all.length ? before.length - all[all.length - 1].index : 999; };
    const dc = near(CLOSE_RX), dopen = near(OPEN_RX);
    if (dc < 999 && dc <= dopen && !out.closes) { out.closes = d; hc = around; }
    else if (dopen < 999 && dopen < dc && !out.opens) { out.opens = d; ho = around; }
  }
  if (out.opens && out.closes && out.opens > out.closes) { out.opens = null; ho = null; }
  out.hint = hc || ho;
  if (out.hint) out.hint = out.hint.slice(0, 200);
  return out;
}

// In a post on an opportunity site, find the link to the company's own advert or application page
const SKIP_HOST_RX = /(facebook|twitter|x\.com|linkedin\.com\/(sharing|shareArticle)|whatsapp|wa\.me|t\.me|telegram|instagram|youtube|youtu\.be|tiktok|pinterest|reddit|google\.(com|ng)\/(search|url)|gravatar|wordpress\.(com|org)|wp\.me|feedburner|addtoany|sharethis|disqus|bit\.ly\/?$)/i;
export function findApplyLink(html, pageUrl) {
  let own = ''; try { own = new URL(pageUrl).hostname.replace(/^www\./, ''); } catch { return null; }
  const body = String(html || '').replace(/<(header|nav|footer|aside|script|style|noscript)[\s\S]*?<\/\1>/gi, ' ');
  const L = links(body, pageUrl).filter(l => { try { const u = new URL(l.href); const h = u.hostname.replace(/^www\./, '');
    return /^https?:$/.test(u.protocol) && h !== own && !h.endsWith('.' + own) && !SKIP_HOST_RX.test(l.href) && !/smartyacad|dixcoverhub|opportunitiesforafricans|icanstudent|youthhubafrica|myschoolgist|jobberman\.com\/blog/i.test(h); } catch { return false; } });
  const score = l => (/\b(apply|application|register|official|portal|click here|link|here|submit|website|careers?)\b/i.test(l.text) ? 3 : 0) + (/apply|career|job|recruit|vacanc|intern|forms\.|workday|greenhouse|lever|smartrecruiters|oraclecloud|forms\.gle|docs\.google\.com\/forms|typeform|jotform/i.test(l.href) ? 2 : 0);
  const best = L.map(l => [score(l), l]).filter(x => x[0] >= 2).sort((a, b) => b[0] - a[0])[0];
  return best ? best[1].href.slice(0, 1000) : null;
}

// Workday advert link -> its details API
export function workdayJobApi(url) {
  try {
    const u = new URL(url); if (!/\.myworkdayjobs\.com$/i.test(u.hostname)) return null;
    const parts = u.pathname.split('/').filter(Boolean).filter(p => !/^[a-z]{2}-[A-Z]{2}$/.test(p));
    const i = parts.indexOf('job'); if (i < 1) return null;
    const tenant = u.hostname.split('.')[0], site = parts[0];
    return { api: `https://${u.hostname}/wday/cxs/${tenant}/${site}/${parts.slice(i).join('/')}`, board: `https://${u.hostname}/${site}`, host: u.hostname, tenant };
  } catch { return null; }
}

// Base board link for hiring systems the checker can read, so the company can be watched directly
export function boardOf(url) {
  try {
    const u = new URL(url), p = u.pathname.split('/').filter(Boolean), h = u.hostname.toLowerCase();
    const w = workdayJobApi(url); if (w) return { ats: 'workday', url: w.board, key: w.board.toLowerCase(), name: w.tenant };
    if (/\.myworkdayjobs\.com$/.test(h)) { const s = p.filter(x => !/^[a-z]{2}-[A-Z]{2}$/.test(x))[0]; return s ? { ats: 'workday', url: `https://${h}/${s}`, key: `https://${h}/${s}`.toLowerCase(), name: h.split('.')[0] } : null; }
    if (/(^|\.)greenhouse\.io$/.test(h)) { const t = u.searchParams.get('for') || p.filter(x => x !== 'embed')[0]; return t ? { ats: 'greenhouse', url: `https://boards.greenhouse.io/${t}`, key: 'greenhouse/' + t.toLowerCase(), name: t } : null; }
    if (/^jobs\.(eu\.)?lever\.co$/.test(h) && p[0]) return { ats: 'lever', url: `https://${h}/${p[0]}`, key: 'lever/' + p[0].toLowerCase(), name: p[0] };
    if (/^(jobs|careers)\.smartrecruiters\.com$/.test(h) && p[0]) return { ats: 'smartrecruiters', url: `https://jobs.smartrecruiters.com/${p[0]}`, key: 'smartrecruiters/' + p[0].toLowerCase(), name: p[0] };
  } catch { /* not a link we can read */ }
  return null;
}

// Look at the company's own page behind an apply link: is the advert there and still open?
const CLOSED_RX = /(no longer (accepting|available|active)|position (has been|is) (filled|closed)|(this |the )?(job|vacancy|position|advert|posting|role) (has )?(expired|closed|been removed)|applications? (are|is|have) (now )?closed|form .{0,20}no longer accepting responses|is no longer accepting responses|page (not found|cannot be found)|job not found)/i;
const STOP = new Set('the and for of in at to a an with on by from 2024 2025 2026 2027 2028 apply now here programme program programmes programs recruitment nigeria nigerian limited ltd plc graduate graduates trainee trainees internship internships intern interns oil gas company group'.split(' '));
export function confirmPage(html, postTitle, url = '') {
  const t = clean(String(html || '').replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')).slice(0, 200_000);
  const title = clean((String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 200);
  const h1 = clean((String(html || '').match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || '').slice(0, 200);
  if (CLOSED_RX.test(t.slice(0, 20_000))) return { state: 'closed', title };
  const words = [...new Set(String(postTitle || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)))];
  const low = (title + ' ' + t).toLowerCase();
  const hit = words.filter(w => low.includes(w)).length;
  const match = words.length ? hit / words.length : 0;
  const advertTitle = INTERN_RX.test(title + ' ' + h1);
  const advert = advertTitle || INTERN_RX.test(t.slice(0, 30_000));
  let path = ''; try { path = new URL(url).pathname.replace(/\/+$/, '').toLowerCase(); } catch { /* no url */ }
  const careersRoot = /^(|\/(en|en-[a-z]{2}))?(\/(careers?|jobs|vacancies|join-us|work-with-us)(\.html?|\.php)?)?$/.test(path);
  const state = advertTitle && match >= 0.5 ? 'live' : careersRoot && !advertTitle ? 'generic' : advert ? 'partial' : 'generic';
  return { state, title: title || h1, match: Math.round(match * 100) / 100 };
}

// On a general careers page, find the link to the advert a post was about
export function titleMatch(a, postTitle, skip = []) {
  const words = [...new Set(String(postTitle || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !skip.some(s => s.includes(w))))];
  if (!words.length) return 0;
  const low = String(a || '').toLowerCase();
  return words.filter(w => low.includes(w)).length / words.length;
}
export function findAdvertLink(html, pageUrl, postTitle) {
  let host = ''; try { host = new URL(pageUrl).hostname.toLowerCase(); } catch { return null; }
  const skip = [host];  // the company's own name doesn't identify an advert
  const cands = [];
  for (const l of links(html, pageUrl)) {
    if (!l.text || l.text.length < 6 || l.text.length > 200 || l.href.split('#')[0] === String(pageUrl).split('#')[0]) continue;
    if (/(policy|privacy|cookie|terms|blog|news|login|sign in|register|facebook|twitter|linkedin|instagram|youtube|whatsapp)/i.test(l.text + ' ' + l.href)) continue;
    let path = ''; try { path = decodeURIComponent(new URL(l.href).pathname).replace(/[-_/]/g, ' '); } catch { continue; }
    if (!(INTERN_RX.test(l.text) || INTERN_RX.test(path))) continue;
    if (cands.some(c => c.href === l.href)) continue;
    cands.push({ href: l.href, m: Math.max(titleMatch(l.text, postTitle, skip), titleMatch(path, postTitle, skip)) });
  }
  if (cands.length === 1) return cands[0].href;  // the only internship or graduate link on the page
  const best = cands.sort((a, b) => b.m - a.m)[0];
  return best && best.m >= 0.25 && (cands.length < 2 || best.m > cands[1].m) ? best.href : null;
}

