import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
exec(open(HERE+'/cv2test.py').read().split('with sync_playwright')[0])
import glob as _g; _ax=[p for p in [os.path.join(HERE,'node_modules/axe-core/axe.min.js')]+_g.glob('/home/*/vend/node_modules/axe-core/axe.min.js') if os.path.exists(p)]; AXE=open(_ax[0]).read() if _ax else ''
RUN="axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa']}}).then(r=>r.violations.map(v=>v.id+':'+v.nodes.length+' '+v.nodes[0].target.join(' ')))"
with sync_playwright() as p:
  b=p.chromium.launch();c,pg=ctx(b)
  pg.goto(U+'#/mentors');pg.wait_for_timeout(800);pg.evaluate("state.mtab='kit';state.klt='siwes';render()");pg.wait_for_timeout(300)
  print('guest siwes has pdf:',pg.locator('[data-kpdf]').count(),'| text start:',pg.input_value('#kitout')[:60].replace('\n',' '))
  acct(pg,'ada@x.com','Ada Okafor');pg.goto(U+'#/cv');pg.wait_for_timeout(1000)
  pg.evaluate("Object.assign(CV,JSON.parse(JSON.stringify(CVEX)),{ver:[]});cvSave();state.pro=true;render()")
  pg.goto(U+'#/internships');pg.wait_for_timeout(800);pg.click('[data-job="seplat"]');pg.click('#detail [data-cvfor]');pg.wait_for_timeout(800);pg.fill('#cvtad','Maintenance internship: pumps, machining, AutoCAD, safety, workshop practice.');pg.click('[data-cvtailor]');pg.wait_for_timeout(1500)
  pg.goto(U+'#/mentors');pg.wait_for_timeout(600);pg.evaluate("state.pro=true;state.mtab='kit';state.kj='seplat';state.klt='cover';render()");pg.wait_for_timeout(400)
  print('proofs:',pg.locator('.kproof').inner_text().replace('\n',' | ')[:300])
  pg.locator('[data-kproof]').first.click();pg.wait_for_timeout(300)
  t=pg.input_value('#kitout');print('letter:',t[:420].replace('\n',' / '))
  pg.fill('#kw1','Shell trains interns on real offshore maintenance, which is the work I want to do.');pg.wait_for_timeout(200)
  pg.click('#kitout');pg.keyboard.press('Control+End');pg.keyboard.type('\nPS: I can start in January.');pg.wait_for_timeout(200)
  pg.evaluate("state.klt='siwes';render()");pg.evaluate("state.klt='cover';render()");pg.wait_for_timeout(200)
  print('edit kept:', 'PS: I can start' in pg.input_value('#kitout'),'| reset link:',pg.locator('[data-kreset]').count())
  pg.evaluate("()=>{window.print=()=>{window.__doc=document.querySelector('#cvprint').innerText;window.__title=document.title;window.dispatchEvent(new Event('afterprint'))}}")
  pg.click('[data-kpdf]');pg.wait_for_timeout(1500);print('pdf title:',pg.evaluate('window.__title'),'| has name+date+PS:',pg.evaluate("(window.__doc||'').includes('Tolu Bakare')&&(window.__doc||'').includes('Dear Hiring Team')&&(window.__doc||'').includes('PS: I can start')"))
  print('ampersand check (nnpc):');pg.evaluate("state.kj='nnpcep';render()");pg.wait_for_timeout(200);print('  ',[l for l in pg.input_value('#kitout').split('\n') if 'apply' in l][0][-80:])
  pg.evaluate(AXE);print('AXE kit',pg.evaluate(RUN))
  pg.set_viewport_size({'width':390,'height':900});pg.wait_for_timeout(300);print('mobile overflow:',pg.evaluate("document.documentElement.scrollWidth>innerWidth"))
  print('errors',E)
