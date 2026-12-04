// Run with Playwright and Chromium installed. CHROMIUM_PATH optionally selects a browser.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const core = require('./core.js');

(async () => {
 const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,
  args:['--no-sandbox','--autoplay-policy=no-user-gesture-required']});
 const html=fs.readFileSync(path.join(__dirname,'index.html'));
 try {
  const page = await browser.newPage({viewport:{width:411,height:900},hasTouch:true});
  page.setDefaultTimeout(90000);
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(() => {
   const Native=window.AudioContext;
   window.AudioContext=class extends Native{constructor(...args){super(...args);window.testAudio=this;}};
   const start=AudioBufferSourceNode.prototype.start;
   window.starts=[];
   AudioBufferSourceNode.prototype.start=function(when,offset,...rest){
    starts.push({when,offset});return start.call(this,when,offset,...rest);
   };
   const connect=AudioNode.prototype.connect;
   window.outputs=[];
   AudioNode.prototype.connect=function(target,...rest){
    if(target===this.context.destination&&this instanceof GainNode){
     outputs.push(this);if(window.tap)connect.call(this,window.tap);
    }
    return connect.call(this,target,...rest);
   };
  });
  await page.route('https://circuit.test/',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  await page.goto('https://circuit.test/');
  const ready=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('処理完了')&&!document.querySelector('#dockSample').disabled);
  const field=id=>page.locator('#'+id);
  const block=(key,band)=>page.locator('button[data-block="'+key+'"]'+(band==null?'':'[data-band="'+band+'"]'));
  const close=async()=>{await field('blockDone').click();await page.waitForFunction(()=>!document.querySelector('#blockFields').children.length);};
  const outside=async(touch=false)=>{
   const rect=await field('blockDialog').boundingBox();
   assert(rect.x>3||rect.y>3);
   if(touch)await page.touchscreen.tap(2,2);else await page.mouse.click(2,2);
   await page.waitForFunction(()=>!document.querySelector('#blockDialog').open&&!document.querySelector('#blockFields').children.length);
  };
  const pot=(id,value)=>field(id).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));},value);
  await ready();
  assert(await field('playCircuitSlot').locator('#topology').isVisible());
  assert(!(await field('bandSelect').isVisible()));
  assert.equal(await field('topology').inputValue(),'feedback');
  await field('dockSample').click();await page.locator('[data-sample="sine"]').click();await ready();
  await field('topology').selectOption('passive');await ready();
  assert.equal(await field('preset').inputValue(),'');
  assert.equal(await field('rf').inputValue(),'22000');
  await field('viewBench').click();
  assert.match(await block('layout',0).innerText(),/受動/);
  await field('viewPedal').click();await field('preset').selectOption('od');await ready();
  assert.equal(await field('topology').inputValue(),'feedback');
  console.log('PASS PLAY topology and presets share BUILD settings');
  await field('viewBench').click();
  await block('feedback',0).click();
  assert(await field('blockDialog').locator('#rf').isVisible());
  await field('rf').fill('47000');await field('blockTitle').click();
  const title=await field('blockTitle').boundingBox();
  await page.mouse.move(title.x+2,title.y+2);await page.mouse.down();await page.mouse.move(2,2);await page.mouse.up();
  assert(await field('blockDialog').isVisible());
  await outside();assert.match(await block('feedback',0).innerText(),/47.00 kΩ/);
  assert(await block('feedback',0).evaluate(el=>el===document.activeElement));
  await block('pos',0).click();
  await field('blockDialog').locator('[data-add="pos"]').click();
  await field('blockDialog').locator('[data-type="pos:1"]').selectOption('red');
  assert(!(await field('blockDialog').locator('#branch-neg').isVisible()));
  await outside(true);assert.match(await block('pos',0).innerText(),/TLHR4400/);
  await block('layout',0).click();await field('topology').selectOption('post');await close();
  assert(await block('resistor',0).isVisible());assert.match(await block('pos',0).locator('xpath=../..').innerText(),/増幅後/);
  await block('route').click();await field('routing').selectOption('multi');await field('splitLo').fill('360');await close();
  assert.equal(await page.locator('#overviewBands article').count(),3);
  await block('pre',1).click();await field('preTone').selectOption('lp');await field('preR').fill('8200');await close();
  assert.match(await block('pre',1).innerText(),/8.20 kΩ/);
  assert.doesNotMatch(await block('pre',2).innerText(),/8.20 kΩ/);
  await block('mix',2).click();await field('bandMute').check();await close();
  assert.match(await block('mix',2).innerText(),/ミュート/);
  await field('viewPedal').click();await ready();await field('bandSelect').selectOption('1');
  assert.equal(await field('topology').inputValue(),'feedback');
  await field('topology').selectOption('amp');await ready();
  await field('bandSelect').selectOption('2');assert.equal(await field('topology').inputValue(),'post');
  await field('viewBench').click();assert.match(await block('layout',1).innerText(),/増幅のみ/);
  assert.match(await block('layout',2).innerText(),/後段クリップ/);
  console.log('PASS backdrop mouse/touch, focus return, independent PLAY band editing');
  for(const [w,h] of [[320,568],[411,900],[844,390],[1280,800]]){
   await page.setViewportSize({width:w,height:h});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await block('pre',1).click();assert(await field('preR').isVisible());await close();
  }
  await block('route').click();await field('routing').selectOption('single');await close();
  assert.match(await block('feedback',0).innerText(),/47.00 kΩ/);
  console.log('PASS block editing, routing, independent bands, mixed diodes and responsive layouts');

  // A constant input reveals a one-sample jump or a silent gap anywhere in the handover.
  const rate=48000,wav=Buffer.from(core.wav([new Float32Array(rate*2).fill(.018)],rate,'float').buffer);
  await block('layout',0).click();await field('preset').selectOption('od');await close();
  await block('source').click();
  await field('file').setInputFiles({name:'steady.wav',mimeType:'audio/wav',buffer:wav});
  await ready();await close();await field('viewPedal').click();await ready();
  if(await field('pedalOnText').innerText()==='BYPASS')await field('pedalStomp').click();
  assert.equal(await field('pedalOnText').innerText(),'EFFECT ON');
  await field('pedalPlay').click();await page.waitForFunction(()=>window.outputs.length>0);
  await page.evaluate(async()=>{
   const body=`class Tap extends AudioWorkletProcessor{process(inputs){const a=inputs[0][0];if(a)this.port.postMessage({time:currentTime,data:a.slice()});return true;}}registerProcessor('pcm-tap',Tap);`;
   const url=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
   try{await testAudio.audioWorklet.addModule(url);}finally{URL.revokeObjectURL(url);}
   const tap=new AudioWorkletNode(testAudio,'pcm-tap');
   // A silent output keeps the input tap active without mixing it back into the audible signal.
   const sink=testAudio.createGain();sink.gain.value=0;sink.connect(testAudio.destination);
   outputs[0].connect(tap);tap.connect(sink);window.tap=tap;window.pcm=[];
   tap.port.onmessage=e=>pcm.push(e.data);
  });
  await page.waitForTimeout(180);
  await pot('potDrive',86);await ready();await page.waitForTimeout(300);
  const measured=await page.evaluate(()=>{
   const first=starts[0],next=starts[3],rate=testAudio.sampleRate;
   const begin=next.when-.025,end=next.when+.15;
   let min=Infinity,max=-Infinity,step=0,prev,count=0;
   for(const chunk of pcm)for(let i=0;i<chunk.data.length;i++){
    const t=chunk.time+i/rate;if(t<begin||t>end)continue;
    const x=chunk.data[i];min=Math.min(min,x);max=Math.max(max,x);if(prev!=null)step=Math.max(step,Math.abs(prev-x));prev=x;count++;
   }
   const phase=((first.offset+next.when-first.when)%2+2)%2;
   return {min,max,step,count,expected:(end-begin)*rate,phaseError:Math.abs(next.offset-phase)};
  });
  assert(measured.count>measured.expected-140 && measured.min>.01 && measured.max-measured.min>.025 &&
   measured.step<.005 && measured.phaseError<1/48000,JSON.stringify(measured));
  console.log('PASS rendered audio handover',measured);
  const startsBefore=await page.evaluate(()=>starts.length);
  await field('topology').selectOption('post');await ready();
  assert.equal(await field('pedalPlay').innerText(),'一時停止');
  await page.waitForFunction(n=>starts.length>n,startsBefore);
  const jump=await page.evaluate(()=>{
   const first=starts[0],last=starts.at(-1);
   return Math.abs(last.offset-((first.offset+last.when-first.when)%2));
  });
  assert(jump<1/48000,'playback position jumped on circuit change');
  await field('preset').selectOption('od');await ready();
  await pot('potLevel',0);await page.waitForTimeout(330);
  assert(await page.evaluate(()=>Math.abs(pcm.at(-1).data[0])<.0001));
  await pot('potLevel',100);await page.waitForTimeout(250);
  assert(await page.evaluate(()=>pcm.at(-1).data[0]>.01));
  await page.evaluate(()=>{
   const set=(id,v)=>{const x=document.getElementById(id);x.value=v;x.dispatchEvent(new Event('input'));x.dispatchEvent(new Event('change'));};
   set('potDrive',45);set('potDrive',63);set('potTone',32);set('potLevel',44);
  });
  await ready();await page.waitForTimeout(200);
  assert.equal(await field('pedalPlay').innerText(),'一時停止');
  await field('viewBench').click();await page.locator('[data-build-page="save"]').click();
  const saving=page.waitForEvent('download');await field('saveReport').click();
  const report=JSON.parse(require('node:fs').readFileSync(await (await saving).path(),'utf8'));
  assert.equal(report.params.pedal.drive,63);assert.equal(report.params.pedal.tone,32);assert.equal(report.params.pedal.level,44);
  await field('viewPedal').click();await ready();
  await pot('potDrive',58);await field('pedalStop').click();await ready();
  assert.equal(await field('pedalPlay').innerText(),'再生');assert.equal(Number(await field('pedalSeek').inputValue()),0);
  assert.deepEqual(errors,[]);console.log('PASS latest knobs, saved values and stop during update');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
