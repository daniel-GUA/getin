// GetIN admin dashboard, loaded only when an admin opens #/admin.
// Kept out of index.html so students download less.
async function admLoad(){const A=state.adm;A.loading=true;admPaint();
 try{if(A.tab==='posts'){}
  else if(A.tab==='today'){const day=A.tday||null;const {data,error}=await sb.rpc('admin_stats',{p_day:day});A.td=error?null:data;}
  else if(A.tab==='verify'){const {data,error}=await sb.rpc('admin_experience_queue');A.xp=error?[]:data||[];}
  else if(A.tab==='ids'){const {data,error}=await sb.rpc('admin_identity_checks');A.ids=error?[]:data||[];}
  else if(A.tab==='mentors'){const {data,error}=await sb.rpc('admin_mentors');A.mt=error?{mentors:[],founding:[]}:data;}
  else if(A.tab==='partners'){const {data,error}=await sb.rpc('admin_partner_requests');A.pt=error?[]:data||[];}
  else if(A.tab==='pay'){const {data,error}=await sb.rpc('admin_payouts',{p_month:payMonth()});A.pay=error?{err:error.message}:data||[];}
  else if(A.tab==='videos'){const {data,error}=await sb.from('test_videos').select('id,guide,query,title,channel,published_at,url,thumb,status,found_at').order('found_at',{ascending:false}).limit(400);A.tv=error?[]:data||[];}
  else if(A.tab==='feedback'){const {data,error}=await sb.rpc('admin_feedback');A.fb=error?[]:data||[];}
  else if(A.tab==='usage'){const [{data,error},src]=await Promise.all([sb.rpc('admin_usage',{p_days:A.udays||7}),sb.rpc('admin_signup_sources',{p_days:A.udays||7})]);A.use=error?{err:error.message}:data;A.src=src&&!src.error?src.data:null;}
  else if(A.tab==='pilot'){const {data,error}=await sb.rpc('admin_pilot_stats',{p_school:A.pschool||null});A.pilot=error?{err:error.message}:data;}
  else if(A.tab==='contacts'){const {data,error}=await sb.from('company_contacts').select('*').order('company');A.ct=error?[]:data||[];}
  else if(A.tab==='companies'){const {data}=await sb.from('companies').select('id,name,domain,sector,careers_url,ats,status,last_checked,error,openings_seen,active').order('status').order('name').limit(1200);A.rows=data||[];}
  else{const st=A.tab==='new'?['new']:A.tab==='approved'?['approved']:['rejected','closed'];
   const {data}=await sb.from('openings').select('id,title,url,location,source,engineering,in_nigeria,status,first_seen,last_seen,gone_at,courses,levels,min_cgpa,opens,closes,auto_opens,auto_closes,date_hint,dates_checked,auto_url,link_status,link_title,link_location,link_checked,paid,kind,notes,company:companies(name,domain,sector)').in('status',st).order('first_seen',{ascending:false}).limit(500);A.rows=data||[];if(A.tab==='approved')A.rows.sort((a,b)=>(LINK_BAD.has(b.link_status)?1:0)-(LINK_BAD.has(a.link_status)?1:0));
   if(A.tab==='new'){const {data:lv}=await sb.from('openings').select('id,title,company:companies(name)').in('status',['approved']).limit(500);A.liveT=lv||[];A.pick=A.pick||new Set();}}
  const [{data:cs},{data:runs},{count:nNew}]=await Promise.all([sb.from('companies').select('status'),sb.from('checker_runs').select('started_at,finished_at,checked,found,new_openings,errors,note').order('started_at',{ascending:false}).limit(5),sb.from('openings').select('id',{count:'exact',head:true}).eq('status','new')]);
  const by={};(cs||[]).forEach(c=>by[c.status]=(by[c.status]||0)+1);A.stats={by,total:(cs||[]).length,runs:runs||[],nNew:nNew||0,nXp:A.xp?A.xp.reduce((n,p)=>n+p.experience.filter(x=>!x.verified).length,0):(A.stats&&A.stats.nXp)||0};try{const {count:nv}=await sb.from('test_videos').select('id',{count:'exact',head:true}).eq('status','new');A.stats.nVid=nv||0;}catch(e){}}
 catch(e){toast('Couldn’t load the review data');}A.loading=false;admPaint();}
function admPaint(){const el=document.getElementById('admmain');if(el){el.innerHTML=admPost()+admBody();const on=el.querySelector('.admseg .on'),sg=el.querySelector('.admseg');if(on&&sg&&sg.scrollWidth>sg.clientWidth)sg.scrollLeft=on.offsetLeft-(sg.clientWidth-on.offsetWidth)/2;}}
function admin(){setTimeout(async()=>{const ok=await admIsAdmin();if(!ok){const el=document.getElementById('admmain');if(el)el.innerHTML=admGate();return;}if(state.adm.loading)return;if(state.adm.stats)admPaint();else admLoad();},0);
 return shell('Admin',`<div class="phead"><div><span class="mono">Admin · GetIN team</span><h1 class="two"><span class="lead">Check it,</span><br>then students see it.</h1></div></div><div id="admmain"><div class="empty"><b>Loading…</b></div></div>`);}
function admGate(){if(!LIVE)return `<div class="empty"><b>The admin area needs the GetIN database</b>It works on the live site.</div>`;
 if(AU)return `<div class="admgate"><span class="mono">Signed in as ${esc(ACC.email()||'')}</span><h2>This account isn’t a GetIN admin</h2><p>Ask a GetIN admin to add <b>${esc(ACC.email()||'')}</b>, then refresh this page.</p><div class="row"><button class="btn primary" data-admrecheck>Check again</button><a class="btn secondary" href="#/" data-signout>Sign out</a></div></div>`;
 return `<form class="admgate" id="fadm" novalidate><span class="mono">GetIN team</span><h2>Admin sign in</h2><p>Use the GetIN account that has admin access.</p><a class="btn primary l block" href="#/signin" data-admsi>Sign in with your picture password</a><p class="small" style="text-align:center;margin:4px 0">or type your email and normal password</p>
 <div class="fld2"><label for="adm-e">Email</label><div class="inp"><input id="adm-e" type="email" autocomplete="username" required></div></div>
 <div class="fld2"><label for="adm-p">Password</label><div class="inp"><input id="adm-p" type="password" autocomplete="current-password" required></div></div>
 <div class="ferr" id="adm-err"></div><button class="btn primary l block" type="submit">Sign in</button>
 <p class="small">No account yet? <a href="#/signup">Create one</a>, then ask a GetIN admin to give it admin access.</p></form>`;}
document.addEventListener('submit',async e=>{const f=e.target.closest('#fadm');if(!f)return;e.preventDefault();const em=$('#adm-e').value.trim(),pw=$('#adm-p').value,err=$('#adm-err');
 if(!em.includes('@')){err.textContent='Enter your email.';return;}if(pw.length<8){err.textContent='Passwords are at least 8 characters.';return;}
 const b=f.querySelector('button[type=submit]');b.disabled=true;b.textContent='Signing in…';
 try{await ACC.signIn(em,pw);hydrate();state.adm.isAdmin=null;state.adm.stats=null;render();}catch(er){b.disabled=false;b.textContent='Sign in';err.textContent=errMsg(er);}});
document.addEventListener('click',e=>{if(e.target.closest('[data-admsi]')&&typeof setBack==='function')setBack('#/admin');});
document.addEventListener('click',e=>{if(e.target.closest('[data-admrecheck]')){state.adm.isAdmin=null;render();}});
const ST_L={new:'Not checked yet',ok:'Working',no_careers_page:'No careers page found',needs_browser:'Page needs a full browser',unreachable:'Website unreachable',blocked:'Site blocks automatic checks',error:'Error',paused:'Paused'};
const USE_PAGE={home:'Home',internships:'Internships',directory:'Company directory',prep:'Prep','prep/home':'Prep','prep/test':'Prep: tests','prep/mock':'Prep: mock interviews','prep/guides':'Prep: guides','mentors/list':'Mentors','mentors/build':'CV builder','mentors/cv':'CV review','mentors/kit':'Application kit','mentors/siwes':'SIWES report',applied:'Applied',profile:'Profile',rankings:'Rankings',match:'Department match',testing:'Testing page',signup:'Sign up',signin:'Log in',universities:'For universities',share:'Share your experience',cv:'CV builder'};
const USE_KIND={save:'Saved an internship',alert_on:'Turned on an alert',apply_click:'Opened an application link',test_start:'Started a test',test_done:'Finished a test',cv_open:'Opened the CV builder',apply_yes:'Said yes, I applied',apply_notyet:'Said not yet applied',block_letter:'Not yet: needs SIWES letter',block_cv:'Not yet: CV not ready',block_broken:'Not yet: page or form didn’t work',block_time:'Not yet: no time',invite_share:'Shared invite link',pulse:'Answered “Is GetIN useful?”',pic_set:'Set a picture password',signup_pic:'Signed up with a picture password',signin_pic:'Signed in with picture password',signin_link:'Signed in with email link',pw_off:'Switched off normal password',push_on:'Turned on phone alerts',push_later:'Phone alerts: maybe later',push_no:'Phone alerts: said no',cv_docx:'Downloaded CV (Word)',cv_improve:'Asked to improve CV',session_check:'Checked a mentor session'};
function admUsage(){const A=state.adm,U=A.use;const per=`<div class="chips" role="group" aria-label="Period">${[[7,'Last 7 days'],[30,'Last 30 days']].map(([d,l])=>`<button class="chip ${(A.udays||7)===d?'on':''}" data-udays="${d}">${l}</button>`).join('')}</div>`;
 if(!U)return per+'<div class="empty"><b>No data yet</b></div>';if(U.err)return per+`<div class="empty"><b>Couldn’t load this</b>${esc(U.err)}</div>`;
 const F=U.funnel||{},base=Math.max(U.active||0,1);
 const steps=[['active','Signed in and used GetIN',U.active],['internships','Looked at internships',F.internships],['save','Saved an internship',F.save],['alert_on','Turned on an alert',F.alert_on],['apply_click','Opened an application link',F.apply_click],['apply_yes','Confirmed they applied',F.apply_yes],['test_start','Started a practice test',F.test_start],['test_done','Finished a practice test',F.test_done],['cv_open','Opened the CV builder',F.cv_open],['invite_share','Shared their invite link',F.invite_share]];
 const bar=(n,max)=>`<span class="ubar"><i style="width:${Math.round(100*(n||0)/Math.max(max,1))}%"></i></span>`;
 const pages=(U.pages||[]),pmax=Math.max(1,...pages.map(x=>x.users));
 return per+`<p class="trihelp">Signed-in students only, not your own account. Counts people, not clicks. Since ${esc(String(U.since))}. Events are kept for 90 days.</p>
 <div class="admstats"><span><b>${U.signups||0}</b>New accounts</span><span><b>${U.active||0}</b>Used GetIN</span><span><b>${U.returned||0}</b>Came back another day</span></div>
 <div class="box"><h3>How far students get</h3><div class="ufun">${steps.map(([k,l,n])=>`<div class="urow"><span>${l}</span>${bar(n,base)}<b>${n||0}</b></div>`).join('')}</div></div>
 ${A.src?`<div class="box"><h3>Where new accounts came from</h3><p class="trihelp">${A.src.invited||0} of ${A.src.total||0} new accounts joined with a student’s invite link (${A.src.inviters||0} different students shared one). Tag links you post with <span class="mono">?src=x</span>, <span class="mono">?src=whatsapp</span> etc. to see them here.</p><div class="ufun">${(A.src.sources||[]).map(x=>`<div class="urow"><span>${esc(x.src)}</span>${bar(x.n,Math.max(1,A.src.total||1))}<b>${x.n}</b></div>`).join('')}</div></div>`:''}
 <div class="box"><h3>Pages opened</h3><div class="ufun">${pages.length?pages.map(x=>`<div class="urow"><span>${esc(USE_PAGE[x.ref]||x.ref)}</span>${bar(x.users,pmax)}<b>${x.users}</b></div>`).join(''):'<p class="muted">Nothing yet.</p>'}</div></div>
 <div class="box"><h3>Most used</h3><div class="ufun">${(U.features||[]).length?(U.features||[]).slice(0,20).map(x=>`<div class="urow"><span>${esc(USE_KIND[x.kind]||x.kind)}${x.ref?` · ${x.label?esc(x.label):`<span class="mono">${esc(x.ref)}</span>`}`:''}</span><b>${x.users}</b></div>`).join(''):'<p class="muted">Nothing yet.</p>'}</div></div>`;}
function admBody(){const A=state.adm,S2=A.stats;
 const tabs=[['today','Today'],['posts','Posts to share'],['new',`To review${S2?` · ${S2.nNew}`:''}`],['approved','Live on GetIN'],['done','Rejected or closed'],['companies','Companies'],['verify',`Verify ex-interns${S2&&S2.nXp?` · ${S2.nXp}`:''}`],['ids','Profile checks'],['mentors','Mentors'],['partners','Partners'],['videos',`Videos to check${S2&&S2.nVid?` · ${S2.nVid}`:''}`],['pay','Mentor pay'],['contacts','Contacts'],['feedback','Feedback'],['usage','What students do'],['pilot','Pilot report']].map(([k,l])=>`<button class="${A.tab===k?'on':''}" data-admtab="${k}">${l}</button>`).join('');
 const stat=S2?`<div class="admstats">${['ok','new','needs_browser','no_careers_page','unreachable','blocked','error'].filter(k=>S2.by[k]).map(k=>`<span><b>${S2.by[k]}</b>${ST_L[k]}</span>`).join('')}<span><b>${S2.total}</b>Companies watched</span></div>
  <p class="admrun">${S2.runs[0]?`Last check ${new Date(S2.runs[0].started_at).toLocaleString('en-GB',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'})}: ${S2.runs[0].checked} companies, ${S2.runs[0].new_openings} new openings. Runs every 5 minutes; each company about every 3 hours.`:'The checker hasn’t run yet.'}</p>`:'';
 let body='';
 if(A.loading)body=`<div class="empty"><b>Loading…</b></div>`;
 else if(A.tab==='today')body=admToday();
 else if(A.tab==='posts')body=admPosts();
 else if(A.tab==='companies')body=admCompanies();
 else if(A.tab==='verify')body=admVerify();
 else if(A.tab==='ids')body=admIds();
 else if(A.tab==='mentors')body=admMentors();
 else if(A.tab==='partners')body=admPartners();
 else if(A.tab==='contacts')body=admContacts();
 else if(A.tab==='feedback')body=admFeedback();
 else if(A.tab==='videos')body=admVideos();  else if(A.tab==='pay')body=admPay();
 else if(A.tab==='pilot')body=admPilot();
 else if(A.tab==='usage')body=admUsage();
 else{let R=A.rows;const TC={};if(A.tab==='new'){A.rows.filter(o=>o.status==='new').forEach(o=>{const g=triOf(o).g;TC[g]=(TC[g]||0)+1;});{const cur=A.tri||'fit';if(cur!=='*'&&!TC[cur])A.tri=TC.fit?'fit':(Object.keys(TC).find(g=>!TRI_REJ.has(g))||'*');}R=admQueue(A);}
  body=(A.tab==='new'?`<div class="chips trichips" role="tablist" aria-label="Sort the review queue">${TRI_G.filter(([g])=>g==='*'||TC[g]).map(([g,l])=>`<button class="chip ${(A.tri||'fit')===g?'on':''} ${TRI_REJ.has(g)?'rej':''}" data-tri="${g}" role="tab" aria-selected="${(A.tri||'fit')===g}">${l} <sup>${g==='*'?A.rows.filter(o=>o.status==='new').length:TC[g]}</sup></button>`).join('')}</div>
   <p class="trihelp">${{fit:'Engineering roles, and programmes at engineering employers. Review these first.',all:'General graduate or internship programmes that accept any course, including engineering.',look:'GetIN couldn’t tell what these are. Open each one.',section:'Links to a section of a careers page, not one advert. Open the page to find the programme, then paste its link.',intl:'Programmes abroad that sometimes accept Nigerians. Check who can apply before approving.',noneng:'Banking, pharmacy, law, sales and other roles engineering students usually can’t apply for.',abroad:'Only open to people in, or from, another country.',notad:'Snippets, articles or page links that aren’t a specific opening.',closed:'Past the closing date, or no longer on the company’s site.','*':'Everything waiting for review.'}[A.tri||'fit']}${TRI_REJ.has(A.tri||'fit')&&R.length?` <button class="btn secondary sm" data-trirej>Reject all ${R.length}</button>`:''}</p>
   <div class="admbulk"><button class="lnk" data-admpickall>Select all ${R.length} shown</button>${R.some(pastClose)?`<button class="lnk" data-admpickall="past">Select ${R.filter(pastClose).length} past their closing date</button>`:''}${A.pick&&A.pick.size?`<b>${A.pick.size} selected</b><button class="btn secondary sm" data-admbulk="rejected">Reject selected</button><button class="lnk" data-admpicknone>Clear</button>`:'<span>Tick openings to reject several at once.</span>'}</div>`:'')+(A.tab==='approved'&&R.some(o=>LINK_BAD.has(o.link_status))?`<p class="dhint bad admwarn">${ms('error')}<span>${R.filter(o=>LINK_BAD.has(o.link_status)).length} live listing${R.filter(o=>LINK_BAD.has(o.link_status)).length>1?'s':''} may have ended: the company’s page says closed or removed. They’re at the top. Check each one and mark it closed if it has ended.</span></p>`:'')+
   (R.length?R.map(admRow).join(''):`<div class="empty"><b>Nothing here</b>${A.tab==='new'?'New openings appear here as the checker finds them.':''}</div>`);}
 return `<div class="seg admseg">${tabs}<button data-admreload>${ms('refresh')}Refresh</button></div>${stat}<div class="admlist">${body}</div>`;}

/* Review queue: possible duplicates and bulk reject */
const DUP_STOP=new Set('the and for with from programme program programmes programs internship internships intern interns apply now nigeria limited ltd plc application applications open opens opening graduate graduates trainee trainees students student scheme industrial training siwes careers career job jobs hiring vacancy vacancies fully funded paid remote new opportunity opportunities'.split(' '));
const dupWords=t=>new Set(String(t||'').toLowerCase().replace(/\b(19|20)\d\d(\/\d{2,4})?\b/g,' ').replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2&&!DUP_STOP.has(w)));
function admDup(o){const A=state.adm,me=dupWords(o.title+' '+((o.company||{}).name||'').replace(/\(.*?\)|dixcover hub|opportunit.*|ican student/gi,''));if(me.size<2)return null;
 const sim=x=>{const w=dupWords(x.title+' '+((x.company||{}).name||'').replace(/\(.*?\)|dixcover hub|opportunit.*|ican student/gi,''));if(w.size<2)return 0;let n=0;me.forEach(v=>{if(w.has(v))n++;});return n/(me.size+w.size-n);};
 for(const x of A.liveT||[])if(sim(x)>=0.6)return {title:x.title,live:true};
 for(const x of A.rows||[])if(x.id!==o.id&&x.status==='new'&&!/#getin-mention$/.test(x.url)&&sim(x)>=0.6)return {title:x.title,live:false};
 return null;}
document.addEventListener('change',e=>{const t=e.target.closest('[data-admpick]');if(!t)return;const A=state.adm;A.pick=A.pick||new Set();const id=isNaN(+t.dataset.admpick)?t.dataset.admpick:+t.dataset.admpick;t.checked?A.pick.add(id):A.pick.delete(id);admPaint();});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-admpickall],[data-admpicknone],[data-admbulk],[data-tri],[data-trirej]');if(!t)return;const A=state.adm;A.pick=A.pick||new Set();
 if('admpicknone' in t.dataset){A.pick.clear();admPaint();return;}
 if('tri' in t.dataset){A.tri=t.dataset.tri;A.pick=new Set();A.open=null;admPaint();return;}
 if('trirej' in t.dataset){const R=admQueue(A),lab=(TRI_G.find(x=>x[0]===(A.tri||'fit'))||[])[1];if(!R.length||!confirm(`Reject all ${R.length} in “${lab}”? You can bring any back later from “Rejected or closed”.`))return;
  const ids=R.map(o=>o.id);try{for(let i=0;i<ids.length;i+=100){const {error}=await sb.from('openings').update({status:'rejected',reviewed_by:AU.id,reviewed_at:new Date().toISOString()}).in('id',ids.slice(i,i+100));if(error)throw error;}
   A.rows=A.rows.filter(o=>!ids.includes(o.id));A.pick=new Set();if(A.stats)A.stats.nNew=Math.max(0,(A.stats.nNew||0)-ids.length);toast(`Rejected ${ids.length}`);}catch(e){toast('Couldn’t reject them. Try again');}admPaint();return;}
 if('admpickall' in t.dataset){let R=admQueue(A);(t.dataset.admpickall==='past'?R.filter(pastClose):R).forEach(o=>A.pick.add(o.id));admPaint();return;}
 const ids=[...A.pick];if(!ids.length)return;if(!confirm(`Reject ${ids.length} opening${ids.length>1?'s':''}? They move to “Rejected or closed”, where you can bring any back.`))return;t.disabled=true;
 const {error}=await sb.from('openings').update({status:'rejected',reviewed_by:AU.id,reviewed_at:new Date().toISOString()}).in('id',ids);
 if(error){t.disabled=false;toast('Couldn’t save: '+error.message);return;}A.rows=A.rows.filter(o=>!A.pick.has(o.id));if(A.stats)A.stats.nNew=Math.max(0,A.stats.nNew-ids.length);A.pick.clear();admPaint();toast(`${ids.length} rejected`);});
const xpKey=x=>[String(x.company||'').trim().toLowerCase(),String(x.role||'').trim().toLowerCase(),String(x.year||'').trim()].join('|');
function admVerify(){const A=state.adm,L=(A.xp||[]).filter(p=>!A.xpOnlyNew||p.experience.some(x=>!x.verified));
 const head=`<div class="admfil"><label><input type="checkbox" data-admf="xpOnlyNew" ${A.xpOnlyNew?'checked':''}> Only students with unverified entries</label><span>${L.length} students</span></div>
 <p class="admhint">Check each claim before ticking it: for example an offer or completion letter, a SIWES logbook signed by the company, or a LinkedIn post from the company. Email the student to ask. A tick shows “Verified by GetIN” on their profile. If they edit that entry, the tick is removed.</p>`;
 if(!L.length)return head+`<div class="empty"><b>Nothing to verify</b>Students who add internship experience to their profile appear here.</div>`;
 return head+L.map(p=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc(p.name||'')}</b><span>${esc(p.course||'')} · ${esc(p.level||'')} · ${esc(p.university||'')}</span>
  <span class="m"><a href="mailto:${esc(p.email)}">${esc(p.email)}</a>${p.linkedin?` · <a href="${esc(p.linkedin)}" target="_blank" rel="noopener nofollow">LinkedIn</a>`:''}${p.is_public&&p.handle?` · <a href="#/u/${esc(p.handle)}">Profile</a>`:' · profile not public'}${p.mentor_open?' · takes mock interview requests':''}</span></div></div>
  <div class="xpv">${p.experience.map(x=>`<div class="xpvr"><span><b>${esc(x.role||'Intern')}</b> · ${esc(x.company)}${x.year?` · ${esc(x.year)}`:''}</span>${x.verified?`<em class="b g">Verified</em><button class="btn secondary sm" data-admver="${p.id}" data-key="${esc(xpKey(x))}" data-on="0">Remove tick</button>`:`<button class="btn primary sm" data-admver="${p.id}" data-key="${esc(xpKey(x))}" data-on="1">${ms('verified')}Verify</button>`}</div>`).join('')}</div></div>`).join('');}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-admver]');if(!t)return;t.disabled=true;
 const {error}=await sb.rpc('admin_set_verified',{p_user:t.dataset.admver,p_key:t.dataset.key,p_on:t.dataset.on==='1'});
 if(error){toast(error.message);t.disabled=false;return;}toast(t.dataset.on==='1'?'Verified':'Tick removed');for(const k in PUB)delete PUB[k];admLoad();});
const LINK_BAD=new Set(['gone','closed']);
const LINK_L={form:['a','Application form or test: open it yourself'],live:['g','Confirmed on company site'],live_unsure:['a','Company page found, check the role'],generic:['a','Link goes to a general careers page'],closed:['r','Company page says it’s closed'],gone:['r','Advert removed from company site'],blocked:['a','Company site blocks checks'],error:['a','Couldn’t open the company page']};
const FORM_RX=/(docs\.google\.com\/forms|forms\.gle|forms\.office\.com|forms\.cloud\.microsoft|typeform|jotform|ondemandassessment|testamy|testgorilla|hackerrank)/i;
const isoToday=()=>{const d=new Date(Date.now()+3600e3);return d.toISOString().slice(0,10);};
function pastClose(o){const c=o.closes||o.auto_closes;return o.status==='new'&&c&&c<isoToday()?c:null;}
function linkKey(o){return o.link_status==='blocked'&&FORM_RX.test(o.auto_url||o.url||'')?'form':o.link_status;}
function linkBadge(o){const l=LINK_L[linkKey(o)];if(!l)return o.auto_url&&o.status==='new'?'<em class="b g">Apply link found</em>':'';
 return `<em class="b ${l[0]}" title="${o.link_checked?'Checked '+fmtD(o.link_checked):''}">${l[1]}${o.status==='approved'&&LINK_BAD.has(o.link_status)&&o.link_checked?' · '+fmtD(o.link_checked):''}</em>`;}
function linkHint(o){const k=linkKey(o),l=LINK_L[k];if(!l)return '';const det=[o.link_title&&`title “${esc(o.link_title)}”`,o.link_location&&`location ${esc(o.link_location)}`].filter(Boolean).join(', ');
 const say={form:'This is an application form or online test, which can’t be checked automatically. Open it to see that it’s still taking responses',live:'GetIN opened the company’s page and the advert is there',live_unsure:'GetIN opened the company’s page. It mentions internships or graduate roles, but check it’s this one',generic:'This link goes to the company’s general careers page, not this advert. Look for the role there and paste its own link if it has one',closed:'The company’s page says this advert is closed or no longer taking applications. Reject it unless the post has a newer link',gone:'The company’s page for this advert no longer exists',blocked:'The company’s site doesn’t allow automatic checks. Open the link yourself',error:'GetIN couldn’t open the company’s page. Open the link yourself'}[k];
 return `<span class="dhint ${l[0]==='r'?'bad':''}">${ms(l[0]==='g'?'verified':l[0]==='r'?'error':'lightbulb')}<span>${say}${det?` (${det})`:''}.${o.url&&o.auto_url&&o.status!=='approved'?` <a href="${esc(o.url)}" target="_blank" rel="noopener">Original post</a>`:''}</span></span>`;}
// GetIN review-queue sorting (admin only). Pure function: opening row -> {g: group, why: reason}
const TRI_ABROAD=/\b(usa|u\.s\.|united states|america|canada|mexico|brazil|chile|peru|argentina|colombia|uk\b|united kingdom|england|london|scotland|ireland|germany|deutschland|hamburg|berlin|munich|ingolstadt|france|paris|netherlands|amsterdam|belgium|brussels|norway|norge|sweden|denmark|finland|switzerland|geneva|zurich|lugano|austria|italy|spain|portugal|poland|poznan|czech|qatar|doha|uae|dubai|abu dhabi|emirati|saudi|oman|kuwait|bahrain|singapore|malaysia|china|japan|tokyo|korea|taiwan|india|pakistan|australia|new zealand|bahamas|houston|texas|south africa|south african|kenya|kenyan|uganda|ugandan|ghana|ghanaian|rwanda|ethiopia|zambia|egypt|morocco|tanzania|angola|namibia|botswana)\b/i;
const TRI_NG=/\b(nigeria|nigerian|lagos|abuja|port[- ]harcourt|ibadan|ilorin|kano|kaduna|enugu|warri|benin city|calabar|uyo|nysc|siwes|remote)\b/i;
const TRI_ENG=/\b(engineer(ing)?|mechanical|electrical|electronics?|chemical|civil|structural|petroleum|process|automation|instrument|maintenance|technical|technician|technolog(y|ies)|software|developer|data|digital|it\b|ict|computer|network|telecom|power|energy|oil|gas|renewable|solar|construction|survey|robotic|mechatronic|metallurg|materials|manufactur|production|operations|hse|safety|physics|stem|tech)\b/i;
const TRI_NONENG=/\b(pharmac\w*|accounting|accountant|audit|finance|financial|bank|banking|microfinance|sales|marketing|advertising|brand|legal|law|human resources|hr\b|nursing|medical|health professionals|teacher|teaching|communication|journalism|customer|administrative|administration|graphic design|ui\/ux|poultry|farm)\b/i;
const TRI_PROG=/\b(graduate (trainee|programme|program|internship|scheme)|internship (programme|program|opportunit\w*)|summer internship|siwes|industrial (training|work)|nysc|trainee|internships?|interns?|early careers?|student (programme|program)s?|apprentice\w*|placements?)\b/i;
const TRI_ENGCO=/\b(slb|schlumberger|baker hughes|halliburton|weatherford|chevron|shell|totalenergies|total energies|nnpc|seplat|aradel|nlng|exxon|mobil|agip|eni|oando|dangote|lafarge|siemens|honeywell|abb|schneider|julius berger|saipem|technip\w*|subsea ?7|first e&p|heirs energ\w*|transcorp power|ikeja electric|eko electricity|nigerian breweries|guinness|nestl[eé]|cadbury|flour mills|bua|bharat|mtn|airtel|ihs|huawei|ericsson|nokia|ge vernova|equinor|vestas|worley|petrofac|aecom|arup)\b/i;
const TRI_ENGSEC=/(oil|gas|oilfield|power|energy|renewable|construction|manufactur|telecom|mining|aviation|maritime|building)/i;
const TRI_JUNK=/(les mer|min read|article|podcast|^meet |cv guide|getting ready|past interns|^my internship|^watch |discover more|learn more|visit page|program info|awards? for|find a project|click here|^show all|@\w|trusted to contribute|explore early|^explore )/i;
const TRI_SECTION=/^(early careers?\b.*|graduates?( and| &|,)? .*|graduate (programme|program)s?|internships?( (&|and) .*)?|interns( and graduates)?|students?,? .*|internship (programme|program)s?|apprentice.*|placements?\/internships|professional internships|practical internship|graduate internship|job offers \/ internships|apply for jobs\/internship|early career.*|start your career.*)$/i;
function triage(o,today){
 const t=(o.t||'').replace(/\s+/g,' ').trim(),blob=t+' '+(o.l||''),page=o.s==='page',mention=/#getin-mention$/.test(o.u||'')||/^Careers page mentions:/.test(t);
 const intl=/international/i.test(o.sec||'');
 if((o.cl&&o.cl<today)||o.ls==='closed'||o.ls==='gone'||o.g)return {g:'closed',why:o.cl&&o.cl<today?'Closing date passed':o.g?'No longer on the company’s site':'Company page says it’s closed'};
 if(mention)return {g:'notad',why:'A line on a careers page, not an advert'};
 if(page&&TRI_JUNK.test(t))return {g:'notad',why:'Looks like an article or page link'};
 const ub=blob+' '+(o.u||'').replace(/^https?:\/\/[^/]+/,'').replace(/[-_/.?=&%+]+/g,' ');
 const abroad=TRI_ABROAD.test(ub)&&!TRI_NG.test(ub);
 if(intl)return {g:'intl',why:'International programme: check Nigerians can apply'};
 if(abroad)return {g:'abroad',why:'Only for '+(ub.match(TRI_ABROAD)[0])};
 if(page&&TRI_SECTION.test(t))return {g:'section',why:'A careers page section: open it to find the programme'};
 const eng=o.e||TRI_ENG.test(t);
 if(TRI_NONENG.test(t)&&!/\bengineer/i.test(t))return {g:'noneng',why:'Not an engineering role ('+t.match(TRI_NONENG)[0].toLowerCase()+')'};
 if(eng)return {g:'fit',why:'Engineering or technical role'};
 if(TRI_PROG.test(t)&&TRI_ENGCO.test(t+' '+(o.s==='feed'?'':o.c||'')))return {g:'fit',why:'Programme at an engineering employer'};
 if(TRI_PROG.test(t)&&o.s!=='feed'&&TRI_ENGSEC.test(o.sec||''))return {g:'fit',why:'Programme at an engineering company'};
 if(TRI_PROG.test(t))return {g:'all',why:'General programme, open to all courses'};
 return {g:'look',why:'Needs a look'};}
const TRI_G=[['fit','Best fit'],['all','Open to all courses'],['look','Needs a look'],['section','Careers page sections'],['intl','International'],['noneng','Not engineering'],['abroad','Abroad only'],['notad','Not an advert'],['closed','Closed'],['*','All']];
const TRI_REJ=new Set(['noneng','abroad','notad','closed']);
function triOf(o){if(!o._tri)o._tri=triage({t:o.title,u:o.url,l:o.location,s:o.source,e:o.engineering,c:(o.company||{}).name,sec:(o.company||{}).sector,cl:o.closes||o.auto_closes,ls:o.link_status,g:!!o.gone_at},isoToday());return o._tri;}
function admQueue(A){const R=A.rows.filter(o=>o.status==='new');const g=A.tri||'fit';return g==='*'?R:R.filter(o=>triOf(o).g===g);}
function admRow(o){const A=state.adm,co=o.company||{},open=A.open===o.id,mention=/#getin-mention$/.test(o.url);
 const badges=[o.source==='feed'?'<em class="b a">From '+esc(co.name||'an opportunity site')+'</em>':'',o.engineering?'<em class="b g">Engineering</em>':'',o.in_nigeria?'<em class="b g">Nigeria</em>':'',mention?'<em class="b a">Page mention</em>':'',o.gone_at&&o.status!=='closed'?'<em class="b r">Not seen since '+fmtD(o.gone_at)+'</em>':''].join('');
 const dup=A.tab==='new'&&!mention?admDup(o):null,tr=o.status==='new'?triOf(o):null;
 return `<div class="admrow ${open?'open':''}"><div class="admh">${o.status==='new'?`<label class="admpick"><input type="checkbox" data-admpick="${o.id}" ${A.pick&&A.pick.has(o.id)?'checked':''} aria-label="Select ${esc(o.title)}"></label>`:''}<div class="t"><b>${esc(co.name||'')}</b><span>${esc(o.title)}</span><span class="m">${esc(o.location||'Location not stated')} · ${o.source||''} · found ${fmtD(o.first_seen)}${o.opens?' · opens '+fmtD(o.opens):''}${o.closes?' · closes '+fmtD(o.closes):o.status==='approved'?' · no closing date':''}</span><span>${badges}${dup?`<em class="b r" title="${esc(dup.title)}">Possible duplicate of ${dup.live?'a live listing':'another in this queue'}: ${esc(dup.title.slice(0,60))}</em>`:''}${tr&&tr.g!=='closed'?`<em class="b ${TRI_REJ.has(tr.g)?'r':tr.g==='fit'?'g':'a'} tri">${esc(tr.why)}</em>`:''}${linkBadge(o)}${pastClose(o)?`<em class="b r">Closing date passed: ${fmtD(pastClose(o))}</em>`:''}</span></div>
 <div class="admact"><a class="btn secondary sm" href="${esc(o.url.replace(/#getin-mention$/,''))}" target="_blank" rel="noopener">Open ${ms('north_east')}</a>${o.status==='new'?`<button class="btn primary sm" data-admopen="${o.id}">Approve…</button><button class="btn secondary sm" data-admset="${o.id}" data-to="rejected">Reject</button>`:o.status==='approved'?`<button class="btn secondary sm" data-admopen="${o.id}">Edit</button><button class="btn secondary sm" data-admset="${o.id}" data-to="closed">Mark closed</button>`:`<button class="btn secondary sm" data-admset="${o.id}" data-to="new">Back to review</button>`}</div></div>
 ${open?admForm(o):''}</div>`;}
/* Suggest form values from the advert title (admin checks them before publishing) */
const SUG_C=[[/\bmechanical|\bmech\b|automotive|hvac/i,'Mechanical Engineering'],[/electrical|electronics?|\bpower\b|instrumentation|telecom/i,'Electrical/Electronics Engineering'],[/mechatronic|robotic|automation/i,'Mechatronics Engineering'],[/chemical|\bprocess\b|refin/i,'Chemical Engineering'],[/\bcivil\b|structural|construction|surveying|geotechnical/i,'Civil Engineering'],[/computer|software|developer|\bit\b|\bict\b|data|digital|cyber|network/i,'Computer Engineering'],[/biomedical|medical devices?/i,'Biomedical Engineering'],[/agricultur|agro|food process/i,'Agricultural Engineering']];
function admSuggest(o){const t=(o.title||'')+' '+(o.date_hint||''),S={},why=[];
 if(!o.kind){S.kind=/\bsiwes\b|industrial (training|attachment|work)/i.test(t)?'siwes':/graduate (trainee|programme|program|scheme)|\bnysc\b|fresh graduates?|young graduates?/i.test(t)?'graduate':/fellowship|academy|bootcamp|programme for|program for/i.test(t)&&!/intern/i.test(t)?'programme':'internship';why.push(KIND_L[S.kind]);}
 if(!o.paid||o.paid==='unknown'){if(/\b(paid|stipend|allowance|salary)\b/i.test(t)&&!/\bunpaid\b/i.test(t)){S.paid='paid';why.push('paid');}else if(/\bunpaid|volunteer\b/i.test(t)){S.paid='unpaid';why.push('unpaid');}}
 if(!(o.levels||[]).length){const L=/\bsiwes\b|industrial (training|attachment)/i.test(t)?['300','400']:/final[- ]year/i.test(t)?['400','500']:/\b(\d00)\s?l(evel)?\b/ig.test(t)?[...t.matchAll(/\b([1-5]00)\s?l(evel)?\b/ig)].map(m=>m[1]):[];if(L.length){S.levels=[...new Set(L)];why.push(S.levels.map(x=>x+'L').join(' and '));}}
 if(!(o.courses||[]).length){const C=SUG_C.filter(([rx])=>rx.test(o.title||'')).map(x=>x[1]);if(C.length&&C.length<5){S.courses=C;why.push(C.map(c=>c.replace(' Engineering','')).join(', '));}}
 if(o.min_cgpa==null){const g=/first class/i.test(t)?'4.5':/\b2[:.]1\b|second class upper/i.test(t)?'3.5':/\b2[:.]2\b|second class lower/i.test(t)?'2.4':'';if(g){S.min_cgpa=g;why.push('CGPA '+g);}}
 return {S,why};}
function admForm(o){if(o.status!=='approved'){const {S,why}=admSuggest(o);o={...o,...S,_sug:why};}
 const chk=(arr,v)=>(arr||[]).includes(v)?'checked':'';const mention=/#getin-mention$/.test(o.url),feed=o.source==='feed';
 return `<form class="admform" data-admform="${o.id}"><label class="full">Role title (as students will see it)<input name="title" value="${esc(mention?'':feed?o.title.replace(/\s*[|:–-]\s*(apply now|apply here|apply)\b.*$/i,'').trim():o.title)}" placeholder="${mention?'e.g. SIWES Industrial Training 2027':''}" required maxlength="300"></label>
 ${mention||feed?`<label class="full">${feed?'Official advert or application link (replace the blog link with the company’s own page)':'Link to the advert or application page'}<input name="url" value="${esc((o.status!=='approved'&&o.auto_url)||o.url.replace(/#getin-mention$/,''))}" required maxlength="1000">${o.link_status?linkHint(o):o.status!=='approved'&&o.auto_url?`<span class="dhint">${ms('lightbulb')}<span>GetIN found this apply link in the post. Open it to check it’s the company’s own page. <a href="${esc(o.url)}" target="_blank" rel="noopener">Original post</a></span></span>`:''}</label>`:o.link_status?`<p class="full">${linkHint(o)}</p>`:''}
 <label>Location<input name="location" value="${esc(o.location||(o.status!=='approved'&&o.link_location)||'')}" maxlength="200" placeholder="e.g. Lagos"></label>
 <label>Type<select name="kind">${Object.entries(KIND_L).map(([k,l])=>`<option value="${k}" ${o.kind===k||(!o.kind&&k==='internship')?'selected':''}>${l}</option>`).join('')}</select></label>
 <label>Paid?<select name="paid">${[['unknown','Not stated'],['paid','Paid'],['unpaid','Unpaid']].map(([k,l])=>`<option value="${k}" ${(o.paid||'unknown')===k?'selected':''}>${l}</option>`).join('')}</select></label>
 <fieldset class="full admdates"><legend>Dates (copy them from the advert)</legend>${o.status!=='approved'&&(o.auto_opens||o.auto_closes)?`<p class="dhint">${ms('lightbulb')}<span>GetIN read ${[o.auto_opens&&'the opening date',o.auto_closes&&'the closing date'].filter(Boolean).join(' and ')} from the advert${o.date_hint?`: “${esc(o.date_hint)}”`:''}. Check them against the advert before publishing.</span></p>`:o.status!=='approved'&&o.dates_checked?`<p class="dhint">${ms('error')}<span>No dates found on the advert page. Open it and copy them in.</span></p>`:''}<label>Opening date<input type="date" name="opens" value="${o.opens||(o.status!=='approved'&&o.auto_opens)||''}"></label><label>Closing date<input type="date" name="closes" value="${o.closes||(o.status!=='approved'&&o.auto_closes)||''}"></label><label class="ck"><input type="checkbox" name="noclose" ${o.status==='approved'&&!o.closes?'checked':''}>No closing date on the advert (rolling)</label></fieldset>
 <label>Minimum CGPA (5-point)<select name="min_cgpa">${[['','None stated'],['2.4','2.4 (2:2)'],['3.0','3.0'],['3.5','3.5 (2:1)'],['4.0','4.0'],['4.5','4.5 (First)']].map(([k,l])=>`<option value="${k}" ${String(o.min_cgpa??'')===k||(o.min_cgpa&&Number(o.min_cgpa)===Number(k))?'selected':''}>${l}</option>`).join('')}</select></label>
 <fieldset class="full"><legend>Levels (leave empty for any)</legend>${['100','200','300','400','500'].map(l=>`<label class="ck"><input type="checkbox" name="levels" value="${l}" ${chk(o.levels,l)}>${l}L</label>`).join('')}</fieldset>
 <fieldset class="full"><legend>Courses (leave empty for any engineering course)</legend>${ALL_COURSES.map(c=>`<label class="ck"><input type="checkbox" name="courses" value="${c}" ${chk(o.courses,c)}>${c.replace(' Engineering','')}</label>`).join('')}</fieldset>
 <label class="full">Note for students (optional)<textarea name="notes" maxlength="1000" placeholder="e.g. Needs a SIWES letter addressed to HR. Aptitude test online.">${esc(o.notes||'')}</textarea></label>
 <p class="full admhint">Check on the company site that the opening is real, current and doesn’t ask for any payment before approving.</p>
 ${o._sug&&o._sug.length?`<p class="full dhint">${ms('lightbulb')}<span>GetIN pre-filled from the title: <b>${esc(o._sug.join(' · '))}</b>. Change anything the advert says differently.</span></p>`:''}<div class="full admbtns"><button class="btn primary" type="submit">${o.status==='approved'?'Save changes':'Approve and publish'}</button><button class="btn secondary" type="button" data-admopen="">Cancel</button></div></form>`;}
function admCompanies(){const A=state.adm;const order=['unreachable','no_careers_page','needs_browser','blocked','error','new','ok','paused'];
 const R=A.rows.slice().sort((a,b)=>order.indexOf(a.status)-order.indexOf(b.status)||a.name.localeCompare(b.name));
 return `<p class="admhint">Companies the checker couldn’t read are listed first. Paste the right careers page link to fix one; it is rechecked within a few hours.</p>`+R.map(c=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc(c.name)}</b><span class="m">${esc(c.domain)} · ${esc(c.sector||'')} · ${ST_L[c.status]||c.status}${c.error?' · '+esc(c.error):''}${c.last_checked?' · checked '+fmtD(c.last_checked):''}</span>
 <form class="admco" data-admco="${c.id}"><input name="careers_url" value="${esc(c.careers_url||'')}" placeholder="https://… careers page" maxlength="600"><button class="btn secondary sm" type="submit">Save</button><button class="btn secondary sm" type="button" data-admpause="${c.id}" data-on="${c.active?'0':'1'}">${c.active?'Pause':'Resume'}</button></form></div></div></div>`).join('');}
const ATS_OF=u=>{for(const [n,rx] of [['workday',/myworkdayjobs\.com/],['greenhouse',/greenhouse\.io/],['lever',/lever\.co/],['smartrecruiters',/smartrecruiters\.com/],['oracle',/oraclecloud\.com\/hcmUI/],['successfactors',/successfactors|sapsf/],['taleo',/taleo\.net/]])if(rx.test(u))return n;return 'page';};
document.addEventListener('click',async e=>{const t=e.target.closest('[data-admtab],[data-admreload],[data-admopen],[data-admset],[data-admpause]');if(!t)return;const d=t.dataset,A=state.adm;
 if(d.admtab){A.tab=d.admtab;A.open=null;A.rows=[];admLoad();return;}
 if('admreload' in d){admLoad();return;}
 if(d.admopen!==undefined){A.open=d.admopen||null;admPaint();return;}
 if(d.admset){const {error}=await sb.from('openings').update({status:d.to,reviewed_by:AU.id,reviewed_at:new Date().toISOString()}).eq('id',d.admset);if(error){toast('Couldn’t save: '+error.message);return;}A.rows=A.rows.filter(o=>o.id!==d.admset);if(A.stats&&d.to==='rejected')A.stats.nNew--;admPaint();toast(d.to==='rejected'?'Rejected':d.to==='closed'?'Marked closed':'Moved back to review');return;}
 if(d.admpause){const {error}=await sb.from('companies').update({active:d.on==='1',status:d.on==='1'?'new':'paused'}).eq('id',+d.admpause);if(error){toast('Couldn’t save');return;}admLoad();return;}});
document.addEventListener('change',e=>{const f=e.target.closest('[data-admf]');if(!f)return;state.adm[f.dataset.admf]=f.checked;admPaint();});
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-admform],[data-admco]');if(!f)return;e.preventDefault();const A=state.adm,fd=new FormData(f);
 if(f.dataset.admco){const u=(fd.get('careers_url')||'').trim();if(u&&!/^https?:\/\//.test(u)){toast('Use a full link starting with https://');return;}
  const {error}=await sb.from('companies').update({careers_url:u||null,ats:u?ATS_OF(u):null,status:u?'ok':'new',error:null,last_checked:null}).eq('id',+f.dataset.admco);toast(error?'Couldn’t save':'Saved. It will be checked in the next few runs.');if(!error)admLoad();return;}
 const id=f.dataset.admform,o=A.rows.find(x=>x.id===id),url=(fd.get('url')||'').trim();
 const opens=fd.get('opens')||null,closes=fd.get('closes')||null,today=new Date().toISOString().slice(0,10);
 if(!closes&&!fd.get('noclose')){toast('Add the closing date, or tick “No closing date on the advert”');return;}
 if(closes&&fd.get('noclose')){toast('Untick “No closing date” or clear the closing date');return;}
 if(opens&&closes&&opens>closes){toast('The opening date must be before the closing date');return;}
 if(closes&&closes<today&&o.status!=='approved'&&!confirm('This closing date has already passed. Publish it as closed?'))return;
 const row={title:fd.get('title').trim(),location:fd.get('location').trim()||null,kind:fd.get('kind'),paid:fd.get('paid'),opens,closes,min_cgpa:fd.get('min_cgpa')?Number(fd.get('min_cgpa')):null,levels:fd.getAll('levels'),courses:fd.getAll('courses'),notes:fd.get('notes').trim()||null,status:'approved',reviewed_by:AU.id,reviewed_at:new Date().toISOString()};
 if(url){if(!/^https?:\/\//.test(url)){toast('Use a full link starting with https://');return;}row.url=url;}
 const {error}=await sb.from('openings').update(row).eq('id',id);if(error){toast('Couldn’t save: '+error.message);return;}
 toast(o.status==='approved'?'Changes saved':'Published to students');if(o.status!=='approved'){A.post=waPostText({...o,...row});A.rows=A.rows.filter(x=>x.id!==id);if(A.stats)A.stats.nNew--;}else Object.assign(o,row);A.open=null;LIVE_LOADED=false;JOBS.splice(0,LIVE_N);LIVE_N=0;loadLiveJobs();admPaint();});

setTimeout(loadLiveJobs,0);
/* ---- WhatsApp sharing and alerts ---- */
// Paste the link of the GetIN WhatsApp channel here (WhatsApp → Updates → your channel → Channel link).
// While it is empty, the "Alerts on WhatsApp" button stays hidden.
function waPostText(o){const lv=(o.levels||[]).map(l=>l+'L').join(', '),co=(o.company&&o.company.name)||'';
 const who=[(o.courses||[]).length?o.courses.join(', '):'Engineering students',lv,o.min_cgpa?`CGPA ${o.min_cgpa}+`:''].filter(Boolean).join(' · ');
 return [`New on GetIN: ${o.title}${co?`, ${co}`:''}`,[KIND_L[o.kind]||'Internship',o.paid==='paid'?'Paid':o.paid==='unpaid'?'Unpaid':''].filter(Boolean).join(' · '),
  `Who can apply: ${who}`,o.opens&&o.opens>new Date().toISOString().slice(0,10)?`Opens: ${fmtLong(o.opens)}`:null,o.closes?`Closes: ${fmtLong(o.closes)}`:'Closing date: not given, apply early',`Apply: ${o.url}`,'',`See if you qualify and get ready: ${SITE()}#/internships`].filter(x=>x!==null).join('\n');}
function admPost(){const P=state.adm.post;if(!P)return '';
 return `<div class="admpost"><div class="h">${ms('campaign')}<b>Published. Post it to the GetIN WhatsApp channel</b><button class="ib sm" data-admpostx aria-label="Close">${ms('close')}</button></div>
 <textarea readonly rows="8">${esc(P)}</textarea>
 <div class="row"><button class="btn primary" data-admcopy>${ms('content_copy')}Copy message</button>${WA_CHANNEL?`<a class="btn secondary" href="${WA_CHANNEL}" target="_blank" rel="noopener">Open the channel</a>`:''}<a class="btn secondary" href="${waLink(P)}" target="_blank" rel="noopener">Send in a chat or group</a></div>
 <p>WhatsApp doesn’t let websites post to channels, so copy the message, open the channel and paste it.</p></div>`;}

/* ================= Admin: mentors and partner requests ================= */
function admIds(){const A=state.adm,L=A.ids||[],f=A.idf||'pending';
 const tok=x=>new Set(String(x||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^a-z]+/).filter(w=>w.length>1));
 const match=(a,b)=>{const A1=tok(a),B1=tok(b);if(!A1.size||!B1.size)return null;let c=0;A1.forEach(w=>{if(B1.has(w))c++;});return c>=2||(c>=1&&Math.min(A1.size,B1.size)===1);};
 const pill=s=>`<span class="pill ${s==='approved'?'green':s==='pending'?'amber':'grey'}">${{pending:'To check',approved:'Confirmed',rejected:'Not confirmed'}[s]||s}</span>`;
 const cnt=k=>L.filter(x=>x.status===k).length,V=L.filter(x=>f==='all'||x.status===f);
 const rows=V.length?V.map(x=>{const m=match(x.full_name,x.signup_name||x.profile_name);return `<div class="admrow"><div class="admh"><div class="t"><b>${esc(x.full_name)}</b><span>${[esc(x.course||'?'),esc(x.level||''),esc(x.university||'?')].filter(Boolean).join(' · ')}</span>
  <span class="m">GetIN name: <b>${esc(x.signup_name||x.profile_name||'—')}</b> ${m===true?'<span class="pill green">Names match</span>':m===false?'<span class="pill amber">Names differ</span>':''} · ${esc(x.email||'')}</span>
  <span class="m"><a href="${esc(x.linkedin)}" target="_blank" rel="noopener nofollow">${ms('north_east')} Open LinkedIn</a> · sent ${new Date(x.submitted_at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}${x.sessions?` · ${x.sessions} session requests`:''}</span>
  ${x.note?`<span class="m">Note: ${esc(x.note)}</span>`:''}<span>${pill(x.status)}</span></div>
  <div class="admact">${x.status!=='approved'?`<button class="btn primary sm" data-admid="${x.user_id}" data-to="approved">Confirm</button>`:''}${x.status!=='rejected'?`<button class="btn secondary sm" data-admid="${x.user_id}" data-to="rejected">Not a match</button>`:''}</div></div></div>`;}).join('')
  :`<div class="empty"><b>${f==='pending'?'No profiles waiting':'Nothing here'}</b>Students send their LinkedIn link the first time they book a mentor or a mock interview.</div>`;
 return `<p class="admhint">Open each LinkedIn profile and check three things: the name matches, the school matches and the course (department) matches. Confirm only if all three match. Students cannot book mentors or mock interviews until they are confirmed.</p>
 <div class="chips trichips" role="tablist" aria-label="Filter profile checks">${[['pending','To check'],['approved','Confirmed'],['rejected','Not confirmed'],['all','All']].map(([k,l])=>`<button class="chip ${f===k?'on':''}" data-admidf="${k}">${l}${k!=='all'?' · '+cnt(k):''}</button>`).join('')}</div>${rows}`;}
document.addEventListener('click',e=>{const t=e.target.closest('[data-admidf]');if(!t)return;state.adm.idf=t.dataset.admidf;admPaint();});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-admid]');if(!t)return;let note='';
 if(t.dataset.to==='rejected'){note=prompt('Tell the student what did not match (they will see this):','Your LinkedIn name, school or course does not match your GetIN profile.');if(note===null)return;}
 t.disabled=true;const {error}=await sb.rpc('admin_set_identity',{p_user:t.dataset.admid,p_status:t.dataset.to,p_note:note});
 if(error){t.disabled=false;toast(error.message);return;}toast(t.dataset.to==='approved'?'Confirmed. They can now book mentors.':'Marked as not confirmed. The student has been told.');admLoad();});
function admMentors(){const A=state.adm,D=A.mt||{mentors:[],founding:[]};
 const pill=s=>`<span class="pill ${s==='approved'?'green':s==='pending'?'amber':'grey'}">${{pending:'To review',approved:'Live',paused:'Paused',rejected:'Rejected'}[s]||s}</span>`;
 const ms_=D.mentors.length?D.mentors.map(m=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc(m.name)}</b><span>${['Ex-'+esc(m.company)+(m.intern_year?' ('+esc(m.intern_year)+')':''),esc(m.course||''),esc(m.university||'')].filter(Boolean).join(' · ')}</span>
  <span class="m"><a href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.linkedin?` · <a href="${esc(m.linkedin)}" target="_blank" rel="noopener nofollow">LinkedIn</a>`:' · no LinkedIn'} · ${m.sessions} sessions</span>
  <span class="m">${esc((MCATF[m.cat]||['?'])[0])}${m.focus&&m.focus[0]?' · '+esc(m.focus[0]):''} · ${(m.slots||[]).map(slotText).join(', ')}</span>${m.bio?`<span class="m">“${esc(m.bio)}”</span>`:''}${(()=>{const C=m.checks||[];if(!C.length)return '';const hard=C.filter(c=>!c.soft),ok=hard.filter(c=>c.ok).length;return `<div class="mchk"><b class="${ok===hard.length?'g':ok>=hard.length-1?'a':'r'}">Auto-checks: ${ok} of ${hard.length} passed</b>${C.map(c=>`<span class="${c.ok?'ok':c.soft?'soft':'no'}">${c.ok?'✓':c.soft?'–':'✗'} ${esc(c.t)}</span>`).join('')}<small>These only show the details are consistent. Before approving, still see an offer letter, a completion letter or a SIWES logbook page.</small>${m.proof_path?`<button class="btn primary sm" data-mproofview="${esc(m.proof_path)}">View proof</button>`:''}${m.status==='pending'?`<a class="btn secondary sm" href="mailto:${esc(m.email)}?subject=${encodeURIComponent('GetIN mentor application: proof of internship')}&body=${encodeURIComponent(`Dear ${m.name||'Mentor'},\n\nThank you for applying to mentor students on GetIN.\n\nBefore we approve your profile, please upload one of the following documents on your mentor page (https://daniel-gua.github.io/getin/#/mentor), where only the GetIN team can see it, or reply to this email with it showing your internship at ${m.company||'the company'}${m.intern_year?' ('+m.intern_year+')':''}:\n\n1. Your offer letter or acceptance letter\n2. Your completion letter or certificate\n3. A page of your SIWES logbook signed by the company\n\nYou may cover any personal details you do not wish to share, such as your home address or salary.${C.find(c=>c.k==='li'&&!c.ok)?'\n\nPlease also send a link to your LinkedIn profile (for example linkedin.com/in/your-name).':''}\n\nWe will review it within two working days.\n\nKind regards,\nThe GetIN Team`)}">Ask for proof by email</a>`:''}</div>`;})()}<span>${pill(m.status)}</span></div>
  <div class="admact">${m.status!=='approved'?`<button class="btn primary sm" data-admmentor="${m.id}" data-to="approved">Approve</button>`:`<button class="btn secondary sm" data-admmentor="${m.id}" data-to="paused">Pause</button>`}${m.status!=='rejected'?`<button class="btn secondary sm" data-admmentor="${m.id}" data-to="rejected">Reject</button>`:''}</div></div></div>`).join('')
  :'<div class="empty"><b>No mentor applications yet</b>Past interns apply from Mentors → Become a mentor.</div>';
 return `<p class="admhint">GetIN now runs automatic checks on each application (email, LinkedIn link and name, company, year, duplicates). Still check proof of the internship before approving: an offer or completion letter, a SIWES logbook page, or someone at the company. Approved mentors appear on the Mentors page with their weekly times.</p>${ms_}
 <h3 class="agh" style="margin:18px 0 6px">Requests for founding mentors</h3><p class="admhint">Tunde, Chidi, Amina, Ngozi and Bola don’t have mentor accounts yet, so GetIN arranges their sessions. Contact the mentor, then confirm here with the meeting link.</p>
 ${D.founding.length?D.founding.map(s=>sessCard(s,'',true)).join(''):'<div class="empty"><b>No requests</b></div>'}`;}
const PTS_ST=[['new','New'],['contacted','Contacted'],['meeting','Meeting set'],['signed','Signed'],['closed','Closed']];
function admPartners(){const L=state.adm.pt||[];if(!L.length)return '<div class="empty"><b>No partner requests yet</b>They come from “Partner with GetIN” on the For universities page.</div>';
 return L.map(r=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc(r.university)}${r.faculty?' · '+esc(r.faculty):''}</b><span>${esc(r.name)}${r.role?' · '+esc(r.role):''}</span>
  <span class="m"><a href="mailto:${esc(r.email)}">${esc(r.email)}</a>${r.phone?' · '+esc(r.phone):''}${r.students?' · about '+Number(r.students).toLocaleString('en-GB')+' students':''} · ${fmtD(r.created_at)}</span>${r.message?`<span class="m">“${esc(r.message)}”</span>`:''}</div></div>
  <form class="admpt" data-admpt="${r.id}"><label class="select f"><select name="status">${PTS_ST.map(([k,l])=>`<option value="${k}" ${r.status===k?'selected':''}>${l}</option>`).join('')}</select>${ms('expand_more','r')}</label><div class="inp"><input name="note" maxlength="500" value="${esc(r.admin_note||'')}" placeholder="Team note, e.g. call booked for Tue"></div><button class="btn secondary sm" type="submit">Save</button></form></div>`).join('');}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-admmentor]');if(!t)return;t.disabled=true;
 const {error}=await sb.rpc('admin_set_mentor',{p_id:t.dataset.admmentor,p_status:t.dataset.to});if(error){t.disabled=false;toast(error.message);return;}
 toast({approved:'Approved. They can now be booked.',paused:'Paused',rejected:'Rejected'}[t.dataset.to]);MT.real=null;admLoad();});
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-admpt]');if(!f)return;e.preventDefault();
 const {error}=await sb.rpc('admin_set_partner',{p_id:+f.dataset.admpt,p_status:f.status.value,p_note:f.note.value});toast(error?error.message:'Saved');if(!error){const r=(state.adm.pt||[]).find(x=>x.id===+f.dataset.admpt);if(r){r.status=f.status.value;r.admin_note=f.note.value;}}});
/* Admin: contacts tab */
const CT_HELP='Paste rows from a sheet: company, email or apply link, contact name, role, location. One company per line; columns separated by tabs (straight from Google Sheets) or commas.';
function ctGuessKind(email,url,person){if(url&&!email)return 'portal';if(person)return 'person';const l=(email||'').split('@')[0].toLowerCase();
 if(/career|job|recruit|talent|vacanc|intern/.test(l))return 'careers';if(/^hr|human|people|personnel/.test(l))return 'hr';
 if(/^(info|contact|enquir|hello|admin|office|mail)/.test(l))return 'general';
 return /[a-z][._][a-z]/.test(l)||(l.length>=10&&!/\d/.test(l))?'person':'general';}
function ctParse(txt){const out=[],bad=[];String(txt||'').split(/\r?\n/).forEach((line,i)=>{if(!line.trim())return;const p=(line.includes('\t')?line.split('\t'):line.split(',')).map(x=>x.trim().replace(/[.,;]+$/,''));
 const company=p[0],v=p[1]||'';if(!company||company.length<2||/^company/i.test(company)){if(company&&!/^company/i.test(company))bad.push(i+1);return;}
 const email=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)?v:null,url=!email&&/^https?:\/\//.test(v)?v:null;if(!email&&!url){bad.push(i+1);return;}
 const person=(p[2]||'').replace(/^ceo\s*-\s*/i,'')||null;out.push({company,email,url,person,role:p[3]||(/^ceo/i.test(p[2]||'')?'CEO':null),location:p[4]||null,kind:ctGuessKind(email,url,person)});});return {rows:out,bad};}
function admContacts(){const A=state.adm,isNew=c=>!c.is_public&&/^(Auto|Job advert|Company website)/.test(c.source||''),nNew=(A.ct||[]).filter(isNew).length,L=(A.ct||[]).filter(c=>(!A.ctnew||isNew(c))&&(!A.ctq||(c.company+' '+(c.email||'')+' '+(c.person||'')).toLowerCase().includes(A.ctq.toLowerCase()))).sort((a,b)=>(isNew(b)?1:0)-(isNew(a)?1:0)||(a.kind==='general')-(b.kind==='general'));
 return `<div class="admpost ctadd"><div class="h">${ms('mail')}<b>Add HR and careers emails</b></div><p>${CT_HELP}</p>
 <textarea id="ctpaste" rows="5" placeholder="Shell Nigeria	careers@shell.com&#10;Crestech Engineering	hr@crestechengineering.com	Monisola Olalere	HR manager	Lagos"></textarea>
 <label class="ck"><input type="checkbox" id="ctpub" checked> Publish company inboxes to students straight away (named staff emails stay hidden until you publish them one by one)</label>
 <div class="row"><button class="btn primary" data-ctadd>Add contacts</button></div></div>
 <div class="admfil"><input id="ctq" placeholder="Search contacts" value="${esc(A.ctq||'')}" style="height:36px;border-radius:10px;border:0;box-shadow:inset 0 0 0 1px var(--hair);padding:0 12px;min-width:240px"><span>${(A.ct||[]).length} contacts · ${(A.ct||[]).filter(c=>c.is_public).length} shown to students</span>${nNew?`<button class="chip ${A.ctnew?'on':''}" data-ctnew>${ms('fact_check')}Found by GetIN, to check (${nNew})</button>`:''}</div>
 <p class="admhint">GetIN finds these on each company’s own website. Open “Where we found it”, check the address is on the page and meant for job or internship enquiries, then publish. General inboxes (info@, contact@) are a last resort: publish one only if the company lists no HR address.</p>
 <p class="admhint">Students see published contacts in the Directory. Only publish a named person’s email if they’ve agreed to be contacted by students; otherwise publish the company’s careers or HR inbox.</p>
 ${L.length?L.map(c=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc(c.company)}</b><span>${c.email?esc(c.email):`<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.url)}</a>`}</span><span class="m">${esc(CT_KIND[c.kind]||c.kind)}${c.person?' · '+esc(c.person):''}${c.role?' · '+esc(c.role):''}${c.location?' · '+esc(c.location):''}${c.source?' · from '+esc(c.source):''}</span>${c.note?`<span class="m">${esc(c.note)}</span>`:''}${c.email&&c.url?`<span><a href="${esc(c.url)}" target="_blank" rel="noopener">${ms('open_in_new')} Where we found it</a></span>`:''}<span><em class="b ${c.is_public?'g':'a'}">${c.is_public?'Shown to students':'Hidden'}</em></span></div>
  <div class="admact"><button class="btn ${c.is_public?'secondary':'primary'} sm" data-ctpub="${c.id}" data-on="${c.is_public?0:1}">${c.is_public?'Hide':'Publish'}</button><button class="btn secondary sm" data-ctdel="${c.id}">Delete</button></div></div></div>`).join('')
 :'<div class="empty"><b>No contacts yet</b>Paste a list above.</div>'}`;}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-ctadd],[data-ctpub],[data-ctdel],[data-ctnew]');if(!t)return;const A=state.adm;
 if('ctnew' in t.dataset){A.ctnew=!A.ctnew;admPaint();return;}
 if('ctadd' in t.dataset){const {rows,bad}=ctParse($('#ctpaste').value);if(!rows.length){toast(bad.length?'Couldn’t read those lines: each needs a company and an email or link':'Paste at least one line');return;}
  const pub=$('#ctpub').checked;t.disabled=true;t.textContent='Adding…';let ok=0,dup=0,err=0;
  for(const r of rows){const {error}=await sb.from('company_contacts').insert({...r,is_public:pub&&r.kind!=='person',source:'Admin paste',note:r.kind==='person'?'Named staff email: publish only with their OK':null});
   if(!error)ok++;else if(error.code==='23505')dup++;else err++;}
  toast(`${ok} added${dup?`, ${dup} already there`:''}${err?`, ${err} couldn’t be saved`:''}${bad.length?`, ${bad.length} line${bad.length>1?'s':''} skipped (line ${bad.slice(0,5).join(', ')})`:''}`);CT.for=null;admLoad();return;}
 if(t.dataset.ctpub){const on=t.dataset.on==='1',c=(A.ct||[]).find(x=>x.id===+t.dataset.ctpub);
  if(on&&c&&c.kind==='person'&&!confirm(`Publish ${c.person||'this person'}’s own email to students? Only do this if they’ve agreed.`))return;
  const {error}=await sb.from('company_contacts').update({is_public:on,updated_at:new Date().toISOString()}).eq('id',+t.dataset.ctpub);if(error){toast(error.message);return;}if(c)c.is_public=on;CT.for=null;admPaint();toast(on?'Shown to students':'Hidden');return;}
 if(t.dataset.ctdel){if(!confirm('Delete this contact?'))return;const {error}=await sb.from('company_contacts').delete().eq('id',+t.dataset.ctdel);if(error){toast(error.message);return;}A.ct=(A.ct||[]).filter(x=>x.id!==+t.dataset.ctdel);CT.for=null;admPaint();toast('Deleted');}});
document.addEventListener('input',e=>{if(e.target.id==='ctq'){state.adm.ctq=e.target.value;const p=e.target.selectionStart;admPaint();const i=$('#ctq');if(i){i.focus();i.setSelectionRange(p,p);}}});
/* Admin: feedback tab */
const FB_ST=[['new','New'],['seen','Seen'],['fixed','Fixed'],['wontfix','Won’t fix']];
const PL_MODE={practice:'Practice',timed:'Timed',proc:'Proctored'},PL_REM={new_opening:'New opening matches',deadline:'Closing-date reminders',opens_today:'“Open now” alerts',follow_up:'Follow-up nudges'};
function plBars(list,lab=k=>k){const L=(list||[]).slice(0,8),mx=Math.max(1,...L.map(x=>x.n));return L.length?`<div class="plbars">${L.map(x=>`<div><span>${esc(lab(x.k))}</span><i style="width:${Math.max(4,Math.round(x.n/mx*100))}%"></i><b>${x.n}</b></div>`).join('')}</div>`:'<p class="plnone">Nothing yet</p>';}
function plSummary(P){const pct=(a,b)=>b?Math.round(a/b*100)+'%':'–';const sch=P.school||'all universities';
 return [`GetIN pilot report: ${sch}`,`As of ${new Date(P.generated_at).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}`,'',
 `Students signed up: ${P.students} (${P.new_7d} in the last 7 days)`,`Active in the last 7 days: ${P.active_7d}; last 30 days: ${P.active_30d}`,
 `Aptitude tests taken: ${P.tests} by ${P.test_takers} students${P.avg_percent!=null?`, average score ${P.avg_percent}%`:''}`,`Proctored tests: ${P.proctored} (${P.proctored_clean} with no rule breaks); certificates issued: ${P.certificates}`,
 `Applications tracked: ${P.apps} by ${P.app_students} students. Reached a test: ${P.app_tests}; interview: ${P.app_interviews}; offer: ${P.app_offers}`,
 `Mentor sessions requested: ${P.mentor_requests} (${P.mentor_done} held); ex-intern mock interview requests: ${P.peer_requests}`,
 `Live internship openings on GetIN: ${P.openings_live} (${P.openings_30d} published in the last 30 days), from ${P.companies} companies watched`,'',
 'Counts only: GetIN does not share students’ names, scores or contact details.'].join('\n');}
function admPilot(){const A=state.adm,P=A.pilot;if(!P)return '<div class="empty"><b>Loading…</b></div>';if(P.err)return `<div class="empty"><b>Couldn’t load the report</b>${esc(P.err)}</div>`;
 const tile=(n,l,sub)=>`<div class="pltile"><b>${n??'–'}</b><span>${l}</span>${sub?`<em>${sub}</em>`:''}</div>`;
 const W=P.weeks||[],wm=Math.max(1,...W.map(w=>Math.max(w.joined,w.active)));
 const fun=[['Tracked',P.apps],['Reached a test',P.app_tests],['Interview',P.app_interviews],['Offer',P.app_offers]],fm=Math.max(1,P.apps);
 return `<div class="plhead"><label>University<select id="plschool"><option value="">All universities</option>${(P.schools||[]).map(x=>`<option ${A.pschool===x.k?'selected':''} value="${esc(x.k)}">${esc(x.k)} (${x.n})</option>`).join('')}</select></label>
  <div class="plbtns"><button class="btn secondary sm" data-plcopy>${ms('content_copy')}Copy summary</button><button class="btn secondary sm" data-plprint>${ms('print')}Print</button></div></div>
 <p class="plnote">${ms('lock')}Counts only, never names, scores or emails, so it’s safe to share with a university. Until launch, the numbers include test accounts.</p>
 <div class="pltiles">${tile(P.students,'Students signed up',`${P.new_7d} new this week`)}${tile(P.active_7d,'Active this week',`${P.active_30d} in the last 30 days`)}${tile(P.tests,'Aptitude tests taken',P.avg_percent!=null?`Average ${P.avg_percent}%`:'')}${tile(P.apps,'Applications tracked',`by ${P.app_students} students`)}${tile(P.mentor_requests,'Mentor sessions requested',`${P.mentor_done} held`)}${tile(P.openings_live,'Live openings',`${P.openings_30d} published in 30 days`)}</div>
 <div class="plgrid">
  <div class="box"><h3>Sign-ups and activity by week</h3><div class="plweeks">${W.map(w=>`<div title="Week of ${w.w}: ${w.joined} joined, ${w.active} active"><i class="j" style="height:${Math.round(w.joined/wm*100)}%"></i><i class="a" style="height:${Math.round(w.active/wm*100)}%"></i><span>${new Date(w.w).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</span></div>`).join('')}</div><p class="plkey"><i class="j"></i>Joined <i class="a"></i>Active</p></div>
  <div class="box"><h3>Applications</h3><div class="plbars">${fun.map(([l,n])=>`<div><span>${l}</span><i style="width:${Math.max(4,Math.round(n/fm*100))}%"></i><b>${n}</b></div>`).join('')}</div><p class="plnone">Stages are what students mark in their tracker.</p></div>
  <div class="box"><h3>Students by course</h3>${plBars(P.by_course)}</div>
  <div class="box"><h3>Students by level</h3>${plBars(P.by_level,k=>k==='?'?'Not stated':k+'L')}</div>
  <div class="box"><h3>Tests by type</h3>${plBars(P.tests_by_mode,k=>PL_MODE[k]||k)}<p class="plnone">Proctored: ${P.proctored} (${P.proctored_clean} with no rule breaks) · Certificates: ${P.certificates} · Department matches: ${P.matches}</p></div>
  <div class="box"><h3>Reminders sent (30 days)</h3>${plBars(P.reminders_30d,k=>PL_REM[k]||k)}</div>
 </div>`;}
document.addEventListener('change',e=>{if(e.target.id==='plschool'){state.adm.pschool=e.target.value||null;state.adm.pilot=null;admPaint();admLoad();}});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-plcopy],[data-plprint]');if(!t)return;const P=state.adm.pilot;if(!P||P.err)return;
 if('plcopy' in t.dataset){try{await navigator.clipboard.writeText(plSummary(P));toast('Summary copied. Paste it into an email or WhatsApp');}catch(_){prompt('Copy this summary:',plSummary(P));}}
 else{document.body.classList.add('plprinting');window.print();setTimeout(()=>document.body.classList.remove('plprinting'),500);}});
function admFeedback(){const fst=state.adm.fbst||'new',L=(state.adm.fb||[]).filter(f=>fst==='all'||f.status===fst),all=state.adm.fb||[],cnt=k=>all.filter(f=>f.status===k).length;
 return `<div class="admfil">${[['all','All · '+all.length],...FB_ST.map(([k,l])=>[k,l+' · '+cnt(k)])].map(([k,l])=>`<button class="chip ${(state.adm.fbst||'new')===k?'on':''}" data-fbst="${k}">${l}</button>`).join('')}</div>
 ${L.length?L.map(f=>`<div class="admrow"><div class="admh"><div class="t"><b>${esc((FB_KINDS.find(k=>k[0]===f.kind)||['','Feedback'])[1])}</b><span class="fbmsg">${esc(f.message)}</span>
  <span class="m">${f.who?esc(f.who):'Not signed in'}${f.course?' · '+esc(shortCourse(f.course)):''}${f.level?' · '+esc(f.level):''}${f.school?' · '+esc(uShort(f.school)):''} · ${fmtD(f.created_at)} · page ${esc(f.page||'')}</span>
  <span class="m">${esc(f.device||'')}${f.email?` · <a href="mailto:${esc(f.email)}">${esc(f.email)}</a>`:''}${f.contact?' · reply to '+esc(f.contact):''}</span></div></div>
  <form class="admpt" data-fbset="${f.id}"><label class="select f"><select name="status">${FB_ST.map(([k,l])=>`<option value="${k}" ${f.status===k?'selected':''}>${l}</option>`).join('')}</select>${ms('expand_more','r')}</label><div class="inp"><input name="note" maxlength="500" value="${esc(f.admin_note||'')}" placeholder="Team note, e.g. fixed on 23 Dec"></div><button class="btn secondary sm" type="submit">Save</button></form></div>`).join('')
 :'<div class="empty"><b>Nothing here</b>Feedback from testers shows up here.</div>'}`;}
document.addEventListener('click',e=>{const t=e.target.closest('[data-fbst]');if(t){state.adm.fbst=t.dataset.fbst;admPaint();}});
document.addEventListener('submit',async e=>{const f=e.target.closest('[data-fbset]');if(!f)return;e.preventDefault();
 const {error}=await sb.rpc('admin_set_feedback',{p_id:+f.dataset.fbset,p_status:f.status.value,p_note:f.note.value});toast(error?error.message:'Saved');
 if(!error){const r=(state.adm.fb||[]).find(x=>x.id===+f.dataset.fbset);if(r){r.status=f.status.value;r.admin_note=f.note.value;}admPaint();}});

/* Admin: videos found by the weekly YouTube search */
const TV_ST=[['new','To check'],['approved','Shown to students'],['hidden','Hidden']];
function tvGuide(g){try{const x=(typeof TESTDAY!=='undefined'?TESTDAY:[]).find(t=>t.id===g);return x?(x.co+(x.intern?' · internship':'')):g;}catch(e){return g;}}
function admVideos(){const st=state.adm.tvst||'new',all=state.adm.tv||[],L=all.filter(v=>v.status===st),cnt=k=>all.filter(v=>v.status===k).length;
 return `<div class="admfil">${TV_ST.map(([k,l])=>`<button class="chip ${st===k?'on':''}" data-tvst="${k}">${l} · ${cnt(k)}</button>`).join('')}</div>
 <p class="trihelp">Found every Monday by searching YouTube for each company’s test. Approve a video only if a past applicant explains the real process. Hide adverts, “buy past questions” offers, and unrelated videos. Approved videos show on the matching test guide and job pages.</p>
 ${L.length?L.map(v=>`<div class="admrow tvrow"><div class="admh">${v.thumb?`<a href="${esc(v.url)}" target="_blank" rel="noopener" class="tvthumb"><img src="${esc(v.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()"></a>`:''}<div class="t"><b><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.title)}</a></b>
  <span class="m">${esc(v.channel||'YouTube')}${v.published_at?' · posted '+fmtD(v.published_at):''} · for ${esc(tvGuide(v.guide))}</span><span class="m">Search: “${esc(v.query||'')}” · found ${fmtD(v.found_at)}</span></div></div>
  <div class="admact">${v.status!=='approved'?`<button class="btn primary sm" data-tvset="${esc(v.id)}" data-to="approved">Show to students</button>`:''}${v.status!=='hidden'?`<button class="btn secondary sm" data-tvset="${esc(v.id)}" data-to="hidden">Hide</button>`:''}${v.status!=='new'?`<button class="btn ghost sm" data-tvset="${esc(v.id)}" data-to="new">Move back to check</button>`:''}</div></div>`).join('')
 :`<div class="empty"><b>Nothing here</b>${st==='new'?'All caught up. New videos arrive every Monday morning.':'No videos in this list yet.'}</div>`}`;}
document.addEventListener('click',e=>{const t=e.target.closest('[data-tvst]');if(t){state.adm.tvst=t.dataset.tvst;admPaint();}});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-tvset]');if(!t)return;t.disabled=true;
 const {error}=await sb.from('test_videos').update({status:t.dataset.to}).eq('id',t.dataset.tvset);
 if(error){t.disabled=false;toast(error.message);return;}
 const v=(state.adm.tv||[]).find(x=>String(x.id)===t.dataset.tvset);if(v)v.status=t.dataset.to;
 if(state.adm.stats)state.adm.stats.nVid=(state.adm.tv||[]).filter(x=>x.status==='new').length;
 if(typeof TVIDS!=='undefined')TVIDS=null;
 toast({approved:'Shown to students',hidden:'Hidden',new:'Moved back to check'}[t.dataset.to]);admPaint();});

/* Mentor pay: ₦4,000 per confirmed session, at most 15 per mentor a month, paid by Paystack transfer */
const PAY_RATE=4000,PAY_CAP=15;
const payFee=n=>n<=0?0:n<=5000?10:n<=50000?25:50;
function payMonth(){const d=state.adm.pm||(()=>{const x=new Date(Date.now()+3600e3);return x.getUTCFullYear()+'-'+String(x.getUTCMonth()+1).padStart(2,'0');})();state.adm.pm=d;return d+'-01';}
function payShift(k){const [y,m]=payMonth().split('-').map(Number);const d=new Date(Date.UTC(y,m-1+k,1));state.adm.pm=d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');}
function admPay(){const P=state.adm.pay;const mon=new Date(payMonth()+'T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric'});
 const nav=`<div class="admfil"><button class="chip" data-paym="-1" aria-label="Previous month">‹</button><b style="align-self:center;padding:0 8px">${mon}</b><button class="chip" data-paym="1" aria-label="Next month">›</button></div>`;
 if(P&&P.err)return nav+`<div class="empty"><b>Couldn’t load</b>${esc(P.err)}</div>`;
 const L=P||[],tot=L.reduce((a,x)=>{const due=(x.payable-Math.min(x.paid,x.payable))*PAY_RATE;a.due+=due;a.fee+=payFee(due);a.s+=x.payable;return a;},{due:0,fee:0,s:0});
 const help=`<p class="trihelp">A session counts when the mentor marks it done and the student confirms it, or the student doesn’t answer within 7 days. A “No” from the student holds that session until you check. ${naira(PAY_RATE)} a session, at most ${PAY_CAP} a mentor each month (${naira(PAY_RATE*PAY_CAP)}). Send each transfer in Paystack, then paste its reference here. Bank details stay in Paystack, not on GetIN.</p>`;
 const stats=`<div class="admstats"><span><b>${tot.s}</b>Sessions to pay</span><span><b>${naira(tot.due)}</b>Still to send</span><span><b>${naira(tot.fee)}</b>Paystack fees</span></div>`;
 if(!L.length)return nav+help+stats+`<div class="empty"><b>No mentor sessions this month</b>Sessions with mentors who have a GetIN account show here.</div>`;
 return nav+help+stats+L.map(x=>{const paid=Math.min(x.paid,x.payable),due=(x.payable-paid)*PAY_RATE;
  return `<div class="admrow"><div class="admh"><div class="t"><b>${esc(x.name)}</b>
   <span class="m">${x.done} marked done · ${x.payable} to pay${x.over_cap?` · ${x.over_cap} over the cap of ${PAY_CAP}`:''}${x.waiting?` · ${x.waiting} waiting for the student (up to 7 days)`:''}${x.rating?` · ★ ${x.rating}`:''}</span>
   ${x.disputed?`<span class="m" style="color:#9A5B00">${x.disputed} the student said didn’t happen: ${(x.disputes||[]).map(d=>esc(new Date(d.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+(d.topic?' · '+d.topic:''))).join(', ')}. Check with both before paying.</span>`:''}
   <span class="m">${due?`Send <b>${naira(due)}</b> (Paystack fee ${naira(payFee(due))})`:paid?`Paid ${naira(paid*PAY_RATE)}${x.paid_ref?' · ref '+esc(x.paid_ref):''}`:'Nothing to pay yet'}</span></div></div>
   ${due?`<div class="admact"><input class="input sm" placeholder="Paystack transfer reference" data-payref="${esc(x.mentor_id)}" aria-label="Paystack transfer reference for ${esc(x.name)}"><button class="btn primary sm" data-paydone="${esc(x.mentor_id)}">Mark ${naira(due)} as paid</button></div>`:''}</div>`;}).join('');}
document.addEventListener('click',e=>{const t=e.target.closest('[data-paym]');if(!t)return;payShift(+t.dataset.paym);admLoad();});
document.addEventListener('click',async e=>{const t=e.target.closest('[data-paydone]');if(!t)return;const id=t.dataset.paydone,inp=document.querySelector(`[data-payref="${CSS.escape(id)}"]`),ref=(inp&&inp.value||'').trim();
 if(ref.length<3){toast('Paste the Paystack transfer reference first');if(inp)inp.focus();return;}
 if(!confirm('Mark these sessions as paid? Do this only after the Paystack transfer has gone through.'))return;t.disabled=true;
 const {data,error}=await sb.rpc('admin_mark_paid',{p_mentor:id,p_month:payMonth(),p_ref:ref});
 if(error){t.disabled=false;toast(error.message);return;}toast(`Marked ${data} session${data===1?'':'s'} as paid`);admLoad();});
window.ADM_OK=true;

function admToday(){const T=state.adm.td;if(!T)return `<div class="empty"><b>Couldn’t load the numbers.</b><span>Try again in a moment.</span></div>`;
 const n=k=>Number(T[k]||0).toLocaleString('en-GB');
 const tile=(k,l)=>`<span><b>${n(k)}</b>${l}</span>`;
 const lagos=new Date(Date.now()+36e5).toISOString().slice(0,10);
 const R=T.companies_replying||[];
 return `<div class="box"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0;flex:1">Numbers for ${new Date(T.day+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'})}</h3><input type="date" data-admtday max="${lagos}" value="${esc(T.day)}" aria-label="Pick a day"></div>
 <p class="muted">Your team’s own accounts are not counted. You also get this summary as a notification every morning at 7am.</p>
 <div class="admstats">${tile('signups','Sign-ups')}${tile('active_students','Active students')}${tile('apply_clicks','Apply clicks')}${tile('students_clicking','Students who clicked apply')}${tile('said_applied','Said they applied')}${tile('cv_opens','CV builder opens')}${tile('tests_started','Practice tests started')}${tile('broken_reports','“Link broken” reports')}</div></div>
 <div class="box"><h3>Where sign-ups came from</h3>${(()=>{const L=o=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]);const d=L(T.signups_by_source),w=L(T.signups_by_source_7d);const nm=k=>({direct:'No tag (direct, or link without ?src=)',x:'X',wa:'WhatsApp',whatsapp:'WhatsApp',lp:'LaunchPad',launchpad:'LaunchPad',li:'LinkedIn',ig:'Instagram'}[k]||k);return w.length?`<div class="ufun">${w.map(([k,v])=>`<div class="urow"><span>${esc(nm(k))}</span><b>${(T.signups_by_source||{})[k]||0} that day · ${v} in 7 days</b></div>`).join('')}</div>`:'<p class="muted">No sign-ups in the last 7 days.</p>';})()}<p class="muted">Add <b>?src=wa</b>, <b>?src=x</b>, <b>?src=lp</b> or <b>?src=li</b> to the site link you share, for example daniel-gua.github.io/getin/?src=wa</p></div>
 <div class="box"><h3>Overall</h3><div class="admstats">${tile('accounts_total','Accounts')}${tile('active_7d','Active in last 7 days')}${tile('tracked_applications','Applications tracked')}${tile('hr_contacts_public','HR emails live')}</div></div>
 <div class="box"><h3>Waiting for you</h3><div class="admstats">${tile('roles_waiting_review','Roles to review')}${tile('hr_contacts_waiting','HR emails to check')}${tile('profile_checks_pending','Profile checks')}${tile('feedback_today','Feedback that day')}</div></div>
 <div class="box"><h3>Which companies reply</h3>${R.length?`<div class="ufun">${R.map(x=>`<div class="urow"><span>${esc(x.company)}</span><b>${x.replied} of ${x.applied}</b></div>`).join('')}</div><p class="muted">A reply means the student moved past “Waiting to hear” (test, interview or offer), 14+ days after applying.</p>`:'<p class="muted">Not enough data yet. This fills in once at least 2 students have applied to the same company more than 14 days ago.</p>'}</div>`;}
document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.admtday!==undefined&&t.value){state.adm.tday=t.value;admLoad();}});

function admPosts(){const tag=state.adm.ptag||'wa',site=SITE(),fd=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long'});
 const L=JOBS.filter(j=>j.status==='open'&&!j.grad&&!j.pro&&j.ng!==false).sort((a,b)=>(a.closes||'9999')<(b.closes||'9999')?-1:1).slice(0,12);
 const link=`${site}?src=${encodeURIComponent(tag)}#/internships`;
 const wa=j=>`*${j.co}: ${j.role}*\n${j.closes?`Closes ${fd(j.closes)}.`:'Open now, no closing date given, so apply early.'}${j.paid?' Paid.':''}\n${j.elig?`Who can apply: ${j.elig}\n`:''}\nSteps, eligibility check and practice tests on GetIN (free):\n${link}`;
 const x=j=>{let t=`${j.co} ${j.role} is open${j.closes?`, closes ${fd(j.closes)}`:''}.${j.paid?' Paid.':''}\n\nCheck if you qualify and how to apply, free on GetIN:\n${link}`;return t.length>280?t.slice(0,277)+'…':t;};
 return `<div class="box"><h3>Posts to share</h3><p class="muted">Open internships for students, closing soonest first. Each post links to GetIN with your source tag, so Today shows the sign-ups it brings. Check the company page before posting.</p>
 <label class="muted" for="ptag">Your source tag</label> <input id="ptag" data-ptag value="${esc(tag)}" maxlength="24" style="padding:8px;border-radius:10px;border:1px solid #ccc"> <span class="muted">e.g. wa, x, wa-uga</span></div>
 ${L.map((j,k)=>`<div class="box"><b>${esc(j.co)}</b> · ${esc(j.role)} <span class="muted">· ${esc(j.label)}</span>
 <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">${[['WhatsApp',wa(j)],['X',x(j)]].map(([n,t],m)=>`<div><div class="muted" style="margin-bottom:4px">${n}</div><textarea readonly rows="7" id="pt${k}_${m}" style="width:100%;font:13px/1.4 inherit;border-radius:12px;padding:10px;border:1px solid #ddd">${esc(t)}</textarea><button class="btn secondary sm" data-pcopy="pt${k}_${m}">Copy</button>${n==='WhatsApp'?` <a class="btn secondary sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(t)}">Open WhatsApp</a>`:` <a class="btn secondary sm" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(t)}">Post on X</a>`}</div>`).join('')}</div></div>`).join('')||'<div class="empty"><b>No open internships right now.</b></div>'}`;}
document.addEventListener('click',e=>{const b=e.target.closest('[data-pcopy]');if(!b)return;const t=document.getElementById(b.dataset.pcopy);if(!t)return;navigator.clipboard.writeText(t.value).then(()=>{b.textContent='Copied';setTimeout(()=>b.textContent='Copy',1500);},()=>{t.select();});});
document.addEventListener('change',e=>{if(e.target.matches('[data-ptag]')){state.adm.ptag=(e.target.value||'wa').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,24)||'wa';admPaint();}});

(()=>{const st=document.createElement('style');st.textContent='.mchk{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}.mchk b{width:100%;font-size:13px}.mchk b.g{color:#1D6FD6}.mchk b.a{color:#B26A00}.mchk b.r{color:#B3261E}.mchk span{font-size:12px;border-radius:999px;padding:3px 9px;background:#F2F2F2}.mchk span.ok{background:#E8EEFB;color:#0B2A78}.mchk span.no{background:#FDECEA;color:#8C1D18}.mchk small{width:100%;color:var(--text-2);font-size:12px}';document.head.appendChild(st);})();

document.addEventListener('click',async e=>{const b=e.target.closest('[data-mproofview]');if(!b)return;const w=window.open('','_blank');
 try{const {data,error}=await sb.storage.from('mentor-proof').createSignedUrl(b.dataset.mproofview,300);if(error)throw error;if(w)w.location=data.signedUrl;else location.href=data.signedUrl;}
 catch(err){if(w)w.close();toast('Could not open the file: '+((err&&err.message)||'try again'));}});
