import os; HERE=os.path.dirname(os.path.abspath(__file__))  # tests folder
exec(open(HERE+'/cv2test.py').read().split('with sync_playwright')[0])
with sync_playwright() as p:
  b=p.chromium.launch();c,pg=ctx(b)
  pg.goto(U+'#/mentor');pg.wait_for_timeout(1200)
  print('intro:',pg.locator('.mdintro').inner_text().replace('\n',' | ')[:330])
  pg.click('.mdintro [data-back]');pg.wait_for_timeout(500);print('at:',pg.evaluate('location.hash'))
  acct(pg,'ex@x.com','Ex Intern')
  # acct() signs in through ACC directly, so test the real sign-in form instead
  pg.evaluate("ACC.signOut()");pg.wait_for_timeout(600)
  pg.goto(U+'#/mentor');pg.wait_for_timeout(800);pg.click('.mdintro a.btn.secondary');pg.wait_for_timeout(500)
  pg.fill('#si-e','ex@x.com');(pg.click('[data-simode="pw"]') if pg.locator('#si-p').count()==0 else None);pg.wait_for_timeout(200);pg.fill('#si-e','ex@x.com');pg.fill('#si-p','Passw0rd!x');pg.keyboard.press('Enter');pg.wait_for_timeout(1800)
  print('after sign-in:',pg.evaluate('location.hash'))
  pg.evaluate("ACC.signOut()");pg.wait_for_timeout(600);pg.goto(U+'#/signin');pg.wait_for_timeout(500)
  pg.fill('#si-e','ex@x.com');(pg.click('[data-simode="pw"]') if pg.locator('#si-p').count()==0 else None);pg.wait_for_timeout(200);pg.fill('#si-e','ex@x.com');pg.fill('#si-p','Passw0rd!x');pg.keyboard.press('Enter');pg.wait_for_timeout(1800)
  print('plain sign-in:',pg.evaluate('location.hash'))
  print('errors',E[:5])
