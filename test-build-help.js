// BUILD help must remain usable both on a page and inside the modal block editor.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function test() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    const page = await browser.newPage({viewport:{width:360,height:640},hasTouch:true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const html = fs.readFileSync(path.join(__dirname,'index.html'));
    await page.route('https://circuit.test/**', route => route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
    await page.goto('https://circuit.test/?view=bench');
    await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('処理完了'));
    const tip = page.locator('#buildHelpDialog');
    const editor = page.locator('#blockDialog');
    const block = key => page.locator('button[data-block="' + key + '"]').first();
    const help = key => page.locator('button[data-help="' + key + '"]:visible').first();
    const tab = name => page.locator('[data-build-page="' + name + '"]');
    async function open(key, phrase) {
      await help(key).tap();
      await tip.waitFor({state:'visible'});
      assert((await tip.innerText()).includes(phrase),key);
      const rect = await tip.boundingBox();
      const {width,height} = page.viewportSize();
      assert(rect.x>=0 && rect.y>=0 && rect.x+rect.width<=width+1 && rect.y+rect.height<=height+1);
    }
    async function outside() {
      await page.touchscreen.tap(2,2);
      await tip.waitFor({state:'hidden'});
    }

    await open('source','同じ音源');
    await outside();
    assert(!(await editor.isVisible()));
    await block('source').tap();
    const before = await page.locator('#demoAmp').inputValue();
    await open('demoAmp','大きさ');
    await outside();
    assert(await editor.isVisible());
    assert.equal(await page.locator('#demoAmp').inputValue(),before);
    assert.equal(await page.evaluate(() => document.activeElement.dataset.help),'demoAmp');
    await page.keyboard.press('Enter');
    await tip.waitFor({state:'visible'});
    await page.keyboard.press('Escape');
    await tip.waitFor({state:'hidden'});
    assert(await editor.isVisible());
    await page.locator('#blockDone').tap();

    await block('pos').tap();
    await editor.locator('[data-add="pos"]').tap();
    await editor.locator('#branch-pos details').last().locator('summary').tap();
    const vf = editor.locator('#branch-pos [data-help="vf"]').last();
    await vf.tap();
    await tip.waitFor({state:'visible'});
    assert((await tip.innerText()).includes('しきい値'));
    await tip.getByRole('button',{name:'閉じる'}).tap();
    await tip.waitFor({state:'hidden'});
    assert.equal(await editor.locator('#branch-pos [data-type]').count(),2);
    await page.locator('#blockDone').tap();

    for (const [pageName,key,phrase] of [
      ['input','kind','正弦波'],['circuit','routing','低・中・高域'],
      ['compare','match','書き出すWAV'],['analysis','fftN','サンプル数'],
      ['save','outFormat','16-bit'],['all','exportLevel','音量差']
    ]) {
      await tab(pageName).tap();
      const actualKey = key === 'routing' ? 'route' : key;
      await open(actualKey,phrase);
      await outside();
    }
    await tab('circuit').tap();
    await page.locator('#routing').selectOption('multi');
    const mute = page.locator('#bandMute');
    const checked = await mute.isChecked();
    await open('bandMute','合成');
    await outside();
    assert.equal(await mute.isChecked(),checked);
    await mute.check();
    assert(await mute.isChecked());
    await tab('overview').tap();
    await open('sum','足し合わせ');
    await outside();
    await page.locator('#viewPedal').tap();
    assert.equal(await page.locator('[data-help]:visible').count(),0);
    assert(await page.locator('#playCircuitSlot #preset').isVisible());
    await page.locator('#viewBench').tap();
    await tab('circuit').tap();
    assert.equal(await page.locator('[data-help="preset"]:visible').count(),1);
    await page.setViewportSize({width:320,height:480});
    await open('preset','帰還クリップOD');
    await outside();
    assert(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS BUILD help across tabs, dynamic diodes, nested dismissal, focus, controls and phone widths');
  } finally {
    await browser.close();
  }
}
test().catch(error => { console.error(error); process.exitCode = 1; });
