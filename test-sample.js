const C=require('./core'),assert=require('node:assert/strict');
const a=C.demo('clav',165,.8,48000,1),b=C.demo('clav',165,.8,48000,1),flat=C.demo('clav',165,.8,48000,0);
assert.equal(a.ch[0].length,235200);assert(a.ch[0].every(Number.isFinite));assert(a.ch[0].every((v,i)=>v===b.ch[0][i]));assert(Math.abs(C.stats(a.ch).peak-.8)<1e-6);console.log('PASS reproducible finite sample and global peak');
const rms=(s,start)=>C.stats([s.ch[0].slice(Math.round((start+.02)*48000),Math.round((start+.15)*48000))]).rms;
const levels=[.08,.60,1.12,1.64].map(t=>rms(a,t));assert(levels.every((x,i)=>!i||x>levels[i-1]));assert(levels[3]/levels[0]>5);assert(Math.abs(rms(flat,.08)/rms(flat,1.64)-1)<1e-6);console.log('PASS monotonic velocity, equal-velocity option',levels,20*Math.log10(levels[3]/levels[0]));
assert(new Set(a.notes.map(n=>n.frequency)).size>3);assert(a.notes.filter(n=>n.start===3.74).length===3);console.log('PASS pitch variation and three-note chord');
require('node:fs').writeFileSync('../clavinet-dynamics-demo.wav',Buffer.from(C.wav(a.ch,a.rate,'pcm').buffer));
