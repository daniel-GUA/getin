import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
FAKE=open(''+HERE+'/sbtest/fake.js').read()
e=[]
with sync_playwright() as p:
  b=p.chromium.launch()
  for live in [False,True]:
    for vp in [(1440,900),(390,844)]:
      c=b.new_context(viewport={'width':vp[0],'height':vp[1]})
      c.route('**/supabase-config.js',lambda r:r.fulfill(body='window.GETIN_SUPABASE={url:"https://abc.supabase.co",anonKey:"x"};' if live else 'window.GETIN_SUPABASE={};',content_type='text/javascript'))
      c.route('**/assets/vendor/supabase-*.mjs',lambda r:r.fulfill(body=FAKE,content_type='text/javascript',headers={'access-control-allow-origin':'*'}))
      pg=c.new_page();pg.on('pageerror',lambda x:e.append(str(x)))
      pg.goto('http://localhost:8772/#/internships');pg.wait_for_timeout(900)
      if live:
        pg.evaluate("(async()=>{await ACC.signUp('a@x.com','Passw0rd!x',{name:'Ada Bello',course:'Mechanical Engineering',school:'University of Ilorin',level:'400L',grade:'Second Class Upper (2:1)'});const d=JSON.parse(localStorage.getItem('fake-sb'));d.users['a@x.com'].confirmed=true;localStorage.setItem('fake-sb',JSON.stringify(d));await ACC.signIn('a@x.com','Passw0rd!x');})()");pg.wait_for_timeout(1200);pg.goto('http://localhost:8772/#/internships');pg.wait_for_timeout(800)
      print('live' if live else 'guest',vp[0],'header:',pg.inner_text('.phead h1').replace('\n',' '),'| wide',pg.evaluate('document.documentElement.scrollWidth'))
      for jid in ['chevron','nlng','nestle','transcorp']:
        pg.evaluate(f"state.sel='{jid}';render()");pg.wait_for_timeout(250)
        if vp[0]==1440:print(' ',jid,'|',pg.inner_text('.detail').replace('\n',' | ')[:420])
        if jid=='nlng' and vp[0]==1440 and not live:pg.screenshot(path=os.path.join(HERE,'out','job_nlng.png'))
        if jid=='chevron' and vp[0]==390 and live:pg.screenshot(path=os.path.join(HERE,'out','job_chev_ph.png'),full_page=True)
      c.close()
  print('errors',e)
