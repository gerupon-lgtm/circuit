const C=require('./core'),assert=require('node:assert/strict');
for(const [kind,seconds] of [['clav-funk',32],['clav-blues',48],['clav-session',72]]){
 const a=C.demo(kind,165,.8,12000,1),b=C.demo(kind,165,.8,12000,1),flat=C.demo(kind,165,.8,12000,0);
 assert.equal(a.ch[0].length,seconds*12000);assert(a.ch[0].every(Number.isFinite));assert(a.ch[0].every((v,i)=>v===b.ch[0][i]));assert(Math.abs(C.stats(a.ch).peak-.8)<1e-6);assert(new Set(a.notes.map(n=>n.frequency)).size>=5);assert(new Set(a.notes.map(n=>n.velocity)).size>=5);assert(flat.notes.every(n=>n.velocity===1));assert(a.notes.every(n=>n.start+n.duration<=seconds));console.log('PASS',kind,seconds+'s',a.notes.length+' notes','deterministic, finite, varied pitch/velocity, flat dynamics');
}
