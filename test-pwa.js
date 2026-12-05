// Exercise a real service worker on localhost, including a release change with an open session.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function test() {
  const files = new Map([
    ['index.html', 'text/html'], ['manifest.webmanifest', 'application/manifest+json'],
    ['sw.js', 'text/javascript'], ['icon-192.png', 'image/png'], ['icon-512.png', 'image/png']
  ]);
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const release = /name="cache-version" content="([^"]+)"/.exec(html)[1];
  let offline = false, update = false, missingIcon = false, stalePage = false;
  const server = http.createServer((req, res) => {
    if (offline) return req.socket.destroy();
    const file = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
    if (!files.has(file)) return res.writeHead(404).end();
    if (missingIcon && file === 'icon-512.png') return res.writeHead(503).end();
    let body = fs.readFileSync(path.join(__dirname, file));
    if (update && !file.endsWith('.png') && !(stalePage && file === 'index.html')){
      body = body.toString().replaceAll(release, release+'-next');
    }
    res.writeHead(200, {'Content-Type': files.get(file), 'Cache-Control': 'no-store'}).end(body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = 'http://127.0.0.1:' + server.address().port;
  let context;
  try {
    context = await chromium.launchPersistentContext('',{
      executablePath:process.env.CHROMIUM_PATH || undefined,
      viewport:{width:390,height:700},isMobile:true,hasTouch:true
    });
    const page = await context.newPage();
    const current = p => p.locator('meta[name="cache-version"]').getAttribute('content');
    await page.goto(url);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    const cdp = await context.newCDPSession(page);
    const app = await cdp.send('Page.getAppManifest');
    assert.deepEqual(app.errors, []);
    assert.deepEqual((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors, []);
    const manifest = JSON.parse(app.data);
    assert.equal(manifest.display,'standalone');
    assert.equal(new URL(manifest.start_url,app.url).href,url+'/');
    assert.equal(new URL(manifest.id,app.url).href,url+'/');
    assert(manifest.icons.some(i=>i.purpose==='maskable'));
    assert.deepEqual(await page.evaluate(async icons => Promise.all(icons.map(async item => {
      const icon = new Image(); icon.src = item.src; await icon.decode();
      return icon.width+'x'+icon.height;
    })),manifest.icons),manifest.icons.map(i=>i.sizes));
    console.log('PASS installable manifest, icon dimensions and service worker');

    offline = true;
    const launch = await context.newPage();
    await launch.goto(url+'/?v=offline-test');
    assert.equal(await current(launch), release);
    await launch.locator('#offlineStatus').waitFor({state:'visible'});
    await launch.locator('#playSupply').selectOption('5');
    await launch.waitForFunction(()=>!document.getElementById('pedalPlay').disabled);
    assert.equal(await launch.locator('#pedalPower').innerText(),'DC 5 V');
    await launch.locator('#viewBench').click();
    await launch.locator('[data-block="power"]').first().click();
    assert.equal(await launch.locator('#supply').inputValue(),'5');
    await launch.locator('#blockDialog [data-help="supply"]').tap();
    assert.match(await launch.locator('#buildHelpText').innerText(), /9 Vから5 V/);
    await launch.locator('#buildHelpClose').tap();
    assert(await launch.locator('#blockDialog').isVisible());
    await launch.locator('#blockDone').click();
    await launch.locator('#viewPedal').click();
    await launch.locator('#dockSample').click();
    await launch.locator('[data-sample="guitar-3"]').click();
    await launch.waitForFunction(()=>document.querySelector('#info').textContent.includes('9.410 s')&&!document.getElementById('pedalPlay').disabled);
    assert.equal(await launch.locator('#pedalSample').inputValue(),'guitar-3');
    await launch.close();
    console.log('PASS offline launch, generated audio and BUILD editing');

    offline = false; update = true; missingIcon = true;
    await page.locator('#appVersion').click();
    await page.getByText(/更新を確認できませんでした/).waitFor();
    assert(!(await page.locator('#applyUpdate').isVisible()));
    assert(await page.evaluate(async r=>(await caches.keys()).some(k=>k.endsWith(':'+r)),release));
    await page.locator('#updateDialog button').first().click();
    missingIcon = false;
    await page.locator('#appVersion').click();
    await page.locator('#applyUpdate').waitFor({state:'visible'});
    await page.waitForFunction(async r => (await caches.keys()).some(k=>k.endsWith(r+'-next')) &&
      !(await caches.keys()).some(k=>k.endsWith(':'+r)), release);
    assert.equal(await current(page), release, 'updating must preserve the open session');
    assert.match(await page.locator('#appVersion').innerText(),/更新あり/);
    assert(await page.locator('#updateNotice').isVisible());
    await page.locator('#updateDialog button').first().click();
    assert.equal(await current(page), release);
    await page.locator('#appVersion').click();
    await page.locator('#applyUpdate').click();
    await page.waitForURL('**/?v='+release+'-next');
    assert.equal(await current(page),release+'-next');
    stalePage = true;
    await page.goto(url+'/?v=old-bookmark');
    assert.equal(await current(page),release+'-next');
    offline = true;
    await page.goto(url+'/index.html?view=bench');
    assert.equal(await current(page),release+'-next');
    assert(await page.locator('#buildOverview').isVisible());
    console.log('PASS release update, open session preserved and new offline copy');
  } finally {
    if (context) await context.close();
    await new Promise(resolve => server.close(resolve));
  }
}
test().catch(error=>{console.error(error);process.exitCode=1;});
