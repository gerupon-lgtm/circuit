'use strict';
const assert=require('node:assert/strict');
const core=require('./core'),sounds=require('./sounds'),draw=require('./schematic'),out=require('./drawing-export');
(async()=>{
 const src=[Float32Array.from({length:2200},(_,i)=>.5*Math.exp(-i/1400)*(Math.sin(i*.019)+.6*Math.sin(i*.24)+.2*Math.sin(i*1.42)))];
 let total=0;
 for(const [id,[,items]] of Object.entries(sounds.families)){
  const waves=[];
  for(let i=0;i<items.length;i++){
   const p=sounds.create(id,i),result=await core.processAudio(src,p),wave=result.B[0];
   assert(wave.every(Number.isFinite));assert(waves.every(a=>a.some((v,k)=>Math.abs(v-wave[k])>.003)));waves.push(wave);
   const doc=draw.create(core,p),pdf=out.pdf(doc),dxf=out.dxf(doc);
   assert.equal(new Set(doc.parts.map(c=>c.ref)).size,doc.parts.length);
   for(const part of doc.parts){
    assert(doc.pages.some(page=>page.shapes.some(s=>s.k==='T'&&s.s.split(' ').includes(part.ref))),part.ref);
    assert(dxf.includes(part.value));assert(pdf.includes(part.ref));
   }
   const start=Number(/startxref\n(\d+)/.exec(pdf)[1]);assert.equal(pdf.slice(start,start+4),'xref');
   assert.match(dxf,/\$INSUNITS\r\n70\r\n4/);total++;
  }
 }
 assert.equal(total,35);
 const fs=require('node:fs'),bytes=fs.readFileSync(__dirname+'/samples/guitar-3.wav');
 const take=core.parseWav(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 // Measure the sum, because the three band outputs can cancel even when each
 // band in isolation is producing a healthy signal.
 const samplesAt=(hz,rate)=>[Float32Array.from({length:Math.round(rate*.16)},(_,i)=>.025*Math.sin(i*2*Math.PI*hz/rate))];
 const rmsTail=ch=>core.stats(ch.map(a=>a.subarray(a.length/2))).rms;
 const previousFeedback=lead=>({...lead,bands:lead.bands.map((band,i)=>i===1
  ?{...band,rg:4700,cgNF:1000,cfPF:0,mixDb:-10}:band)});
 const previous=lead=>({...lead,splitLo:400,bands:previousFeedback(lead).bands.map((band,i)=>i===0
  ?{...band,mixDb:3}
  :i===2?{...band,rf:180000,mixDb:-14,preTone:'off'}:band)});
 for(const drive of [0,50,100]){
  const lead=sounds.create('multi',1);
  lead.pedal={enabled:true,drive,tone:100,level:100};
  for(const band of lead.bands)band.os=1;
  const old=previous(lead);
  for(const hz of [220,300,3500]){
   const input=samplesAt(hz,32000);
   const before=await core.processAudio(input,old,undefined,undefined,32000);
   const after=await core.processAudio(input,lead,undefined,undefined,32000);
   const ratio=rmsTail(after.B)/rmsTail(before.B);
   if(hz<1000){
    assert(ratio>1.4,'body should survive crossover recombination at '+hz+' Hz');
    assert(rmsTail(after.B)>.92*rmsTail(input),'body should not fall below input at '+hz+' Hz');
   }else assert(ratio<.62,'high-band excess should be restrained');
  }
  const effective=core.pedalEffective(lead);
  assert.equal(effective.bands[1].rf,170000+drive*1000);
  assert.equal(effective.bands[2].rf,47000);
 }
 function tailRipple(samples,rate){
  const half=Math.round(rate*.015);
  function level(time){
   const at=Math.round(time*rate);
   let sum=0;
   for(let i=at-half;i<at+half;i++)sum+=samples[i]**2;
   return 10*Math.log10(sum/(2*half));
  }
  let sum=0;
  for(let i=0;i<240;i++){
   const t=6.5+i*.01;
   sum+=(level(t)-(level(t-.2)+level(t+.2))/2)**2;
  }
  return Math.sqrt(sum/240);
 }
 for(const name of ['guitar-1','guitar-2','guitar-3','clav']){
  const bytes=name==='clav'?null:fs.readFileSync(__dirname+'/samples/'+name+'.wav');
  const src=bytes?core.parseWav(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)):core.demo('clav',165,.8,48000,1);
  const lead=sounds.create('multi',1);
  lead.pedal={enabled:true,drive:50,tone:100,level:100};
  for(const band of lead.bands)band.os=name==='guitar-3'?4:1;
  const r=await core.processAudio(src.ch,lead,undefined,undefined,src.rate);
  const mixed=r.bandMetrics.map(({B,params})=>B.rms*10**(params.mixDb/20));
  assert(r.B.every(ch=>ch.every(Number.isFinite))&&core.stats(r.B).rms>core.stats(src.ch).rms);
  assert(mixed[1]>1.25*Math.max(mixed[0],mixed[2]),name+' should retain a clear mid-band lead');
  assert(r.bandMetrics[1].imax>0&&r.bandMetrics[2].ampB.sat===0);
  if(name==='guitar-3'){
   const before=await core.processAudio(src.ch,previous(lead),undefined,undefined,src.rate);
   assert(tailRipple(r.B[0],src.rate)<tailRipple(before.B[0],src.rate));
  }
 }
 // A soft sustained note should carry harmonics, while hard picking should
 // not merely create a sudden disproportionate burst of distortion.
 const lead=sounds.create('multi',1);
 lead.pedal={enabled:true,drive:50,tone:100,level:100};
 lead.bands.forEach(band=>band.os=1);
 const heldTone=async (p,amplitude)=>{
  const rate=32000,hz=600;
  const input=[Float32Array.from({length:6400},(_,i)=>amplitude*Math.sin(i*2*Math.PI*hz/rate))];
  const processed=await core.processAudio(input,p,undefined,undefined,rate);
  return core.analyze(processed.B[0],rate,3200,hz,3200).thd;
 };
 const oldSoft=await heldTone(previousFeedback(lead),.05);
 const newSoft=await heldTone(lead,.05);
 assert(newSoft>.1&&newSoft>oldSoft*1.3);
 const oldHard=await heldTone(previousFeedback(lead),.4);
 const newHard=await heldTone(lead,.4);
 assert(newHard>.2&&newHard<oldHard*.75);
 const dist=sounds.create('dist',0);
 const testRate=32000;
 const testTone=[Float32Array.from({length:6400},(_,i)=>.14*Math.sin(2*Math.PI*800*i/testRate))];
 const distortion=async patch=>{
  const r=await core.processAudio(testTone,{...dist,os:1,...patch},undefined,undefined,testRate);
  return core.analyze(r.B[0],testRate,2000,800,4000).thd;
 };
 assert(await distortion({})>1.5*await distortion({rf:220000,cgNF:0}));
 // Compare detector response at two levels of the same recorded pick.
 function envelope(index,scale){
  const p=sounds.create('wah',index),detector=core.circuit(p,true).stepper(take.rate);
  let peak=0;
  for(const x of take.ch[0]){detector.step(x*p.vfs*scale);peak=Math.max(peak,detector.metrics().env);}
  return peak;
 }
 const si=envelope(0,1),led=envelope(1,1);
 assert(si>led && led>.1 && led>envelope(1,.25)*2);
 assert.equal(led,envelope(2,1));
 const sd=sounds.create('sd1',0);
 assert.deepEqual([sd.branches.pos.length,sd.branches.neg.length],[2,1]);
 const sdTone=async sdTone=>{
  const p={...sd,sdTone,os:1};
  const wave=[Float32Array.from({length:3200},(_,i)=>.001*Math.sin(2*Math.PI*2400*i/32000))];
  return core.stats([(await core.processAudio(wave,p,undefined,undefined,32000)).B[0].slice(1000)]).rms;
 };
 assert(await sdTone(100)>3*await sdTone(0));
 assert.equal(sounds.families.x100[1][0][0],'DIST');
 const rock=await Promise.all([1,0].map(async mode=>{
  const p={...sounds.create('x100',mode),os:1};
  const quiet=take.ch.map(wave=>Float32Array.from(wave,x=>x*.25));
  return Promise.all([quiet,take.ch].map(ch=>core.processAudio(ch,p,undefined,undefined,take.rate)));
 }));
 assert(rock[0][0].imax<1e-6 && rock[0][1].imax>1e-4);
 assert(rock[1][0].imax>1e-4 && rock[1][1].ampB.sat>rock[0][1].ampB.sat);
 const withoutCompression=await core.processAudio(take.ch,{...sounds.create('x100',1),os:1,xThreshold:1},undefined,undefined,take.rate);
 assert(core.stats(withoutCompression.B).rms>core.stats(rock[0][1].B).rms);
 const drive=sounds.create('xdrive',0);
 assert.deepEqual(drive.branches.pos,[core.part('red')]);
 const driveGain=value=>core.pedalEffective({...drive,pedal:{enabled:true,drive:value,tone:100,level:100}}).rf;
 assert.deepEqual([0,50,63,100].map(driveGain),[68000,318000,383000,568000]);
 const guitar=await core.processAudio(take.ch,{...drive,os:1},undefined,undefined,take.rate);
 const withCab=await core.processAudio(take.ch,{...drive,os:1,cabinet:'open112'},undefined,undefined,take.rate);
 assert(guitar.imax>0,'the recorded guitar should reach the LED clipper');
 assert(withCab.B[0].some((x,i)=>Math.abs(x-guitar.B[0][i])>.01));
 const filtered=async hz=>{
  const input=[Float32Array.from({length:4800},(_,i)=>.004*Math.sin(i*2*Math.PI*hz/48000))];
  const output=await core.processAudio(input,{...drive,os:1});
  return core.stats([output.B[0].subarray(2400)]).rms;
 };
 const middle=await filtered(600);
 assert(await filtered(60)<middle*.6 && await filtered(5500)<middle*.6);
 const base=sounds.create('ts9',0);
 const sine=f=>Float32Array.from({length:6400},(_,i)=>.0001*Math.sin(2*Math.PI*f*i/32000));
 const amplitude=async (f,tone,taper=base.tsTaper)=>core.stats([(await core.processAudio([sine(f)],{...base,os:1,tsTone:tone,tsTaper:taper},undefined,undefined,32000)).B[0].slice(2000)]).rms;
 assert(await amplitude(720,50)>2*await amplitude(70,50));
 assert(await amplitude(4000,100)>2*await amplitude(4000,0));
 // The selected taper affects the resistance split, with the same end stops.
 assert.equal(core.tsToneRatio({...base,tsTone:50,tsTaper:'B'}),.5);
 assert.equal(core.tsToneRatio({...base,tsTone:50,tsTaper:'C'}),.9);
 assert.equal(core.tsToneRatio({...base,tsTone:0}),0);
 assert.equal(core.tsToneRatio({...base,tsTone:100}),1);
 assert(await amplitude(3600,base.tsTone)>1.7*await amplitude(3600,50,'B'));
 const withTone=position=>core.pedalEffective({...base,pedal:{enabled:true,drive:50,tone:position,level:100}});
 for(const position of [0,50,base.tsTone,100])assert.equal(withTone(position).tsTone,position);
 const rat=sounds.create('rat',0);
 const edited={...rat,rf:40000,pedal:{enabled:true,drive:50,tone:50,level:100}};
 assert(draw.create(core,edited).parts.some(p=>p.value==='40 kOhm'));
 for(const drive of [0,50,100]){
  const e=core.pedalEffective({...edited,pedal:{...edited.pedal,drive}});
  assert.equal(Math.round(e.rf),drive===0?100:drive===50?40000:100000);
 }
 console.log('PASS '+total+' distinct rendered factory sounds, part IDs, PDF offsets, DXF units, mid lead crossover response and real takes, and RAT pot range');
})().catch(e=>{console.error(e);process.exitCode=1;});

// The real take exposes the abrupt peaks and DC shift of the previous asymmetric preset.
(async()=>{
 const fs=require('node:fs'),bytes=fs.readFileSync(__dirname+'/samples/guitar-3.wav');
 const take=core.parseWav(Uint8Array.from(bytes).buffer);
 const preset={...sounds.create('od',2),os:1,pedal:{enabled:true,drive:50,tone:100,level:100}};
 const previous={...preset,cfPF:0,postTone:'off'};
 const [before,after]=await Promise.all([previous,preset].map(p=>core.processAudio(take.ch,p,undefined,undefined,take.rate)));
 const metrics=ch=>{
  const wave=ch[0],{rms}=core.stats(ch);
  let mean=0,curvature=0;
  for(let i=0;i<wave.length;i++){
   mean+=wave[i];
   if(i>=2)curvature+=(wave[i]-2*wave[i-1]+wave[i-2])**2;
  }
  return {mean:mean/wave.length,relativeCurvature:Math.sqrt(curvature/wave.length)/rms};
 };
 const old=metrics(before.B),fixed=metrics(after.B);
 assert.deepEqual([preset.rf,...preset.branches.pos.map(d=>d.type),...preset.branches.neg.map(d=>d.type)],[120000,'si','si','ge']);
 assert(Math.abs(old.mean)>.05&&Math.abs(fixed.mean)<.0001);
 assert(fixed.relativeCurvature<old.relativeCurvature*.55);
 assert(after.imax>before.imax*.9);
 assert.equal(after.ampB.sat,0);
 const previousDrive={...preset,rg:4700,vfs:.1};
 const sd=sounds.create('sd1',0);
 const tones=[.025,.35].map(amp=>Float32Array.from({length:8192},(_,i)=>amp*Math.sin(2*Math.PI*250*i/take.rate)));
 const gain=async (settings,drive)=>{
  const p={...settings,os:1,pedal:{...preset.pedal,drive}};
  const result=await core.processAudio(tones,p,undefined,undefined,take.rate);
  assert.equal(result.ampB.sat,0);
  const gains=result.B.map((wave,i)=>core.stats([wave.slice(4096)]).rms/core.stats([tones[i].slice(4096)]).rms);
  return 20*Math.log10(gains[1]/gains[0]);
 };
 const crest=out=>{const {peak,rms}=core.stats(out.B);return peak/rms;};
 for(const drive of [50,100]){
  const [prior,now,comparison]=await Promise.all([previousDrive,preset,sd].map(p=>gain(p,drive)));
  assert(prior>0&&now<-9&&Math.abs(now-comparison)<3);
  const [a,b]=await Promise.all([previousDrive,preset].map(p=>
   core.processAudio(take.ch,{...p,pedal:{...preset.pedal,drive}},undefined,undefined,take.rate)));
  assert(crest(b)<crest(a)*.56,'peak-to-average ratio on recorded guitar at DRIVE '+drive);
 }
 console.log('PASS asymmetric OD retains clipping and smooths strong attacks at both DRIVE settings');
})().catch(error=>{console.error(error);process.exitCode=1;});
