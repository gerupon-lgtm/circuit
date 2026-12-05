'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const core=require('./core');
const expected={'guitar-1':5.56,'guitar-2':3.53,'guitar-3':9.41};
(async()=>{
 const file=path.join(__dirname,'index.html');
 const html=fs.readFileSync(file,'utf8');
 const clips=JSON.parse(html.match(/id="recordedSamples">([^<]+)<\/script>/)[1]);
 assert.deepEqual(clips.map(c=>c.id).sort(),Object.keys(expected));
 for(const clip of clips){
  const source=Buffer.from(clip.audio,'base64');
  assert.deepEqual(source,fs.readFileSync(path.join(__dirname,'samples',clip.id+'.wav')));
  const {ch,rate,bits}=core.parseWav(source.buffer.slice(source.byteOffset,source.byteOffset+source.length));
  assert.equal(ch.length,1);assert.equal(rate,32000);assert.equal(bits,16);
  assert.equal(ch[0].length/rate,expected[clip.id]);assert.equal(clip.seconds,expected[clip.id]);assert.equal(clip.spc,clip.id==='guitar-2');
  assert.equal(ch[0][0],0);assert.equal(ch[0].at(-1),0);
  if(clip.id==='guitar-1'){
   const level=(start,end)=>core.stats([ch[0].slice(start*rate,end*rate)]).rms;
   assert(level(0,.04)<.012&&level(.09,.14)>.09&&level(5.43,5.54)<.001);
  }
  const stats=core.stats(ch);assert(stats.peak<1&&stats.rms>.01);
 }
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:740},hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(pathToFileURL(file).href);
  const ready=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('処理完了')&&!document.querySelector('#dockSample').disabled);
  const el=id=>page.locator('#'+id);
  await ready();await el('dockSample').click();
  assert.match(await el('guitarChoices').innerText(),/SPCで中域ブースト/);
  await page.locator('[data-sample="guitar-3"]').click();await ready();
  assert.match(await el('pedalSource').innerText(),/32,000 Hz.*9\.410 s/);
  assert.equal(await el('pedalSample').inputValue(),'guitar-3');
  assert.match(await el('pedalSource').innerText(),/EMG-SA.*SPCブーストなし/);
  await el('pedalSample').selectOption('guitar-2');await ready();
  assert.match(await el('pedalSource').innerText(),/3\.530 s.*EMG-SA.*SPCで中域ブースト/);
  await el('pedalPlay').click();await page.waitForFunction(()=>document.querySelector('#pedalPlay').textContent.includes('一時停止')||document.querySelector('#dockState').textContent.includes('再生中'));
  assert(await el('pedalLoop').isChecked());
  await page.waitForFunction(()=>document.getElementById('pedalSeek').valueAsNumber>2.8);
  await page.waitForFunction(()=>document.getElementById('pedalSeek').valueAsNumber<.7&&document.getElementById('pedalPlay').textContent==='一時停止');
  await el('pedalStomp').click();await el('nextSample').click();await ready();
  await page.waitForFunction(()=>document.querySelector('#pedalPlay').textContent==='一時停止');
  assert.equal(await el('pedalSample').inputValue(),'guitar-3');assert.equal(await el('pedalOnText').innerText(),'BYPASS');
  await el('pedalStop').click();await el('prevSample').click();await ready();
  assert.equal(await el('dockSourceName').innerText(),'音の切れ SPC');assert.equal(await el('pedalPlay').innerText(),'再生');
  await el('pedalPlay').click();await page.waitForFunction(()=>document.querySelector('#pedalPlay').textContent==='一時停止');
  await page.evaluate(()=>{
   document.querySelector('#nextSample').click();
   document.querySelector('#pedalStop').click();
  });
  await ready();assert.equal(await el('pedalPlay').innerText(),'再生');
  await el('viewBench').click();
  await page.goto(pathToFileURL(file).href+'?view=bench&layout=all');await ready();
  await el('kind').selectOption('guitar-1');
  assert(await el('demoFreq').isDisabled());assert(await el('demoAmp').isDisabled());assert(await el('demoDynamics').isDisabled());
  await el('demo').click();await ready();assert.match(await el('info').innerText(),/5\.560 s/);
  await el('kind').selectOption('sine');assert(await el('demoFreq').isEnabled());assert(await el('demoAmp').isEnabled());
  await el('demo').click();await ready();assert.match(await el('info').innerText(),/demo-sine/);
  assert.deepEqual(errors,[]);console.log('PASS 3 trimmed WAVs, exact embedded bytes, silent loop boundaries, offline file playback, PLAY/BUILD source selection');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
