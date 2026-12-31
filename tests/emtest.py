import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
FAKE=open(''+HERE+'/sbtest/fake.js').read()
with sync_playwright() as p:
  b=p.chromium.launch();e=[]
  c=b.new_context(viewport={'width':1440,'height':900})
  c.route('**/supabase-config.js',lambda r:r.fulfill(body='window.GETIN_SUPABASE={url:"https://abc.supabase.co",anonKey:"x"};',content_type='text/javascript'))
  c.route('**/assets/vendor/supabase-*.mjs',lambda r:r.fulfill(body=FAKE,content_type='text/javascript',headers={'access-control-allow-origin':'*'}))
  pg=c.new_page();pg.on('pageerror',lambda x:e.append(str(x)))
  pg.goto('http://localhost:8772/#/directory');pg.wait_for_timeout(1500)
  pg.evaluate("(async()=>{await ACC.signUp('a@x.com','Passw0rd!x',{name:'Ada Bello',course:'Electrical/Electronics Engineering',school:'Covenant University',level:'300L',grade:'Second Class Upper (2:1)'});const d=JSON.parse(localStorage.getItem('fake-sb'));d.users['a@x.com'].confirmed=true;localStorage.setItem('fake-sb',JSON.stringify(d));await ACC.signIn('a@x.com','Passw0rd!x');})()");pg.wait_for_timeout(1500)
  pg.goto('http://localhost:8772/#/directory');pg.wait_for_timeout(1500)
  print('signed in?',pg.evaluate('!!AU'))
  pg.evaluate("state.pro=true;state.area='All states';state.course='All courses';render()");pg.wait_for_timeout(800)
  pg.locator('#dlist [data-tpl]').nth(0).click();pg.wait_for_timeout(500)
  pg.click('[data-emqtoggle]');pg.wait_for_timeout(200)
  pg.fill('#emqform textarea[name=area]','maintenance, I like fixing machines');pg.fill('#emqform textarea[name=goal]','reliability engineer')
  pg.click('#emqform button[type=submit]');pg.wait_for_timeout(800)
  print('emq header:',pg.inner_text('.emq').replace('\n',' | '))
  print('answers sent:',pg.evaluate('window.__emailBody&&window.__emailBody.answers'))
  pg.screenshot(path=os.path.join(HERE,'out','em_panel.png'))
  tx=[]
  for i in range(2):
    pg.locator('#dlist [data-tpl]').nth(i).click();pg.wait_for_timeout(700)
    t=pg.inner_text('#email');tx.append(t);print('---',i);print(t[t.find('Dear'):t.find('Dear')+1500])
  print('AI body sent:',pg.evaluate('window.__emailBody&&JSON.stringify(window.__emailBody).slice(0,300)'))
  print('contractions:',[w for w in ["I’m","I'm","I’d","I'd","would like"," CV"] if any(w in t for t in tx)])
  print('errors',e)
