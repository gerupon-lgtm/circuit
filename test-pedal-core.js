const C=require('./core'),assert=require('node:assert/strict');
for(const [dry,wet] of [[{rms:.1,peak:.8},{rms:4,peak:16}],[{rms:.2,peak:1.4},{rms:.05,peak:1.1}]]){
 const m=C.bypassMatch(dry,wet);
 assert(m.matched&&m.dryGain===wet.rms/dry.rms&&m.wetGain===1);
 assert(Math.abs(dry.rms*m.dryGain-wet.rms*m.wetGain)<1e-12);
 assert(Math.max(dry.peak*m.dryGain,wet.peak*m.wetGain)*m.safe<=.98000000001);
}
// A low-crest-factor effect fits at its intended level; a spiky bypass can set the ceiling.
const room=C.bypassMatch({rms:.1,peak:.2},{rms:.3,peak:.5});
assert(Math.abs(room.dryGain-3)<1e-12&&room.safe===1);
const transients=C.bypassMatch({rms:.05,peak:.65},{rms:4,peak:7});
assert.equal(transients.safe,.98/(.65*80));
const effectPeak=C.bypassMatch({rms:.2,peak:.3},{rms:.1,peak:2});
assert.equal(effectPeak.safe,.98/2);
const silent={rms:0,peak:0},active={rms:.1,peak:.8};
for(const [dry,wet] of [[silent,silent],[silent,active],[active,silent]]){
 assert.deepEqual(C.bypassMatch(dry,wet),{dryGain:1,wetGain:1,safe:1,matched:false});
}
console.log('PASS constant audition gains for loud, quiet and silent effects');
const stage={level:50,levelCurve:'A',levelPot:100000,levelSeries:680000};
const near=(a,b)=>assert(Math.abs(a-b)<1e-9, a+' vs '+b);
near(C.outputGain(stage),.1/7.8);
near(C.outputGain({...stage,levelCurve:'B'}),.5/7.8);
for(const levelCurve of ['A','B'])for(const pos of [0.01,1,20,50,99,100]){
 const p={...stage,levelCurve};
 near(C.unityPosition(p,C.outputGain(p,pos)*2,2),pos);
}
assert.equal(C.unityPosition(stage,0,2),null);
assert.equal(C.unityPosition(stage,1,0),null);
assert.equal(C.unityPosition(stage,1,2),null);
// Run the same take at two input levels and compare RMS-normalized output shapes.
(async()=>{
 const fs=require('node:fs'),p=require('./sounds').create('rat',0);
 const bytes=fs.readFileSync(__dirname+'/samples/guitar-2.wav');
 const take=C.parseWav(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 const strong=take.ch,soft=strong.map(a=>Float32Array.from(a,v=>v/4));
 const base={enabled:true,drive:50,tone:50,level:100};
 const render=(ch,pedal)=>C.processAudio(ch,{...p,pedal},undefined,undefined,take.rate);
 const a=await render(strong,base),b=await render(soft,base),c=await render(strong,{...base,...stage});
 const sa=C.stats(a.B),sb=C.stats(b.B);
 assert(sa.rms/sb.rms<3.95);
 assert(a.B[0].some((v,i)=>Math.abs(v/sa.rms-b.B[0][i]/sb.rms)>.1));
 assert.deepEqual(c.pedalRaw.B,a.pedalRaw.B);
 near(C.stats(c.B).rms/sa.rms,C.outputGain(stage));
 const trimmed=await C.processAudio(strong,{...p,inputGainDb:20*Math.log10(.25),pedal:base},undefined,undefined,take.rate);
 assert.deepEqual(trimmed.dry,soft);
 assert.deepEqual(trimmed.B,b.B);
 const boost={...base,outputBoostDb:12};
 const boosted=await render(strong,boost);
 assert.deepEqual(boosted.pedalRaw.B,a.pedalRaw.B);
 assert(Math.abs(20*Math.log10(C.stats(boosted.B).rms/sa.rms)-12)<1e-6);
 near(C.unityPosition(boost,sa.rms,sa.rms),100/10**.6);
 assert(await C.processAudio(strong,{...p,inputGainDb:25}).then(()=>false,e=>/入力ゲイン/.test(e.message)));
 console.log('PASS input trim changes drive; output boost adds 12 dB after processing');
})().catch(e=>{console.error(e);process.exitCode=1;});
const cfg={...C.DEFAULTS,...C.PRESETS.od,os:1,branches:{pos:[C.part()],neg:[C.part()]}};
(async()=>{const input=C.demo('sine',440,.8,48000).ch.map(a=>a.slice(0,24000));const old=await C.processAudio(input,cfg),neutral=await C.processAudio(input,{...cfg,pedal:{enabled:true,drive:50,tone:100,level:100}});assert.deepEqual(neutral.A,old.A);assert.deepEqual(neutral.B,old.B);console.log('PASS neutral pots exact legacy output');const p={...cfg,pedal:{enabled:true,drive:80,tone:100,level:100}};const driven=await C.processAudio(input,p);assert(Math.abs(driven.effective.rf-22000*10**.6)<1e-8);assert(C.stats(driven.B).rms>C.stats(neutral.B).rms);console.log('PASS DRIVE resistance changes audio');const tone=await C.processAudio(input,{...p,pedal:{...p.pedal,tone:0}});assert(C.stats(tone.B).rms<C.stats(driven.B).rms);assert(C.pedalToneR(0)===100000&&C.pedalToneR(100)===0);console.log('PASS TONE RC');const level=await C.processAudio(input,{...p,pedal:{...p.pedal,level:25}});assert(Math.abs(C.stats(level.B).rms/C.stats(driven.B).rms-.25)<1e-8);assert.deepEqual(level.pedalRaw.B,driven.B);assert(C.pedalScale(level.pedalRaw.B,0)[0].every(x=>x===0));console.log('PASS LEVEL exact scaling, cached raw output');const s=C.demo('clav-long',165,.8,48000,1),t=C.demo('clav-long',165,.8,48000,1);assert.equal(s.ch[0].length,23*48000);assert.deepEqual(s.ch,t.ch);assert(s.notes.length>50&&s.notes.some(n=>n.frequency<100));assert(Math.abs(C.stats(s.ch).peak-.8)<1e-6);const a=C.demo('clav',165,.8,48000,1);assert.equal(a.ch[0].length,235200);console.log('PASS deterministic 23s phrase, original short retained');const bands=[0,1,2].map(()=>({...cfg,mixDb:0,delayMs:0,bypass:true}));const q={...p,bands,splitLo:250,splitHi:2000};const multi=await C.processAudio(input,q);assert(multi.B[0].every((x,i)=>Math.abs(x-input[0][i])<1e-6));console.log('PASS multiband all bypass with neutral tone/level');})().catch(e=>{console.error(e);process.exitCode=1});

// The output cabinet is shared by A/B and bypass, with a fresh state for each
// channel. On X100 it replaces the built-in filter and applies once after mix.
(async()=>{
 const sounds=require('./sounds'),rate=32000;
 const sine=hz=>Float32Array.from({length:4096},(_,i)=>.12*Math.sin(2*Math.PI*hz*i/rate));
 const input=[sine(220),new Float32Array(4096)];
 const x100={...sounds.create('x100',0),os:1};
 const render=(ch,params)=>C.processAudio(ch,params,undefined,undefined,rate);
 const legacy=await render(input,x100);
 const off=await render(input,{...x100,cabinet:false});
 assert.deepEqual(off.B,legacy.B);
 const on=await render(input,{...x100,cabinet:true});
 assert.notDeepEqual(on.B,off.B);
 assert(on.B[1].every(x=>x===0));
 assert.equal(on.B[0].length,input[0].length);
 const pad={...cfg,topology:'passive',drive:0,vfs:.1};
 const unfiltered=await render(input,{...x100,skipInternalCabinet:true});
 const filteredAfter=await render(unfiltered.B,{...pad,cabinet:true});
 assert.deepEqual(on.B,filteredAfter.dry);
 const highs=await render([sine(6000)],{...pad,cabinet:true});
 const upperTreble=await render([sine(9000)],{...pad,cabinet:true});
 assert(C.stats(upperTreble.dry).rms<C.stats(on.dry).rms*.5);
 const closed=await render(input,{...x100,cabinet:'closed412'});
 const open=await render(input,{...x100,cabinet:'open112'});
 assert.deepEqual(closed.B,on.B);
 assert.notDeepEqual(closed.B,open.B);
 const openHighs=await render([sine(6000)],{...pad,cabinet:'open112'});
 assert(C.stats(openHighs.dry).rms>C.stats(highs.dry).rms);
 assert(C.stats(open.dry).rms<C.stats(closed.dry).rms);

 const mix={...sounds.create('multi',0),bands:[0,1,2].map(()=>({...cfg,bypass:true,mixDb:0,delayMs:0})),cabinet:true};
 const allBypassed=await render(input,mix);
 assert.deepEqual(allBypassed.dry,on.dry);
 assert(allBypassed.B[0].every((x,i)=>Math.abs(x-on.dry[0][i])<1e-7));
 const pedal={enabled:true,drive:50,tone:100,level:25,outputBoostDb:6};
 const level=await render(input,{...x100,cabinet:true,pedal});
 assert.deepEqual(level.B,C.pedalScale(level.pedalRaw.B,100*C.outputGain(pedal)));
 assert(C.stats(input).peak>.11);
 console.log('PASS shared cabinet on bypass and A/B, X100 substitution, stereo, 3-band mix and output levels');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Published curves provide different reference shapes while sharing 1 kHz gain.
(async()=>{
 const models=Object.keys(C.CABINET_REFERENCES);
 const response=async(name,hz,rate=48000,cabinetClarity=false)=>{
  const input=Float32Array.from({length:rate/5},(_,i)=>.1*Math.sin(2*Math.PI*hz*i/rate));
  const result=await C.processAudio([input,new Float32Array(input.length)],{...cfg,cabinet:name,cabinetClarity},undefined,undefined,rate);
  assert.equal(result.dry[0].length,input.length);
  assert(result.dry[0].every(Number.isFinite));
  assert(result.dry[1].every(sample=>sample===0));
  const start=rate/10;
  return 20*Math.log10(C.stats([result.dry[0].slice(start)]).rms/C.stats([input.slice(start)]).rms);
 };
 const shapes=await Promise.all(models.map(async name=>{
  const values=await Promise.all([response(name,90),response(name,400),response(name,3000),response(name,6000)]);
  for(const rate of [8000,32000,48000,192000])assert(Math.abs(await response(name,1000,rate))<.01,name);
  return [name,values];
 }));
 const curves=Object.fromEntries(shapes);
 assert.equal(new Set(shapes.map(([,curve])=>curve.map(db=>db.toFixed(1)).join('/'))).size,models.length);
 assert(curves.condor[1]<curves.bulldog[1]-6,'Condor valley near 400 Hz');
 assert(curves.condor[3]<curves.bulldog[3]-4,'Condor sharper upper slope');
 assert(curves.redbox[0]<curves.triamp[0]-6,'Red Box removes more low end');
 const redBoxChange=async hz=>(await response('redbox',hz,32000,true))-(await response('redbox',hz,32000));
 assert(Math.abs(await redBoxChange(165))<.5,'Red Box clarity retains low-end response');
 assert(await redBoxChange(5300)>4,'Red Box clarity gives a broad high-frequency lift');
 for(const cabinet of ['closed412','open112',...models]) {
  assert.notEqual(await response(cabinet,6200,32000),await response(cabinet,6200,32000,true),cabinet);
 }
 assert(curves.multicab[2]>curves.jmp1[2]+4,'Multicab upper-mid peak');
 console.log('PASS distinct cabinet responses, Red Box clarity boost, sample-rate normalization and stereo isolation');
})().catch(e=>{console.error(e);process.exitCode=1;});
