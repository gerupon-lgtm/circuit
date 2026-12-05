from pathlib import Path
from playwright.sync_api import sync_playwright
import json, time
root=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 page=b.new_page(viewport={'width':411,'height':900},accept_downloads=True);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content((root/'index.html').read_text());wait=lambda:page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了') && !document.querySelector('#dockSample').disabled",timeout=120000);wait()
 assert page.locator('#pedalView').is_visible();print('PASS default PLAY',flush=True)
 for w,h in [(320,568),(360,640),(375,667),(411,900),(768,1024),(1024,768),(1280,800),(844,390)]:
  page.set_viewport_size({'width':w,'height':h})
  for target in ['viewPedal','viewBench']:
   page.locator('#'+target).click();page.evaluate('window.scrollTo(0,document.body.scrollHeight)');page.wait_for_timeout(50)
   m=page.evaluate('''()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,dock:document.querySelector('#dock').getBoundingClientRect().toJSON(),buttons:[...document.querySelectorAll('.dock-buttons button')].filter(x=>x.getClientRects().length).map(x=>({id:x.id,width:x.clientWidth,scroll:x.scrollWidth,rect:x.getBoundingClientRect().toJSON()})),footer:document.querySelector('footer').getBoundingClientRect().bottom})''')
   assert m['scroll']<=w+1 and len(m['buttons'])==6,(w,target,m)
   assert all(x['scroll']<=x['width']+1 and x['rect']['right']<=w+1 for x in m['buttons']),(w,target,m)
   assert abs(m['dock']['bottom']-h)<2 and m['dock']['height']<=76,(w,target,m)
   assert m['footer']<=m['dock']['top']+2,(w,target,m)
  print('PASS fixed controls',w,h,'height',m['dock']['height'],flush=True)
 page.set_viewport_size({'width':411,'height':900});page.locator('#viewBench').click();assert page.locator('#overviewBands .overview-card').count()==1;assert 'NJM4558' in page.locator('#overviewBands').inner_text();page.screenshot(path=str(root/'build-overview-411.png'));page.locator('#dockSample').click();assert page.locator('#sampleDialog').is_visible();assert page.locator('[data-sample="clav-long"]').get_attribute('aria-pressed')=='true';page.screenshot(path=str(root/'sample-menu-411.png'));page.locator('[data-sample-group="clav"]').click();page.locator('[data-sample="clav-funk"]').click();wait();assert '32.000 s' in page.locator('#info').inner_text();assert page.locator('#sampleDialog').is_hidden();assert '32.000 s' in page.locator('#overviewInput').inner_text();print('PASS BUILD fixed sample menu and selection',flush=True)
 page.locator('#viewPedal').click();wait();page.locator('#dockSample').click();page.locator('[data-sample="clav-blues"]').click();wait();assert '48.000 s' in page.locator('#pedalSource').inner_text();page.locator('#dockSample').click();page.locator('[data-sample="clav-session"]').click();wait();assert '72.000 s' in page.locator('#pedalSource').inner_text();print('PASS PLAY fixed sample switching 48s/72s',flush=True)
 page.locator('#pedalPlay').click();page.wait_for_timeout(200);page.locator('#viewBench').click();assert page.locator('#play').inner_text()=='一時停止';page.locator('#stop').click();assert page.locator('#play').inner_text()=='再生';print('PASS common transport persists across views',flush=True)
 page.locator('[data-build-page="circuit"]').click();page.locator('#rf').fill('47000');page.locator('#viewBench').click();assert '47.00 kΩ' in page.locator('#overviewBands').inner_text();assert page.locator('#run').evaluate("e=>e.classList.contains('needs-update')");page.locator('#run').click();wait();assert not page.locator('#run').evaluate("e=>e.classList.contains('needs-update')");print('PASS overview and stale update marker',flush=True)
 page.locator('[data-build-page="circuit"]').click();page.locator('#routing').select_option('multi');page.locator('#viewBench').click();assert page.locator('#overviewBands .overview-card').count()==3;page.locator('#overviewBands .overview-card').nth(1).get_by_role('button',name='編集').click();assert page.locator('#bandSelect').input_value()=='1';assert page.locator('#topology').is_visible();print('PASS three-band overview navigation',flush=True)
 page.locator('[data-build-page="all"]').click();assert page.locator('#saveReport').is_visible();assert page.locator('#kind').is_visible();assert page.locator('#spectrum').is_visible();print('PASS full legacy view retained',flush=True)
 assert not errors,errors;b.close()
