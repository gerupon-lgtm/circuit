'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:760},hasTouch:true});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));page.setDefaultTimeout(45000);
  await page.route('https://circuit.test/',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:fs.readFileSync(__dirname+'/index.html')}));
  await page.addInitScript(()=>{
   window.probes=[];
   window.renders=[];
   Object.defineProperty(window,'DiodeCore',{configurable:true,set(core){
    const process=core.processAudio;
    core.processAudio=async (...args)=>{
     const render={gain:args[1].inputGainDb,drive:args[1].pedal?.drive,state:'running'};
     renders.push(render);
     try{
      const result=await process(...args);
      render.state='completed';
      return result;
     }catch(error){render.state='aborted';throw error;}
    };
    Object.defineProperty(window,'DiodeCore',{value:core,configurable:true});
   }});
   const connect=AudioBufferSourceNode.prototype.connect;
   AudioBufferSourceNode.prototype.connect=function(gain,...args){
    window.probes.push({source:this,gain});return connect.call(this,gain,...args);
   };
  });
  await page.goto('https://circuit.test/');
  const ready=()=>page.waitForFunction(()=>document.querySelector('#status').textContent.startsWith('処理完了')&&!document.querySelector('#dockSample').disabled);
  const id=s=>page.locator('#'+s);
  await ready();
  assert.equal(await id('pedalSample').inputValue(),'guitar-3');
  assert.match(await id('info').innerText(),/ピッキングの輪郭.*9\.410 s/);
  assert.equal(await id('preset').inputValue(),'ts9');
  assert.equal(await id('playSupply').inputValue(),'9');
  assert.equal(await id('potDrive').inputValue(),'73');
  assert.equal(await id('potTone').inputValue(),'92');
  assert.equal(await id('potLevel').inputValue(),'100');
  assert.match(await id('mapDrive').innerText(),/335\.00 kΩ/);
  assert.equal(await id('pedalOnText').innerText(),'EFFECT ON');
  assert.equal(await id('pedalPlay').innerText(),'再生');
  assert.equal(await id('cabinetToggle').innerText(),'キャビ OFF');
  assert.match(await id('cabinetType').innerText(),/開放1×12風\s+抜け重視/);
  await id('preset').selectOption('od');await ready();
  for(const [width,height] of [[320,480],[390,760],[640,280],[844,390],[1320,1000]]){
   await page.setViewportSize({width,height});
   const states=await page.evaluate(()=>{
    const button=document.getElementById('pedalStomp');
    function measure(){
     const led=document.getElementById('pedalLed'),label=document.getElementById('pedalOnText');
     const position=node=>{const {x,y}=node.getBoundingClientRect();return {x,y};};
     return {led:position(led),label:position(label),lit:led.classList.contains('on'),text:label.textContent};
    }
    const on=measure();button.click();const off=measure();button.click();
    return {on,off};
   });
   assert.deepEqual(states.on.led,states.off.led);
   assert.deepEqual(states.on.label,states.off.label);
   assert.equal(states.on.lit,true);assert.equal(states.on.text,'EFFECT ON');
   assert.equal(states.off.lit,false);assert.equal(states.off.text,'BYPASS');
   const reset=await id('pedalReset').boundingBox(),dock=await id('dock').boundingBox();
   assert(reset&&reset.height>=44&&reset.y>=0&&reset.y+reset.height<=dock.y,`reset on ${width}×${height}`);
  }
  await page.setViewportSize({width:390,height:760});
  await id('pedalSample').selectOption('guitar-3');await ready();
  assert.match(await id('info').innerText(),/ピッキングの輪郭/);
  const doubleTap=async name=>{
   const target=id(name);
   await target.scrollIntoViewIfNeeded();
   const {x,y,width,height}=await target.boundingBox();
   const tap=()=>page.touchscreen.tap(x+width/2,y+height/2);
   await tap();await tap();
  };
  async function setRange(name,value){
   await id(name).fill(String(value));
   await id(name).dispatchEvent('change');
   await ready();
  }
  await setRange('inputGain',-12);
  await doubleTap('inputGainReadout');await ready();
  assert.equal(await id('inputGain').inputValue(),'0');
  await setRange('inputGain',6);
  await id('inputGainLabel').dblclick();await ready();
  assert.equal(await id('inputGain').inputValue(),'0');
  const rendersBefore=await page.evaluate(()=>renders.length);
  await page.evaluate(async ()=>{
   const gain=document.getElementById('inputGain'),drive=document.getElementById('potDrive');
   const edit=(control,value)=>{
    control.value=String(value);
    control.dispatchEvent(new Event('input'));
    control.dispatchEvent(new Event('change'));
   };
   edit(gain,6);
   await new Promise(resolve=>setTimeout(resolve,100));
   edit(drive,61);
   await new Promise(resolve=>setTimeout(resolve,100));
   edit(gain,12);
  });
  assert.equal(await page.evaluate(()=>renders.length),rendersBefore);
  await ready();
  assert.deepEqual(await page.evaluate(start=>renders.slice(start),rendersBefore),[{gain:12,drive:61,state:'completed'}]);
  await id('potDrive').dispatchEvent('change');
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>renders.length),rendersBefore+1);
  const beforeReset=await page.evaluate(()=>renders.length);
  await id('inputGain').fill('18');
  await page.waitForFunction(start=>renders.length===start+1&&renders.at(-1).state==='running',beforeReset);
  await id('inputGainReset').evaluate(button=>button.click());
  await ready();
  assert.deepEqual(await page.evaluate(start=>renders.slice(start),beforeReset),[
   {gain:18,drive:61,state:'aborted'},{gain:0,drive:61,state:'completed'}
  ]);
  assert.equal(await id('inputGain').inputValue(),'0');
  assert.equal(await id('inputGainReadout').innerText(),'0 dB');
  await id('outputBoost').selectOption('6');
  await doubleTap('outputBoostTitle');
  assert.equal(await id('outputBoost').inputValue(),'0');
  await setRange('potDrive',60);
  const dial=id('dialDrive');
  const {x,y,width,height}=await dial.boundingBox();
  const cx=x+width/2,cy=y+height/2;
  await page.mouse.move(cx,cy);
  await page.mouse.down();
  await page.mouse.move(cx,cy-16);
  await page.mouse.move(cx,cy);
  await page.mouse.up();
  await dial.click();
  assert.equal(await id('potDrive').inputValue(),'60');
  await page.waitForTimeout(360);
  await id('dialDrive').dblclick();await ready();
  assert.equal(await id('potDrive').inputValue(),'50');
  await setRange('potLevel',40);
  await doubleTap('dialLevel');
  assert.equal(await id('potLevel').inputValue(),'100');
  await id('preset').selectOption('ts9');await ready();
  assert.equal(await id('potTone').inputValue(),'92');
  await setRange('potTone',85);
  await setRange('potDrive',63);
  await setRange('potLevel',72);
  await page.locator('[data-sounds]:visible').first().click();
  await id('soundList').getByRole('button',{name:/軽いドライブ/}).click();await ready();
  assert.equal(await id('rf').inputValue(),'61000');
  assert.equal(await id('potTone').inputValue(),'85');
  assert.equal(await id('potDrive').inputValue(),'63');
  assert.equal(await id('potLevel').inputValue(),'72');
  await setRange('potTone',100);
  await id('preset').selectOption('od');await ready();
  await id('preset').selectOption('ts9');await ready();
  assert.equal(await id('potTone').inputValue(),'100');
  await id('pedalReset').tap();
  assert.equal(await id('potTone').inputValue(),'100');
  await id('pedalReset').dblclick();await ready();
  assert.equal(await id('potTone').inputValue(),'92');
  assert.equal(await id('potDrive').inputValue(),'73');
  assert.equal(await id('potLevel').inputValue(),'100');
  await setRange('potTone',75);
  await id('readTone').tap();
  assert.equal(await id('potTone').inputValue(),'75');
  await doubleTap('readTone');await ready();
  assert.equal(await id('potTone').inputValue(),'92');
  await id('openDiagram').click();await id('diagramModel').click();await id('sheetTabs').getByRole('button',{name:'TSトーン段'}).click();
  assert.match(await id('diagramPaper').innerText(),/20 kOhm C/);await page.keyboard.press('Escape');
  await id('viewBench').click();
  await page.locator('button[data-block=tsFilter]').click();
  await id('tsTaper').selectOption('B');
  await id('blockDone').click();
  await id('viewPedal').click();await ready();
  assert.match(await id('mapTone').innerText(),/TS TONE B/);
  await id('preset').selectOption('wah');await ready();
  assert.equal(await page.locator('label[for=potDrive]').innerText(),'SENSE');
  await page.locator('[data-sounds]:visible').first().click();
  await id('soundList').getByRole('button',{name:/ベース向けLED/}).click();await ready();
  assert.equal(await id('wahCap').inputValue(),'10');
  await id('openDiagram').click();
  assert.equal(await id('diagramHardware').getAttribute('aria-pressed'),'true');
  assert.match(await id('diagramPaper').innerText(),/Auto wah \/ 9 V DIY schematic/);
  await id('sheetTabs').getByRole('button',{name:'ワウ回路図',exact:true}).click();
  assert.match(await id('diagramPaper').innerText(),/Bridged-T/);
  await id('sheetTabs').getByRole('button',{name:'ジャック・スイッチ'}).click();
  assert.match(await id('diagramPaper').innerText(),/BAT_MINUS/);
  await id('partsDetails').locator('summary').click();
  assert.match(await id('partsRows').innerText(),/2 G = WAH_GATE/);
  for(const [button,magic] of [['exportPdf','DIY wiring reference'],['exportDxf','BAT_MINUS']]){
   const download=page.waitForEvent('download');await id(button).click();const file=await download;
   assert.match(file.suggestedFilename(),/wah-DIY-9V/);
   assert(fs.readFileSync(await file.path(),'utf8').includes(magic));
  }
  await page.keyboard.press('Escape');
  await id('viewBench').click();await page.locator('button[data-block=wahFilter]').click();
  await id('wahCap').fill('15');await id('blockDone').click();
  await id('openOverviewDiagram').click();await id('diagramModel').click();await id('partsDetails').locator('summary').click();
  assert.match(await id('partsRows').innerText(),/15 nF/);assert.match(await id('partsRows').innerText(),/TLHR4400/);
  await page.keyboard.press('Escape');await id('viewPedal').click();await ready();

  await id('preset').selectOption('rat');await ready();
  await id('viewBench').click();await page.locator('button[data-block=output]').click();
  assert.match(await id('unityReadout').innerText(),/LEVEL は 0\.125/);
  await id('levelCurve').selectOption('A');await id('levelSeries').selectOption('680000');
  assert.match(await id('unityReadout').innerText(),/LEVEL は 4\.9/);
  await id('useUnity').click();
  const position=+(await id('buildLevel').inputValue());
  assert(position>4.9&&position<5);
  async function audible(button,index){
   await id(button).click();await page.waitForTimeout(350);
   return page.evaluate(index=>{
    const {source,gain}=probes.slice(-3)[index];
    const pcm=source.buffer.getChannelData(0);
    return Math.sqrt(pcm.reduce((s,x)=>s+x*x,0)/pcm.length)*gain.gain.value;
   },index);
  }
  const dry=await audible('outputDry',0),wet=await audible('outputWet',2);
  assert(dry>0&&Math.abs(20*Math.log10(wet/dry))<.01);
  await id('buildLevel').fill('10');await id('buildLevel').press('Tab');
  const maxWet=await audible('outputWet',2),maxDry=await audible('outputDry',0);
  assert(20*Math.log10(maxWet/maxDry)>19);
  await id('outputStop').click();await id('blockDone').click();
  await id('openOverviewDiagram').click();await id('diagramModel').click();await id('partsDetails').locator('summary').click();
  assert.match(await id('partsRows').innerText(),/680 kOhm/);
  assert.match(await id('partsRows').innerText(),/100 kOhm A/);
  await page.keyboard.press('Escape');
  await id('viewPedal').click();assert(await id('pedalMatch').isChecked());
  // Parts are still applied, and PLAY still matches at full LEVEL.
  await id('pedalPlay').click();await page.waitForTimeout(330);
  if(await id('pedalStomp').getAttribute('aria-pressed')==='true')await id('pedalStomp').click();
  const readLevel=async i=>page.evaluate(i=>{
   const {source,gain}=probes.slice(-3)[i],v=source.buffer.getChannelData(0);
   return Math.sqrt(v.reduce((s,x)=>s+x*x,0)/v.length)*gain.gain.value;
  },i);
  await page.waitForTimeout(300);const matchedDry=await readLevel(0);
  await id('pedalStomp').click();await page.waitForTimeout(300);
  assert(Math.abs(20*Math.log10(await readLevel(2)/matchedDry))<.02);
  await id('potLevel').fill('20');await id('potLevel').dispatchEvent('change');
  await page.waitForTimeout(300);const beforeBoost=await readLevel(2);
  const beforeBoostSources=await page.evaluate(()=>probes.length);
  await id('outputBoost').selectOption('6');await page.waitForTimeout(300);
  assert(Math.abs(20*Math.log10((await readLevel(2))/beforeBoost)-6)<.02);
  assert.equal(await page.evaluate(()=>probes.length),beforeBoostSources);
  await id('pedalStomp').click();await page.waitForTimeout(300);
  assert(Math.abs(20*Math.log10((await readLevel(0))/matchedDry))<.02);
  await id('pedalMatch').uncheck();await page.waitForTimeout(300);
  const beforeTrim=await readLevel(0);
  await id('inputGain').fill('-12');await id('inputGain').dispatchEvent('change');await ready();
  await page.waitForTimeout(300);
  assert.equal(await id('pedalPlay').innerText(),'一時停止');
  assert(Math.abs(20*Math.log10((await readLevel(0))/beforeTrim)+12)<.02);
  await id('viewBench').click();await page.locator('button[data-block=source]').click();
  assert.equal(await id('inputGain').inputValue(),'-12');
  await id('inputGainReset').click();await ready();
  assert.equal(await id('inputGain').inputValue(),'0');await id('blockDone').click();
  await page.locator('button[data-block=output]').click();
  assert.equal(await id('outputBoost').inputValue(),'6');await id('blockDone').click();
  await id('viewPedal').click();await id('inputGain').fill('0');await id('inputGain').dispatchEvent('change');await ready();
  await id('outputBoost').selectOption('0');
  await id('pedalStop').click();
  await id('dockSample').click();await page.locator('[data-sample-group="signal"]').click();await page.locator('[data-sample="sine"]').click();await ready();
  await id('preset').selectOption('rat');await ready();
  assert.equal(await id('rf').inputValue(),'33000');
  await id('potTone').fill('80');await id('potTone').dispatchEvent('change');await ready();
  await id('pedalReset').dblclick();await ready();assert.equal(await id('potTone').inputValue(),'50');
  await id('openDiagram').click();await id('diagramModel').click();await id('partsDetails').locator('summary').click();
  assert.match(await id('partsRows').innerText(),/33 kOhm/);
  for(const [button,magic] of [['exportPdf','%PDF'],['exportDxf','SECTION']]){
   const downloaded=page.waitForEvent('download');await id(button).click();
   const f=await downloaded;assert(fs.readFileSync(await f.path(),'utf8').includes(magic));
  }
  await page.keyboard.press('Escape');assert.equal(await id('diagramDialog').isVisible(),false);
  const sounds=()=>page.locator('[data-sounds]:visible').first().click();
  await sounds();await id('soundList').getByRole('button',{name:/クランチ/}).click();await ready();
  assert.equal(await id('rf').inputValue(),'12000');
  await id('preset').selectOption('dist');await ready();
  assert.equal(await id('rf').inputValue(),'330000');
  await id('preset').selectOption('multi');await ready();
  assert.match(await page.locator('[data-sounds]:visible').first().innerText(),/全帯域ドライブ/);
  assert.equal(await id('bandBypass').isChecked(),false);
  for(const i of ['1','2']){
   await id('bandSelect').selectOption(i);
   assert.equal(await id('topology').inputValue(),'post');
   assert.equal(await id('bandBypass').isChecked(),false);
  }
  await sounds();await id('soundFamily').selectOption({label:'3帯域ドライブ'});
  assert.deepEqual(await id('soundList').locator('strong').allTextContents(),['低音クリーン','全帯域ドライブ']);
  await id('soundList').getByRole('button',{name:/低音クリーン/}).click();await ready();
  assert.equal(await id('preset').inputValue(),'multi');
  await id('bandSelect').selectOption('0');assert.equal(await id('bandBypass').isChecked(),true);
  await id('viewBench').click();await sounds();
  assert.deepEqual(await id('soundList').locator('strong').allTextContents(),['低音クリーン','全帯域ドライブ']);
  await page.keyboard.press('Escape');await id('viewPedal').click();
  await sounds();
  await id('soundList').getByRole('button',{name:/全帯域ドライブ/}).click();await ready();
  assert.equal(await id('preset').inputValue(),'multi');
  await id('openDiagram').click();await id('diagramModel').click();assert.equal(await id('sheetTabs').locator('button').count(),5);
  await id('sheetTabs').getByRole('button',{name:'中域図'}).click();
  assert.match(await id('diagramPaper').innerText(),/MID/);
  await id('diagramZoom').click();assert.equal(await id('diagramZoom').getAttribute('aria-pressed'),'true');
  await page.touchscreen.tap(1,1);assert.equal(await id('diagramDialog').isVisible(),false);
  await id('viewBench').click();
  await page.locator('button[data-block=feedback][data-band="1"]').click();
  await id('rf').fill('41000');await id('blockDone').click();
  await id('openOverviewDiagram').click();await id('diagramModel').click();await id('partsDetails').locator('summary').click();assert.match(await id('partsRows').innerText(),/41 kOhm/);
  assert(!errors.length,errors.join('\n'));console.log('PASS mobile PLAY and BUILD, RAT, multiband editing, current values, PDF/DXF downloads and outside dismissal');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
