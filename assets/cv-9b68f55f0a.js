// GetIN CV builder, CV review and application kit, loaded only when one of them is opened.
// Kept out of index.html so the first visit is faster on slow networks.
const CVG={
 p:{t:'Contact details',why:'Recruiters only need to reach you. Keep it to one line under your name.',do:['A plain email: firstname.lastname@gmail.com','One phone number that’s always on, with +234','City and state only, e.g. Ikeja, Lagos','Your LinkedIn link (make sure the profile matches the CV)'],dont:['Date of birth, age, religion, state of origin, LGA or marital status','A photo, unless the advert asks for one','Your full house address']},
 sum:{t:'Profile (optional)',why:'Two lines that say who you are and what you want. Skip it if it would only repeat the rest of the CV.',do:['Your course, level and strongest skill','The kind of placement you want','One proof: a project, a result or a role'],dont:['“Hardworking, result-oriented team player”: everyone writes it','“To work in a reputable organisation…” objectives'],ex:['I am a hardworking and goal-driven student seeking a challenging position in a reputable organisation.','400L Mechanical Engineering student (CGPA 4.21/5) who designs and 3D-prints machine parts. Looking for a 6-month SIWES placement in maintenance or manufacturing.']},
 edu:{t:'Education',why:'For students this goes near the top. Many companies filter on CGPA, so make it easy to find.',do:['University, course and expected graduation (e.g. Expected 2028)','CGPA out of 5.00, or your class of degree','2–4 relevant courses, a final-year project, or a scholarship'],dont:['Primary school, and secondary school once you’re past 200L','WAEC grades, unless the advert asks']},
 exp:{t:'Experience',why:'SIWES, internships, part-time work, lab or workshop roles all count. Each point should show what you did and what changed because of it.',do:['Start each point with a verb: maintained, designed, tested, reduced','Add a number to most points: how many, how much, how often, by what %','2–4 points per role, newest role first'],dont:['“Responsible for…” or “Duties included…”','Listing tasks with no result'],ex:['Responsible for checking machines in the plant.','Inspected 14 pumps and compressors weekly and logged faults, cutting unplanned stops on Line 2 by about 15%.']},
 proj:{t:'Projects',why:'No SIWES yet? Projects are your experience. Final-year, design, competition and personal projects all count.',do:['Name the project and the tools you used','Say what you built and how well it worked','Link to photos, a video or GitHub if you have them'],dont:['Projects you can’t explain in an interview'],ex:['Worked on a solar dryer project with my group.','Built a solar crop dryer from scrap aluminium with 3 teammates; it dried 5 kg of tomatoes in 9 hours instead of 3 days in open sun.']},
 lead:{t:'Leadership and activities',why:'Panels love students who run things. Societies, FabLab, NSE, volunteering and competitions all count.',do:['Your role and the group','What you organised or changed, with numbers'],dont:['Long lists of memberships with nothing you did']},
 sk:{t:'Skills',why:'Recruiters and screening software search this section for keywords from the advert.',do:['Software you can actually use: AutoCAD, SolidWorks, MATLAB, Excel','Technical skills: machining, PLC wiring, P&ID reading','Languages, including Yoruba, Hausa, Igbo or French'],dont:['Skills you can’t demonstrate in an interview','Percentage bars or star ratings']},
 cert:{t:'Certificates and awards',why:'Short courses, scholarships and competition wins. Optional, but they help you stand out.',do:['Name, who gave it, and the year','HSE, Coursera, Autodesk, NSE and scholarship awards'],dont:['Certificates for very short or unrelated courses']},
 refs:{t:'Referees',why:'Most companies don’t need referees on the CV. Leave this empty unless the advert or form asks for them. If it does, add two: a lecturer or HOD, and your SIWES supervisor.',do:['Ask each referee first, and tell them about the role','Title, name, position, organisation, email and phone'],dont:['“References available on request”: it wastes a line']}
};
const CVEX={p:{name:'Tolu Bakare',email:'tolu.bakare@gmail.com',phone:'+234 803 000 0000',city:'Ikeja, Lagos',linkedin:'linkedin.com/in/tolubakare',web:''},sum:'400L Mechanical Engineering student (CGPA 4.21/5) who designs and 3D-prints machine parts. Looking for a 6-month SIWES placement in maintenance or manufacturing.',
 edu:[{school:'University of Lagos',degree:'B.Eng. Mechanical Engineering',start:'2022',end:'Expected 2027',grade:'CGPA 4.21/5.00',extra:'Courses: Thermodynamics, Machine Design, Fluid Mechanics, Manufacturing Technology'}],
 exp:[{role:'Workshop Assistant (part-time)',org:'Faculty of Engineering Workshop',place:'Lagos',start:'Jan 2025',end:'Present',b:'Machined 30+ shafts and brackets on the lathe and milling machine for 200L practicals\nCut tool setup time by about 20% by labelling and re-arranging the tool rack\nTrained 12 new students on workshop safety before their first session'}],
 proj:[{name:'Solar crop dryer',tools:'SolidWorks, aluminium, Arduino',date:'2025',b:'Built a solar crop dryer with 3 teammates; it dried 5 kg of tomatoes in 9 hours instead of 3 days in open sun\nAdded a temperature sensor and fan that kept the chamber between 45 and 55 °C'},{name:'3D-printed gearbox model',tools:'Fusion 360, PLA',date:'2024',b:'Designed and printed a 3-stage reduction gearbox (ratio 27:1) to teach gear trains to 200L students'}],
 lead:[{role:'Student Coordinator',org:'University FabLab',start:'2024',end:'Present',b:'Run weekly 3D-printing sessions for about 40 students\nRaised ₦150,000 from alumni to buy two new printers'}],
 sk:{tech:'Machining, technical drawing, 3D printing, basic PLC wiring',sw:'AutoCAD, SolidWorks, Fusion 360, MATLAB, Excel',soft:'',lang:'English (fluent), Yoruba (native)'},
 cert:[{name:'HSE Level 1 Certificate',by:'ISSH',year:'2024'},{name:'Winner, Faculty Design Competition',by:'NSE Student Chapter',year:'2025'}],refs:[]};
const CVLINES=s=>(s||'').split('\n').map(x=>x.replace(/^\s*[-•*▪●◦]\s*/,'').trim()).filter(Boolean);
const CVVERB=/^(designed|built|led|developed|created|managed|organi[sz]ed|analy[sz]ed|improved|reduced|cut|increased|installed|maintained|repaired|tested|calculated|modell?ed|coordinated|supervised|trained|taught|presented|wrote|programmed|assembled|fabricated|inspected|operated|implemented|achieved|won|delivered|launched|planned|surveyed|drafted|simulated|troubleshot|monitored|raised|mentored|founded|machined|printed|ran|set up|wired|measured|logged|prepared|replaced|serviced|audited|automated|converted|recorded|helped|assisted|handled|cleaned|conducted|produced|served)\b/i;
const CVWEAK=/(responsible for|duties (include|included)|hard-?working|team player|result-oriented|go-getter|references available)/i;
function cvTip(l){const t=[];if(!CVVERB.test(l))t.push('start with a verb');if(!/\d/.test(l))t.push('add a number');if(CVWEAK.test(l))t.push('cut the filler phrase');if(l.length>190)t.push('shorten to one or two lines');return t;}
function cvTipsFor(k,C){const arr=C[k];if(!Array.isArray(arr))return '';const L=arr.flatMap(x=>CVLINES(x.b));if(!L.length)return '';const v=L.filter(l=>CVVERB.test(l)).length,n=L.filter(l=>/\d/.test(l)).length;
 const bad=L.map(l=>[l,cvTip(l)]).filter(x=>x[1].length).slice(0,3);
 return `<div class="cvtipsum"><span class="${v===L.length?'ok':''}">${ms(v===L.length?'check_circle':'error')}${v} of ${L.length} points start with a verb</span><span class="${n*2>=L.length?'ok':''}">${ms(n*2>=L.length?'check_circle':'error')}${n} of ${L.length} have a number</span></div>${bad.map(([l,t])=>`<div class="cvtip">“${esc(l.length>70?l.slice(0,70)+'…':l)}”: ${t.join(', ')}</div>`).join('')}`;}

/* CV checklist: what's still missing, with a jump to the right section */
function cvChecks(C){const has=o=>Object.values(o).some(v=>String(v||'').trim()),T=v=>String(v||'').trim();
 const ent=[...C.exp.filter(has).map(e=>['exp',e]),...C.proj.filter(has).map(e=>['proj',e]),...C.lead.filter(has).map(e=>['lead',e])];
 const pts=ent.flatMap(([,e])=>CVLINES(e.b)),num=pts.filter(l=>/\d/.test(l)).length;
 const ed=C.edu.filter(has),roles=[...C.exp.filter(has).map(e=>['exp',e]),...C.lead.filter(has).map(e=>['lead',e])];
 const noDate=roles.find(([,e])=>!T(e.start)&&!T(e.end)),noOrg=C.exp.filter(has).find(e=>!T(e.org)),noPts=ent.find(([,e])=>!CVLINES(e.b).length);
 const has1=cvHas(C);return [
  {skip:!pts.some(l=>/\[[^\]]{1,24}\]/.test(l)),ok:false,t:'No [gaps] left',fix:'Replace the [gaps] the AI left with your real numbers, or remove them',go:(ent.find(([,e])=>/\[[^\]]{1,24}\]/.test(e.b||''))||['exp'])[0]},
  {ok:!!(T(C.p.name)&&T(C.p.email)&&T(C.p.phone)),t:'Name, email and phone',fix:'Add your name, email and phone number',go:'p'},
  {ok:!!ed.length&&ed.every(e=>T(e.school)&&T(e.degree)&&T(e.end)),t:'School, course and graduation year',fix:'Add your school, course and graduation year (e.g. Expected 2028)',go:'edu'},
  {ok:ed.some(e=>T(e.grade)),t:'CGPA or class of degree',fix:'Add your CGPA (e.g. 4.12/5.00). Many companies filter on it',go:'edu'},
  {ok:ent.length>0&&pts.length>=2,t:'Experience or projects with points',fix:C.exp.length||C.proj.length?'Write at least 2 points about what you did':'Add a SIWES role, job or project. Class projects count',go:C.exp.length?'exp':'proj'},
  {skip:!ent.length,ok:!noPts,t:'Every entry has points',fix:noPts?`Add points to “${esc(T(noPts[1].role||noPts[1].name)||'an entry')}”, or remove it`:'',go:noPts?noPts[0]:'exp'},
  {skip:!pts.length,ok:num*2>=pts.length,t:'Numbers in most points',fix:`Add a number to more points (${num} of ${pts.length} have one): how many, how much, how often`,go:(ent.find(([,e])=>CVLINES(e.b).some(l=>!/\d/.test(l)))||['exp'])[0]},
  {skip:!roles.length,ok:!noDate&&!noOrg,t:'Dates and company on every role',fix:noOrg?`Add the company or place for “${esc(T(noOrg.role)||'a role')}”`:noDate?`Add dates for “${esc(T(noDate[1].role)||'a role')}”`:'',go:noOrg?'exp':noDate?noDate[0]:'exp'},
  {ok:!!(T(C.sk.tech)||T(C.sk.sw)),t:'Technical skills or software',fix:'List the technical skills and software you can really use',go:'sk'},
  {skip:!has1,ok:!state.cvOver,t:'Fits on one page',fix:'Your CV runs past one page. Cut older or weaker points',go:'done'}].filter(x=>!x.skip);}
function cvChk(C){if(state.cvx)return '';const L=cvChecks(C),ok=L.filter(x=>x.ok).length,todo=L.filter(x=>!x.ok);
 return `<div class="cvchk" id="cvchk"><div class="cvchkh"><div><b>${ok===L.length?'Your CV covers the basics':`CV checklist · ${ok} of ${L.length} done`}</b><div class="cvchkbar" role="progressbar" aria-valuemin="0" aria-valuemax="${L.length}" aria-valuenow="${ok}"><i style="width:${Math.round(ok*100/L.length)}%"></i></div></div><button class="btn secondary sm cvfullbtn" data-cvfull>${ms('visibility')}See my CV</button></div>
 ${todo.length?`<ul class="cvchkl">${todo.slice(0,3).map(x=>`<li><button data-cvgo2="${x.go}">${ms('radio_button_unchecked')}<span>${x.fix}</span>${ms('arrow_forward')}</button></li>`).join('')}</ul>${todo.length>3?`<p class="cvsmall">${todo.length-3} more after these.</p>`:''}`:`<p class="cvsmall">Next: tailor it for each application, then download the PDF.</p>`}</div>`;}
function cvFullOpen(w){let o=$('#cvfull');if(!o){o=document.createElement('div');o.id='cvfull';o.setAttribute('role','dialog');o.setAttribute('aria-label','Your CV');document.body.appendChild(o);}
 const big=w==='big';o.innerHTML=`<div class="cvfullh"><b>Your CV</b><span><button class="btn secondary sm" data-cvfullsz="${big?'fit':'big'}">${ms(big?'zoom_out':'zoom_in')}${big?'Fit to screen':'Bigger text'}</button><button class="btn primary sm" data-cvpdf>${ms('download')}PDF</button><button class="ico" data-cvfullx aria-label="Close preview">${ms('close')}</button></span></div><div class="cvfullb"><div class="cvprev" style="width:${big?'620px':'100%'}">${cvHtml(state.cvx?CVEX:cvEdit())}</div></div>`;
 o.classList.add('open');document.body.style.overflow='hidden';}
function cvFullClose(){const o=$('#cvfull');if(o){o.classList.remove('open');o.innerHTML='';}document.body.style.overflow='';}
document.addEventListener('click',e=>{const t=e.target.closest('[data-cvfull],[data-cvfullx],[data-cvfullsz],[data-cvverb]');if(!t)return;
 if('cvfull' in t.dataset){cvFullOpen();return;}if('cvfullx' in t.dataset){cvFullClose();return;}if(t.dataset.cvfullsz){cvFullOpen(t.dataset.cvfullsz);return;}
 if(t.dataset.cvverb){const ta=document.getElementById('cvf-'+t.dataset.cvverb.replace(/\./g,'-'));if(!ta)return;const v=ta.value.replace(/\s+$/,'');ta.value=(v?v+'\n':'')+t.dataset.v+' ';ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);ta.dispatchEvent(new Event('input',{bubbles:true}));}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('#cvfull.open'))cvFullClose();});
window.addEventListener('hashchange',()=>{if($('#cvfull.open'))cvFullClose();});
const CVVERBS={exp:['Inspected','Maintained','Installed','Tested','Reduced','Prepared'],proj:['Designed','Built','Programmed','Tested','Modelled','Presented'],lead:['Led','Organised','Coordinated','Trained','Raised','Grew']};

/* AI: improve the points of one entry (never adds facts; leaves [gaps] for numbers) */
const CVIMP={};
const cvPh=t=>esc(t).replace(/\[([^\]]{1,24})\]/g,'<mark>[$1]</mark>');
function cvImpView(path){const R=CVIMP[path];if(!R)return '';if(R.busy)return `<p class="cvsmall">${ms('auto_awesome')}Reading your points…</p>`;
 if(R.err)return `<p class="cvsmall cvimperr">${esc(R.err)}</p>`;
 const ch=R.pts.filter(x=>x.changed),same=R.pts.length-ch.length,open=ch.filter(x=>!R.used[x.line]);
 if(!ch.length)return `<p class="cvsmall">${ms('check_circle')}These points already read well. Nothing to change.</p>`;
 return `<div class="cvimpl">${ch.map(x=>`<div class="cvimpi ${R.used[x.line]?'used':''}"><s>${esc(x.old)}</s><p>${cvPh(x.text)}</p>${x.why?`<small>${esc(x.why)}</small>`:''}${R.used[x.line]?`<span class="cvsmall">${ms('check')}Used</span>`:`<button type="button" class="btn primary sm" data-cvimpuse="${path}" data-l="${x.line}">Use this</button>`}</div>`).join('')}
 ${open.length>1?`<button type="button" class="btn secondary sm" data-cvimpall="${path}">Use all ${open.length}</button>`:''}${ch.some(x=>/\[[^\]]+\]/.test(x.text))?`<p class="cvsmall">Replace each <mark>[gap]</mark> with your real number. If you don’t know it, remove that part. Never guess.</p>`:''}${same?`<p class="cvsmall">${same} point${same>1?'s':''} already read${same>1?'':'s'} well.</p>`:''}</div>`;}
function cvImpPaint(path){const el=document.getElementById('cvimp-'+path.replace(/\./g,'-'));if(el)el.innerHTML=cvImpView(path);}
function cvImpApply(path,lines){const [sec,i]=path.split('.'),E=cvEdit(),e=E[sec]&&E[sec][+i];if(!e)return;const R=CVIMP[path];
 const raw=(e.b||'').split('\n');let k=-1;const idx=raw.map(l=>l.replace(/^\s*[-•*▪●◦]\s*/,'').trim()?++k:-1);
 lines.forEach(n=>{const x=R.pts.find(p=>p.line===n);const at=idx.indexOf(n);if(x&&at>=0){raw[at]=x.text;R.used[n]=1;}});
 e.b=raw.join('\n');cvSave();const ta=document.getElementById('cvf-'+path.replace(/\./g,'-'));if(ta)ta.value=e.b;cvImpPaint(path);cvRefresh();}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-cvimp],[data-cvimpuse],[data-cvimpall]');if(!t)return;cvLoad();
 if(t.dataset.cvimpuse){cvImpApply(t.dataset.cvimpuse,[+t.dataset.l]);return;}
 if(t.dataset.cvimpall){const R=CVIMP[t.dataset.cvimpall];if(R)cvImpApply(t.dataset.cvimpall,R.pts.filter(x=>x.changed&&!R.used[x.line]).map(x=>x.line));return;}
 const path=t.dataset.cvimp,[sec,i]=path.split('.'),en=cvEdit()[sec]?.[+i];if(!en)return;const lines=CVLINES(en.b).slice(0,8);
 if(!lines.length){toast('Write a point or two first, then tap Improve');return;}
 if(!live()){toast('Log in to use AI improvements');return;}
 CVIMP[path]={busy:1};cvImpPaint(path);t.disabled=true;
 try{const {data,error}=await sb.functions.invoke('cv-improve',{body:{sec,lines,entry:{role:en.role,org:en.org,start:en.start,end:en.end,name:en.name,tools:en.tools,date:en.date}}});
  let err='';if(error){try{const b=await error.context?.json?.();err=b&&(b.message||b.error)||'';}catch(x){}err=err||'The AI couldn’t be reached. Try again in a minute.';}
  else if(data&&data.error)err=data.error==='not_configured'?'AI improvements aren’t switched on yet.':(data.message||data.error);
  CVIMP[path]=err?{err}:{pts:(data.points||[]).map(x=>({...x,old:lines[x.line]})),used:{}};if(!err&&typeof logUse==='function')logUse('cv_improve');
 }catch(x){CVIMP[path]={err:'The AI couldn’t be reached. Try again in a minute.'};}
 t.disabled=false;cvImpPaint(path);});

/* Word (.docx) download, built in the browser */
let JSZIPL=null;
async function cvDocx(C){if(!window.JSZip){if(!JSZIPL)JSZIPL=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';s.onload=ok;s.onerror=ko;document.head.appendChild(s);});await JSZIPL;}
 const X=v=>String(v||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'),T=v=>String(v||'').trim(),has=o=>Object.values(o).some(v=>T(v));
 const r=(t,o={})=>t?`<w:r><w:rPr>${o.b?'<w:b/>':''}${o.i?'<w:i/>':''}${o.sz?`<w:sz w:val="${o.sz}"/>`:''}${o.c?`<w:color w:val="${o.c}"/>`:''}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`:'';
 const tab='<w:r><w:tab/></w:r>',RT='<w:tabs><w:tab w:val="right" w:pos="10204"/></w:tabs>';
 const p=(runs,o={})=>`<w:p><w:pPr>${o.style?`<w:pStyle w:val="${o.style}"/>`:''}${o.tabs?RT:''}${o.num?'<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>':''}<w:spacing w:before="${o.bf||0}" w:after="${o.af??0}"/>${o.c?'<w:jc w:val="center"/>':''}</w:pPr>${runs}</w:p>`;
 const two=(l,rr,o={})=>p(l+(rr?tab+rr:''),{tabs:1,bf:o.bf??80});
 const bul=b=>CVLINES(b).map(CVTIDY).map(l=>p(r(l),{num:1,af:20})).join('');
 const dates=(a,b)=>[T(a),T(b)].filter(Boolean).join(' – ');
 const P=C.p,B=[];
 B.push(p(r(T(P.name)||'Your Name',{b:1,sz:36}),{c:1,af:40}));
 const ct=[P.city,P.phone,P.email,P.linkedin,P.web].map(T).filter(Boolean).join('  |  ');if(ct)B.push(p(r(ct,{sz:19}),{c:1,af:120}));
 const H=t=>B.push(p(r(t.toUpperCase(),{b:1,sz:21}),{style:'CVHead',bf:160,af:60}));
 if(T(C.sum)){H('Profile');B.push(p(r(T(C.sum)),{af:40}));}
 const ed=C.edu.filter(has);if(ed.length){H('Education');ed.forEach(e=>{B.push(two(r(T(e.school),{b:1}),r(dates(e.start,e.end))));B.push(two(r(T(e.degree),{i:1}),r(T(e.grade),{i:1}),{bf:0}));if(T(e.extra))B.push(p(r(T(e.extra)),{af:20}));});}
 const ex=C.exp.filter(has);if(ex.length){H('Experience');ex.forEach(e=>{B.push(two(r(T(e.role),{b:1}),r(dates(e.start,e.end))));B.push(two(r(T(e.org),{i:1}),r(T(e.place),{i:1}),{bf:0}));B.push(bul(e.b));});}
 const pr=C.proj.filter(has);if(pr.length){H('Projects');pr.forEach(e=>{B.push(two(r(T(e.name),{b:1})+(T(e.tools)?r('  |  '+T(e.tools),{i:1}):''),r(T(e.date))));B.push(bul(e.b));});}
 const ld=C.lead.filter(has);if(ld.length){H('Leadership and activities');ld.forEach(e=>{B.push(two(r(T(e.role),{b:1})+(T(e.org)?r(', '+T(e.org)):''),r(dates(e.start,e.end))));B.push(bul(e.b));});}
 const sk=[['Technical',C.sk.tech],['Software',C.sk.sw],['Other',C.sk.soft],['Languages',C.sk.lang]].filter(x=>T(x[1]));if(sk.length){H('Skills');sk.forEach(([k,v])=>B.push(p(r(k+': ',{b:1})+r(T(v)),{af:20})));}
 const ce=C.cert.filter(has);if(ce.length){H('Certificates and awards');ce.forEach(e=>B.push(two(r(T(e.name))+(T(e.by)?r(', '+T(e.by),{i:1}):''),r(T(e.year)),{bf:20})));}
 const rf=C.refs.filter(has);if(rf.length){H('Referees');rf.forEach(x=>{B.push(p(r(T(x.name),{b:1}),{bf:60}));const a=[x.title,x.org].map(T).filter(Boolean).join(', ');if(a)B.push(p(r(a)));const b=[x.email,x.phone].map(T).filter(Boolean).join('  |  ');if(b)B.push(p(r(b)));});}
 const W='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
 const doc=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${B.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="851" w:right="851" w:bottom="851" w:left="851" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`;
 const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="252" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="CVHead"><w:name w:val="CV heading"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:outlineLvl w:val="0"/></w:pPr></w:style></w:styles>`;
 const numbering=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering ${W}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="240"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
 const z=new JSZip();
 z.file('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>');
 z.file('_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 z.file('word/_rels/document.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/></Relationships>');
 z.file('word/document.xml',doc);z.file('word/styles.xml',styles);z.file('word/numbering.xml',numbering);
 const blob=await z.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=cvFileName(C)+'.docx';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},800);return blob;}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-cvdocx]');if(!t)return;cvLoad();const C=cvEdit();if(!cvHas(C)){toast('Fill in your CV first');return;}
 t.disabled=true;try{await cvDocx(C);if(typeof logUse==='function')logUse('cv_docx');}catch(x){toast('Couldn’t make the Word file. Check your connection and try again.');}t.disabled=false;});
/* preview */
const cvA=(...x)=>x.filter(s=>s&&String(s).trim()).map(s=>esc(String(s).trim()));
function cvDates(a,b){a=(a||'').trim();b=(b||'').trim();return a&&b?esc(a)+' – '+esc(b):esc(a||b);}
const CVTIDY=l=>{l=String(l||'').replace(/\s*[.;,]+$/,'').trim();return l?l.charAt(0).toUpperCase()+l.slice(1):l;};
function cvUl(b){const L=CVLINES(b).map(CVTIDY);return L.length?`<ul>${L.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:'';}
function cvLink(u){u=(u||'').trim();if(!u)return '';const h=/^https?:/i.test(u)?u:'https://'+u;return `<a href="${esc(h)}">${esc(u.replace(/^https?:\/\/(www\.)?/i,''))}</a>`;}
function cvHtml(C){const P=C.p,S=[],has=o=>Object.values(o).some(v=>String(v||'').trim());
 const contact=[esc(P.city||''),esc(P.phone||''),P.email?`<a href="mailto:${esc(P.email)}">${esc(P.email)}</a>`:'',cvLink(P.linkedin),cvLink(P.web)].filter(Boolean).join('<i>|</i>');
 if((C.sum||'').trim())S.push(`<h2>Profile</h2><p class="cvsum">${esc(C.sum.trim())}</p>`);
 const ed=C.edu.filter(has);if(ed.length)S.push(`<h2>Education</h2>${ed.map(e=>`<div class="cve"><div class="r"><b>${esc(e.school)}</b><span>${cvDates(e.start,e.end)}</span></div><div class="r"><em>${esc(e.degree)}</em><em>${esc(e.grade)}</em></div>${(e.extra||'').trim()?`<p>${esc(e.extra.trim())}</p>`:''}</div>`).join('')}`);
 const ex=C.exp.filter(has);if(ex.length)S.push(`<h2>Experience</h2>${ex.map(e=>`<div class="cve"><div class="r"><b>${esc(e.role)}</b><span>${cvDates(e.start,e.end)}</span></div><div class="r"><em>${esc(e.org)}</em><em>${esc(e.place)}</em></div>${cvUl(e.b)}</div>`).join('')}`);
 const pr=C.proj.filter(has);if(pr.length)S.push(`<h2>Projects</h2>${pr.map(e=>`<div class="cve"><div class="r"><span><b>${esc(e.name)}</b>${(e.tools||'').trim()?` <i>|</i> <em>${esc(e.tools)}</em>`:''}</span><span>${esc(e.date)}</span></div>${cvUl(e.b)}</div>`).join('')}`);
 const ld=C.lead.filter(has);if(ld.length)S.push(`<h2>Leadership and activities</h2>${ld.map(e=>`<div class="cve"><div class="r"><span><b>${esc(e.role)}</b>${(e.org||'').trim()?`, ${esc(e.org)}`:''}</span><span>${cvDates(e.start,e.end)}</span></div>${cvUl(e.b)}</div>`).join('')}`);
 const sk=[['Technical',C.sk.tech],['Software',C.sk.sw],['Other',C.sk.soft],['Languages',C.sk.lang]].filter(x=>(x[1]||'').trim());
 if(sk.length)S.push(`<h2>Skills</h2><div class="cvsk">${sk.map(([k,v])=>`<div><b>${k}:</b> ${esc(v.trim())}</div>`).join('')}</div>`);
 const ce=C.cert.filter(has);if(ce.length)S.push(`<h2>Certificates and awards</h2><ul class="cvcert">${ce.map(e=>`<li><span>${esc(e.name)}${(e.by||'').trim()?`, <em>${esc(e.by)}</em>`:''}</span><span>${esc(e.year)}</span></li>`).join('')}</ul>`);
 const rf=C.refs.filter(has);if(rf.length)S.push(`<h2>Referees</h2><div class="cvrefs">${rf.map(r=>`<div><b>${esc(r.name)}</b><br>${cvA(r.title,r.org).join(', ')}<br>${cvA(r.email,r.phone).join('<i>|</i>')}</div>`).join('')}</div>`);
 return `<div class="cvpage"><header><h1>${esc(P.name||'Your Name')}</h1>${contact?`<div class="cvc">${contact}</div>`:''}</header>${S.join('')||'<p class="cvempty">Fill in a section on the left and it appears here.</p>'}</div>`;}
function cvText(C){const d=document.createElement('div');d.innerHTML=cvHtml(C);d.querySelectorAll('li').forEach(li=>li.prepend('- '));d.querySelectorAll('h2,h1,.r,li,p,.cvsk>div,.cvrefs>div,.cvc').forEach(x=>x.append('\n'));return d.textContent.replace(/\|/g,' | ').replace(/\n{3,}/g,'\n\n');}
/* LaTeX */
const TEXACC={'\u0300':'`','\u0301':"'",'\u0302':'^','\u0303':'~','\u0304':'=','\u0306':'u','\u0307':'.','\u0308':'"','\u030C':'v','\u0323':'d','\u0327':'c','\u0328':'k','\u0331':'b'};
function texAcc(t){return t.normalize('NFD').replace(/([A-Za-z])([\u0300-\u036f]+)/g,(m,b,ms)=>{let o=b==='i'?'\\i':b==='j'?'\\j':b;for(const c of [...ms].sort((x,y)=>/[\u0323\u0327\u0328\u0331]/.test(x)-/[\u0323\u0327\u0328\u0331]/.test(y))){const k=TEXACC[c];if(k)o='\\'+k+'{'+o+'}';}return o;}).replace(/[\u0300-\u036f]/g,'').normalize('NFC').replace(/[ɓƁɗƊƙƘƴƳ]/g,c=>({'ɓ':'b','Ɓ':'B','ɗ':'d','Ɗ':'D','ƙ':'k','Ƙ':'K','ƴ':'y','Ƴ':'Y'})[c]).replace(/[^\x00-\xFF\u2013\u2014\u2018\u2019\u201C\u201D\u2026\u20A6\u20AC\u00B0]/g,'');}
function texEsc(s){return texAcc(String(s||'').trim().replace(/\\/g,'\\textbackslash{}').replace(/([&%$#_{}])/g,'\\$1').replace(/~/g,'\\textasciitilde{}').replace(/\^/g,'\\textasciicircum{}').replace(/₦\s?/g,'NGN~').replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/—/g,'---').replace(/–/g,'--').replace(/°/g,'\\textdegree{}').replace(/[•▪●◦]/g,''));}
function texUrl(u){u=(u||'').trim();if(!u)return '';const h=/^https?:/i.test(u)?u:'https://'+u;return `\\href{${h.replace(/([%#])/g,'\\$1')}}{${texEsc(u.replace(/^https?:\/\/(www\.)?/i,''))}}`;}
function cvTex(C){const P=C.p,has=o=>Object.values(o).some(v=>String(v||'').trim()),items=b=>{const L=CVLINES(b).map(CVTIDY);return L.length?`\\begin{itemize}\n${L.map(l=>'  \\item '+texEsc(l)).join('\n')}\n\\end{itemize}\n`:''};
 const dt=(a,b)=>[a,b].map(texEsc).filter(Boolean).join(' -- ');const o=[];
 const contact=[texEsc(P.city),texEsc(P.phone),P.email?`\\href{mailto:${P.email.trim()}}{${texEsc(P.email)}}`:'',texUrl(P.linkedin),texUrl(P.web)].filter(Boolean).join(' \\textbar{} ');
 if((C.sum||'').trim())o.push(`\\section*{Profile}\n${texEsc(C.sum)}\n`);
 const ed=C.edu.filter(has);if(ed.length)o.push('\\section*{Education}\n'+ed.map(e=>`\\entry{${texEsc(e.school)}}{${dt(e.start,e.end)}}{${texEsc(e.degree)}}{${texEsc(e.grade)}}\n${(e.extra||'').trim()?texEsc(e.extra)+'\\par\n':''}`).join('\\smallskip\n'));
 const ex=C.exp.filter(has);if(ex.length)o.push('\\section*{Experience}\n'+ex.map(e=>`\\entry{${texEsc(e.role)}}{${dt(e.start,e.end)}}{${texEsc(e.org)}}{${texEsc(e.place)}}\n${items(e.b)}`).join('\\smallskip\n'));
 const pr=C.proj.filter(has);if(pr.length)o.push('\\section*{Projects}\n'+pr.map(e=>`\\textbf{${texEsc(e.name)}}${(e.tools||'').trim()?' \\textbar{} \\textit{'+texEsc(e.tools)+'}':''}\\hfill ${texEsc(e.date)}\\par\n${items(e.b)}`).join('\\smallskip\n'));
 const ld=C.lead.filter(has);if(ld.length)o.push('\\section*{Leadership and activities}\n'+ld.map(e=>`\\textbf{${texEsc(e.role)}}${(e.org||'').trim()?', '+texEsc(e.org):''}\\hfill ${dt(e.start,e.end)}\\par\n${items(e.b)}`).join('\\smallskip\n'));
 const sk=[['Technical',C.sk.tech],['Software',C.sk.sw],['Other',C.sk.soft],['Languages',C.sk.lang]].filter(x=>(x[1]||'').trim());
 if(sk.length)o.push('\\section*{Skills}\n'+sk.map(([k,v])=>`\\textbf{${k}:} ${texEsc(v)}\\par`).join('\n')+'\n');
 const ce=C.cert.filter(has);if(ce.length)o.push('\\section*{Certificates and awards}\n\\begin{itemize}\n'+ce.map(e=>`  \\item ${texEsc(e.name)}${(e.by||'').trim()?', \\textit{'+texEsc(e.by)+'}':''}\\hfill ${texEsc(e.year)}`).join('\n')+'\n\\end{itemize}\n');
 const rf=C.refs.filter(has);if(rf.length)o.push('\\section*{Referees}\n'+rf.map(r=>`\\textbf{${texEsc(r.name)}}\\\\\n${[r.title,r.org].map(texEsc).filter(Boolean).join(', ')}\\\\\n${[r.email,r.phone].map(texEsc).filter(Boolean).join(' \\textbar{} ')}\\par\\medskip`).join('\n')+'\n');
 return `% CV made with GetIN (${SITE()})
% Compile with pdfLaTeX. Edit freely.
\\documentclass[a4paper,10pt]{article}
\\usepackage[T1]{fontenc}
\\usepackage[utf8]{inputenc}
\\usepackage{lmodern}
\\usepackage{textcomp}
\\usepackage[margin=1.5cm]{geometry}
\\usepackage{enumitem}
\\usepackage{titlesec}
\\usepackage[hidelinks]{hyperref}
\\pagestyle{empty}
\\setlength{\\parindent}{0pt}
\\titleformat{\\section}{\\large\\scshape\\raggedright}{}{0em}{}[\\titlerule]
\\titlespacing*{\\section}{0pt}{9pt}{5pt}
\\setlist[itemize]{leftmargin=1.3em,itemsep=1pt,topsep=2pt,parsep=0pt}
\\newcommand{\\entry}[4]{\\textbf{#1}\\hfill #2\\\\\\textit{#3}\\hfill\\textit{#4}\\par}

\\begin{document}
\\begin{center}
  {\\LARGE\\bfseries ${texEsc(P.name)||'Your Name'}}\\\\[4pt]
  ${contact}
\\end{center}

${o.join('\n')}
\\end{document}
`;}
function cvFileName(C){return ((C.p.name||'My').trim().replace(/[^A-Za-z0-9 -]/g,'').replace(/\s+/g,'-')||'My')+'-CV';}
function cvOverleaf(C){const f=document.createElement('form');f.method='POST';f.action='https://www.overleaf.com/docs';f.target='_blank';
 [['snip',cvTex(C)],['snip_name',cvFileName(C)],['engine','pdflatex']].forEach(([n,v])=>{const i=document.createElement('input');i.type='hidden';i.name=n;i.value=v;f.appendChild(i);});
 document.body.appendChild(f);f.submit();f.remove();}
function cvDownloadTex(C){const b=new Blob([cvTex(C)],{type:'application/x-tex'}),a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=cvFileName(C)+'.tex';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},500);}
function cvPrint(C){return printDoc(cvHtml(C),cvFileName(C));}
/* form */
function cvF(path,label,ph='',o={}){const v=path.split('.').reduce((a,k)=>a?.[k],cvEdit())??'';const id='cvf-'+path.replace(/\./g,'-');
 return `<div class="fld2 ${o.wide?'w':''}"><label for="${id}">${label}${o.opt?' <span class="cvopt">optional</span>':''}</label>${o.area?`<textarea class="cvta cvta2" id="${id}" data-cvf="${path}" rows="${o.rows||4}" placeholder="${esc(ph)}">${esc(v)}</textarea>`:`<div class="inp"><input id="${id}" data-cvf="${path}" value="${esc(v)}" placeholder="${esc(ph)}" ${o.type?`type="${o.type}"`:''} autocomplete="${o.ac||'off'}"></div>`}${o.hint?`<small class="cvsmall">${o.hint}</small>`:''}${/^(exp|proj|lead)\.\d+\.b$/.test(path)?`<div class="cvverbs"><span>Start a point with</span>${CVVERBS[path.split('.')[0]].map(v=>`<button type="button" class="chip" data-cvverb="${path}" data-v="${v}">${v}</button>`).join('')}</div><button type="button" class="btn secondary sm cvimpbtn" data-cvimp="${path}">${ms('auto_awesome')}Improve these points with AI</button><div class="cvimpres" id="cvimp-${path.replace(/\./g,'-')}">${cvImpView(path)}</div>`:''}</div>`;}
const CVFORM={
 edu:(i)=>cvF(`edu.${i}.school`,'University or polytechnic','Your university')+cvF(`edu.${i}.degree`,'Degree and course','B.Eng. Mechanical Engineering')+cvF(`edu.${i}.start`,'Start','2022')+cvF(`edu.${i}.end`,'End','Expected 2027')+cvF(`edu.${i}.grade`,'CGPA or class','CGPA 4.21/5.00')+cvF(`edu.${i}.extra`,'Courses, project or scholarship','Courses: Thermodynamics, Machine Design',{opt:1,wide:1}),
 exp:(i)=>cvF(`exp.${i}.role`,'Role','SIWES Trainee, Maintenance')+cvF(`exp.${i}.org`,'Company or place','Company name')+cvF(`exp.${i}.place`,'City','Lagos')+cvF(`exp.${i}.start`,'Start','Jan 2025')+cvF(`exp.${i}.end`,'End','Jun 2025 or Present')+cvF(`exp.${i}.b`,'What you did (one point per line)','Inspected 14 pumps weekly and logged faults…',{area:1,wide:1,hint:'Verb + what you did + the result, with a number.'}),
 proj:(i)=>cvF(`proj.${i}.name`,'Project name','Solar crop dryer')+cvF(`proj.${i}.tools`,'Tools or materials','SolidWorks, Arduino',{opt:1})+cvF(`proj.${i}.date`,'Year','2025')+cvF(`proj.${i}.b`,'What you built and how well it worked (one point per line)','Built a solar dryer that dried 5 kg of tomatoes in 9 hours…',{area:1,wide:1}),
 lead:(i)=>cvF(`lead.${i}.role`,'Role','Student Coordinator')+cvF(`lead.${i}.org`,'Group','University FabLab')+cvF(`lead.${i}.start`,'Start','2024')+cvF(`lead.${i}.end`,'End','Present')+cvF(`lead.${i}.b`,'What you did (one point per line)','Run weekly sessions for about 40 students…',{area:1,wide:1,rows:3}),
 cert:(i)=>cvF(`cert.${i}.name`,'Certificate or award','HSE Level 1 Certificate',{wide:1})+cvF(`cert.${i}.by`,'Given by','ISSH')+cvF(`cert.${i}.year`,'Year','2024'),
 refs:(i)=>cvF(`refs.${i}.name`,'Name with title','Dr. A. B. Ahmed')+cvF(`refs.${i}.title`,'Position','Senior Lecturer')+cvF(`refs.${i}.org`,'Organisation','Dept. of Mechanical Engineering, your university',{wide:1})+cvF(`refs.${i}.email`,'Email','',{type:'email'})+cvF(`refs.${i}.phone`,'Phone','',{type:'tel'})
};
const CVADD={edu:'Add another school',exp:'Add a role',proj:'Add a project',lead:'Add a role',cert:'Add a certificate or award',refs:'Add a referee'};
const CVITEM={edu:'School',exp:'Role',proj:'Project',lead:'Role',cert:'Item',refs:'Referee'};
function cvGuide(k){const g=CVG[k];if(!g)return '';return `<div class="cvguide"><p>${g.why}</p><div class="cvdd"><div><b>${ms('check')}Do</b>${g.do.map(x=>`<span>${x}</span>`).join('')}</div><div><b>${ms('close')}Don’t</b>${g.dont.map(x=>`<span>${x}</span>`).join('')}</div></div>${g.ex?`<div class="cvex"><div class="bad"><b>Weak</b>${esc(g.ex[0])}</div><div class="good"><b>Strong</b>${esc(g.ex[1])}</div></div>`:''}</div>`;}
function cvSection(k){const C=cvEdit();
 if(k==='tailor')return cvTailorView();
 if(k==='start')return `<div class="cvstart"><h3>How to write an internship CV</h3><ol class="cvrules">${[['One page','Recruiters spend under a minute on each CV. A student CV should fit on one page.'],['Most important first','Contact details, education, then experience or projects. Put your strongest section higher.'],['Show results, not duties','“Reduced downtime by 15%” beats “responsible for maintenance”. Add numbers wherever you can.'],['Leave out personal details','No date of birth, religion, state of origin or marital status. Companies don’t need them.'],['Match the advert','Use the same words the advert uses for skills you really have. Screening software looks for them.'],['Send a PDF','Named like Tolu-Bakare-CV.pdf, never “CV final 2.docx”.']].map(([t,d])=>`<li><b>${t}</b><span>${d}</span></li>`).join('')}</ol>
 ${cvNote('overall')}<p class="cvsmall">Fill in one section at a time on the left. Your CV appears on the right as you type, in a clean one-page layout like the LaTeX templates on Overleaf. ${CVO==='guest'?'It’s saved on this device until you log in, then it’s kept on your account.':'It’s saved to your account, so it’s there on any phone or laptop you log in on.'}</p>
 <div class="cvbtns"><button class="btn primary" data-cvgo2="p">${C.p.name?'Continue my CV':'Start my CV'} ${ms('arrow_forward')}</button><button class="btn secondary" data-cvex>${state.cvx?'Hide the example':'See an example CV'}</button></div></div>${state.cvv?'':cvImportBox()}`;
 if(k==='done'){const t=cvText(C),w=wc(t),V=state.cvv&&CV.ver.find(v=>v.id===state.cvv);return `<div class="cvstart"><h3>Download your CV${V?': '+esc(V.label):''}</h3><p class="cvsmall">Check the preview, then save it as a PDF. Send that PDF with your applications.${V?' This is your tailored copy. Switch to your main CV at the top of the preview.':''}</p>
 <div class="cvdl"><button class="btn primary l block" data-cvpdf>${ms('download')}Download PDF</button><p class="cvsmall">Your browser’s print screen opens. Choose <b>Save as PDF</b>, then Save.</p>
 <button class="btn secondary l block" data-cvdocx>${ms('description')}Download Word (.docx)</button><p class="cvsmall">For companies that ask for a Word file. Check the layout in Word before you send it.</p>
 <button class="btn secondary l block" data-cvol>${ms('north_east')}Open in Overleaf</button><p class="cvsmall">Opens your CV as a LaTeX file in Overleaf (free account) to fine-tune and compile.</p>
 <button class="btn secondary l block" data-cvtex>${ms('description')}Download LaTeX (.tex)</button>
 <button class="btn secondary l block" data-cvchk>${ms('check_circle')}Check this CV</button><p class="cvsmall">Score it against the CV review checklist${w<120?' once you’ve added more':''}.</p></div>
 </div>${cvMentorBlock()}<button class="btn secondary sm" data-cvreset style="margin-top:12px;align-self:flex-start">${ms('delete')}Clear my CV and start again</button></div>`;}
 const g=CVG[k];let body='';
 if(k==='p')body=`<div class="cvgrid">${cvF('p.name','Full name','Tolu Bakare',{ac:'name'})}${cvF('p.email','Email','firstname.lastname@gmail.com',{type:'email',ac:'email'})}${cvF('p.phone','Phone','+234 803 000 0000',{type:'tel',ac:'tel'})}${cvF('p.city','City and state','Ikeja, Lagos')}${cvF('p.linkedin','LinkedIn','linkedin.com/in/yourname',{opt:1})}${cvF('p.web','Portfolio or GitHub','',{opt:1})}</div>${!C.p.name&&ME&&signedIn()?`<button class="btn secondary" data-cvme>${ms('person')}Fill from my GetIN profile</button>`:''}`;
 else if(k==='sum')body=`<div class="cvgrid">${cvF('sum','Two lines about you','400L Mechanical Engineering student who…',{area:1,wide:1,rows:3,opt:1})}</div>`;
 else if(k==='sk')body=`<div class="cvgrid">${cvF('sk.tech','Technical skills','Machining, technical drawing, PLC wiring',{wide:1})}${cvF('sk.sw','Software','AutoCAD, SolidWorks, MATLAB, Excel',{wide:1})}${cvF('sk.soft','Other skills','Public speaking, report writing',{wide:1,opt:1})}${cvF('sk.lang','Languages','English (fluent), Yoruba (native)',{wide:1})}</div><p class="cvsmall">Separate with commas. Only list what you could use in an interview task.</p>`;
 else{const arr=C[k];const pre=k==='exp'&&!arr.length?`<div class="cvnoexp">${ms('info')}<div><b>No SIWES or job yet?</b> That’s normal before 300L. Projects and leadership count as experience: class, design and personal projects all work.<button class="btn secondary sm" data-cvgo2="proj">Skip to Projects ${ms('arrow_forward')}</button></div></div>`:'';body=pre+arr.map((_,i)=>`<div class="cvitem"><div class="cvih"><span class="mono">${CVITEM[k]} ${i+1}</span><span class="cvia">${i?`<button class="ico" data-cvup="${k}.${i}" aria-label="Move up">${ms('arrow_upward')}</button>`:''}<button class="ico" data-cvdel="${k}.${i}" aria-label="Remove ${CVITEM[k].toLowerCase()} ${i+1}">${ms('delete')}</button></span></div><div class="cvgrid">${CVFORM[k](i)}</div></div>`).join('')+`<button class="btn secondary" data-cvadd="${k}">${ms('add')}${arr.length?CVADD[k]:CVADD[k].replace(/^Add (a|an|another) /,'Add a ')}</button><div id="cvtips">${cvTipsFor(k,C)}</div>`;}
 return `<h3>${g.t}</h3>${cvNote(k)}${cvGuide(k)}${body}`;}
function cvBuild(){cvLoad();if(state.cvforPending){const id=state.cvforPending,j=JOBS.find(x=>x.id===id);state.cvforPending=null;if(j){state.cvs=CVS.findIndex(x=>x[0]==='tailor');state.cvtj=id;state.cvtad=cvJobAdvert(j);state.cvtr=null;state.cvx=false;}}if(CVO!=='guest'&&CVSYNC.for===CVO&&Date.now()-(cvReviewsLoad.t||0)>60000)setTimeout(cvReviewsLoad,0);const i=Math.min(state.cvs??0,CVS.length-1),k=CVS[i][0],P=cvShow();
 const vsel=CV.ver.length&&!state.cvx?`<label class="select f cvvsel"><select id="cvver" aria-label="Which CV"><option value="">Main CV</option>${CV.ver.map(v=>`<option value="${v.id}" ${state.cvv===v.id?'selected':''}>${esc(v.label)}</option>`).join('')}</select>${ms('expand_more','r')}</label>`:'';
 return `<div class="cvb"><div class="col"><div class="cvsteps" role="tablist">${CVS.map(([id,l,ic],j)=>`<button role="tab" aria-selected="${j===i}" class="${j===i?'on':''} ${cvFilled(id)?'f':''}" data-cvgo2="${id}">${ms(ic)}${l}</button>`).join('')}</div>
 ${cvChk(cvEdit())}<div class="box cvform">${cvSection(k)}${i?`<div class="cvnav">`:'<div class="cvnav" hidden>'}${i>0?`<button class="btn secondary" data-cvgo2="${CVS[i-1][0]}">${ms('arrow_forward','flip')}Back</button>`:'<span></span>'}${i>0&&i<CVS.length-1?`<button class="btn primary" data-cvgo2="${CVS[i+1][0]}">Next: ${CVS[i+1][1]} ${ms('arrow_forward')}</button>`:''}</div></div></div>
 <div class="col cvpcol"><div class="cvbar">${vsel||`<span class="mono">${state.cvx?'Example CV · not yours':'Live preview · A4'}</span>`}<span id="cvover" class="cvover" hidden>${ms('error')}Runs past one page</span>${state.cvx?`<button class="btn secondary" data-cvex>Back to my CV</button>`:`<button class="btn primary" data-cvpdf>${ms('download')}PDF</button>`}</div>${state.cvx?'':`<div class="cvsave" id="cvsave" data-st="${CVSYNC.st||''}">${cvStatusHtml()}</div>`}<div class="cvprev" id="cvprev">${cvHtml(P)}</div></div></div>`;}
function cvFilled(k){if(k==='tailor')return !!CV.ver.length;const C=cvEdit(),has=o=>Object.values(o).some(v=>String(v||'').trim());if(k==='p')return !!(C.p.name&&C.p.email);if(k==='sum')return !!C.sum.trim();if(k==='sk')return has(C.sk);if(Array.isArray(C[k]))return C[k].some(has);return false;}
function cvFit(){const pv=$('#cvprev'),pg=pv?.querySelector('.cvpage'),o=$('#cvover');if(!pg||!o)return;const lim=pg.offsetWidth*297/210;const over=pg.scrollHeight>lim+2;if(state.cvOver!==over){state.cvOver=over;const ck=$('#cvchk');if(ck)ck.outerHTML=cvChk(cvEdit());}o.hidden=!over;pv.classList.toggle('over',over);pv.style.setProperty('--pageh',lim+'px');}
function cvRefresh(){const pv=$('#cvprev');if(pv&&!state.cvx)pv.innerHTML=cvHtml(cvEdit());const t=$('#cvtips');if(t){const k=CVS[state.cvs??0][0];t.innerHTML=cvTipsFor(k,cvEdit());}const ck=$('#cvchk');if(ck)ck.outerHTML=cvChk(cvEdit());cvFit();}
document.addEventListener('input',e=>{const f=e.target.closest&&e.target.closest('[data-cvf]');if(!f)return;cvLoad();const ks=f.dataset.cvf.split('.');let o=cvEdit();for(let j=0;j<ks.length-1;j++)o=o[ks[j]];o[ks.at(-1)]=f.value;cvSave();if(state.cvx){state.cvx=false;const pv=$('#cvprev');if(pv)pv.innerHTML=cvHtml(cvEdit());}clearTimeout(cvRefresh.t);cvRefresh.t=setTimeout(cvRefresh,120);});
document.addEventListener('click',e=>{const t=e.target.closest('[data-cvgo2],[data-cvex],[data-cvadd],[data-cvdel],[data-cvup],[data-cvpdf],[data-cvol],[data-cvtex],[data-cvchk],[data-cvreset],[data-cvme],[data-cvtailor],[data-cvuse],[data-cvuseall],[data-cvbook],[data-cvvsel],[data-cvvdel],[data-cvfor]');if(!t)return;cvLoad();const D=t.dataset,E=cvEdit();
 if(D.cvfor){const j=JOBS.find(x=>x.id===D.cvfor);state.cvs=CVS.findIndex(x=>x[0]==='tailor');state.cvtj=D.cvfor;state.cvtad=cvJobAdvert(j);state.cvtr=null;state.cvx=false;if(location.hash==='#/cv'){e.preventDefault();render();}return;}
 if('cvtailor' in D){cvTailorRun(t);return;}
 if(D.cvuse||'cvuseall' in D){const R=state.cvtr,V=cvVer();if(!R||!V)return;cvSugList(R).filter(s=>!R.used[s.k]&&('cvuseall' in D||s.k===D.cvuse)).forEach(s=>{s.apply(V.data);R.used[s.k]=1;});V.at=Date.now();cvSave();render();return;}
 if(D.cvvsel){state.cvv=D.cvvsel;state.cvx=false;render();return;}
 if(D.cvvdel){const v=CV.ver.find(x=>x.id===D.cvvdel);if(!v||!confirm(`Delete the copy “${v.label}”?`))return;CV.ver=CV.ver.filter(x=>x.id!==D.cvvdel);if(state.cvv===D.cvvdel)state.cvv=null;if(state.cvtr&&state.cvtr.vid===D.cvvdel)state.cvtr=null;cvSave();render();return;}
 if('cvbook' in D){if(!signedIn()){location.hash='#/signin';return;}state.mtab='list';state.mcat='cv';state.cvShareAsk=true;location.hash='#/mentors';setTimeout(()=>toast('Pick a time with a CV mentor. Your CV is shared when you book.'),80);return;}
 const keep=()=>{render();const f=document.querySelector('.cvform');if(f&&f.getBoundingClientRect().top<0)f.scrollIntoView({block:'start'});};
 if(D.cvgo2){state.cvs=CVS.findIndex(x=>x[0]===D.cvgo2);keep();return;}
 if('cvex' in D){state.cvx=!state.cvx;render();return;}
 if(D.cvadd){E[D.cvadd].push(CVNEW[D.cvadd]());cvSave();render();const els=document.querySelectorAll('.cvitem');els[els.length-1]?.querySelector('input,textarea')?.focus();return;}
 if(D.cvdel){const [k,i]=D.cvdel.split('.');const it=E[k][+i];if(Object.values(it).some(v=>String(v||'').trim())&&!confirm('Remove this '+CVITEM[k].toLowerCase()+'?'))return;E[k].splice(+i,1);cvSave();render();return;}
 if(D.cvup){const [k,i]=D.cvup.split('.');const a=E[k];[a[i-1],a[i]]=[a[i],a[i-1]];cvSave();render();return;}
 const C=cvShow();
 if('cvpdf' in D){if(!C.p.name){toast('Add your name first');state.cvs=1;render();return;}cvPrint(C);return;}
 if('cvol' in D){if(!C.p.name){toast('Add your name first');return;}cvOverleaf(C);return;}
 if('cvtex' in D){cvDownloadTex(C);return;}
 if('cvchk' in D){const t=cvText(C);if(wc(t)<40){toast('Add more to your CV first');return;}state.cvt=t;state.cvr=cvCheck(t,state.cvd||discOf(ME.course),state.cvjd||'');state.mtab='cv';logAct('cv_check');if(location.hash!=='#/mentors')location.hash='#/mentors';else render();window.scrollTo(0,0);return;}
 if('cvreset' in D){if(!confirm('Clear everything in your CV? This can’t be undone.'))return;CV=cvBlank();state.cvv=null;state.cvtr=null;cvSave();state.cvs=0;render();return;}
 if('cvme' in D){E.p.name=ME.name||'';E.p.email=AU?.email||'';if(E.edu[0]&&!E.edu[0].school&&ME.school){E.edu[0].school=ME.school;E.edu[0].degree=ME.course?'B.Eng. '+ME.course:'';}cvSave();render();return;}
});
document.addEventListener('change',e=>{if(e.target.id==='cvver'){state.cvv=e.target.value||null;render();}if(e.target.id==='cvtj'){const j=JOBS.find(x=>x.id===e.target.value);state.cvtj=e.target.value;const ta=$('#cvtad');if(j&&ta&&(!ta.value.trim()||ta.value===state.cvtad)){ta.value=cvJobAdvert(j);}state.cvtad=ta?ta.value:'';render();}});
document.addEventListener('input',e=>{if(e.target.id==='cvtad')state.cvtad=e.target.value;});
window.addEventListener('resize',()=>{clearTimeout(cvFit.t);cvFit.t=setTimeout(cvFit,150);});
/* Import an existing CV into the builder */
const CVHEAD=[['skip',/^(curriculum vitae|resume|résumé|cv)$/i],['personal',/^(personal (data|details|information|profile)|bio[- ]?data)$/i],
 ['sum',/^(profile|summary|professional summary|career objectives?|objectives?|about me|personal statement|career summary|career profile)$/i],
 ['edu',/^(education|educational (background|qualifications?|history)|academic (background|qualifications?|history)|qualifications?( obtained)?|institutions attended( with dates)?)$/i],
 ['exp',/^(work experiences?|experiences?|professional experience|internships?|internship experience|industrial (training|attachment)( experience)?|siwes( experience)?|employment history|work history|relevant experience|working experience)$/i],
 ['proj',/^(projects?|academic projects?|personal projects?|technical projects?|key projects)$/i],
 ['lead',/^(leadership( experience| roles| and activities)?|activities|extra-?curricular activities|positions? (of responsibility|held)|volunteering|volunteer experience|leadership and volunteering)$/i],
 ['sk',/^(skills|technical skills|key skills|core competencies|competencies|skills and competencies|software skills|computer skills|skills and abilities)$/i],
 ['cert',/^(certifications?|certificates?|awards?( and honou?rs)?|honou?rs( and awards)?|achievements|trainings?( and certifications?)?|courses|professional certifications?)$/i],
 ['hob',/^(hobbies|interests|hobbies and interests)$/i],['refs',/^(referees?|references?)$/i],['lang',/^languages?( spoken)?$/i]];
const CVMON='(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?';
const CVD=`(?:expected\\s+(?:19|20)\\d{2}|(?:${CVMON}\\s*,?\\s*)?(?:19|20)\\d{2}|present|till date|to date|date|now|current|in view)`;
const CVRANGE=new RegExp(`\\(?\\b(${CVD})\\s*(?:–|—|-|to)\\s*(${CVD})\\b\\)?`,'i'),CVONE=new RegExp(`\\(?\\b((?:${CVMON}\\s*,?\\s*)?(?:19|20)\\d{2})\\b\\)?\\s*$`,'i');
const CVSW=/^(autocad|solidworks|matlab|simulink|excel|microsoft (excel|word|office|powerpoint)|ms (excel|word|office)|word|powerpoint|python|c\+\+|java|javascript|sql|ansys|abaqus|catia|revit|etabs|sap2000|primavera|ms project|labview|aspen( hysys)?|hysys|fusion 360|inventor|creo|arduino( ide)?|proteus|multisim|plc programming|power bi|tableau|git|latex|photoshop|canva)$/i;
const CVSOFT=/^(good |excellent |strong )?(communication|leadership|teamwork|team work|time management|problem[- ]solving|interpersonal|public speaking|report writing|critical thinking|adaptability)( skills)?$/i;
const CVPERS=[['date of birth',/date of birth|d\.?\s?o\.?\s?b\b|\bage\s*:/i],['state of origin',/state of origin/i],['LGA',/\blga\b|local govt|local government/i],['gender',/^\s*(sex|gender)\s*:/i],['marital status',/marital status/i],['religion',/religion/i],['nationality',/nationality/i],['home address',/^\s*(home |permanent |contact |residential )?address\s*:/i]];
function cvTitle(s){return /[a-z]/.test(s)?s:s.toLowerCase().replace(/\b([a-z])/g,m=>m.toUpperCase());}
function cvDatesOf(line){let m=line.match(CVRANGE),start='',end='';
 const norm=x=>/^expected/i.test(x)?'Expected '+x.match(/\d{4}/)[0]:/present|date|now|current/i.test(x)?'Present':/in view/i.test(x)?'':cvTitle(x.replace(/\s+/g,' ').trim());
 if(m){start=norm(m[1]);end=norm(m[2]);line=line.replace(m[0],' ');}else if((m=line.match(CVONE))){end=norm(m[1]);line=line.replace(m[0],' ');}
 return {rest:line.replace(/\s{2,}/g,' ').replace(/[\s,|–—-]+$/,'').trim(),start,end};}
const CVBUL=/^\s*([•●▪◦○■□➢➤►\-*–·✓✔❖\u0080-\u009f\uf000-\uf8ff]|\d+[.)])\s*(?=\S)/;
function cvImport(txt){const out=cvBlank(),dropped=new Set(),notes=[];
 const raw=txt.replace(/\r/g,'').replace(/\t/g,' ').split('\n').map(l=>l.replace(/\s+$/,'')).filter(l=>l.trim());
 const all=raw.join('\n');
 const email=all.match(/[\w.+-]+@[\w-]+\.[\w.]+/),phone=all.match(/(\+?234[\s-]?\(?0?\)?[789][01]\d[\s-]?\d{3}[\s-]?\d{4}|\b0[789][01]\d[\s-]?\d{3}[\s-]?\d{4})\b/),li=all.match(/(https?:\/\/)?(www\.)?linkedin\.com\/in\/[\w-]+/i),gh=all.match(/(https?:\/\/)?(www\.)?(github\.com|gitlab\.com|behance\.net)\/[\w-]+/i);
 if(email)out.p.email=email[0];if(phone)out.p.phone=phone[0].replace(/^0/,'+234 ').replace(/^\+234\s*0?/,'+234 ').replace(/\s+/g,' ').trim();if(li)out.p.linkedin=li[0].replace(/^https?:\/\/(www\.)?/,'');if(gh)out.p.web=gh[0].replace(/^https?:\/\/(www\.)?/,'');
 // split into sections
 const secs=[{k:'head',L:[]}];
 for(const l of raw){const h=l.replace(/[:\-–_=*#]+\s*$/,'').replace(/^[\s#*•]+/,'').trim();const h2=h.split(/\s+(?:and|&)\s+/i)[0];const hit=h.length<=48&&!CVBUL.test(l)?CVHEAD.find(([,re])=>re.test(h))||CVHEAD.find(([,re])=>re.test(h2)):null;
  if(hit){if(hit[0]!=='skip')secs.push({k:hit[0],L:[]});continue;}secs.at(-1).L.push(l);}
 const lines=k=>secs.filter(s=>s.k===k).flatMap(s=>s.L);
 // personal details anywhere
 const clean=L=>L.filter(l=>{const p=CVPERS.find(([,re])=>re.test(l));if(p){dropped.add(p[0]);return false;}return true;});
 // header
 const H=clean(lines('head'));
 for(const l of H){const t=l.trim();if(/@|\d{5,}|linkedin|http|curriculum|resume|^\s*(phone|tel|mobile|email|e-mail)\b/i.test(t))continue;const w=t.split(/\s+/);if(!out.p.name&&w.length>=2&&w.length<=5&&/^[A-Za-zÀ-ɏḀ-ỿ.'’ -]+$/.test(t)){out.p.name=cvTitle(t);continue;}}
 const addr=all.match(/^\s*(?:home |permanent |contact |residential )?address\s*:\s*(.+)$/im);
 const placeOf=s=>{const parts=s.split(',').map(x=>x.trim().replace(/\bstate\b\.?/i,'').trim()).filter(Boolean);return parts.slice(-2).join(', ');};
 if(addr)out.p.city=placeOf(addr[1]);
 else{const c=H.find(l=>/,/.test(l)&&/(lagos|ilorin|kwara|abuja|ibadan|oyo|kano|kaduna|port harcourt|rivers|enugu|anambra|ogun|osun|ondo|ekiti|edo|benin|delta|warri|akwa ibom|uyo|calabar|cross river|jos|plateau|sokoto|zaria|nsukka|owerri|imo|abia|kogi|niger|minna|bauchi|borno|maiduguri|kebbi|kwara)/i.test(l)&&!/@/.test(l));if(c)out.p.city=placeOf(c.replace(/^(address|location)\s*:/i,''));}
 if(lines('personal').length)clean(lines('personal'));
 // summary
 const sm=clean(lines('sum')).join(' ').replace(/\s+/g,' ').trim();
 if(sm){if(/reputable|challenging (position|environment)|hard[- ]?working|goal[- ]driven|result[- ]oriented|to work in|seeking a/i.test(sm))notes.push('Your old objective was generic, so we didn’t copy it. Write two new lines in Profile.');else out.sum=sm;}
 // education
 const E=[];let cur=null;
 for(const l0 of clean(lines('edu'))){const l=l0.replace(CVBUL,'').trim();const d=cvDatesOf(l);
  if(/,|\|/.test(d.rest)&&/(universit|polytechnic|college|institute)/i.test(d.rest)&&/(b\.?\s?eng|b\.?\s?sc|b\.?\s?tech|bachelor|hnd|\bond\b|m\.?\s?sc|m\.?\s?eng|c?gpa|first class|second class|third class)/i.test(d.rest)){cur={school:'',degree:'',start:d.start,end:d.end,grade:'',extra:''};E.push(cur);
   for(const p0 of d.rest.split(/\s*[,|]\s*/)){const p=p0.trim();if(!p)continue;const g=p.match(/\b(c?gpa)\s*[:\-]?\s*([\d.]+\s*\/\s*[\d.]+|[\d.]+)/i);if(g){cur.grade=`CGPA ${g[2].replace(/\s+/g,'')}`;continue;}
    const cls=p.match(/(first class|second class (upper|lower)|third class|2:1|2\.1|2:2)/i);if(cls&&!cur.grade){cur.grade=cvTitle(cls[0]);continue;}
    if(!cur.school&&/(universit|polytechnic|college|institute|academy)/i.test(p)){cur.school=p.replace(/\s*\(.*?\)\s*/g,' ').trim();continue;}
    if(!cur.degree&&/(b\.?\s?eng|b\.?\s?sc|b\.?\s?tech|bachelor|hnd|\bond\b|m\.?\s?sc|m\.?\s?eng)/i.test(p)){cur.degree=p.replace(/\(?\bin view\b\)?/i,'').trim();continue;}
    if(cur.school&&!cur.degree&&!/\d/.test(p)&&p.split(/\s+/).length<=2&&/^[A-Z]/.test(p)){cur.school+=', '+p;continue;}
    cur.extra=(cur.extra?cur.extra+'; ':'')+p;}
   continue;}
  if(/(universit|polytechnic|college|school|institute|academy)/i.test(d.rest)&&!/^(b\.?\s?eng|b\.?\s?sc|bachelor|m\.?\s?sc|hnd|ond)/i.test(d.rest)&&!/(certificate|wassce|ssce|waec|neco|o'?\s?level)/i.test(d.rest)){cur={school:d.rest.replace(/\s*\(.*?\)\s*/g,' ').trim(),degree:'',start:d.start,end:d.end,grade:'',extra:''};E.push(cur);continue;}
  if(!cur){cur={school:'',degree:'',start:'',end:'',grade:'',extra:''};E.push(cur);}
  if(!cur.start&&!cur.end&&(d.start||d.end)){cur.start=d.start;cur.end=d.end;}
  const g=d.rest.match(/\b(c?gpa)\s*[:\-]?\s*([\d.]+\s*\/\s*[\d.]+|[\d.]+)/i);if(g){cur.grade=`CGPA ${g[2].replace(/\s+/g,'')}`;d.rest=d.rest.replace(g[0],'').replace(/[\s,|–—-]+$/,'').trim();if(!d.rest)continue;}
  const cls=l.match(/(first class|second class (upper|lower)|third class|2:1|2\.1|2:2|distinction|upper credit|lower credit)/i);if(cls&&!cur.grade){cur.grade=cvTitle(cls[0]);if(!/^(b\.?\s?eng|b\.?\s?sc|bachelor)/i.test(d.rest))continue;}
  if(/(b\.?\s?eng|b\.?\s?sc|b\.?\s?tech|bachelor|hnd|ond|\bnd\b|m\.?\s?sc|m\.?\s?eng|wassce|ssce|waec|neco|diploma|certificate)/i.test(d.rest)&&!cur.degree){cur.degree=d.rest.replace(/\(?\bin view\b\)?/i,'').replace(/\s{2,}/g,' ').trim();continue;}
  cur.extra=(cur.extra?cur.extra+'; ':'')+d.rest;}
 const uni=E.filter(e=>/(universit|polytechnic|college of (technology|engineering))/i.test(e.school)||/(b\.?\s?eng|b\.?\s?sc|bachelor|hnd|ond)/i.test(e.degree));
 const sec=E.filter(e=>!uni.includes(e)&&/(secondary|high school|grammar|college|ssce|wassce|waec|neco|primary|senior school|certificate|o'?\s?level)/i.test(e.school+' '+e.degree));
 if(uni.length&&sec.length)notes.push('We left out secondary and primary school. At university level, your degree is what counts.');
 out.edu=(uni.length?E.filter(e=>!sec.includes(e)):E).map(e=>{if(e.end==='Present'&&/(b\.?\s?eng|b\.?\s?sc|bachelor)/i.test(e.degree)){e.end='';notes.push('Add your expected graduation year in Education (for example “Expected 2027”).');}return e;});
 if(!out.edu.length)out.edu=[{school:'',degree:'',start:'',end:'',grade:'',extra:''}];
 // entries with bullets
 const entries=(L,kind)=>{const R=[];let c=null;
  for(const l0 of clean(L)){const isB=CVBUL.test(l0),l=l0.replace(CVBUL,'').trim();if(!l)continue;
   const asB=isB||(c&&c.h.length&&!CVRANGE.test(l)&&!CVONE.test(l)&&(CVVERB.test(l)||/^(run|ran|use|used|worked|made|did|took|gave|got)\b/i.test(l)||l.length>60));
   if(asB){if(!c){c={h:[],b:[]};R.push(c);}c.b.push(l);continue;}
   if(c&&c.b.length&&(/^[a-z(]/.test(l)||(l.length>55&&/[.;]$/.test(l)&&!CVRANGE.test(l)))){if(/^[a-z(]/.test(l))c.b[c.b.length-1]+=' '+l;else c.b.push(l);continue;}
   if(!c||c.b.length||c.h.length>=2){c={h:[],b:[]};R.push(c);}c.h.push(l);}
  return R.map(e=>{let start='',end='';const hs=e.h.map(h=>{const d=cvDatesOf(h);if(d.start||d.end){start=start||d.start;end=end||d.end;}return d.rest;}).filter(Boolean);
   const parts=(hs[0]||'').split(/\s*(?:,|\||\s[–—-]\s|\sat\s)\s*/).filter(Boolean);const b=e.b.join('\n');
   if(kind==='exp')return {role:parts[0]||'',org:parts[1]||hs[1]||'',place:parts.slice(2).join(', ')||(parts[1]&&hs[1]?hs[1]:''),start,end,b};
   if(kind==='proj')return {name:parts[0]||'',tools:parts.slice(1).join(', ')||'',date:end||start,b};
   return {role:parts[0]||'',org:parts.slice(1).join(', ')||hs[1]||'',start,end,b};}).filter(e=>Object.values(e).some(v=>String(v).trim()));};
 out.exp=entries(lines('exp'),'exp');out.proj=entries(lines('proj'),'proj');out.lead=entries(lines('lead'),'lead');
 if([...out.exp,...out.proj,...out.lead].some(e=>CVLINES(e.b).some(l=>CVWEAK.test(l)||!CVVERB.test(l))))notes.push('Some points don’t start with a verb or use “responsible for”. The builder shows which ones to fix.');
 // skills
 const tech=[],sw=[],soft=[],lang=[];
 for(const l0 of clean(lines('sk'))){let l=l0.replace(CVBUL,'').trim(),bucket=null;const lab=l.match(/^([A-Za-z ]{3,25}):\s*(.+)$/);if(lab){l=lab[2];bucket=/software|computer|tools|programming|cad/i.test(lab[1])?sw:/language/i.test(lab[1])?lang:/soft|personal|interpersonal/i.test(lab[1])?soft:null;}
  l.split(/\s*[,;]\s*|\s+and\s+/i).map(x=>x.replace(/^(good|excellent|strong|proficient in|proficiency in|knowledge of|basic|very good)\s+/i,'').replace(/\.$/,'').trim()).filter(Boolean).forEach(x=>{
   if(/team player|hard[- ]?working|go-getter|result[- ]oriented/i.test(x)){notes.push('We dropped “'+x+'”: show it with an example instead.');return;}
   (bucket||(CVSW.test(x)||/^(microsoft|ms) /i.test(x)?sw:CVSOFT.test(x)?soft:tech)).push(x.replace(/^(microsoft|ms) (excel|word|powerpoint)/i,'$2').replace(/^\w/,m=>m.toUpperCase()));});}
 for(const l of clean(lines('lang')))lang.push(...l.replace(CVBUL,'').split(/\s*[,;]\s*/).filter(Boolean));
 out.sk={tech:[...new Set(tech)].join(', '),sw:[...new Set(sw)].join(', '),soft:[...new Set(soft)].join(', '),lang:[...new Set(lang)].join(', ')};
 // certificates
 out.cert=clean(lines('cert')).map(l0=>{const l=l0.replace(CVBUL,'').trim(),y=l.match(/\b(19|20)\d{2}\b/);let r=l.replace(/[,(]?\s*\b(19|20)\d{2}\b\)?/,'').replace(/[\s,–—-]+$/,'').trim();const p=r.split(/\s+[–—-]\s+|\s*,\s*(?=[A-Z][a-z]+ (?:of|for)\b|Autodesk|Coursera|Udemy|Cisco|Microsoft|Google|ISSH|ISPON|NSE|COREN)/);return {name:p[0]||r,by:p.slice(1).join(', '),year:y?y[0]:''};}).filter(c=>c.name);
 // referees
 const RF=clean(lines('refs')).map(l=>l.replace(CVBUL,'').trim()).filter(l=>!/available on request/i.test(l));
 if(lines('refs').some(l=>/available on request/i.test(l)))notes.push('We dropped “References available on request”. It wastes a line.');
 out.refs=RF.filter(l=>/^(dr|prof|engr|mr|mrs|ms|miss|arc|barr|pastor|chief)\b\.?/i.test(l)||l.split(',').length>=3).map(l=>{const em=(l.match(/[\w.+-]+@[\w-]+\.[\w.]+/)||[''])[0],ph=(l.match(/(\+?234|0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}/)||[''])[0];const r=l.replace(em,'').replace(ph,'').replace(/[.,\s]+$/,'');const p=r.split(/\s*,\s*/);return {name:p[0]||'',title:p[1]||'',org:p.slice(2).join(', '),email:em,phone:ph};});
 if(out.refs.length)notes.push('We kept your referees. Most companies don’t need them on the CV; delete them unless the advert asks.');
 if(lines('hob').length)notes.push('We left out hobbies. Generic ones add nothing; mention a real project instead.');
 if(dropped.size)notes.unshift(`We left out your ${[...dropped].join(', ')}. Companies don’t need them, and leaving them out avoids bias.`);
 const found=[out.p.name&&'your name',out.p.email&&'email',out.p.phone&&'phone',out.edu.some(e=>e.school)&&`${out.edu.filter(e=>e.school).length} school${out.edu.filter(e=>e.school).length>1?'s':''}`,out.exp.length&&`${out.exp.length} role${out.exp.length>1?'s':''}`,out.proj.length&&`${out.proj.length} project${out.proj.length>1?'s':''}`,out.lead.length&&`${out.lead.length} leadership role${out.lead.length>1?'s':''}`,Object.values(out.sk).some(Boolean)&&'skills',out.cert.length&&`${out.cert.length} certificate${out.cert.length>1?'s':''}`].filter(Boolean);
 return {cv:out,found,notes:[...new Set(notes)]};}
let MAMMOTH=null;
async function readDocx(file){if(!MAMMOTH){await new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';s.onload=ok;s.onerror=ko;document.head.appendChild(s);});MAMMOTH=window.mammoth;}
 const r=await MAMMOTH.convertToHtml({arrayBuffer:await file.arrayBuffer()});const d=document.createElement('div');d.innerHTML=r.value;const out=[];
 d.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,td').forEach(el=>{if(el.closest('li')&&el.tagName!=='LI')return;if(el.tagName==='TD'&&el.querySelector('p'))return;const t=el.textContent.replace(/\s+/g,' ').trim();if(t)out.push((el.tagName==='LI'?'• ':'')+t);});return out.join('\n');}
function cvImportBox(){const R=state.cvimp;
 if(R)return `<div class="cvimp"><h3>We read your CV</h3><p class="cvsmall">Found ${R.found.length?R.found.join(', '):'very little. If it’s a scanned image, paste the text instead'}.</p>${R.notes.length?`<ul class="cvimpn">${R.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`:''}
  <div class="cvbtns"><button class="btn primary" data-cvimpuse>${cvHas(CV)?'Replace my CV with this':'Use this'} ${ms('arrow_forward')}</button><button class="btn secondary" data-cvimpno>Cancel</button></div><p class="cvsmall">The preview shows what was imported. Check every section afterwards.</p></div>`;
 return `<div class="cvimp"><h3>Already have a CV?</h3><p class="cvsmall">Upload it and GetIN fills in the sections for you. PDF or Word (.docx). It’s read on your device.</p>
  <div class="cvbtns"><label class="btn secondary">${ms('upload_file')}Upload my CV<input type="file" id="cvimpf" accept=".pdf,.docx,.txt" hidden></label><button class="btn secondary" data-cvimppaste>Paste the text instead</button></div>
  ${state.cvimpp?`<textarea class="cvta cvta2" id="cvimpt" rows="6" placeholder="Paste your whole CV here"></textarea><button class="btn primary" data-cvimpgo style="align-self:flex-start">Read it</button>`:''}</div>`;}
async function cvImportRun(txt){if(wc(txt)<12){toast('We couldn’t read enough text. If it’s a scanned image, paste the text instead.');return;}
 const R=cvImport(txt);state.cvimp=R;state.cvx=false;render();const pv=$('#cvprev');if(pv)pv.innerHTML=cvHtml(R.cv);cvFit();}
document.addEventListener('change',async e=>{if(e.target.id!=='cvimpf')return;const f=e.target.files[0];if(!f)return;
 try{toast('Reading your CV…');const t=/\.pdf$/i.test(f.name)?await readPdf(f):/\.docx$/i.test(f.name)?await readDocx(f):await f.text();await cvImportRun(t);}catch(er){toast('Couldn’t read that file. Try a PDF, or paste the text.');}});
document.addEventListener('click',e=>{const t=e.target.closest('[data-cvimpuse],[data-cvimpno],[data-cvimppaste],[data-cvimpgo]');if(!t)return;const D=t.dataset;cvLoad();
 if('cvimppaste' in D){state.cvimpp=!state.cvimpp;render();setTimeout(()=>$('#cvimpt')?.focus(),30);return;}
 if('cvimpgo' in D){cvImportRun(($('#cvimpt')||{}).value||'');return;}
 if('cvimpno' in D){state.cvimp=null;render();return;}
 if('cvimpuse' in D){const R=state.cvimp;if(!R)return;if(cvHas(CV)&&!confirm('Replace your current CV with the imported one? Your tailored copies stay.'))return;
  Object.assign(CV,R.cv,{ver:CV.ver});state.cvv=null;state.cvimp=null;state.cvimpp=false;cvSave();state.cvs=CVS.findIndex(x=>x[0]==='p');render();toast('Imported. Check each section, then fix anything the builder flags.');}});
/* tailoring */
let CVSKILLW0=null;const CVSKILLWF=()=>CVSKILLW0||(CVSKILLW0=[...new Set(Object.values(KW).flat().map(x=>x.toLowerCase()).concat(['python','c++','java','javascript','sql','power bi','tableau','solidworks','autocad','ansys','abaqus','catia','revit','etabs','sap2000','primavera','ms project','matlab','simulink','labview','plc','scada','hysys','aspen','hazop','p&id','arduino','raspberry pi','iot','cad','cnc','lathe','welding','machining','fabrication','maintenance','inspection','commissioning','instrumentation','control','automation','robotics','drilling','reservoir','production','pipeline','process','safety','hse','quality','iso','lean','six sigma','excel','word','powerpoint','report writing','teamwork','communication','leadership','problem solving','data analysis','surveying','estimation','procurement','logistics','supply chain','energy','solar','power systems','electrical','mechanical','civil','chemical','electronics','embedded','networking','cybersecurity','gis','3d printing','technical drawing','thermodynamics','fluid mechanics']))]);
const CVSTOP=/^(with|that|this|will|your|have|from|they|been|must|should|which|their|about|into|able|work|team|good|strong|skills|including|students|student|applicants|candidates|year|years|other|more|also|such|well|within|across|apply|applicant|internship|interns?|programme|program|company|nigeria|limited|role|roles|please|only|where|when|what|there|these|those|than|then|them|would|could|while|being|each|every|other|some|must|very|over|under|upon|after|before|during|between|through|currently|minimum|degree|level|good|excellent|ability|knowledge|experience|requirements?|responsibilities|preferred|required|eligible|eligibility|candidate|opportunity|opportunities|training|department|faculty|university|polytechnic|engineering|engineer)$/i;
const CVPLACE=/^(ph|lagos|abuja|fct|ibadan|ilorin|kano|kaduna|zaria|port|harcourt|rivers|warri|delta|enugu|onitsha|anambra|awka|ogun|abeokuta|ota|osun|osogbo|ondo|akure|ekiti|edo|benin|calabar|uyo|akwa|ibom|jos|plateau|sokoto|owerri|imo|aba|abia|umuahia|kogi|lokoja|niger|minna|bauchi|borno|maiduguri|yola|adamawa|kebbi|kwara|bayelsa|yenagoa|eket|ikeja|lekki|ikorodu|apapa|victoria|island|remote|hybrid|onsite|nationwide|west|africa|london|uk|usa|geneva|saudi|arabia|)$/i;
function cvKeywords(ad){const L=ad.toLowerCase(),out=new Set();
 CVSKILLWF().forEach(w=>{const re=new RegExp('(^|[^a-z0-9])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'([^a-z0-9]|$)','i');if(re.test(L))out.add(w);});
 (ad.match(/\b[A-Z][A-Za-z0-9+#&/.-]*[A-Z0-9+#][A-Za-z0-9+#]*\b|\b[A-Z]{2,}[a-z]*\b/g)||[]).forEach(w=>{const x=w.toLowerCase().replace(/[.]+$/,'');if(x.length>=2&&!CVSTOP.test(x)&&!x.split(/[\/,&-]+/).every(y=>CVPLACE.test(y))&&!/^(i|ii|iii|nysc|siwes|it|cv|pdf|cgpa|hnd|ond|bsc|beng|msc|uk|usa|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)$/.test(x))out.add(x);});
 return [...out].slice(0,30);}
function cvJobAdvert(j){if(!j)return '';return [`${unent(j.role)} at ${unent(j.co)} (${unent(j.place)})`,`Who can apply: ${j.elig}`,(j.checks||[]).length?`Checks: ${j.checks.join('; ')}`:'',(j.note||[])[0]||'',`How to apply: ${(j.steps||[]).join('; ')}`,`Tags: ${(j.tags||[]).join(', ')}`].filter(Boolean).join('\n');}
function cvTailorLocal(C,ad,j){const kw=cvKeywords(ad),txt=cvText(C).toLowerCase(),hit=kw.filter(k=>txt.includes(k)),miss=kw.filter(k=>!txt.includes(k));
 const has=s=>kw.filter(k=>s.toLowerCase().includes(k)).length,sug={};
 const sortList=v=>{const a=(v||'').split(',').map(x=>x.trim()).filter(Boolean);const b=[...a].map((x,i)=>[x,i]).sort((p,q)=>(has(q[0])>0)-(has(p[0])>0)||p[1]-q[1]).map(x=>x[0]);return b.join(', ')!==a.join(', ')?b.join(', '):null;};
 const st=sortList(C.sk.tech),ss=sortList(C.sk.sw);if(st||ss)sug.skills={tech:st||C.sk.tech,sw:ss||C.sk.sw};
 sug.order=[];['exp','proj','lead'].forEach(sec=>C[sec].forEach((e,i)=>{const L=CVLINES(e.b);if(L.length<2)return;const s=L.map((l,k)=>[l,k]).sort((p,q)=>has(q[0])-has(p[0])||p[1]-q[1]).map(x=>x[0]);if(s.join('\n')!==L.join('\n'))sug.order.push({sec,i,b:s.join('\n'),title:e.role||e.name||''});}));
 const ed=C.edu.find(e=>(e.school||'').trim())||{},top=hit.filter(k=>(C.sk.tech+','+C.sk.sw).toLowerCase().includes(k)).slice(0,2);
 const nice=k=>((C.sk.tech+', '+C.sk.sw).split(',').map(x=>x.trim()).find(x=>x.toLowerCase()===k)||k);
 if(ed.degree||ed.school){const role=j?`the ${unent(j.role)} at ${unent(j.co)}`:'this role';sug.summary=`${ed.degree?ed.degree+' student':'Engineering student'}${ed.school?' at '+ed.school:''}${ed.grade?' ('+ed.grade+')':''}${top.length?', skilled in '+top.map(nice).join(' and '):''}. Applying for ${role}.`;}
 return {kw,hit,miss,score:kw.length>=4?Math.round(100*hit.length/kw.length):null,sug};}
function cvVer(){return state.cvtr&&CV.ver.find(v=>v.id===state.cvtr.vid);}
async function cvTailorRun(btn){cvLoad();const C=CV;
 if(!cvHas(C)||!(C.exp.length||C.proj.length||(C.sk.tech||'').trim()||(C.sk.sw||'').trim())){toast('Fill in your experience, projects or skills first');return;}
 const ad=($('#cvtad')?.value||'').trim(),jid=$('#cvtj')?.value||'',j=JOBS.find(x=>x.id===jid);state.cvtad=ad;state.cvtj=jid;
 if(ad.length<40){toast('Paste the advert, or pick an internship');return;}
 const first=(ad.split('\n')[0]||'').trim().slice(0,40),label=j?`For ${unent(j.co)}`:`For ${first||'an application'}`;
 const old=CV.ver.find(v=>j?(v.job&&v.job.id===j.id):v.label===label),base=old?old.data:C;
 const role=j?`${unent(j.role)} at ${unent(j.co)}`:'',loc=cvTailorLocal(base,ad,j);let ai=null,note='';
 if(btn){btn.disabled=true;btn.innerHTML=`${ms('refresh')}Tailoring…`;}
 if(live()){try{const {data,error}=await sb.functions.invoke('cv-tailor',{body:{cv:(({p,refs,...r})=>r)(cvShare(base)),advert:ad,role}});
   if(data&&data.error==='not_configured')note='AI suggestions aren’t switched on yet, so these come from GetIN’s keyword matcher.';
   else if(data&&data.error)note=(data.message||data.error)+' These come from GetIN’s keyword matcher instead.';
   else if(error){let m='';try{const b=await error.context?.json?.();m=b&&(b.message||b.error)||'';}catch(e){}note=(m||'The AI couldn’t be reached.')+' These come from GetIN’s keyword matcher instead.';}
   else if(data&&data.ai)ai=data;}catch(e){note='The AI couldn’t be reached. These come from GetIN’s keyword matcher instead.';}}
 else note='Log in to get AI suggestions. These come from GetIN’s keyword matcher.';
 let id;if(old){id=old.id;old.at=Date.now();CV.ver=[old,...CV.ver.filter(v=>v!==old)];}else{id='v'+Date.now().toString(36);CV.ver.unshift({id,label,job:j?{id:j.id,co:unent(j.co),role:unent(j.role)}:null,data:cvShare(C),at:Date.now()});}
 if(CV.ver.length>8)CV.ver.length=8;state.cvv=id;state.cvtr={vid:id,loc,ai,note,used:{},label};cvSave();render();
 setTimeout(()=>document.querySelector('.cvtres')?.scrollIntoView({block:'start',behavior:'smooth'}),50);}
function cvSugList(R){const V=cvVer();if(!V)return [];const D=V.data,L=[],A=R.ai;
 const sm=(A&&A.summary)||R.loc.sug.summary;if(sm)L.push({k:'summary',t:'Profile',old:D.sum||'(none yet)',nw:sm,apply:d=>{d.sum=sm;}});
 const sk=A&&A.skills&&(A.skills.tech||A.skills.sw)?A.skills:R.loc.sug.skills;
 if(sk){const own=s=>new Set((s||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean));const ok=(a,b)=>{const x=own(a),y=own(b);return !b||[...y].every(v=>x.has(v));};
  if(ok(D.sk.tech,sk.tech)&&ok(D.sk.sw,sk.sw)&&((sk.tech&&sk.tech!==D.sk.tech)||(sk.sw&&sk.sw!==D.sk.sw)))L.push({k:'skills',t:'Skills: most relevant first',old:[D.sk.tech,D.sk.sw].filter(Boolean).join(' · '),nw:[sk.tech||D.sk.tech,sk.sw||D.sk.sw].filter(Boolean).join(' · '),apply:d=>{if(sk.tech)d.sk.tech=sk.tech;if(sk.sw)d.sk.sw=sk.sw;}});}
 if(A&&Array.isArray(A.bullets))A.bullets.forEach((b,n)=>{const e=D[b.sec]&&D[b.sec][b.i];if(!e)return;const ls=(e.b||'').split('\n'),li=CVLINES(e.b);const old=li[b.line];if(old===undefined||!b.text||(b.text===old&&!R.used['b'+n]))return;
  L.push({k:'b'+n,t:`${({exp:'Experience',proj:'Project',lead:'Leadership'})[b.sec]}: ${e.role||e.name||''}`,old,nw:b.text,why:b.why,apply:d=>{const E=d[b.sec][b.i],raw=(E.b||'').split('\n');let c=-1;for(let q=0;q<raw.length;q++){if(raw[q].replace(/^\s*[-•*▪●◦]\s*/,'').trim())c++;if(c===b.line){raw[q]=b.text;break;}}E.b=raw.join('\n');}});});
 else R.loc.sug.order.forEach((o,n)=>L.push({k:'o'+n,t:`Most relevant points first: ${o.title}`,old:CVLINES(D[o.sec][o.i]?.b).join(' / '),nw:CVLINES(o.b).join(' / '),apply:d=>{if(d[o.sec][o.i])d[o.sec][o.i].b=o.b;}}));
 return L;}
function cvTailorResult(R){const V=cvVer();if(!V||state.cvv!==R.vid)return '';const L=cvSugList(R),A=R.ai,lc=R.loc;
 const score=A&&A.fit?A.fit.score:lc.score;
 return `<div class="cvtres"><div class="cvtfit"><span class="mscore ${score>=70?'green':score>=45?'amber':'rose'}">${score==null?'–':score}<small>/100</small></span><div><b>${A?'AI fit check':'Keyword match'}</b><span>${A&&A.fit?esc(A.fit.summary):lc.kw.length>=4?`Your CV mentions ${lc.hit.length} of the ${lc.kw.length} skills and terms in this advert.`:'This advert is too short to score. Paste the full advert from the company’s page for a fair comparison.'}</span></div></div>
 ${R.note?`<p class="cvsmall cvtnote">${ms('lightbulb')}${esc(R.note)}</p>`:''}
 ${lc.kw.length?`<div><span class="mono" style="display:block;margin-bottom:6px">From the advert</span><div class="kws">${lc.hit.map(k=>`<span class="kw ok">${esc(k)}</span>`).join('')}${lc.miss.map(k=>`<span class="kw">${esc(k)}</span>`).join('')}</div><p class="cvsmall" style="margin-top:6px">Green: already on your CV. Grey: not on it. Only add something if it’s true.</p></div>`:''}
 ${A&&A.missing&&A.missing.length?`<div class="cvtmiss"><b>What the advert wants that your CV doesn’t show</b>${A.missing.map(m=>`<div><b>${esc(m.skill)}</b><span>${esc(m.tip)}</span></div>`).join('')}</div>`:''}
 <div class="cvtsug"><div class="cvtsh"><b>Suggested changes for “${esc(V.label)}”</b>${L.length>1?`<button class="btn secondary sm" data-cvuseall>Use all</button>`:''}</div>
 ${L.length?L.map(s=>`<div class="cvts ${R.used[s.k]?'used':''}"><span class="mono">${esc(s.t)}</span><div class="old">${esc(s.old)}</div><div class="new">${esc(s.nw)}</div>${s.why?`<span class="cvsmall">${esc(s.why)}</span>`:''}<button class="btn ${R.used[s.k]?'secondary':'primary'} sm" data-cvuse="${s.k}" ${R.used[s.k]?'disabled':''}>${R.used[s.k]?'Added ✓':'Use this'}</button></div>`).join(''):'<p class="cvsmall">Your CV already lines up well. Check each section, then download this copy.</p>'}</div>
 <p class="cvsmall">You’re editing the copy <b>${esc(V.label)}</b>. Your main CV hasn’t changed. Check every section still says only what’s true, then download this copy.</p>
 <div class="cvbtns"><button class="btn primary" data-cvpdf>${ms('download')}Download this copy</button><button class="btn secondary" data-cvgo2="exp">Edit this copy</button></div></div>`;}
function cvTailorView(){const C=CV,J=JOBS.filter(j=>j.co&&j.role);
 return `<h3>Tailor your CV for a role</h3><div class="cvguide"><p>Each company looks for different things. GetIN makes a copy of your CV for one application and suggests what to bring forward, so your main CV stays as it is.</p><div class="cvdd"><div><b>${ms('check')}What it does</b><span>Rewords and reorders what you’ve written</span><span>Puts the skills the advert asks for first</span><span>Shows which skills the advert wants that your CV doesn’t mention</span></div><div><b>${ms('close')}What it never does</b><span>Add experience, skills or numbers you didn’t write</span><span>Send your name, phone, email or referees to the AI</span></div></div></div>
 ${cvNote('tailor')}
 <div class="fld2"><label for="cvtj">Internship on GetIN</label><label class="select f"><select id="cvtj"><option value="">Choose one, or paste any advert below</option>${J.map(j=>`<option value="${esc(j.id)}" ${state.cvtj===j.id?'selected':''}>${esc(unent(j.co))} · ${esc(unent(j.role))}</option>`).join('')}</select>${ms('expand_more','r')}</label></div>
 <div class="fld2"><label for="cvtad">The advert <span class="cvopt">paste the full advert for the best result</span></label><textarea class="cvta cvta2" id="cvtad" rows="6" placeholder="Paste the job advert: what they’re looking for, requirements and skills">${esc(state.cvtad||'')}</textarea>${(()=>{const j=JOBS.find(x=>x.id===state.cvtj);return j&&j.url&&!/^mailto:/.test(j.url)?`<small class="cvsmall"><a href="${esc(j.url)}" target="_blank" rel="noopener">Open the full advert</a> and paste it here for better suggestions.</small>`:'';})()}</div>
 <button class="btn primary" data-cvtailor ${cvHas(C)?'':'disabled'}>${ms('bolt')}Tailor my CV</button>${cvHas(C)?'':'<p class="cvsmall">Fill in your CV first.</p>'}
 ${state.cvtr?cvTailorResult(state.cvtr):''}
 ${CV.ver.length?`<div class="cvvers"><span class="mono">Your tailored copies</span>${CV.ver.map(v=>`<div class="cvv ${state.cvv===v.id?'on':''}"><button class="lnk" data-cvvsel="${v.id}">${esc(v.label)}</button><span class="cvsmall">${fmtD(new Date(v.at).toISOString())}</span><button class="ico" data-cvvdel="${v.id}" aria-label="Delete ${esc(v.label)}">${ms('delete')}</button></div>`).join('')}</div>`:''}`;}
function cvMentorBlock(){const R=state.cvrevs||[];
 let body;if(!LIVE)body='<p class="cvsmall">Mentor reviews work on the live site.</p>';
 else if(!AU)body=`<p class="cvsmall"><a href="#/signin">Log in</a> so a mentor can see your CV and send you notes.</p>`;
 else if(!cvHas(CV))body='<p class="cvsmall">Fill in your CV first, then book a review.</p>';
 else body=`<p class="cvsmall">Book a 45-minute session with a past intern. Your CV${state.cvv?` (${esc((CV.ver.find(v=>v.id===state.cvv)||{}).label||'')})`:''} is shared with them, and their notes appear next to each section here.</p><button class="btn primary l block" data-cvbook>${ms('groups')}Book a CV review</button>`;
 return `<div class="cvmrev"><h3>Get a mentor to review it</h3>${body}${R.length?`<div class="cvrevs">${R.map(r=>`<a class="cvrev" href="#/cvreview/${r.id}">${ms('forum')}<span><b>Notes from ${esc(cvRevName(r))}</b>${fmtD(r.reviewed_at)}</span>${ms('chevron_right')}</a>`).join('')}</div>`:''}</div>`;}
/* CV review between a student and a mentor (#/cvreview/<session id>) */
const CRSECS=[['overall','Overall'],['p','Contact details'],['sum','Profile'],['edu','Education'],['exp','Experience'],['proj','Projects'],['lead','Leadership'],['sk','Skills'],['cert','Certificates and awards'],['refs','Referees']];
function cvReviewPage(id){const head=`<div class="phead"><div><span class="mono">CV review · mentor session</span><h1 class="two"><span class="lead">Notes on a CV,</span><br>section by section.</h1></div></div>`;
 if(!LIVE)return shell('Mentors',head+`<div class="empty"><b>CV reviews work on the live site</b></div>`);
 if(!AU)return shell('Mentors',head+`<div class="box mdintro"><h3>Log in to see this CV review</h3><div class="row"><a class="btn primary" href="#/signin">Log in</a></div></div>`);
 setTimeout(()=>crLoad(id),0);return shell('Mentors',head+`<div id="crmain"><div class="empty"><b>Loading…</b></div></div>`);}
async function crLoad(id){if(!live())return;const {data,error}=await sb.rpc('session_cv',{p_id:+id});const el=$('#crmain');if(!el)return;
 if(error){el.innerHTML=`<div class="empty"><b>${esc(error.message||'Couldn’t open this review')}</b><a class="btn secondary" href="#/mentors" style="margin-top:10px">Back to Mentors</a></div>`;return;}
 state.cr=data;crPaint();}
function crPaint(){const D=state.cr,el=$('#crmain');if(!el||!D)return;const cv=D.cv,R=D.review||{},mentor=D.side==='mentor';
 if(!cv){el.innerHTML=`<div class="empty"><b>No CV shared yet</b>${mentor?'The student hasn’t shared a CV for this session.':'Share your CV from Mentors → Your sessions, or from the CV builder.'}</div>`;return;}
 const has=k=>k==='overall'||k==='p'||(k==='sum'?(cv.sum||'').trim():k==='sk'?Object.values(cv.sk||{}).some(v=>(v||'').trim()):(cv[k]||[]).some(o=>Object.values(o).some(v=>String(v||'').trim())));
 const secs=CRSECS.filter(([k])=>has(k)),who=mentor?esc((D.student_name&&D.student_name!=='A GetIN student'?D.student_name:(cv.p&&cv.p.name))||'The student'):esc(D.mentor_name||(MENTORS.find(m=>m.id===D.mentor_key)||{}).n||'Your mentor');
 const when=D.slot_at?fullSlot(+new Date(D.slot_at)):'';
 const left=mentor?`<form class="box crform" id="crform"><h3>Your notes for ${who}</h3><p class="cvsmall">Session ${esc(when)}${D.topic?' · '+esc(D.topic):''}. Be specific: say what to change and why. ${who.split(' ')[0]} sees each note next to that section in their CV builder.</p>
  ${secs.map(([k,l])=>`<div class="fld2"><label for="cr-${k}">${l}</label><textarea class="cvta cvta2" id="cr-${k}" name="${k}" rows="${k==='overall'?4:2}" maxlength="1500" placeholder="${k==='overall'?'What’s strongest, and the one thing to fix first':'Optional'}">${esc(R[k]||'')}</textarea></div>`).join('')}
  <div class="ferr" id="cr-err" role="alert"></div><button class="btn primary l block" type="submit">${D.reviewed_at?'Update notes':'Send notes'}</button>${D.reviewed_at?`<p class="cvsmall">Last sent ${fmtD(D.reviewed_at)}.</p>`:''}</form>`
 :`<div class="box"><h3>Notes from ${who}</h3>${D.reviewed_at?`<p class="cvsmall">Sent ${fmtD(D.reviewed_at)}${when?' · session '+esc(when):''}</p>${secs.filter(([k])=>(R[k]||'').trim()).map(([k,l])=>`<div class="crnote"><span class="mono">${l}</span><p>${esc(R[k])}</p></div>`).join('')||'<p class="cvsmall">No notes yet.</p>'}`:`<p class="cvsmall">${who} hasn’t sent notes yet. You’ll get a notification when they do.</p>`}
  <a class="btn primary l block" href="#/cv" style="margin-top:8px">${ms('edit_document')}Open my CV builder</a><p class="cvsmall">The notes also show next to each section there. This is the copy you shared; changes you make now don’t change it.</p></div>`;
 const sst=mentor?(D.status==='requested'?`<div class="box crsess"><h3>${esc(D.topic||'CV review')} · ${esc(when)}</h3>${typeof sessActForm==='function'?sessActForm({id:D.id},'',+new Date(D.slot_at)<Date.now()):''}<p class="cvsmall">Confirm a time to talk it through, or just send your notes below. Either way the student is told.</p></div>`:D.status==='confirmed'?`<div class="box crsess"><p class="ok">${ms('check_circle')}<span>Confirmed${D.reply?': '+linkify(D.reply):''}</span></p></div>`:''):'';
 el.innerHTML=`<div class="cvb"><div class="col">${sst}${left}</div><div class="col cvpcol"><div class="cvbar"><span class="mono">${mentor?'Shared CV · read only':'The CV you shared'}</span></div><div class="cvprev" id="crprev">${cvHtml(cv)}</div></div></div>`;}
document.addEventListener('submit',async e=>{const f=e.target.closest('#crform');if(!f)return;e.preventDefault();const D=state.cr;if(!D)return;
 const rv={};new FormData(f).forEach((v,k)=>{v=String(v).trim();if(v)rv[k]=v.slice(0,1500);});const err=$('#cr-err');
 if(!Object.keys(rv).length){err.textContent='Write at least one note.';return;}
 const b=f.querySelector('button[type=submit]');b.disabled=true;b.textContent='Sending…';
 const {error}=await sb.rpc('save_cv_review',{p_id:D.id,p_review:rv});b.disabled=false;
 if(error){b.textContent='Send notes';err.textContent=error.message||'Couldn’t send. Try again.';return;}
 D.review=rv;D.reviewed_at=new Date().toISOString();crPaint();toast('Notes sent. The student gets a notification.');});
async function cvShareTo(id){cvLoad();const C=cvEdit();if(!cvHas(C)){toast('Fill in your CV first');location.hash='#/cv';return false;}
 const {error}=await sb.rpc('share_cv',{p_id:+id,p_cv:cvShare(C)});if(error){toast(error.message||'Couldn’t share your CV');return false;}return true;}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-sharecv]');if(!t)return;t.disabled=true;if(await cvShareTo(t.dataset.sharecv)){toast('CV shared with your mentor');mntLoad(true);}else t.disabled=false;});
/* ---------------- CV review ---------------- */
const KW={mech:['AutoCAD','SolidWorks','MATLAB','maintenance','pump','compressor','thermodynamics','CNC','machining','3D printing','HSE','Excel'],elec:['AutoCAD','MATLAB','PLC','power systems','transformer','wiring','protection','Proteus','Multisim','maintenance','HSE','Excel'],chem:['Aspen HYSYS','process','heat exchanger','distillation','P&ID','HAZOP','MATLAB','laboratory','HSE','Excel','mass balance','safety'],civ:['AutoCAD','Revit','ETABS','SAP2000','surveying','concrete','site supervision','structural','HSE','Excel','estimation','drawings'],ctrl:['Python','C++','Arduino','PLC','MATLAB','Simulink','embedded','sensors','robotics','Git','automation','Excel']};
const ACTV=/^\s*[-•*▪●◦]?\s*(designed|built|led|developed|created|managed|organi[sz]ed|analy[sz]ed|improved|reduced|increased|installed|maintained|repaired|tested|calculated|modelled|modeled|coordinated|supervised|trained|presented|wrote|programmed|assembled|fabricated|inspected|operated|implemented|achieved|won|delivered|launched|planned|surveyed|drafted|simulated|troubleshot|monitored|raised|mentored|founded)\b/gim;
function cvCheck(txt,disc,jd){const t=txt.replace(/\r/g,''),L=t.toLowerCase(),w=wc(t),C=[];
 const add=(ok,area,good,fix,pts)=>C.push({ok,area,good,fix,pts});
 const email=t.match(/[\w.+-]+@[\w-]+\.[\w.]+/),phone=/(\+?234[\s-]?|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b/.test(t),li=/linkedin\.com\//i.test(t);
 add(!!email&&phone,'Contact details','Email and phone are there.',`Add ${!email?'a professional email':''}${!email&&!phone?' and ':''}${!phone?'a phone number':''} at the top.`,10);
 const badMail=email&&/(baby|sexy|cute|cool|boy|girl|king|queen|lover|sweet|swag|prince|princess|daddy|mama)/i.test(email[0]);
 add(!badMail,'Professional email','Your email looks professional.','Use a plain email like firstname.lastname@gmail.com.',4);
 add(li,'LinkedIn','LinkedIn link included.','Add your LinkedIn link. Recruiters check it.',3);
 const pers=[['date of birth|d\\.?o\\.?b|\\bage\\s*:','date of birth or age'],['marital status|\\bmarried\\b|\\bsingle\\b','marital status'],['religion','religion'],['state of origin|\\blga\\b|local government','state of origin or LGA'],['\\bsex\\s*:|\\bgender\\s*:','gender']].filter(([r])=>new RegExp(r,'i').test(t)).map(x=>x[1]);
 add(!pers.length,'Personal details','No unnecessary personal details.',`Remove your ${pers.join(', ')}. International companies don’t need them, and leaving them out avoids bias.`,8);
 const edu=/(b\.?\s?eng|b\.?\s?sc|bachelor|university|polytechnic|faculty of)/i.test(t),grade=/(cgpa|gpa|\b[1-5]\.\d{1,2}\s*\/\s*5|first class|second class|2:1|2\.1|upper|lower)/i.test(t);
 add(edu&&grade,'Education and grade',`Education ${grade?'with your grade ':''}is clear.`,edu?'Add your CGPA (e.g. 4.12/5.00) or class of degree. Many listings filter on it.':'Add an Education section: university, course, expected graduation and CGPA.',10);
 add(/(experience|internship|siwes|industrial training|work history)/i.test(t),'Experience','You have an experience section.','Add an Experience section: SIWES, part-time work, lab or workshop roles, even short ones.',8);
 add(/project/i.test(t),'Projects','Projects are listed.','Add 2–3 projects (final-year, design, personal) with what you built and the result.',8);
 add(/(skills|software|tools|proficien)/i.test(t),'Skills','Skills section found.','Add a Skills section: software, technical and soft skills.',6);
 add(/(president|leader|led\b|lead\b|captain|coordinator|secretary|director|volunteer|member of|society|association|club)/i.test(t),'Leadership and activities','Leadership or activities are there.','Add a society role, volunteering or a competition. Panels love leadership.',5);
 const nums=(t.match(/\b\d+(\.\d+)?\s?(%|percent|students|people|members|participants|hours|days|weeks|months|units|naira|₦|kg|tonnes|kw|mw|litres|m\b|mm\b|times|x\b)/gi)||[]).length+(t.match(/[₦$]\s?\d/g)||[]).length;
 add(nums>=3,'Numbers and results',`${nums} measurable results. Great.`,`Only ${nums} measurable result${nums===1?'':'s'}. Add numbers: “cut setup time by 20%”, “led a team of 6”.`,12);
 const av=(t.match(ACTV)||[]).length;
 add(av>=4,'Action verbs',`${av} points start with strong verbs.`,'Start each point with a verb: designed, built, led, tested, reduced.',8);
 const weak=['responsible for','duties include','duties included','hardworking','hard-working','team player','references available','objective','go-getter','result-oriented'].filter(x=>L.includes(x));
 add(!weak.length,'Clichés',`No filler phrases.`,`Cut or replace: “${weak.join('”, “')}”. Show it with an example instead.`,6);
 add(w>=180&&w<=800,'Length',`About ${w} words, a good length for 1–2 pages.`,w<180?`Only about ${w} words. Add projects, skills and results.`:`About ${w} words, likely over 2 pages. Students should keep to 1–2 pages.`,6);
 const hob=/(hobbies|interests)[\s\S]{0,120}(reading|travel|movies|music|football|singing|dancing|making friends)/i.test(t);
 add(!hob,'Hobbies',`Hobbies are specific or left out.`,'Generic hobbies (reading, travelling, music) add nothing. Remove them or make them specific: “3D printing drone parts”.',3);
 const words=jd&&jd.trim().length>40?[...new Set(jd.match(/\b[A-Za-z][A-Za-z+#&/.-]{3,}\b/g).map(x=>x.toLowerCase()))].filter(x=>!/^(with|that|this|will|your|have|from|they|been|must|should|which|their|about|into|able|work|team|good|strong|skills|including|students|student|applicants|candidates|year|years|other|more|also|such|well|within|across)$/.test(x)).slice(0,40):KW[disc].map(x=>x.toLowerCase());
 const hit=words.filter(k=>L.includes(k)),miss=words.filter(k=>!L.includes(k));
 const kpct=words.length?hit.length/words.length:0;
 add(kpct>=.4,'Keywords for this role',`${hit.length} of ${words.length} role keywords found.`,`Only ${hit.length} of ${words.length} keywords. Add the ones you genuinely have.`,12);
 const score=Math.round(C.reduce((a,c)=>a+(c.ok?c.pts:0),0)/C.reduce((a,c)=>a+c.pts,0)*100);
 return {score,C,hit,miss:miss.slice(0,10),w};}
let PDFJS=null;
async function readPdf(file){if(!PDFJS){PDFJS=await import('https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs');PDFJS.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';}
 const doc=await PDFJS.getDocument({data:await file.arrayBuffer()}).promise;let out='';
 for(let i=1;i<=doc.numPages;i++){const pg=await doc.getPage(i),tc=await pg.getTextContent();let lastY=null;for(const it of tc.items){const y=it.transform?it.transform[5]:null;if(lastY!==null&&y!==null&&Math.abs(y-lastY)>2)out+='\n';out+=it.str+(it.hasEOL?'\n':'');lastY=y;}out+='\n';}
 return out;}
function cvView(){const R=state.cvr,disc=state.cvd||discOf(ME.course);
 const res=R?`<div class="box cvres swap"><div style="display:flex;gap:16px;align-items:center"><span class="mscore ${R.score>=80?'green':R.score>=55?'amber':'rose'}" style="width:84px;height:84px;font-size:34px">${R.score}<small>/100</small></span><div><h3 style="margin:0">${R.score>=80?'Strong CV. Now tailor it to each role.':R.score>=55?'Good start. Fix the items below.':'Needs work before you apply.'}</h3><p style="font-size:13px;color:var(--text-2);margin:4px 0 0">${(n=>`${n} thing${n===1?'':'s'} to fix`)(R.C.filter(c=>!c.ok).length)} · about ${R.w} words</p></div></div>
 <div class="cvlist">${[...R.C].sort((a,b)=>a.ok-b.ok||b.pts-a.pts).map(c=>`<div class="cvi ${c.ok?'ok':''}">${ms(c.ok?'check_circle':'error')}<div><b>${c.area}</b><span>${c.ok?c.good:c.fix}</span></div></div>`).join('')}</div>
 <div><span class="mono" style="display:block;margin:6px 0 8px">Keywords</span><div class="kws">${R.hit.map(k=>`<span class="kw ok">${esc(k)}</span>`).join('')}${R.miss.map(k=>`<span class="kw">${esc(k)}</span>`).join('')}</div><p style="font-size:12px;color:var(--text-3);margin:6px 0 0">Green: on your CV. Grey: missing. Only add skills you really have.</p></div>
 <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-cvmentor>Ask a mentor to review it ${ms('arrow_forward')}</button><button class="btn secondary" data-cvclear>Check another CV</button></div></div>`:'';
 return `<div class="split r380"><div class="col">
 <a class="mentor" href="#/cv" style="background:var(--surface);box-shadow:inset 0 0 0 1px var(--hair);border-radius:22px;padding:14px"><span class="cvbic">${ms('edit_document')}</span><div><b>No CV yet, or want a cleaner one?</b><span>Build it section by section in the CV builder</span></div>${ms('chevron_right')}</a>
 <div class="box"><h3>1. Add your CV</h3><p style="font-size:13px;color:var(--text-2)">Upload a PDF or paste the text. It’s checked on your device and never uploaded or saved.</p>
 <label class="btn secondary" style="align-self:flex-start;margin:8px 0">${ms('upload_file')}Upload PDF<input type="file" id="cvfile" accept=".pdf,.txt" hidden></label>
 <textarea id="cvtext" class="cvta" placeholder="…or paste your CV here">${esc(state.cvt||'')}</textarea></div>
 <div class="box"><h3>2. What are you applying for?</h3><div class="chips" style="margin:6px 0 10px">${Object.entries(DISC).map(([id,[n]])=>`<button class="chip ${disc===id?'on':''}" data-cvd="${id}">${n}</button>`).join('')}</div>
 <textarea id="cvjd" class="cvta" style="min-height:90px" placeholder="Optional: paste the job advert to match its keywords">${esc(state.cvjd||'')}</textarea>
 <button class="btn primary l block" data-cvgo style="margin-top:10px">Check my CV ${ms('arrow_forward')}</button></div></div>
 <div class="col">${res||`<div class="box"><h3>What we check</h3><div class="cvlist">${['Contact details and a professional email','Personal details to remove (date of birth, religion, state of origin)','Education with your CGPA or class','Experience, projects, skills and leadership','Numbers and results, not just duties','Action verbs and clichés','Length: 1–2 pages','Keywords for your role or the job advert'].map(x=>`<div class="cvi">${ms('check')}<div><span>${x}</span></div></div>`).join('')}</div></div>
 <a class="mentor" href="#/mentors" data-mtab="list" style="background:var(--surface);box-shadow:inset 0 0 0 1px var(--hair);border-radius:22px;padding:14px">${mface(MENTORS.find(m=>m.cat==='cv')||LEAD(),44)}<div><b>Want a person to check it?</b><span>Book a CV review with a past intern</span></div>${ms('chevron_right')}</a>`}</div></div>`;}

/* ---------------- Application kit ---------------- */
const KIT_DOCS=[['CV as a PDF, 1–2 pages','Name the file properly: Firstname-Lastname-CV.pdf'],['SIWES / IT letter from your school','Signed by your HOD or SIWES coordinator, on letterhead, addressed to the company’s HR, with your matric number, course and the training dates'],['Latest transcript or result slip','Some companies check your CGPA against their cut-off'],['School ID card','Bring it to any test or interview'],['Passport photograph','Only if the company asks for one'],['A professional email and a working phone','Check spam folders: test invites often land there']];
function kitCv(){cvLoad();const id=state.kj||'shell',V=CV.ver.find(v=>v.job&&v.job.id===id);return {C:V?V.data:CV,V};}
function kitProofs(j){const {C}=kitCv(),kw=cvKeywords(cvJobAdvert(JOBS.find(x=>x.id===j.id))||''),L=[];
 ['exp','proj','lead'].forEach(k=>C[k].forEach(e=>CVLINES(e.b).forEach(b=>{if(!/\d/.test(b))return;const where=k==='proj'?`On my ${e.name||'project'} project`:`At ${e.org||e.role||'my placement'}`;L.push({b,t:`${where}, I ${b.charAt(0).toLowerCase()+b.slice(1).replace(/\.$/,'')}.`,sc:kw.filter(w=>b.toLowerCase().includes(w)).length});})));
 return L.sort((a,b)=>b.sc-a.sc).slice(0,3);}
function kitLetters(){const j=JOBS.find(x=>x.id===(state.kj||'shell'))||APPS.find(a=>a.id===state.kj&&a.co)||JOBS[0],{C}=kitCv(),ed=C.edu.find(e=>(e.school||'').trim())||{},n=(C.p.name||'').trim()||ME.name||'Your Name',lv=(typeof emLevel==='function'?emLevel(ME.level||'400L'):(ME.level||'400L')),c=ME.course||'Mechanical Engineering',sc=(ed.school||'').trim()||ME.school||'your university',co=unent(j.co),role=unent(j.role),sign=[n,(C.p.email||'').trim()||ACC.email()||'your.email@example.com',(C.p.phone||'').trim()].filter(Boolean).join('\n');
 return {siwes:`Dear Sir/Ma,\n\nREQUEST FOR SIWES / INDUSTRIAL TRAINING PLACEMENT LETTER\n\nMy name is ${n}, a ${lv} student of ${c} with matriculation number ____. I am applying for industrial training at ${co}, and the organisation requires a placement letter from the department.\n\nI would be grateful if you could issue a SIWES placement letter addressed to: The Human Resources Manager, ${co}, stating my course, level, matric number and the training period (____ to ____).\n\nThank you for your kind consideration.\n\nYours faithfully,\n${n}\n${c}, ${sc}`,
 cover:`Dear Hiring Team,\n\nI trust this email finds you well.\n\nMy name is ${n}, and I am a ${lv} student of ${c} at ${sc}${ed.grade?', currently on a '+ed.grade:''}. I am writing to apply for the ${role} at ${co}.\n\n${state.kw1||'[Why this company: one specific thing about them, e.g. a project, asset or value, and why it matters to you.]'}\n\n${state.kw2||'[Your best proof: one project or experience, what you did and a number, e.g. “I led a team of 5 to build a solar dryer that cut drying time by 40%”.]'}\n\nDuring the internship, I hope to contribute meaningfully to your team while learning how ${co} carries out engineering work safely and to a high standard. I have attached my curriculum vitae and my SIWES letter for your consideration.\n\nThank you for your time and consideration. I look forward to hearing from you.\n\nYours sincerely,\n${sign}`,
 follow:`Subject: Follow-up: ${role} application, ${n}\n\nDear Hiring Team,\n\nI trust this email finds you well.\n\nI am writing to follow up on my application for the ${role} at ${co}, which I submitted on ${((APPS.find(x=>x.id===j.id)||{}).dates||[])[0]||'____'}. I would be grateful if you could confirm that my application was received. I remain very interested in the opportunity and will gladly provide any further documents you may require.\n\nThank you for your time and consideration.\n\nYours faithfully,\n${n}\n${c}, ${sc}`};}
function letterHtml(text,C){const P=C.p,name=(P.name||'').trim()||ME.name||'Your Name',contact=[esc(P.city||''),esc(P.phone||''),P.email?esc(P.email):esc(ACC.email()||'')].filter(Boolean).join('<i>|</i>');
 const body=text.replace(/^Subject:.*\n\n/,'').split(/\n{2,}/).map(p=>`<p>${esc(p).replace(/\n/g,'<br>')}</p>`).join('');
 return `<div class="cvpage cvletter"><header><h1>${esc(name)}</h1>${contact?`<div class="cvc">${contact}</div>`:''}</header><p class="ldate">${new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}</p>${body}</div>`;}
document.addEventListener('click',e=>{const t=e.target.closest('[data-kproof],[data-kpdf],[data-kmail],[data-kreset]');if(!t)return;const D=t.dataset,j=state.kj||'shell',tab=state.klt||'cover',jj=JOBS.find(x=>x.id===j)||APPS.find(a=>a.id===j)||{};
 if(D.kproof!==undefined){const p=kitProofs(jj)[+D.kproof];if(!p)return;state.kw2=p.t;if(state.kedit)delete state.kedit[j+'|'+tab];render();return;}
 if('kreset' in D){if(state.kedit)delete state.kedit[j+'|'+tab];render();return;}
 const txt=($('#kitout')||{}).value||'';
 if('kpdf' in D){if(/\[[^\]]{8,}\]|____/.test(txt)&&!confirm('Your letter still has parts in [brackets] or blanks (____). Download anyway?'))return;const {C}=kitCv(),n=((C.p.name||'').trim()||ME.name||'My').replace(/[^A-Za-z0-9 -]/g,'').trim().replace(/\s+/g,'-');printDoc(letterHtml(txt,C),`${n}-${tab==='siwes'?'SIWES-letter-request':'Cover-letter-'+unent(jj.co||'').replace(/[^A-Za-z0-9 ]/g,'').trim().replace(/\s+/g,'-')}`);return;}
 if('kmail' in D){const subj=tab==='follow'?(txt.match(/^Subject:\s*(.*)$/m)||[,''])[1]:'Application: '+unent(jj.role||'internship');location.href=`mailto:?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(txt.replace(/^Subject:.*\n\n/,''))}`;return;}});
function kitView(){const j=state.kj||'shell',L=kitLetters(),tab=state.klt||'cover',done=S.kit||{};
 return `<div class="split r380"><div class="col">
 <div class="box"><h3>Letters, written for you</h3><p style="font-size:13px;color:var(--text-2)">Pick an internship. We fill in your details: you add the parts in brackets.</p>
 <div class="chips" style="margin:8px 0">${(()=>{const a=!JOBS.some(x=>x.id===j)&&APPS.find(x=>x.id===j);return a?`<button class="chip on" data-kj="${esc(a.id)}">${esc(a.co)}</button>`:'';})()}${JOBS.filter(x=>!x.pro||state.pro).map(x=>`<button class="chip ${j===x.id?'on':''}" data-kj="${x.id}">${x.co}</button>`).join('')}</div>
 <div class="seg" style="margin:6px 0 10px">${[['cover','Cover letter'],['siwes','SIWES letter request'],['follow','Follow-up email']].map(([k,l])=>`<button class="${tab===k?'on':''}" data-klt="${k}">${l}</button>`).join('')}</div>
 ${tab==='cover'?`<label class="inp" style="margin-bottom:8px"><input id="kw1" placeholder="Why this company (one specific reason)" value="${esc(state.kw1||'')}"></label><label class="inp" style="margin-bottom:8px"><input id="kw2" placeholder="Your best proof: a project or result with a number" value="${esc(state.kw2||'')}"></label>${(()=>{const jj=JOBS.find(x=>x.id===j)||APPS.find(a=>a.id===j)||{};const P=kitProofs(jj),K=kitCv();return P.length?`<div class="kproof"><span class="mono">From your CV${K.V?' ('+esc(K.V.label)+')':''}</span>${P.map((p,i)=>`<button class="kpr ${state.kw2===p.t?'on':''}" data-kproof="${i}">${esc(p.b)}</button>`).join('')}</div>`:`<p class="cvsmall" style="margin:0 0 8px"><a href="#/cv">Build your CV</a> and GetIN suggests your best proof here.</p>`;})()}`:''}
 ${tab==='cover'&&!state.pro?`<div class="empty dlock">${ms('lock')}<b>The cover letter builder is part of Pro</b>The SIWES request and follow-up email are free.<button class="btn primary" data-upgrade style="margin-top:10px">Upgrade · ₦5,000</button></div>`:`<textarea class="cvta letter" id="kitout" aria-label="Your letter: edit it here">${esc((state.kedit||{})[j+'|'+tab]??L[tab])}</textarea>${(state.kedit||{})[j+'|'+tab]!=null?`<p class="cvsmall">You’ve edited this letter. <button class="lnk" data-kreset>Start again from the template</button></p>`:''}<div class="kbtns"><button class="btn primary" data-kcopy>${ms('content_copy')}Copy</button>${tab!=='follow'?`<button class="btn secondary" data-kpdf>${ms('download')}Download PDF</button>`:''}${tab!=='siwes'?`<button class="btn secondary" data-kmail>${ms('mail')}Open in email</button>`:''}</div>`}</div></div>
 <div class="col"><div class="box"><h3>Document checklist</h3><p style="font-size:13px;color:var(--text-2)">Tick each one as you get it ready.</p><div class="cvlist">${KIT_DOCS.map(([d,h],k)=>`<label class="cvi kitc ${done[k]?'ok':''}"><input type="checkbox" data-kdoc="${k}" ${done[k]?'checked':''}><div><b>${d}</b><span>${h}</span></div></label>`).join('')}</div></div>
 <div class="box"><h3>Before you press submit</h3><div class="cvlist">${['Read the official page again: deadline, eligibility and documents','CV tailored for this role (CV builder → Tailor) and checked','Every file is a PDF with your name in the file name','Practised the aptitude test and a mock interview','Never pay anyone to “secure” an internship'].map(x=>`<div class="cvi">${ms('check')}<div><span>${x}</span></div></div>`).join('')}</div></div></div></div>`;}
window.CV_OK=true;
