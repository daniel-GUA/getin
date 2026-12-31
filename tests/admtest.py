import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
from playwright.sync_api import sync_playwright
FAKE=open(''+HERE+'/sbtest/fake_admin.js').read()
with sync_playwright() as p:
  b=p.chromium.launch();e=[]
  for W in (1440,390):
    c=b.new_context(viewport={'width':W,'height':900})
    c.route('**/supabase-config.js',lambda r:r.fulfill(body='window.GETIN_SUPABASE={url:"https://abc.supabase.co",anonKey:"x"};',content_type='text/javascript'))
    c.route('**/assets/vendor/supabase-*.mjs',lambda r:r.fulfill(body=FAKE,content_type='text/javascript',headers={'access-control-allow-origin':'*'}))
    pg=c.new_page();pg.on('pageerror',lambda x:e.append(str(x)));pg.on('console',lambda m:e.append(m.text) if m.type=='error' and 'ERR_' not in m.text else None)
    pg.goto('http://localhost:8772/#/admin');pg.wait_for_timeout(1500);pg.evaluate("state.adm.tri='*';admPaint()")
    print(W,'stats:',pg.inner_text('.admstats').replace('\n',' ')[:160] if pg.locator('.admstats').count() else pg.inner_text('#admmain')[:200])
    print(' rows (engineering only):',pg.locator('.admrow').count(),'| wide',pg.evaluate('document.documentElement.scrollWidth'))
    if W==1440:pg.screenshot(path=os.path.join(HERE,'out','adm_queue.png'),full_page=True)
    pg.evaluate("state.adm.tri='*';admPaint()");pg.wait_for_timeout(200);print(' rows (all):',pg.locator('.admrow').count())
    # approve NNPC SIWES
    pg.click('[data-admopen="a1"]');pg.wait_for_timeout(200)
    f='form[data-admform="a1"]'
    pg.select_option(f+' select[name=kind]','siwes');pg.select_option(f+' select[name=paid]','paid');pg.fill(f+' input[name=closes]','2027-01-31');pg.select_option(f+' select[name=min_cgpa]','3.5')
    for l in ['300','400']:pg.check(f+f' input[name=levels][value="{l}"]')
    for cname in ['Mechanical Engineering','Chemical Engineering']:pg.check(f+f' input[name=courses][value="{cname}"]')
    pg.fill(f+' textarea[name=notes]','Needs a SIWES letter addressed to NNPC HR.')
    if W==1440:pg.screenshot(path=os.path.join(HERE,'out','adm_form.png'),full_page=True)
    pg.click(f+' button[type=submit]');pg.wait_for_timeout(600)
    print(' saved:',pg.evaluate('JSON.stringify(window.__lastUpdate)')[:260])
    # feed item needs official link
    pg.click('[data-admopen="a2"]');pg.wait_for_timeout(200);print(' feed asks for official link:',pg.locator('form[data-admform="a2"] input[name=url]').count())
    pg.fill('form[data-admform="a2"] input[name=url]','https://www.unilever-ewa.com/careers/graduate-internship/');pg.click('form[data-admform="a2"] button[type=submit]');pg.wait_for_timeout(500)
    print(' feed saved url:',pg.evaluate('window.__T.openings.find(o=>o.id==="a2").url'))
    # reject mention
    pg.click('[data-admset="a3"][data-to="rejected"]');pg.wait_for_timeout(400);print(' after reject, queue rows:',pg.locator('.admrow').count())
    # companies tab: paste careers link for Chevron
    pg.click('[data-admtab="companies"]');pg.wait_for_timeout(600);print(' companies listed:',pg.locator('.admrow').count(),'| first:',pg.locator('.admrow .t b').first.inner_text())
    pg.fill('form[data-admco="2"] input[name=careers_url]','https://chevron.wd5.myworkdayjobs.com/jobs');pg.click('form[data-admco="2"] button[type=submit]');pg.wait_for_timeout(500)
    print(' chevron:',pg.evaluate('JSON.stringify((({careers_url,ats,status})=>({careers_url,ats,status}))(window.__T.companies.find(c=>c.id===2)))'))
    # internships page shows approved listings
    pg.goto('http://localhost:8772/#/internships');pg.wait_for_timeout(1200)
    print(' internships header:',pg.inner_text('.phead .mono'),'| NNPC row:',pg.locator('.lrow:has-text("NNPC")').count(),'| Unilever row:',pg.locator('.lrow:has-text("Unilever")').count())
    pg.click('.lrow:has-text("NNPC")');pg.wait_for_timeout(300)
    if W==1440:pg.screenshot(path=os.path.join(HERE,'out','adm_live.png'),full_page=True)
    print(' profile menu has admin link:',pg.evaluate("document.body.innerHTML.includes('#/admin')"))
    c.close()
  print('errors',e[:5])
