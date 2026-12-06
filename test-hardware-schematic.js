'use strict';
const assert=require('node:assert/strict');
const drawing=require('./schematic');
const hardware=require('./hardware-schematic');
const exporter=require('./drawing-export');


function verifyWiring(doc){
 const {page,pins,wires,labels}=doc.wiring();
 const key=(x,y)=>x+','+y;
 const contains=([x,y,a,b],px,py)=>x===a
  ?px===x&&py>=Math.min(y,b)&&py<=Math.max(y,b)
  :py===y&&px>=Math.min(x,a)&&px<=Math.max(x,a);
 assert.deepEqual([...pins.keys()].sort(),doc.parts.map(p=>p.ref).sort());
 const nets=new Map();
 for(const [ref,ends] of pins)for(const p of ends){
  const at=key(p.x,p.y);
  const segments=wires.get(p.net);
  assert(segments?.some(e=>contains(e,p.x,p.y)),doc.type+' open pin '+ref);
  for(const [net,other] of wires)if(net!==p.net){
   assert(!other.some(e=>contains(e,p.x,p.y)),doc.type+' wrong net at '+ref+' '+at);
  }
  const own=nets.get(p.net)??new Set();
  own.add(at);nets.set(p.net,own);
 }
 for(const [net,segments] of wires){
  const graph=new Map();
  function link(a,b){
   if(!graph.has(a))graph.set(a,[]);
   graph.get(a).push(b);
  }
  for(const [x,y,a,b] of segments){link(key(x,y),key(a,b));link(key(a,b),key(x,y));}
  for(const [at,neighbors] of graph){
   const [x,y]=at.split(',').map(Number);
   const straight=neighbors.length===2&&(neighbors.every(k=>k.split(',')[0]===String(x))
    ||neighbors.every(k=>k.split(',')[1]===String(y)));
   if(!straight)for(const [other,otherSegments] of wires)if(net!==other){
    assert(!otherSegments.some(e=>contains(e,x,y)),doc.type+' ambiguous junction '+net+' at '+at);
   }
  }
  for(const [at,label] of labels)if(label.net===net){
   assert(graph.has(at),doc.type+' floating label '+at);
   link(at,net);link(net,at);
  }
  const terminals=nets.get(net);
  const pending=[...terminals].slice(0,1),visited=new Set();
  while(pending.length){
   const next=pending.pop();
   if(visited.has(next))continue;
   visited.add(next);
   pending.push(...graph.get(next));
  }
  assert([...terminals].every(at=>visited.has(at)),doc.type+' disconnected '+net);
 }
 assert(page.shapes.every(s=>s.x>=0&&s.x<=page.width&&s.y>=0&&s.y<=page.height));
 const exportDoc={...doc,pages:[page],parts:[],width:page.width,height:page.height};
 assert.match(exporter.pdf(exportDoc),/\/Count 1\b/);
 assert.match(exporter.dxf(exportDoc),/3PDT/);
}

const documents=Object.fromEntries(['passive','amp','feedback','post','ts9','sd1','xdrive','rat','wah','multi','multi-lead']
 .map(type=>[type,hardware.create(drawing,'0.17.0',type)]));
for(const [type,doc] of Object.entries(documents)){
 verifyWiring(doc);
 const refs=new Map(doc.parts.map(part=>[part.ref,part.details]));
 assert.equal(refs.size,doc.parts.length,type);
 const nets=new Map();
 for(const [ref,pins] of refs){
  assert(doc.pages.some(page=>page.shapes.some(shape=>shape.k==='T'&&shape.s.startsWith(ref+' '))),ref);
  for(const [,net] of pins.matchAll(/ = ([A-Z_0-9]+)/g))nets.set(net,(nets.get(net)??0)+1);
 }
 assert.deepEqual([...nets].filter(([,count])=>count<2),[['NC',1]],type);
 assert.equal(refs.get('J1'),'TIP = INPUT / SLEEVE = GND / RING = BAT_MINUS');
 assert.equal(refs.get('J3'),'TIP = OUTPUT / SLEEVE = GND');
 assert.equal(refs.get('SW1A'),'ON = INPUT / OFF = GND / COM = FX_IN');
 assert.equal(refs.get('SW1B'),'ON = FX_OUT / OFF = INPUT / COM = OUTPUT');
 assert.equal(refs.get('SW1C'),'ON = LED_K / OFF = NC / COM = GND');
 assert.equal(refs.get('D4'),'A = BAT_PLUS / K = VCC');
 for(const [ref,pins] of refs){
  if(!/^U\d+$/.test(ref))continue;
  assert.equal(pins,'8 V+ = VCC / 4 V- = GND');
  assert.match(refs.get(ref+'A'),/^3 \+ = .* \/ 1 OUT = .* \/ 2 - = /);
  assert.match(refs.get(ref+'B'),/^5 \+ = .* \/ 7 OUT = .* \/ 6 - = /);
 }
 assert.match(exporter.pdf(doc),/DIY wiring reference/);
 assert.match(exporter.dxf(doc),/BAT_MINUS/);
}
const parts=type=>Object.fromEntries(documents[type].parts.map(part=>[part.ref,part.details]));
const drive=parts('xdrive');
assert.equal(drive.C_HP,'1 = FX_IN / 2 = HP');
assert.equal(drive.U1A,'3 + = HP / 1 OUT = BUF_OUT / 2 - = BUF_OUT');
assert.equal(drive.U1B,'5 + = LP / 7 OUT = AMP_OUT / 6 - = AMP_MINUS');
assert.equal(drive.C_CLIP,'+ = AMP_OUT / - = CLIP_AC');
assert.equal(drive.D_CLIPA,'A = CLIP / K = GND');
assert.equal(drive.D_CLIPB,'A = GND / K = CLIP');
assert.equal(drive.VR_LEVEL,'1 = GND / 3 = CLIP / 2 W = FX_OUT');
const xDriveValues=Object.fromEntries(documents.xdrive.parts.map(p=>[p.ref,Number.parseFloat(p.value)]));
const core=require('./core');
assert.equal(1000*xDriveValues.R_HP,core.XDRIVE.highPassR);
assert.equal(xDriveValues.C_HP,core.XDRIVE.highPassC);
assert.equal(1000*xDriveValues.R_LP,core.XDRIVE.lowPassR);
assert.equal(xDriveValues.C_LP,core.XDRIVE.lowPassC);
assert.equal(1000*xDriveValues.RF1,core.XDRIVE.fixedFeedback);
assert.equal(1000*xDriveValues.VR_DRIVE,core.XDRIVE.drivePot);
assert.equal(1000*(xDriveValues.RF1+xDriveValues.VR_DRIVE/2),core.PRESETS.xdrive.rf);
const wah=parts('wah');
assert.equal(wah.Q2,'2 G = WAH_GATE / 1 S = VREF / 3 D = T_NODE');
assert.equal(wah.U1A,'3 + = VREF / 1 OUT = FILTER_OUT / 2 - = FILTER_SUM');
assert.equal(wah.U1B,'5 + = DET_PLUS / 7 OUT = DET_OUT / 6 - = DET_MINUS');
assert.equal(wah.D1,'A = RECT / K = ENV');
assert.equal(wah.D2,'A = GND / K = RECT');
assert.equal(wah.C9,'+ = RECT_AC / - = RECT');
assert.equal(wah.VR3,'1 = DEPTH_BIAS / 3 = ENV / 2 W = WAH_GATE');
const sd=parts('sd1');
assert.equal(sd.D_CLIPA,'A = AMP_OUT / K = CLIP_MID');
assert.equal(sd.D_CLIPB,'A = CLIP_MID / K = AMP_MINUS');
assert.equal(sd.D_CLIPC,'A = AMP_MINUS / K = AMP_OUT');
assert.equal(sd.VR_TONE,'1 = TONE_LP / 3 = TONE_FB / 2 W = TONE_W');
const multi=parts('multi');
assert.equal(multi.R_MID_A,'1 = LP_UP / 2 = MID_PLUS');
assert.equal(multi.R_MID_B,'1 = LP_LO / 2 = MID_MINUS');
assert.equal(multi.R_HIGH_A,'1 = SIG_IN / 2 = HIGH_PLUS');
assert.equal(multi.R_HIGH_B,'1 = LP_UP / 2 = HIGH_MINUS');
assert.equal(multi.R_SL,'1 = LP_LO / 2 = SUM_PLUS');
assert.equal(multi.R_SM,'1 = MID_WET / 2 = SUM_PLUS');
assert.equal(multi.R_SH,'1 = HIGH_WET / 2 = SUM_PLUS');
const lead=parts('multi-lead');
assert.equal(lead.D_MA,'A = MID_WET / K = MID_D_SERIES');
assert.equal(lead.D_MB,'A = MID_D_SERIES / K = MID_INV');
assert.equal(lead.D_MC,'A = MID_INV / K = MID_WET');
assert.equal(lead.C_M_HP,'1 = MID_WET / 2 = MID_HP');
assert.equal(lead.R_M_HP,'1 = MID_HP / 2 = VREF');
assert.equal(lead.C_H_HP,'1 = HIGH_WET / 2 = HIGH_HP');
assert.equal(lead.R_H_HP,'1 = HIGH_HP / 2 = VREF');
assert.equal(lead.R_HI_LP,'1 = HIGH / 2 = HIGH_PRE');
assert.equal(lead.C_HI_LP,'1 = HIGH_PRE / 2 = VREF');
assert.match(lead.U4B,/HIGH_PRE/);
assert.equal(lead.R_SM,'1 = MID_MIX / 2 = SUM_PLUS');
assert.equal(lead.R_SH,'1 = HIGH_MIX / 2 = SUM_PLUS');
const leadPreset=require('./sounds').create('multi',1);
const value=ref=>Number.parseFloat(documents['multi-lead'].parts.find(p=>p.ref===ref).value);
assert.equal(lead.VR_M,'1 = MID_DRIVE / 3 = MID_WET / 2 W = MID_WET');
assert.equal(lead.R_MF,'1 = MID_INV / 2 = MID_DRIVE');
assert.equal(1000*(value('R_MF')+value('VR_M')/2),leadPreset.bands[1].rf);
assert.equal(1000*value('R_HF'),leadPreset.bands[2].rf);
assert.equal(1000*value('R_MG'),leadPreset.bands[1].rg);
assert.equal(1000*value('C_MG'),leadPreset.bands[1].cgNF);
assert.equal(1000*value('C_MF'),leadPreset.bands[1].cfPF);
assert.equal(lead.C_MF,'1 = MID_WET / 2 = MID_INV');


const r=['R_SL','R_SM','R_SH'].map(value);
const total=r.reduce((sum,resistance)=>sum+1/resistance,0);
const gain=1+value('R_SF')/value('R_SG');
for(const [i,resistance] of r.entries()){
 assert(Math.abs(20*Math.log10(gain/(total*resistance))-leadPreset.bands[i].mixDb)<.11);
 assert.equal(leadPreset.bands[i].limit,false);
}
assert.equal(value('C_M_HP'),leadPreset.bands[1].postC);
assert.equal(value('C_H_HP'),leadPreset.bands[2].postC);
assert.equal(1000*value('R_HI_LP'),leadPreset.bands[2].preR);
assert.equal(value('C_HI_LP'),leadPreset.bands[2].preC);
console.log('PASS '+Object.keys(documents).length+' DIY wired schematics and exports, connected terminals, jack/bypass, op-amp supplies, diode polarity and crossover topology');
