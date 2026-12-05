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
 assert.equal(total,34);
 const fs=require('node:fs'),bytes=fs.readFileSync(__dirname+'/samples/guitar-3.wav');
 const take=core.parseWav(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 // The asymmetric mid stage generates a slow waveform offset on real picks.
 // Compare the old recipe at equal settings before playback protection.
 function peakWindowMean(samples, rate) {
  const n=Math.round(rate*.025);
  let sum=0,peak=0;
  for(let i=0;i<samples.length;i++){
   sum+=samples[i]-(i>=n?samples[i-n]:0);
   peak=Math.max(peak,Math.abs(sum/n));
  }
  return peak;
 }
 // Measure fluctuations about the local decay slope, over a sustained note.
 function tailRipple(samples,rate){
  const half=Math.round(rate*.015);
  function level(time){
   const center=Math.round(time*rate);
   let squares=0;
   for(let i=center-half;i<center+half;i++)squares+=samples[i]**2;
   return 10*Math.log10(squares/(2*half));
  }
  let sum=0;
  for(let i=0;i<240;i++){
   const t=6.5+i*.01;
   const ripple=level(t)-(level(t-.2)+level(t+.2))/2;
   sum+=ripple*ripple;
  }
  return Math.sqrt(sum/240);
 }
 for(const os of [1,4]){
  const lead=sounds.create('multi',1);
  for(const band of lead.bands)band.os=os;
  const oldBands=lead.bands.map((b,i)=>({...b,mixDb:[-5,0,-10][i],postTone:'off',cgNF:0,limit:i!==0}));
  const prior=await core.processAudio(take.ch,{...lead,bands:oldBands},undefined,undefined,take.rate);
  Object.assign(oldBands[1],{rf:330000,mixDb:4,limit:false});
  const old=await core.processAudio(take.ch,{...lead,bands:oldBands},undefined,undefined,take.rate);
  const now=await core.processAudio(take.ch,lead,undefined,undefined,take.rate);
  assert(core.stats(now.B).peak<core.stats(old.B).peak*.4);
  assert(peakWindowMean(now.B[0],take.rate)<peakWindowMean(old.B[0],take.rate)*.1);
  const mix=now.bandMetrics.map(({B,params})=>B.rms*10**(params.mixDb/20));
  assert(mix[1]>1.5*Math.max(mix[0],mix[2]));
  assert(now.bandMetrics[1].imax>0);
  assert(tailRipple(now.B[0],take.rate)<.6*tailRipple(prior.B[0],take.rate));
  const pedal={enabled:true,drive:75,tone:100,level:100};
  const reported={...lead,bands:lead.bands.map((b,i)=>({...b,rf:i===2?220000:b.rf,driveMode:'scaled'})),pedal};
  const before=await core.processAudio(take.ch,reported,undefined,undefined,take.rate);
  const updated=await core.processAudio(take.ch,{...lead,pedal},undefined,undefined,take.rate);
  assert.equal(updated.effective.bands[1].rf,245000);
  assert.equal(updated.effective.bands[2].rf,180000);
  assert(before.bandMetrics[2].ampB.sat>0);
  assert.equal(updated.bandMetrics[2].ampB.sat,0);
  assert(updated.bandMetrics[2].B.rms<.5*before.bandMetrics[2].B.rms);
  assert(tailRipple(updated.B[0],take.rate)<tailRipple(before.B[0],take.rate));
  for(const [drive,resistance] of [[0,170000],[50,220000],[100,270000]]){
   const effective=core.pedalEffective({...lead,pedal:{...pedal,drive}});
   assert.equal(effective.bands[1].rf,resistance);
   assert.equal(effective.bands[2].rf,180000);
  }
 }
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
 console.log('PASS '+total+' distinct rendered factory sounds, part IDs, PDF offsets, DXF units, mid lead offset and decay ripple, and RAT pot range');
})().catch(e=>{console.error(e);process.exitCode=1;});
