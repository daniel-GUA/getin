import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
FAKE=open(''+HERE+'/sbtest/fake_admin.js').read()
with sync_playwright() as p:
  b=p.chromium.launch();e=[]
  for W in (1440,390):
    c=b.new_context(viewport={'width':W,'height':900})
    c.route('**/supabase-config.js',lambda r:r.fulfill(body='window.GETIN_SUPABASE={url:"https://abc.supabase.co",anonKey:"x"};',content_type='text/javascript'))
    c.route('**/assets/vendor/supabase-*.mjs',lambda r:r.fulfill(body=FAKE,content_type='text/javascript',headers={'access-control-allow-origin':'*'}))
    pg=c.new_page();pg.on('pageerror',lambda x:e.append(str(x)));pg.on('dialog',lambda d:d.accept())
    pg.goto('http://localhost:8772/#/admin');pg.wait_for_timeout(1500);pg.click('[data-admtab="contacts"]');pg.wait_for_timeout(500)
    pg.fill('#ctpaste',"Company Name\tCompany Email\nCedarcrest hospital\tcareers@cedarcresthospitals.com\t\t\tAbuja\nStat-Marine\tstmng@stat-marine.com\nCrestech Engineering\tmolalere@crestechengineering.com\tMonisola Olalere\tHR\tLagos\nGE Vernova\thttps://gevernova.wd5.myworkdayjobs.com/Vernova_ExternalSite\nbad line without email\nCedarcrest hospital\tcareers@cedarcresthospitals.com")
    pg.click('[data-ctadd]');pg.wait_for_timeout(900);print(W,'toast:',pg.inner_text('#toastText'))
    print(' rows:',[r.inner_text().replace('\n',' | ')[:160] for r in pg.locator('#admmain .admrow').all()])
    if W==1440:pg.screenshot(path=os.path.join(HERE,'out','ct_admin.png'),full_page=True)
    pg.goto('http://localhost:8772/#/directory');pg.wait_for_timeout(1800);pg.evaluate("state.pro=true;state.area='All states';state.course='All courses';render()");pg.wait_for_timeout(600)
    print(' head:',pg.inner_text('.phead h1').replace('\n',' '),'|',pg.inner_text('#dcount'))
    pg.click('[data-dmail]');pg.wait_for_timeout(400);print(' with email:',pg.inner_text('#dcount'),'|',pg.inner_text('#dlist').replace('\n',' | ')[:400])
    pg.locator('#dlist [data-tpl]').first.click();pg.wait_for_timeout(300);print(' panel:',pg.inner_text('#email').replace('\n',' | ')[:400])
    if W==1440:pg.screenshot(path=os.path.join(HERE,'out','ct_dir.png'))
    print(' wide',pg.evaluate('document.documentElement.scrollWidth'))
    c.close()
  print('errors',e)
