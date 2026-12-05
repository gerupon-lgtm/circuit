from pathlib import Path
from playwright.sync_api import sync_playwright
import math, struct, tempfile, wave
root=Path(__file__).parent
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1366,'height':1000},accept_downloads=True)
    errs=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    # Container browser blocks file:// and localhost navigation; inject exact artifact bytes.
    page.goto('about:blank#bench-all');page.set_content((root/'index.html').read_text());page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert 'v0.12.0' in page.title(); assert '36.78%' in page.locator('#thd').inner_text(); assert page.locator('#harmTable tr').count()==10
    print('PASS initial demo, plots, harmonic table')
    page.screenshot(path=str(root/'desktop-preview.png'),full_page=True)
    page.locator('#play').click();page.wait_for_timeout(350); page.locator('[data-mode="B"]').click();page.wait_for_timeout(200)
    assert page.locator('#play').inner_text()=='一時停止'; assert float(page.locator('#seek').input_value())>.1
    page.locator('#play').click(); assert page.locator('#play').inner_text()=='再生'; page.locator('#stop').click()
    print('PASS playback, A/B selection, pause and stop (Web Audio API, headless)')
    page.locator('#r').fill('1000');assert page.locator('#saveB').is_disabled();page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert not page.locator('#saveB').is_disabled();print('PASS changed parameters, stale export prevented, reprocess')
    with tempfile.TemporaryDirectory() as tmp:
        f=Path(tmp)/'stereo.wav'
        with wave.open(str(f),'wb') as w:
            w.setnchannels(2);w.setsampwidth(2);w.setframerate(44100)
            w.writeframes(b''.join(struct.pack('<hh',int(20000*math.sin(2*math.pi*440*i/44100)),int(12000*math.sin(2*math.pi*660*i/44100))) for i in range(44100)))
        page.locator('#file').set_input_files(str(f));page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
        assert '44,100 Hz / stereo' in page.locator('#info').inner_text();page.locator('#channel').select_option('1');page.locator('#f0').fill('660');page.locator('#analyse').click()
        print('PASS PCM16 stereo import, channel selection, frequency analysis')
        with page.expect_download() as d:page.locator('#saveB').click()
        path=Path(d.value.path());b=path.read_bytes();assert b[:4]==b'RIFF' and struct.unpack_from('<H',b,20)[0]==3 and struct.unpack_from('<H',b,22)[0]==2 and struct.unpack_from('<I',b,24)[0]==44100 and len(b)==56+44100*2*4
        page.locator('#outFormat').select_option('pcm')
        with page.expect_download() as d:page.locator('#saveA').click()
        with wave.open(str(d.value.path()),'rb') as w:assert (w.getnchannels(),w.getframerate(),w.getnframes(),w.getsampwidth())==(2,44100,44100,2)
        with page.expect_download() as d:page.locator('#saveReport').click()
        import json
        report=json.loads(Path(d.value.path()).read_text()); assert report['version']=='0.12.0' and report['source']['rate']==44100 and report['params']['r']==1000 and report['analysis']['f0']==660
        print('PASS float32/PCM16 download and analysis JSON')
    page.locator('#kind').select_option('sine');page.locator('#demo').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    page.locator('#preset').select_option('od');assert page.locator('#topology').input_value()=='feedback';assert page.locator('#rf').input_value()=='22000';page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert page.locator('#supply').input_value()=='9';assert '4.50 V' in page.locator('#powerInfo').inner_text();assert '2.00 ～ 7.00 V' in page.locator('#powerInfo').inner_text();assert '2.72%' in page.locator('#thd').inner_text();assert '5.68' in page.locator('#gainInfo').inner_text();print('PASS feedback OD preset and gain display')
    page.locator('#supplyMode').select_option('dual');assert '±4.50 V' in page.locator('#powerInfo').inner_text();page.locator('#supply').fill('30');assert '±15.00 V' in page.locator('#powerInfo').inner_text();page.locator('#supplyMode').select_option('single');page.locator('#supply').fill('9');page.locator('#opamp').select_option('ne5532');assert '範囲外' in page.locator('#powerInfo').inner_text();page.locator('#opamp').select_option('4558');page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000);print('PASS supply mode, 30 V comparison, NE5532 range warning')
    page.locator('#pinA').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000);assert 'Aに固定' in page.locator('#refInfo').inner_text()
    page.locator('#diode').select_option('ge');page.locator('#opamp').select_option('tl072');assert page.locator('#slew').input_value()=='13';assert page.locator('[data-param="pos:0:isNa"]').input_value()=='1000';page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert '1N60' in page.locator('#partSource').inner_text();assert 'TL072' in page.locator('#ampSource').inner_text();assert 'A 2.72%' in page.locator('#thd').inner_text();print('PASS pinned A, diode and op amp swaps, preserved reference THD')
    with page.expect_download() as d:page.locator('#saveReport').click()
    report=json.loads(Path(d.value.path()).read_text());assert report['reference']['branches']['pos'][0]['type']=='si' and report['params']['branches']['pos'][0]['type']=='ge' and report['params']['opamp']=='tl072' and report['power']['totalVoltage']==9 and report['referencePower']['referenceVoltage']==4.5
    page.locator('#diode').select_option('red');page.locator('#preset').select_option('fuzz');page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert 'TLHR4400' in page.locator('#partSource').inner_text();assert '飽和' in page.locator('#current').inner_text();page.locator('#outFormat').select_option('float')
    with page.expect_download() as d:page.locator('#saveB').click()
    b=Path(d.value.path()).read_bytes();assert max(abs(v[0]) for v in struct.iter_unpack('<f',b[56:]))<.892;print('PASS LED fuzz and safe common output attenuation')
    page.locator('#clearA').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000);assert 'Aは固定しきい値' in page.locator('#refInfo').inner_text()
    # Mix series devices, open one side, then preserve reference in exported JSON.
    page.locator('#preset').select_option('passive')
    page.locator('#diode').select_option('si')
    page.locator('[data-add="pos"]').click()
    page.locator('[data-type="pos:1"]').select_option('ge')
    page.locator('[data-type="neg:0"]').select_option('red')
    assert '1.00 V' in page.locator('#thresholds').inner_text() and '1.80 V' in page.locator('#thresholds').inner_text()
    page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    assert '1N60' in page.locator('#partSource').inner_text() and 'TLHR4400' in page.locator('#partSource').inner_text()
    page.locator('#pinA').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    page.locator('[data-remove="neg:0"]').click();assert '開放' in page.locator('#branch-neg').inner_text();assert page.locator('#saveB').is_disabled()
    for _ in range(2):page.locator('[data-add="pos"]').click()
    assert page.locator('[data-add="pos"]').is_disabled()
    page.locator('#run').click();page.wait_for_function("document.querySelector('#status').textContent.startsWith('処理完了')",timeout=60000)
    with page.expect_download() as dr:page.locator('#saveReport').click()
    report=json.loads(Path(dr.value.path()).read_text());assert [d['type'] for d in report['reference']['branches']['pos']]==['si','ge'] and report['reference']['branches']['neg'][0]['type']=='red' and report['params']['branches']['neg']==[] and len(report['params']['branches']['pos'])==4
    print('PASS mixed 2+1 strings, A pin, open branch, 4-part limit and report')
    page.evaluate('window.scrollTo(0,0)');page.wait_for_timeout(200)
    page.screenshot(path=str(root/'desktop-preview.png'),full_page=True)
    page.set_viewport_size({'width':411,'height':900});page.evaluate('window.scrollTo(0,0)');page.wait_for_timeout(400);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');page.screenshot(path=str(root/'mobile-preview.png'),full_page=True)
    print('PASS mobile-width layout: no horizontal overflow')
    assert not errs,errs
    print('PASS no browser JS errors');browser.close()
