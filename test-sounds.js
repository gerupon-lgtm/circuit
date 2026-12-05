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
 assert.equal(total,25);
 const rat=sounds.create('rat',0);
 const edited={...rat,rf:40000,pedal:{enabled:true,drive:50,tone:50,level:100}};
 assert(draw.create(core,edited).parts.some(p=>p.value==='40 kOhm'));
 for(const drive of [0,50,100]){
  const e=core.pedalEffective({...edited,pedal:{...edited.pedal,drive}});
  assert.equal(Math.round(e.rf),drive===0?100:drive===50?40000:100000);
 }
 console.log('PASS '+total+' distinct rendered factory sounds, part IDs, PDF offsets, DXF units and RAT pot range');
})().catch(e=>{console.error(e);process.exitCode=1;});
