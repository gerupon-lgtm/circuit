from pathlib import Path
from playwright.sync_api import sync_playwright
import json
root=Path(__file__).parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
 page=b.new_page(viewport={'width':411,'height':900},accept_downloads=True);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('about:blank#bench-all');page.set_content((root/'index.html').read_text());wait=lambda:page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
 wait();page.locator('#os').select_option('1');page.locator('#kind').select_option('clav');assert page.locator('#demoFreq').input_value()=='165';assert not page.locator('#demoDynamics').is_disabled();page.locator('#demo').click();wait();assert '4.900 s' in page.locator('#info').inner_text();assert '強弱 100%' in page.locator('#info').inner_text();print('PASS clavinet sample in browser',flush=True)
 page.locator('#play').click();page.wait_for_timeout(250);page.locator('[data-mode="B"]').click();page.locator('#stop').click();print('PASS sample playback and A/B',flush=True)
 page.locator('#preset').select_option('od');page.locator('#cfPF').fill('51');page.locator('#cgNF').fill('47');page.locator('#run').click();wait();assert '720.5' in page.locator('#feedbackInfo').inner_text();print('PASS Cf/Cg in browser',flush=True)
 page.locator('#routing').select_option('multi');page.locator('#bandSelect').select_option('1');page.locator('#rf').fill('100000');page.locator('#bandSelect').select_option('2');assert page.locator('#rf').input_value()!='100000';page.locator('#bandSelect').select_option('1');assert page.locator('#rf').input_value()=='100000';page.locator('#run').click();wait();assert '中域 B RMS' in page.locator('#current').inner_text();print('PASS multiband editor preserves independent settings',flush=True)
 page.locator('#pinA').click();wait();page.locator('#rf').fill('220000');page.locator('#run').click();wait()
 with page.expect_download() as d: page.locator('#saveReport').click()
 report=json.loads(Path(d.value.path()).read_text());assert report['reference']['bands'][1]['rf']==100000 and report['params']['bands'][1]['rf']==220000;assert report['source']['kind']=='clav' and len(report['source']['notes'])==14;print('PASS pinned multiband A and sample metadata',flush=True)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errors,errors;page.screenshot(path=str(root/'mobile-new.png'),full_page=True);print('PASS mobile layout and no JS errors',flush=True);b.close()
