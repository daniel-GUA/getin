import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
import json
FAKE=open(''+HERE+'/sbtest/fake.js').read()
U='http://localhost:8772/'
E=[]
def ctx(b):
  c=b.new_context(viewport={'width':1280,'height':1000})
  c.route('**/supabase-config.js',lambda r:r.fulfill(body='window.GETIN_SUPABASE={url:"https://abc.supabase.co",anonKey:"x"};',content_type='text/javascript'))
  c.route('**/assets/vendor/supabase-*.mjs',lambda r:r.fulfill(body=FAKE,content_type='text/javascript',headers={'access-control-allow-origin':'*'}))
  pg=c.new_page();pg.on('pageerror',lambda x:E.append(str(x)));pg.on('console',lambda m:E.append(m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load' not in m.text else None)
  pg.on('dialog',lambda d:d.accept());return c,pg
def acct(pg,email,name):
  pg.evaluate(f"""(async()=>{{try{{await ACC.signOut()}}catch(e){{}};await ACC.signUp('{email}','Passw0rd!x',{{name:'{name}',course:'Mechanical Engineering',school:'University of Ilorin',level:'400L',grade:'Second Class Upper (2:1)'}});const d=JSON.parse(localStorage.getItem('fake-sb'));d.users['{email}'].confirmed=true;localStorage.setItem('fake-sb',JSON.stringify(d));await ACC.signIn('{email}','Passw0rd!x');}})()""");pg.wait_for_timeout(1500)
def login(pg,email):
  pg.evaluate(f"(async()=>{{try{{await ACC.signOut()}}catch(e){{}};await ACC.signIn('{email}','Passw0rd!x');}})()");pg.wait_for_timeout(1500)
db=lambda pg:pg.evaluate("JSON.parse(localStorage.getItem('fake-sb'))")
with sync_playwright() as p:
  b=p.chromium.launch();c,pg=ctx(b)
  # 1 guest builds a CV
  pg.goto(U+'#/cv');pg.wait_for_selector('.cvb');pg.wait_for_timeout(800)
  pg.click('.cvsteps [data-cvgo2="p"]');pg.fill('#cvf-p-name','Ada Okafor');pg.fill('#cvf-p-email','ada.okafor@gmail.com')
  pg.click('.cvsteps [data-cvgo2="edu"]');pg.fill('#cvf-edu-0-school','University of Ilorin');pg.fill('#cvf-edu-0-degree','B.Eng. Mechanical Engineering');pg.fill('#cvf-edu-0-grade','CGPA 4.40/5.00')
  pg.click('.cvsteps [data-cvgo2="exp"]');pg.click('[data-cvadd="exp"]');pg.fill('#cvf-exp-0-role','SIWES Trainee');pg.fill('#cvf-exp-0-org','Sample Power Ltd');pg.fill('#cvf-exp-0-b','Inspected 14 pumps weekly\nTested 40 meters a week and logged all faults\nCleaned the workshop')
  pg.click('.cvsteps [data-cvgo2="sk"]');pg.fill('#cvf-sk-tech','Machining, Maintenance, Welding');pg.fill('#cvf-sk-sw','Excel, AutoCAD, MATLAB');pg.wait_for_timeout(500)
  print('1 guest status:',pg.inner_text('#cvsave'))
  # 2 sign up: CV moves to the account
  acct(pg,'ada@x.com','Ada Okafor');pg.goto(U+'#/cv');pg.wait_for_timeout(2500)
  d=db(pg);uid=d['users']['ada@x.com']['id']
  print('2 on account:',uid in (d.get('cvs') or {}),'| status:',pg.inner_text('#cvsave'),'| guest copy left:',pg.evaluate("localStorage.getItem('getin-cv-v1')"))
  # 3 another device: wipe local copies, reload
  pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('getin-cv')).forEach(k=>localStorage.removeItem(k))");pg.reload();pg.wait_for_timeout(2500)
  print('3 other device has CV:', 'Ada Okafor' in pg.inner_text('#cvprev'))
  # 4 tailor from an internship (AI off)
  pg.goto(U+'#/internships');pg.wait_for_timeout(1000);pg.click('[data-job="seplat"]');pg.wait_for_timeout(300)
  pg.click('#detail [data-cvfor]');pg.wait_for_timeout(1000)
  print('4 tailor step:',pg.locator('.cvsteps .on').inner_text(),'| advert prefilled:',len(pg.input_value('#cvtad'))>40)
  pg.fill('#cvtad','Maintenance internship. We want students with AutoCAD, HSE awareness, maintenance of pumps and compressors, Excel and teamwork.')
  pg.click('[data-cvtailor]');pg.wait_for_timeout(1500)
  print('  note:',pg.locator('.cvtnote').inner_text() if pg.locator('.cvtnote').count() else None)
  print('  fit:',pg.locator('.cvtfit').inner_text().replace('\n',' '))
  print('  suggestions:',pg.locator('.cvts').count(),[x[:40] for x in pg.locator('.cvts .mono').all_inner_texts()])
  print('  sent to AI has no contact or referees:', pg.evaluate("!('p' in window.__tailorBody.cv)&&!('refs' in window.__tailorBody.cv)"))
  pg.click('[data-cvuseall]');pg.wait_for_timeout(500)
  m=pg.evaluate("({main:CV.sk.sw,copy:CV.ver[0].data.sk.sw,label:CV.ver[0].label,sum:CV.ver[0].data.sum})");print('  main skills kept:',m['main'],'| copy:',m['copy'],'| label:',m['label'],'| profile:',m['sum'][:80])
  print('  preview shows copy:', pg.locator('#cvver').input_value()!='')
  # AI on
  pg.evaluate("window.__ai='on'");pg.click('[data-cvtailor]');pg.wait_for_timeout(1500)
  print('5 AI fit:',pg.locator('.cvtfit').inner_text().replace('\n',' ')[:80],'| missing:',pg.locator('.cvtmiss').count(),'| sugg:',pg.locator('.cvts').count())
  bl=pg.locator('.cvts:has-text("Experience")');bl.locator('[data-cvuse]').click();pg.wait_for_timeout(400)
  print('  bullet applied:',pg.evaluate("CV.ver[0].data.exp[0].b.split('\\n')[1]"),'| main unchanged:',pg.evaluate("CV.exp[0].b.split('\\n')[1]"))
  print('  copies:',pg.evaluate("CV.ver.map(v=>v.label)"))
  pg.screenshot(path=os.path.join(HERE,'out','cv2_tailor.png'),full_page=True)
  # 6 mentor and booking
  pg.evaluate("state.cvv=null");
  acct(pg,'tobi@x.com','Tobi Ola')
  d=db(pg);tid=d['users']['tobi@x.com']['id'];d['mentors']=d.get('mentors') or {};d['mentors'][tid]={'name':'Tobi Ola','status':'approved','slots':['1-16:00','3-18:00','4-19:00','6-10:00','0-17:00','2-18:00','5-18:00'],'company':'Shell','cat':'cv','focus':['CV reviews'],'course':'Mechanical Engineering','university':'University of Ilorin'}
  pg.evaluate(f"localStorage.setItem('fake-sb',JSON.stringify({json.dumps(d)}))")
  login(pg,'ada@x.com');pg.goto(U+'#/cv');pg.wait_for_timeout(1500);pg.evaluate("state.cvs=CVS.findIndex(x=>x[0]==='done');state.cvv=null;render()");pg.wait_for_timeout(300)
  pg.click('[data-cvbook]');pg.wait_for_timeout(1800);pg.evaluate("state.pro=true;render()");pg.wait_for_timeout(300)
  card=pg.locator('.mcard:has-text("Tobi Ola")');print('6 cv mentors shown:',pg.locator('.mcard').count(),'| tobi:',card.count())
  pg.evaluate("window.__idc={status:'approved'};IDC.st=undefined")
  card.locator('.slot').first.click();card.locator('[data-book]').click();pg.wait_for_timeout(400)
  print('  share box:',pg.locator('.bkshare input').is_checked())
  pg.click('#bookform button[type=submit]');pg.wait_for_timeout(1500)
  s=db(pg)['sess'][-1];print('  session has CV:',bool(s.get('cv')),'| name:',(s.get('cv') or {}).get('p',{}).get('name'),'| has ver:', 'ver' in (s.get('cv') or {}))
  print('  my sessions:',pg.inner_text('#bks')[:160].replace('\n',' | '))
  # 7 mentor reviews
  login(pg,'tobi@x.com');pg.goto(U+'#/mentor');pg.wait_for_timeout(1800)
  rb=pg.locator('#mdmain a[href^="#/cvreview/"]');print('7 review button:',rb.count(),rb.first.inner_text() if rb.count() else '')
  rb.first.click();pg.wait_for_timeout(1500)
  print('  page:',pg.locator('#crform h3').inner_text(),'| fields:',pg.locator('#crform textarea').count(),'| preview:', 'Ada Okafor' in pg.inner_text('#crprev'))
  pg.fill('#cr-overall','Strong start. Put your best project first.');pg.fill('#cr-exp','Add the result of inspecting the pumps.');pg.click('#crform button[type=submit]');pg.wait_for_timeout(1000)
  print('  saved:',pg.inner_text('#crform')[-60:].replace('\n',' '),'| notif to student:',[n['kind'] for n in db(pg).get('notifs',[]) if n['kind']=='cv_review'])
  pg.screenshot(path=os.path.join(HERE,'out','cv2_mentor.png'),full_page=True)
  # 8 student sees notes
  login(pg,'ada@x.com');pg.goto(U+'#/cv');pg.wait_for_timeout(2000);pg.evaluate("state.cvs=0;render()");pg.wait_for_timeout(300)
  print('8 overall note:',pg.locator('.cvnote').inner_text().replace('\n',' ') if pg.locator('.cvnote').count() else None)
  pg.click('.cvsteps [data-cvgo2="exp"]');pg.wait_for_timeout(200);print('  exp note:',pg.locator('.cvnote').inner_text().replace('\n',' ')[:80] if pg.locator('.cvnote').count() else None)
  pg.goto(U+'#/mentors');pg.wait_for_timeout(1500);print('  sessions link:',pg.locator('#bks a[href^="#/cvreview/"]').count())
  pg.goto(U+'#/cvreview/'+str(s['id']));pg.wait_for_timeout(1500);print('  student view:',pg.inner_text('#crmain')[:140].replace('\n',' | '))
  # 9 sign out hides it
  pg.evaluate("ACC.signOut().then(()=>{hydrate();location.hash='#/cv';render()})");pg.wait_for_timeout(1200)
  print('9 after sign out, Ada visible:', 'Ada Okafor' in pg.inner_text('#cvprev'),'| status:',pg.inner_text('#cvsave'))
  for W in (390,):
    pg.set_viewport_size({'width':W,'height':900});login(pg,'ada@x.com');pg.goto(U+'#/cv');pg.wait_for_timeout(1500);pg.evaluate("state.cvs=CVS.findIndex(x=>x[0]==='tailor');state.cvv=CV.ver[0].id;render()");pg.wait_for_timeout(300)
    print('mobile overflow:',pg.evaluate("document.documentElement.scrollWidth>innerWidth"));pg.screenshot(path=os.path.join(HERE,'out','cv2_m.png'),full_page=True)
print('errors',E)
