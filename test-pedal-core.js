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
const cfg={...C.DEFAULTS,...C.PRESETS.od,os:1,branches:{pos:[C.part()],neg:[C.part()]}};
(async()=>{const input=C.demo('sine',440,.8,48000).ch.map(a=>a.slice(0,24000));const old=await C.processAudio(input,cfg),neutral=await C.processAudio(input,{...cfg,pedal:{enabled:true,drive:50,tone:100,level:100}});assert.deepEqual(neutral.A,old.A);assert.deepEqual(neutral.B,old.B);console.log('PASS neutral pots exact legacy output');const p={...cfg,pedal:{enabled:true,drive:80,tone:100,level:100}};const driven=await C.processAudio(input,p);assert(Math.abs(driven.effective.rf-22000*10**.6)<1e-8);assert(C.stats(driven.B).rms>C.stats(neutral.B).rms);console.log('PASS DRIVE resistance changes audio');const tone=await C.processAudio(input,{...p,pedal:{...p.pedal,tone:0}});assert(C.stats(tone.B).rms<C.stats(driven.B).rms);assert(C.pedalToneR(0)===100000&&C.pedalToneR(100)===0);console.log('PASS TONE RC');const level=await C.processAudio(input,{...p,pedal:{...p.pedal,level:25}});assert(Math.abs(C.stats(level.B).rms/C.stats(driven.B).rms-.25)<1e-8);assert.deepEqual(level.pedalRaw.B,driven.B);assert(C.pedalScale(level.pedalRaw.B,0)[0].every(x=>x===0));console.log('PASS LEVEL exact scaling, cached raw output');const s=C.demo('clav-long',165,.8,48000,1),t=C.demo('clav-long',165,.8,48000,1);assert.equal(s.ch[0].length,23*48000);assert.deepEqual(s.ch,t.ch);assert(s.notes.length>50&&s.notes.some(n=>n.frequency<100));assert(Math.abs(C.stats(s.ch).peak-.8)<1e-6);const a=C.demo('clav',165,.8,48000,1);assert.equal(a.ch[0].length,235200);console.log('PASS deterministic 23s phrase, original short retained');const bands=[0,1,2].map(()=>({...cfg,mixDb:0,delayMs:0,bypass:true}));const q={...p,bands,splitLo:250,splitHi:2000};const multi=await C.processAudio(input,q);assert(multi.B[0].every((x,i)=>Math.abs(x-input[0][i])<1e-6));console.log('PASS multiband all bypass with neutral tone/level');})().catch(e=>{console.error(e);process.exitCode=1});
