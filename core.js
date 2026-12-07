/* Diode Circuit Lab v0.20.6 | independent offline DSP */
(function(root){'use strict';
const VERSION='0.20.6', DEFAULTS=Object.freeze({r:4700,vf:.7,isNa:1.136707643,n:1.8,rs:.842684596,vfs:1,drive:12,os:4,topology:'passive',diode:'si',opamp:'4558',rg:4700,rf:47000,supply:4.5,supplyMode:'single',headroom:2,gbw:3,slew:1,a0db:100,preTone:'off',preR:10000,preC:47,postTone:'off',postR:10000,postC:22,cfPF:0,cgNF:0}), A25=8.617333262e-5*298.15;
const XDRIVE=Object.freeze({highPassR:470000,highPassC:2.7,lowPassR:15000,lowPassC:4.7,fixedFeedback:68000,drivePot:500000});
const FIG3=[[.05,.86],[.1,.93],[.2,1.04],[.4,1.25]]; // approximate visual readings, not tabulated specs
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function validate(p){validateTone(p);validateFeedback(p);
 if(p.topology==='ts9'&&!['B','C'].includes(p.tsTaper??'B'))throw Error('TS TONEのカーブが不正です');
 const ranges=p.topology==='sd1'?[['sdTone',0,100],['rf',33000,1033000]]:
  p.topology==='x100'?[['xThreshold',.005,1],['xAttack',.1,100],['xRelease',10,1000]]:
  p.topology==='ts9'?[['tsTone',0,100],['tsCap',1,1000],['rf',51000,551000]]:
  p.topology==='wah'?[['wahAttack',100,100000],['wahRelease',1000,100000],['wahCap',1,47],['wahMix',0,100],['wahHold',.1,100],['rf',4700,104700]]:[];
 for(const [key,lo,hi] of ranges)if(!Number.isFinite(p[key])||p[key]<lo||p[key]>hi)throw Error(key+' の範囲: '+lo+'〜'+hi);
 if(p.topology==='rat'){for(const [key,min,max] of [['ratR2',1,1e6],['ratC2',0,1e5],['ratFilterR',0,1e5],['ratFilterC',.1,1e5],['rf',100,1e5]])if(!Number.isFinite(p[key])||p[key]<min||p[key]>max)throw Error(key+' の範囲外');}for(const [k,lo,hi] of [['r',10,1000000],['vf',.05,4],['isNa',1e-20,100000],['n',1,6],['rs',0,1000],['vfs',.1,5],['drive',-24,24]])if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw Error(`${k}: ${lo}〜${hi} の範囲を指定してください`);if(p.branches)validateBranches(p.branches);if(![1,4,8].includes(p.os))throw Error('oversampling');if(p.topology&&p.topology!=='passive'){if(!['feedback','post','amp','rat','ts9','wah','sd1','x100','xdrive'].includes(p.topology))throw Error('回路形式');for(const [k,lo,hi] of [['rg',100,1000000],['rf',100,10000000],['supply',2.5,18],['headroom',.1,5],['gbw',.1,30],['slew',.05,30],['a0db',60,140]])if(!Number.isFinite(p[k])||p[k]<lo||p[k]>hi)throw Error(`${k}: ${lo}〜${hi}`);if(p.headroom>=p.supply)throw Error('出力余裕は総電源電圧の半分未満にしてください');}return p;}
function model(p){validate(p);if(p.branches)return networkModel(p);const a=p.n*A25,is=p.isNa*1e-9,rs=p.rs,r=p.r;
 // Individual diode: V=a*log(1+I/Is)+Rs*I. For reverse branch u<=0.
 function reverse(v){if(rs===0)return is*Math.expm1(-v/a);let u=-v/a;for(let k=0;k<5;k++){const e=Math.exp(u);u-=(a*u+rs*is*(e-1)+v)/(a+rs*is*e);}return is*Math.expm1(u);}
 function pairAtV(v){let s=Math.sign(v);v=Math.abs(v);if(!v)return 0;let l=0,h=Math.min(v/a,700);if(rs>0)h=Math.min(h,Math.log1p(v/(rs*is)));for(let k=0;k<48;k++){let u=(l+h)/2;if(a*u+rs*is*Math.expm1(u)>v)h=u;else l=u;}let f=is*Math.expm1((l+h)/2);return s*(f-reverse(v));}
 function solve(x){const s=Math.sign(x);x=Math.abs(x);if(!x)return 0;let l=0,h=Math.min(x/a,Math.log1p(x/(r*is)));for(let k=0;k<42;k++){const u=(l+h)/2,i=is*Math.expm1(u),v=a*u+rs*i;if(v+r*(i-reverse(v))>x)h=u;else l=u;}const u=(l+h)/2;return s*(a*u+rs*is*Math.expm1(u));}
 return {solve,pairAtV,forwardV:i=>a*Math.log1p(i/is)+rs*i,hard:x=>clamp(x,-p.vf,p.vf)};
}
// Positive and negative oriented series strings. Empty string = open circuit.
function part(type='si'){const {vf,isNa,n,rs}=DIODES[type];return {type,vf,isNa,n,rs};}
function validateBranches(b){for(const side of ['pos','neg']){if(!Array.isArray(b[side])||b[side].length>4)throw Error('各方向は0〜4本');for(const d of b[side]){if(!Object.hasOwn(DIODES,d.type))throw Error('ダイオード型番');for(const [k,lo,hi] of [['vf',.05,4],['isNa',1e-20,100000],['n',1,6],['rs',0,1000]])if(!Number.isFinite(d[k])||d[k]<lo||d[k]>hi)throw Error(`${side} ${d.type} ${k}: ${lo}〜${hi}`);}}}
function stringModel(parts){
 const ds=parts.map(d=>({a:d.n*A25,is:d.isNa*1e-9,rs:d.rs}));const threshold=parts.length?parts.reduce((s,d)=>s+d.vf,0):Infinity;
 const forwardV=i=>ds.length?ds.reduce((s,d)=>s+d.a*Math.log1p(i/d.is)+d.rs*i,0):Infinity;
 if(!ds.length)return {threshold,forwardV,at:()=>[0,0]};
 const minIs=Math.min(...ds.map(d=>d.is)),sumA=ds.reduce((s,d)=>s+d.a,0),sumR=ds.reduce((s,d)=>s+d.rs,0),minA=ds.filter(d=>d.is===minIs).reduce((s,d)=>s+d.a,0);
 // Invert sum of diode voltages at common current. Log transform resolves leakage and decades of current.
 function at(v){if(v===0)return [0,1/ds.reduce((s,d)=>s+d.a/d.is+d.rs,0)];const pos=v>0,target=Math.abs(v);let l=0,h=Math.min(700,target/minA);if(pos&&sumR>0)h=Math.min(h,Math.log1p(target/(sumR*minIs)));let t=(l+h)/2,i=0,did=0,dv=0;
  for(let j=0;j<40;j++){i=pos?minIs*Math.expm1(t):-minIs*(-Math.expm1(-t));did=minIs*Math.exp(pos?t:-t);let mag=0;dv=0;for(const d of ds){if(!pos&&d.is===minIs){mag+=d.a*t-d.rs*i;dv+=d.a+d.rs*did;}else{mag+=(pos?1:-1)*(d.a*Math.log1p(i/d.is)+d.rs*i);dv+=(d.a/(d.is+i)+d.rs)*did;}}
   const err=mag-target;if(Math.abs(err)<=1e-13*Math.max(1,target))break;if(err>0)h=t;else l=t;const next=t-err/dv;t=Number.isFinite(next)&&next>l&&next<h?next:(l+h)/2;}
  return [i,dv>0?did/dv:0];}
 return {threshold,forwardV,at};
}
function networkModel(p){const pos=stringModel(p.branches.pos),neg=stringModel(p.branches.neg);const pair=v=>{const [a,da]=pos.at(v),[b,db]=neg.at(-v);return [a-b,da+db];};
 const hard=x=>clamp(x,-neg.threshold,pos.threshold);
 function solve(x){if(x===0||(!p.branches.pos.length&&!p.branches.neg.length))return x;let l=Math.min(0,x),h=Math.max(0,x),v=clamp(x,-neg.threshold,pos.threshold);for(let j=0;j<48;j++){const [i,d]=pair(v),err=v+p.r*i-x;if(Math.abs(err)<1e-11*Math.max(1,Math.abs(x)))return v;if(err>0)h=v;else l=v;const next=v-err/(1+p.r*d);v=Number.isFinite(next)&&next>l&&next<h?next:(l+h)/2;}return v;}
 return {solve,hard,pairAtV:v=>pair(v)[0],pos,neg,forwardV:pos.forwardV};}
function lut(p,max,N=16384){const m=model(p),lim=Math.max(max,1e-8),a=new Float64Array(N+1),b=p.branches?new Float64Array(N+1):null;for(let i=1;i<=N;i++){a[i]=m.solve(lim*i/N);if(b)b[i]=m.solve(-lim*i/N);}return x=>{const z=Math.abs(x)*N/lim;if(z>N+1e-9)return m.solve(x);const t=x<0&&b?b:a,sign=x<0&&!b?-1:1;if(z>=N)return sign*t[N];const j=Math.floor(z);return sign*(t[j]+(t[j+1]-t[j])*(z-j));};}
function stats(ch){let peak=0,sum=0,n=0;for(const a of ch)for(let i=0;i<a.length;i++){let x=a[i];peak=Math.max(peak,Math.abs(x));sum+=x*x;n++;}return {peak,rms:Math.sqrt(sum/(n||1))};}
function sinc(x){return Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x);}
function filters(f){const radius=16,cut=.94;const phases=[];for(let phase=0;phase<f;phase++){const h=[];for(let j=-radius+1;j<=radius;j++){const x=phase/f-j;const w=Math.abs(x)>radius?0:.42+.5*Math.cos(Math.PI*x/radius)+.08*Math.cos(2*Math.PI*x/radius);h.push(cut*sinc(cut*x)*w);}const sum=h.reduce((a,b)=>a+b,0);phases.push(h.map(x=>x/sum));}const h=[];for(let j=-radius*f;j<=radius*f;j++){const x=j/f,w=.42+.5*Math.cos(Math.PI*x/radius)+.08*Math.cos(2*Math.PI*x/radius);h.push(cut*sinc(cut*x)*w/f);}const sum=h.reduce((a,b)=>a+b,0);return {radius,phases,down:h.map(x=>x/sum)};}
async function passiveAudio(ch,p,progress=()=>{},yieldFn=()=>Promise.resolve()){
 validate(p);const gain=10**(p.drive/20),scale=p.vfs*gain,peak=stats(ch).peak;const f=p.os,F=f===1?null:filters(f);const max=peak*scale*(F?Math.max(...F.phases.map(h=>h.reduce((s,x)=>s+Math.abs(x),0))):1)*1.000001;const phys=lut(p,max),hard=model(p).hard;const A=[],B=[];let imax=0,pmax=0,hardImax=0;const block=4096,N=ch[0].length;
 function calc(x){let v=phys(x),i=Math.abs(x-v)/p.r;imax=Math.max(imax,i);pmax=Math.max(pmax,Math.abs(v)*i);return v/p.vfs;}
 for(let c=0;c<ch.length;c++){const src=ch[c],a=new Float32Array(N),b=new Float32Array(N);A.push(a);B.push(b);
 for(let base=0;base<N;base+=block){const end=Math.min(base+block,N);if(f===1){for(let n=base;n<end;n++){let x=src[n]*scale,av=hard(x);a[n]=av/p.vfs;b[n]=calc(x);hardImax=Math.max(hardImax,Math.abs(x-av)/p.r);}}
 else {const rad=F.radius,begin=(base-rad)*f,finish=(end-1+rad)*f,len=finish-begin+1,ha=new Float64Array(len),hb=new Float64Array(len);for(let k=0;k<len;k++){let at=begin+k,idx=Math.floor(at/f),phase=at-idx*f,h=F.phases[phase],x=0;for(let j=0;j<h.length;j++){let pos=idx+j-rad+1;if(pos>=0&&pos<N)x+=src[pos]*h[j];}x*=scale;let av=hard(x);ha[k]=av/p.vfs;hb[k]=calc(x);hardImax=Math.max(hardImax,Math.abs(x-av)/p.r);}for(let n=base;n<end;n++){let start=(n-base)*f,va=0,vb=0;for(let j=0;j<F.down.length;j++){va+=ha[start+j]*F.down[j];vb+=hb[start+j]*F.down[j];}a[n]=va;b[n]=vb;}}
 progress((c+end/N)/ch.length);await yieldFn();}}
 return {A,B,imax,pmax,hardImax,params:{...p}};
}
// Named presets: nominal source data and editable approximate parameters are separate.
const DIODES={si:{name:'1N4148 (Si)',vf:.7,isNa:1.136707643,n:1.8,rs:.842684596,points:FIG3,official:'10 mA: Vf 最大 1.0 V',source:'https://assets.nexperia.com/documents/data-sheet/1N4148_1N4448.pdf',note:'Fig.3 25℃代表曲線の目視点。微小電流は外挿。'},ge:{name:'1N60 (Ge / Taitron)',vf:.3,isNa:1000,n:2.32368152,rs:25.78763234,points:[[.005,.60],[.01,.82],[.015,1.0],[.02,1.13],[.025,1.21]],official:'5 mA: Vf 最大 1.0 V (1N60)',source:'https://www.taitroncomponents.com/catalog/Datasheet/1N60.pdf',note:'Fig.1 目視点。Is=1 µAを仮定して n/Rs を近似。低電流・逆電流は未校正。'},red:{name:'TLHR4400 (赤色LED)',vf:1.8,isNa:1.285122773e-17,n:1.09918111,rs:21.58396289,points:[[.0001,1.43],[.001,1.50],[.01,1.78],[.02,2.0]],official:'20 mA: Vf 標準 2.0 V / 最大 3.0 V',source:'https://www.vishay.com/docs/83006/tlhg440.pdf',note:'Fig.4 パルス特性目視点と20 mA標準値の近似。直流・微小電流は未校正。'}};
const OPAMPS={'4558':{name:'NJM4558',gbw:3,slew:1,a0db:100,min:4,max:18,source:'https://www.nisshinbo-microdevices.co.jp/ja/products/operational-amplifier/spec/?product=njm4558',note:'メーカー製品仕様の標準値'},tl072:{name:'TL072 (TI)',gbw:3,slew:13,a0db:100,min:3.5,max:15,source:'https://www.ti.com/product/TL072',note:'GBW/SRは製品ページ標準値。A0=100 dBは試作仮定'},ne5532:{name:'NE5532 (TI)',gbw:10,slew:9,a0db:100,min:5,max:15,source:'https://www.ti.com/product/NE5532',note:'GBW/SRは製品詳細欄の標準値（同ページ概要の12 MHz/5 V/µsとは異なる）。A0=100 dBは100 V/mVに対応。'}};
OPAMPS.lm308={name:'LM308（近似）',gbw:1,slew:0.3,a0db:100,min:2,max:18,source:'https://www.analog.com/en/products/lm308.html',note:'試聴モデルの近似。GBW・SRは補償条件に依存、A0は仮定'};
const PRESETS={passive:{topology:'passive',vfs:1,drive:12,r:4700},clean:{topology:'amp',vfs:.1,drive:0,rg:10000,rf:10000},od:{topology:'feedback',vfs:.1,drive:0,rg:4700,rf:22000},dist:{topology:'post',vfs:.1,drive:0,rg:4700,rf:220000,r:4700},fuzz:{topology:'post',vfs:.1,drive:0,rg:1000,rf:1000000,r:1000},
 ts9:{topology:'ts9',opamp:'4558',vfs:.3,drive:0,rg:4700,rf:151000,cgNF:47,cfPF:51,tsTone:92,tsCap:220,tsTaper:'C'},
 sd1:{topology:'sd1',opamp:'4558',vfs:.35,drive:0,rg:4700,rf:533000,cgNF:47,cfPF:0,preTone:'hp',preR:100000,preC:18,sdTone:50},
 x100:{topology:'x100',opamp:'4558',vfs:.5,drive:0,rg:4700,rf:120000,r:1000,cfPF:0,xThreshold:.09,xAttack:2,xRelease:65},
 xdrive:{topology:'xdrive',opamp:'4558',vfs:.5,drive:0,rg:4700,rf:XDRIVE.fixedFeedback+XDRIVE.drivePot/2,r:1000,cgNF:1000},
 wah:{topology:'wah',opamp:'4558',vfs:.5,drive:0,rg:1000,rf:54700,cfPF:1000,wahAttack:1000,wahRelease:22000,wahCap:4.7,wahMix:55,wahHold:10},
 rat:{topology:'rat',opamp:'lm308',gbw:1,slew:0.3,a0db:100,vfs:.1,drive:0,os:4,rg:560,cgNF:4700,ratR2:47,ratC2:2200,rf:33000,cfPF:100,r:1000,ratFilterR:11000,ratFilterC:3.3},
 sat:{topology:'amp',vfs:.1,drive:0,rg:1000,rf:1000000}};

// Two series RC paths from the inverting input to the reference voltage.
// Backward Euler solves the two capacitor currents with the op amp at each internal sample.
function ratStepper(p, post, rail, a0, rate) {
 const dt=1/rate, cap1=p.cgNF*1e-9, cap2=p.ratC2*1e-9;
 const g1=cap1?1/(p.rg+dt/cap1):0, g2=cap2?1/(p.ratR2+dt/cap2):0;
 const gc=rate*p.cfPF*1e-12, gf=1/p.rf+gc, total=g1+g2+gf;
 const c=2*Math.PI*p.gbw*1e6/rate, maxDelta=p.slew*1e6/rate;
 const denominator=1+c*(gf/total+1/a0);
 const alpha=-Math.expm1(-dt/((1500+p.ratFilterR)*p.ratFilterC*1e-9));
 let y=0,w1=0,w2=0,feedback=0,output=0,peakAmp=0,sat=0,slewCount=0,imax=0,pmax=0;
 function step(x) {
  const bias=(g1*w1+g2*w2-gc*feedback)/total;
  const prev=y, linear=(prev+c*(x-bias))/denominator;
  y=clamp(linear,Math.max(-rail,prev-maxDelta),Math.min(rail,prev+maxDelta));
  const minus=y*gf/total+bias;
  if(cap1)w1+=dt/cap1*g1*(minus-w1);
  if(cap2)w2+=dt/cap2*g2*(minus-w2);
  feedback=y-minus;
  const clipped=post(y),current=Math.abs(y-clipped)/p.r;
  output+=alpha*(clipped-output);
  peakAmp=Math.max(peakAmp,Math.abs(y)); imax=Math.max(imax,current); pmax=Math.max(pmax,current*Math.abs(clipped));
  if(Math.abs(y)>=rail-1e-6)sat++;
  if(Math.abs(y-prev)>=maxDelta-1e-6)slewCount++;
  return output;
 }
 return {step,metrics:()=>({peakAmp,sat,slewCount,imax,pmax})};
}
function tsToneRatio(p){
 const position=p.tsTone/100;
 // Reverse audio taper with 90% of the track traversed at half rotation.
 return p.tsTaper==='C'&&position>0&&position<1
  ?1-Math.expm1(Math.log(81)*(1-position))/80:position;
}
// Ideal second op-amp stage. The 20k tone wiper splits its RC current between
// the input node and the feedback node. Integrate both capacitors implicitly.
function tsToneStage(p,rate){
 const t=tsToneRatio(p), inputShare=1-t, feedbackShare=t;
 const series=220+20000*t*(1-t), z=1/(rate*220e-9), admittance=1/(series+z);
 const c=rate*p.tsCap*1e-9, denom=.001+c+inputShare*admittance;
 const rail=p.supply-p.headroom;
 let low=0,wiperCap=0;
 return x=>{
  low=(x*.001+c*low+inputShare*admittance*wiperCap)/denom;
  const current=(low-wiperCap)*admittance;
  wiperCap+=z*current;
  return clamp(low+1000*feedbackShare*current,-rail,rail);
 };
}
// Invert a single forward string plus series resistance, once per lookup table.
function rectifierCurrent(parts,physical,r,limit){
 if(!parts.length)return ()=>0;
 const model=stringModel(parts);
 if(!physical)return v=>Math.max(0,(v-model.threshold)/r);
 const count=1024,table=new Float64Array(count+1);
 for(let n=1;n<=count;n++){
  const v=n*limit/count;
  let lo=0,hi=v/r;
  for(let k=0;k<28;k++){const i=(lo+hi)/2;if(i*r+model.forwardV(i)>v)hi=i;else lo=i;}
  table[n]=(lo+hi)/2;
 }
 return v=>{
  const at=clamp(v*count/limit,0,count),j=Math.min(Math.floor(at),count-1);
  return table[j]+(at-j)*(table[j+1]-table[j]);
 };
}
// Q-Tripper-inspired detector: AC coupling capacitor, negative clamp D2,
// charge diode D1 and leaky reservoir. Only the control path is rectified.
function wahStepper(p,physical,rate){
 const rail=p.supply-p.headroom,dt=1/rate,zc=dt/10e-6,zh=dt/(p.wahHold*1e-6);
 const decay=1/(1+zh/p.wahRelease),series=p.wahAttack+zc;
 const parts=p.branches??{pos:[part()],neg:[part()]};
 const charge=rectifierCurrent(parts.pos,physical,series+zh*decay,2*rail+.01);
 const restore=rectifierCurrent(parts.neg,physical,series,2*rail+.01);
 const idealGain=1+p.rf/p.rg,gain=idealGain/(1+idealGain/10**(p.a0db/20)),gainAC=gain-1;
 const bandwidth=Math.min(p.gbw*1e6/gain,p.cfPF?1/(2*Math.PI*p.rf*p.cfPF*1e-12):Infinity);
 const smooth=-Math.expm1(-2*Math.PI*bandwidth/rate),maxDelta=p.slew*1e6/rate;
 const mix=p.wahMix/100,cap=p.wahCap*1e-9;
 let coupling=0,env=0,controlAmp=0,ac=0,ic1=0,ic2=0,peakAmp=0,sat=0,slewCount=0,imax=0,pmax=0;
 function step(x){
  ac+=smooth*(gainAC*x-ac);
  const target=clamp(x+ac,-rail,rail),delta=target-controlAmp;
  if(Math.abs(delta)>maxDelta)slewCount++;
  controlAmp+=clamp(delta,-maxDelta,maxDelta);
  if(Math.abs(controlAmp)>=rail-1e-6)sat++;
  const source=controlAmp-coupling;
  env*=decay;
  const up=charge(source-env),down=restore(-source);
  coupling+=zc*(up-down);env+=zh*decay*up;
  imax=Math.max(imax,up,down);
  pmax=Math.max(pmax,up*Math.max(0,source-env-series*up),down*Math.max(0,-source-series*down));
  // Behavioral JFET conductance and a stable two-pole audio filter.
  const opening=clamp(env/2.4,0,1);
  const conductance=1/47000+1/1e6+opening*opening/470;
  const hz=Math.sqrt(conductance/470000)/(2*Math.PI*cap);
  const g=Math.tan(Math.PI*Math.min(.4,hz/rate)),damping=.58;
  const band=(ic1+g*(x-ic2))/(1+g*(g+damping)),low=ic2+g*band;
  ic1=2*band-ic1;ic2=2*low-ic2;
  peakAmp=Math.max(peakAmp,Math.abs(controlAmp));
  return clamp((1-mix)*low+mix*band,-rail,rail);
 }
 return {step,metrics:()=>({peakAmp,sat,slewCount,imax,pmax,env})};
}
// Ideal-source, non-inverting amplifier; feedback diode pair between output and minus input.
// The inverting-node KCL is solved using a lookup table in output voltage.
// supply is the half-span, referenced to ideal midpoint (single supply) or ground (dual).
function powerInfo(p){const single=p.supplyMode!=='dual',span=2*p.supply,ref=single?p.supply:0,rail=p.supply-p.headroom,op=OPAMPS[p.opamp];return {mode:single?'single':'dual',totalVoltage:span,referenceVoltage:ref,negativeRail:ref-p.supply,positiveRail:ref+p.supply,outputMin:ref-rail,outputMax:ref+rail,signalPeak:rail,inSupplyRange:p.supply>=op.min&&p.supply<=op.max};}
// For memoryless feedback, invert the SAME piecewise-linear KCL/implicit-Euler equation.
// The LUT of diodeDiff uses knots at y = j*rail/16384. Fixed clipping uses its actual knees.
// The index accelerator only narrows the exact interpolation bracket; it does not approximate the inverse.
function inverseFeedback(eq,rail,k,m,p,physical,c){const y=[];if(physical){for(let j=-16384;j<=16384;j++)y.push(rail*j/16384);}else{y.push(-rail);const n=(m.neg?.threshold??p.vf)*k,t=(m.pos?.threshold??p.vf)*k;if(n<rail)y.push(-n);if(t<rail)y.push(t);y.push(rail);}const z=Float64Array.from(y,v=>eq(v)+v/c),N=z.length-1,min=z[0],max=z[N],M=physical?32768:32,idx=new Uint32Array(M+1);let j=0;for(let i=0;i<=M;i++){const v=min+(max-min)*i/M;while(j<N-1&&z[j+1]<=v)j++;idx[i]=j;}return v=>{if(v<=min)return -rail;if(v>=max)return rail;const a=Math.max(0,Math.min(M-1,Math.floor((v-min)/(max-min)*M)));let l=idx[a],h=Math.min(N,idx[a+1]+1);if(z[l]>v)l=0;if(z[h]<v)h=N;while(h-l>1){const m=(l+h)>>1;if(z[m]<=v)l=m;else h=m;}return y[l]+(y[l+1]-y[l])*(v-z[l])/(z[l+1]-z[l]);};}
// Bilinear first-order RC section, used at the circuit's internal sample rate.
function rcStage(hz, rate, highPass=false){
 const k=rate/(Math.PI*hz),a=(k-1)/(k+1),b=(highPass?k:1)/(k+1);
 let previous=0,output=0;
 return input=>{
  output=b*(input+(highPass?-previous:previous))+a*output;
  previous=input;
  return output;
 };
}
// SD-1 active tone network, with an ideal second amplifier and a linear
// approximation of the tone pot taper. Each capacitor keeps its own state.
function sdToneStage(p,rate){
 const t=p.sdTone/100, inputShare=1-t;
 const gInput=1/10000, gLow=rate*18e-9, gFeedbackCap=rate*10e-9;
 const feedbackConductance=1/10000+gFeedbackCap;
 const wiperImpedance=1/(rate*27e-9);
 const gWiper=1/(470+20000*t*inputShare+wiperImpedance);
 const inputConductance=gInput+gLow+inputShare*gWiper;
 const rail=p.supply-p.headroom;
 let low=0,wiperCap=0,feedbackVoltage=0;
 return input=>{
  low=(gInput*input+gLow*low+inputShare*gWiper*wiperCap)/inputConductance;
  const wiperCurrent=gWiper*(low-wiperCap);
  wiperCap+=wiperImpedance*wiperCurrent;
  const output=clamp(low+(t*wiperCurrent+gFeedbackCap*feedbackVoltage)/feedbackConductance,-rail,rail);
  feedbackVoltage=output-low;
  return output;
 };
}
function x100Speaker(rate){
 const low=rcStage(250,rate),mid=rcStage(500,rate),upperMid=rcStage(1600,rate);
 const highPass=rcStage(100,rate,true),lowPass=rcStage(3300,rate);
 return input=>{
  const bass=low(input),lowMid=mid(input)-bass,highMid=upperMid(input)-bass-lowMid;
  return lowPass(highPass(input-.45*bass+.65*lowMid-.55*highMid));
 };
}
const CABINET_MODELS={
 closed412:{highPass:85,bodyLow:185,bodyHigh:430,bodyGain:.6,presenceLow:1800,presenceHigh:4200,presenceGain:.14,cone:5600,rolloff:7200},
 open112:{highPass:115,bodyLow:190,bodyHigh:390,bodyGain:.25,presenceLow:1400,presenceHigh:4200,presenceGain:.23,cone:6200,rolloff:8500}
};
// Independent magnitude fits to the linked analog reference curves.
const CABINET_REFERENCES={
 condor:{label:'Condor風',name:'Condor 4x10 style',sections:[
  ['hp2',81,1.242], ['peak',412,0.768,-9.6], ['peak',3584,0.428,12.22], ['lp2',3689,1.097], ['lp2',5075,0.344]
 ]},
 bulldog:{label:'Bulldog風',name:'Bulldog style',sections:[
  ['hp2',108,1.589], ['peak',4016,1.159,13.99], ['lp2',9800,0.34], ['lp2',12000,0.341]
 ]},
 redbox:{label:'Red Box風',name:'Red Box style',sections:[
  ['hp1',300], ['peak',254,0.34,20.0], ['lp2',2569,2.311], ['lp2',4816,3.343], ['peak',9215,6.791,-24.0],
  ['peak',2900,.72,2.9], ['peak',165,.7,2.4], ['peak',4200,.85,2.6], ['peak',6200,.72,5.5]
 ]},
 triamp:{label:'TriAmp風',name:'TriAmp Slave Out style',sections:[
  ['lp2',4319,1.565], ['lp2',5779,1.03]
 ]},
 jmp1:{label:'JMP-1風',name:'JMP-1 cab out style',sections:[
  ['hp2',109,1.043], ['peak',126,2.262,3.87], ['peak',4294,0.34,14.93], ['lp2',2352,0.42], ['lp2',4943,1.137]
 ]},
 lxhFender:{label:'Fender風',name:'LXH2 Fender style',sections:[
  ['peak',20,1.852,-1.33], ['peak',635,1.812,-4.35], ['peak',1761,0.912,2.74], ['lp2',6139,1.008], ['lp2',3656,0.34], ['lp2',15188,1.487]
 ]},
 lxhMarshall:{label:'Marshall風',name:'LXH2 Marshall style',sections:[
  ['peak',16,0.957,-7.82], ['peak',60,2.717,0.56], ['peak',269,0.82,-6.4], ['peak',891,2.995,-13.36], ['peak',1836,5.613,-13.1], ['peak',3681,1.774,-9.25], ['peak',8754,0.562,-18.85], ['lp2',3670,1.043], ['lp2',9331,11.918], ['lp2',5434,1.841]
 ]},
 multicab:{label:'Multicab風',name:'Toshi Multicab style',sections:[
  ['hp2',67,0.444], ['hp2',28,0.512], ['peak',69,0.683,12.81], ['peak',478,0.633,-1.15], ['peak',2605,0.846,9.89], ['lp2',3751,1.638], ['lp2',7699,0.34], ['lp2',13000,0.34]
 ]},
};
const CABINET_RC_CLARITY={
 closed412:{cone:7200,rolloff:8900,bodyGain:.72},
 open112:{cone:8200,rolloff:10500}
};
function claritySections(name,cutoffs,peaks){
 return CABINET_REFERENCES[name].sections.map(([kind,hz,...rest])=>
  [kind,kind==='lp2'?(cutoffs[hz]??hz):hz,...rest]
 ).concat(peaks);
}
// Final settings from the level-matched guitar auditions.
const CABINET_REFERENCE_CLARITY={
 condor:claritySections('condor',{3689:4350,5075:6200},[['peak',160,.65,1.5]]),
 bulldog:claritySections('bulldog',{},[['peak',175,.7,1],['peak',2750,.8,.4]]),
 redbox:claritySections('redbox',{},[['peak',5300,.55,4.8]]),
 triamp:claritySections('triamp',{5779:6500},[['peak',160,.65,1.5],['peak',3400,.8,2]]),
 jmp1:claritySections('jmp1',{2352:3100,4943:6600},[['peak',160,.65,1.5]]),
 lxhFender:claritySections('lxhFender',{3656:6200,6139:9400},[]),
 lxhMarshall:claritySections('lxhMarshall',{3670:4400},[['peak',160,.65,1.2],['peak',3400,.8,3.4]]),
 multicab:claritySections('multicab',{3751:4350,7699:8600},[['peak',160,.65,.5],['peak',3300,.8,1]])
};
function legacyCabinetStage(model,rate){
 const cone=rcStage(model.cone,rate),rolloff=rcStage(model.rolloff,rate),highPass=rcStage(model.highPass,rate,true);
 const bodyLowPass=rcStage(model.bodyHigh,rate),bodyHighPass=rcStage(model.bodyLow,rate,true);
 const presenceLowPass=rcStage(model.presenceHigh,rate),presenceHighPass=rcStage(model.presenceLow,rate,true);
 return input=>{
  const x=highPass(input);
  const body=model.bodyGain*bodyHighPass(bodyLowPass(x));
  const presence=model.presenceGain*presenceHighPass(presenceLowPass(x));
  return rolloff(cone(x+body+presence));
 };
}
function cabinetSection([kind,hz,q,gainDb],rate){
 const k=Math.tan(Math.PI*Math.min(hz,rate*.45)/rate);
 if(kind==='hp1'){
  const b=1/(1+k);
  return [b,-b,0,(k-1)*b,0];
 }
 const k2=k*k, damping=k/q, peak=kind==='peak';
 const amplitude=peak?10**(gainDb/40):1, d=damping/amplitude;
 const a0=1+d+k2, a1=2*(k2-1)/a0, a2=(1-d+k2)/a0;
 if(peak)return [(1+damping*amplitude+k2)/a0,a1,(1-damping*amplitude+k2)/a0,a1,a2];
 if(kind==='hp2')return [1/a0,-2/a0,1/a0,a1,a2];
 return [k2/a0,2*k2/a0,k2/a0,a1,a2];
}
function referenceCabinetStage(sections,rate){
 const coefficients=sections.map(section=>cabinetSection(section,rate));
 const w=2*Math.PI*1000/rate, c1=Math.cos(w),s1=Math.sin(w),c2=Math.cos(2*w),s2=Math.sin(2*w);
 const magnitude=(a,b,c)=>Math.hypot(a+b*c1+c*c2,b*s1+c*s2);
 // Match the reference profiles at 1 kHz without changing any existing preset's gain.
 const gain=coefficients.reduce((scale,[b0,b1,b2,a1,a2])=>scale*magnitude(1,a1,a2)/magnitude(b0,b1,b2),1);
 const stages=coefficients.map(([b0,b1,b2,a1,a2])=>{
  let s1=0,s2=0;
  return x=>{
   const y=b0*x+s1;
   s1=b1*x-a1*y+s2;
   s2=b2*x-a2*y;
   return y;
  };
 });
 return input=>{
  let sample=input;
  for(const stage of stages)sample=stage(sample);
  return gain*sample;
 };
}
// Independent filter state per channel; preserve the original length for export.
async function cabinetAudio(ch,makeStage,yieldFn){
 const output=[];
 for(const input of ch){
  const filter=makeStage();
  const samples=new Float32Array(input.length);
  for(let start=0;start<input.length;start+=32768){
   const end=Math.min(start+32768,input.length);
   for(let i=start;i<end;i++)samples[i]=filter(input[i]);
   await yieldFn();
  }
  output.push(samples);
 }
 return output;
}
// A behavioral approximation of the mono amplifier section. Peak detection
// precedes the distortion, so identical samples can clip differently as the
// compressor recovers. Both diode models share the same compressor and EQ.
function x100Stepper(p,clip,rate){
 const inputHighPass=rcStage(125,rate,true);
 const preLowPass=rcStage(2200,rate);
 const speaker=p.skipInternalCabinet?null:x100Speaker(rate);
 const attack=-Math.expm1(-1000/(rate*p.xAttack));
 const release=-Math.expm1(-1000/(rate*p.xRelease));
 let envelope=0;
 return {
  step(input){
   const x=inputHighPass(input),peak=Math.abs(x);
   envelope+=(peak-envelope)*(peak>envelope?attack:release);
   const gain=1/Math.sqrt(Math.max(1,envelope/p.xThreshold));
   const distorted=clip.step(preLowPass(x*gain));
   return speaker?speaker(distorted):distorted;
  },
  metrics:clip.metrics
 };
}
function circuit(p,physical){validate(p);
 if(p.topology==='sd1'){
  const clipping=circuit({...p,topology:'feedback'},physical);
  return {...clipping,stepper(rate){
   const clip=clipping.stepper(rate),tone=sdToneStage(p,rate);
   return {step:x=>tone(clip.step(x)),metrics:clip.metrics};
  }};
 }
 if(p.topology==='x100'){
  const clipping=circuit({...p,topology:'post'},physical);
  return {m:clipping.m,stepper:rate=>x100Stepper(p,clipping.stepper(rate),rate)};
 }
 if(p.topology==='xdrive'){
  const clipping=circuit({...p,topology:'post'},physical);
  return {...clipping,stepper(rate){
   const clip=clipping.stepper(rate);
   const highPass=rcStage(toneCutoff(XDRIVE.highPassR,XDRIVE.highPassC),rate,true);
   const lowPass=rcStage(toneCutoff(XDRIVE.lowPassR,XDRIVE.lowPassC),rate);
   return {step:x=>clip.step(lowPass(highPass(x))),metrics:clip.metrics};
  }};
 }
 if(p.topology==='ts9'){
  const clipping=circuit({...p,topology:'feedback'},physical);
  return {...clipping,stepper(rate){
   const clip=clipping.stepper(rate),tone=tsToneStage(p,rate);
   return {step:x=>tone(clip.step(x)),metrics:clip.metrics};
  }};
 }
 if(p.topology==='wah')return {m:model(p),stepper:rate=>wahStepper(p,physical,rate)};
 const m=model(p);if(!p.topology||p.topology==='passive')return {dc:physical?m.solve:m.hard,m};const gain=1+p.rf/p.rg,rail=p.supply-p.headroom,a0=10**(p.a0db/20),k=1+p.rg/p.rf;
 const eff={...p,r:p.rg/k};const diodeDiff=p.topology==='feedback'?(physical?lut(eff,rail/k):m.hard):null;
 const minus=y=>p.topology==='rat'||(p.cgNF??0)>0?y:diodeDiff?y-diodeDiff(y/k):y/gain;
 const post=['post','rat'].includes(p.topology)?(physical?lut(p,rail):m.hard):y=>y;
 const eq=y=>minus(y)+y/a0;
 function dc(x){let l=-rail,h=rail;if(x<=eq(l))return post(l);if(x>=eq(h))return post(h);for(let j=0;j<32;j++){let mid=(l+h)/2;if(eq(mid)<x)l=mid;else h=mid;}return post((l+h)/2);}
 function stepper(rate){if(p.topology==='rat')return ratStepper(p,post,rail,a0,rate);if((p.cfPF??0)>0||(p.cgNF??0)>0)return reactiveStepper(p,physical,m,post,rail,a0,rate);let y=0,peakAmp=0,sat=0,slewCount=0,imax=0,pmax=0;const c=2*Math.PI*p.gbw*1e6/rate,ds=p.slew*1e6/rate,inv=diodeDiff?inverseFeedback(eq,rail,k,m,p,physical,c):null;return {step(x){const old=y,lo=Math.max(-rail,old-ds),hi=Math.min(rail,old+ds);y=clamp(inv?inv(x+old/c):(old+c*x)/(1+c*(1/gain+1/a0)),lo,hi);peakAmp=Math.max(peakAmp,Math.abs(y));if(Math.abs(y)>=rail-1e-6)sat++;if(Math.abs(y-old)>=ds-1e-6)slewCount++;const out=post(y);let i=0,v=0;if(p.topology==='post'){i=Math.abs(y-out)/p.r;v=out;}else if(diodeDiff){const vm=minus(y);v=y-vm;i=Math.abs(vm/p.rg-v/p.rf);}imax=Math.max(imax,i);pmax=Math.max(pmax,Math.abs(v)*i);return out;},metrics:()=>({peakAmp,sat,slewCount,imax,pmax})};}
 return {dc,stepper,gain,rail,minus,eq,m};}
// Stateful oversampling: process each oversampled instant only once, retaining filter overlap.
async function ampAudio(ch,p,rate,progress,yieldFn){const f=p.os,F=f===1?null:filters(f),scale=p.vfs*10**(p.drive/20),N=ch[0].length,block=4096,ca=circuit(p,false),cb=circuit(p,true),A=[],B=[];let ma={peakAmp:0,sat:0,slewCount:0,imax:0,pmax:0},mb={...ma};
 for(let c=0;c<ch.length;c++){const src=ch[c],a=new Float32Array(N),b=new Float32Array(N),sa=ca.stepper(rate*f),sb=cb.stepper(rate*f);A.push(a);B.push(b);let lastA=null,lastB=null,next=F?-F.radius*f:0;
 for(let base=0;base<N;base+=block){const end=Math.min(N,base+block);if(!F){for(let n=base;n<end;n++){const x=src[n]*scale;a[n]=sa.step(x)/p.vfs;b[n]=sb.step(x)/p.vfs;}}else{const rad=F.radius,begin=(base-rad)*f,finish=(end-1+rad)*f,len=finish-begin+1,ha=new Float64Array(len),hb=new Float64Array(len);let overlap=next-begin;if(overlap>0){ha.set(lastA.subarray(lastA.length-overlap),0);hb.set(lastB.subarray(lastB.length-overlap),0);}for(let k=overlap;k<len;k++){let at=begin+k,idx=Math.floor(at/f),phase=at-idx*f,h=F.phases[phase],x=0;for(let j=0;j<h.length;j++){let pos=idx+j-rad+1;if(pos>=0&&pos<N)x+=src[pos]*h[j];}x*=scale;ha[k]=sa.step(x)/p.vfs;hb[k]=sb.step(x)/p.vfs;}next=finish+1;lastA=ha;lastB=hb;for(let n=base;n<end;n++){let start=(n-base)*f,va=0,vb=0;for(let j=0;j<F.down.length;j++){va+=ha[start+j]*F.down[j];vb+=hb[start+j]*F.down[j];}a[n]=va;b[n]=vb;}}
 progress((c+end/N)/ch.length);await yieldFn();}for(const [acc,v] of [[ma,sa.metrics()],[mb,sb.metrics()]])for(const k of Object.keys(acc))acc[k]=['sat','slewCount'].includes(k)?acc[k]+v[k]:Math.max(acc[k],v[k]);}
 return {A,B,imax:mb.imax,pmax:mb.pmax,hardImax:ma.imax,ampA:ma,ampB:mb,params:{...p}};}
function toneCutoff(r,c){return 1/(2*Math.PI*r*c*1e-9);}
function validateTone(p){for(const k of ['pre','post']){const mode=p[k+'Tone']??'off';if(!['off','lp','hp'].includes(mode))throw Error('RC方式が不正です');for(const [key,min,max,def] of [['R',100,1000000,10000],['C',.1,100000,k==='pre'?47:22]]){const v=p[k+key]??def;if(!Number.isFinite(v)||v<min||v>max)throw Error(k+' '+key+': '+min+'〜'+max+' の範囲を指定してください');}}}
function rcFilter(ch,mode,r,c,rate,inPlace=false){if(!mode||mode==='off')return ch;const k=2*rate*r*c*1e-9,a=(k-1)/(k+1),b=mode==='lp'?1/(k+1):k/(k+1),sign=mode==='lp'?1:-1;return ch.map(src=>{const dst=inPlace?src:new Float32Array(src.length);let xp=0,yp=0;for(let i=0;i<src.length;i++){const x=src[i],y=b*(x+sign*xp)+a*yp;dst[i]=y;xp=x;yp=y;}return dst;});}
function pedalEffective(p){
 const {pedal,...base}=p;if(!pedal?.enabled)return base;const tc=pedal.toneC??4.7,tr=pedal.toneR??100000;if(!Number.isFinite(tc)||tc<.1||tc>100000||!Number.isFinite(tr)||tr<100||tr>1e6)throw Error('ペダルTONEのR/C範囲外');
 for(const k of ['drive','tone','level'])if(!Number.isFinite(pedal[k])||pedal[k]<0||pedal[k]>100)throw Error('ペダルつまみの範囲: 0〜100');
 const adjust=b=>{const q={...b};
 if(base.bands&&q.driveMode==='fixed')return q;
 if(q.topology==='passive'||!q.topology)q.drive=Math.max(-24,Math.min(24,q.drive+(pedal.drive-50)*.24));else if(q.topology==='rat'){
  const v=pedal.drive/100;
  q.rf=v<=.5?Math.max(100,q.rf*(2*v)**2):q.rf*(100000/q.rf)**(2*v-1);
  if(!base.bands){
   const t=pedal.tone/100;
   q.ratFilterR=t<=.5?q.ratFilterR+(100000-q.ratFilterR)*(1-2*t)**2:q.ratFilterR*(2-2*t)**2;
  }
 }else if(q.topology==='sd1'){
  const travel=pedal.drive/50;
  q.rf=travel<=1?33000+(q.rf-33000)*travel:q.rf+(1033000-q.rf)*(travel-1);
  if(!base.bands)q.sdTone=clamp(q.sdTone+pedal.tone-50,0,100);
 }else if(q.topology==='wah'||q.topology==='ts9'){
  const wah=q.topology==='wah',lo=wah?4700:51000,hi=wah?104700:551000;
  const travel=pedal.drive/50;
  q.rf=travel<=1?lo+(q.rf-lo)*travel:q.rf+(hi-q.rf)*(travel-1);
  if(!base.bands){
   const key=wah?'wahMix':'tsTone';
   const basePosition=wah||q.tsTaper==null?50:PRESETS.ts9.tsTone;
   const position=pedal.tone;
   q[key]=position<=basePosition?q[key]*(position/basePosition):q[key]+(100-q[key])*((position-basePosition)/(100-basePosition));
  }
 }else if(q.topology==='xdrive'){
  q.rf=clamp(q.rf+(pedal.drive-50)*(XDRIVE.drivePot/100),100,1e7);
 }else if(base.bands&&q.driveMode==='linear100k'){
  // Rf is the total at half rotation of the 100 kΩ linear rheostat.
  q.rf=clamp(q.rf+1000*(pedal.drive-50),100,1e7);
 }else q.rf=Math.max(100,Math.min(1e7,q.rf*10**((pedal.drive-50)/50)));return q;};
 const q=adjust(base);if(base.bands)q.bands=base.bands.map(adjust);return q;
}
function pedalToneR(value,maxR=100000){return value>=100?0:maxR*10**(-2*value/100);}
// Ideal unloaded voltage divider, driven by a low-impedance output.
function outputGain(pedal,position=pedal.level){
 const x=position/100,pot=pedal.levelPot??100000,series=pedal.levelSeries??0,curve=pedal.levelCurve??'B',boost=pedal.outputBoostDb??0;
 if(!Number.isFinite(x)||x<0||x>1||!Number.isFinite(pot)||pot<=0||!Number.isFinite(series)||series<0||!['A','B'].includes(curve)||!Number.isFinite(boost)||boost<0||boost>24)throw Error('出力段の設定を確認してください');
 // This illustrative audio taper gives 10% voltage at half rotation.
 const fraction=curve==='A'&&x>0&&x<1?Math.expm1(Math.log(81)*x)/80:x;
 return fraction*pot/(pot+series)*10**(boost/20);
}
function unityPosition(pedal,dryRms,wetRms){
 if(dryRms<=1e-12||wetRms<=1e-12)return null;
 const target=dryRms/(wetRms*outputGain(pedal,100));
 if(target>1+1e-9)return null;
 const x=Math.min(1,target);
 return 100*(pedal.levelCurve==='A'?Math.log1p(80*x)/Math.log(81):x);
}
function pedalScale(ch,level){return level===100?ch:ch.map(a=>Float32Array.from(a,x=>x*level/100));}
async function processAudio(ch,p,progress=()=>{},yieldFn=()=>Promise.resolve(),rate=48000){
 const {cabinet,cabinetClarity,...withoutCabinet}=p;
 if(cabinet){
  const name=cabinet===true?'closed412':cabinet;
  const legacy=Object.hasOwn(CABINET_MODELS,name), referenced=Object.hasOwn(CABINET_REFERENCES,name);
  if(!legacy&&!referenced)throw Error('キャビネットの種類が不正です');
  const makeStage=legacy
    ?()=>legacyCabinetStage({...CABINET_MODELS[name],...(cabinetClarity?CABINET_RC_CLARITY[name]:null)},rate)
    :()=>referenceCabinetStage((cabinetClarity?CABINET_REFERENCE_CLARITY[name]:null)??CABINET_REFERENCES[name].sections,rate);
  const skipCabinet=band=>band.topology==='x100'?{...band,skipInternalCabinet:true}:band;
  const settings=withoutCabinet.bands?{...withoutCabinet,bands:withoutCabinet.bands.map(skipCabinet)}:skipCabinet(withoutCabinet);
  const result=await processAudio(ch,settings,v=>progress(v*.95),yieldFn,rate);
  const raw=result.pedalRaw??result;
  const A=await cabinetAudio(raw.A,makeStage,yieldFn);
  const B=await cabinetAudio(raw.B,makeStage,yieldFn);
  const dry=await cabinetAudio(result.dry??ch,makeStage,yieldFn);
  progress(1);
  if(!result.pedalRaw)return {...result,params:p,A,B,dry};
  const level=100*outputGain(p.pedal);
  return {...result,params:p,A:pedalScale(A,level),B:pedalScale(B,level),dry,pedalRaw:{A,B}};
 }
 const {inputGainDb=0,...circuitParams}=p;
 if(!Number.isFinite(inputGainDb)||inputGainDb < -36||inputGainDb > 24)throw Error('入力ゲインの範囲: −36〜+24 dB');
 if(inputGainDb!==0){
  const dry=pedalScale(ch,100*10**(inputGainDb/20));
  const result=await processAudio(dry,circuitParams,progress,yieldFn,rate);
  return {...result,params:p,dry};
 }
 if(p.pedal?.enabled){const effective=pedalEffective(p),r=await processAudio(ch,effective,progress,yieldFn,rate),res=pedalToneR(p.pedal.tone,p.pedal.toneR??100000),cap=p.pedal.toneC??4.7;if(res&&(p.bands||!['rat','ts9','wah','sd1'].includes(p.topology))){rcFilter(r.A,'lp',res,cap,rate,true);rcFilter(r.B,'lp',res,cap,rate,true);}const raw={A:r.A,B:r.B},gainPercent=100*outputGain(p.pedal);return {...r,params:p,effective,pedalRaw:raw,A:pedalScale(raw.A,gainPercent),B:pedalScale(raw.B,gainPercent)};}
 if(p.bands)return multibandAudio(ch,p,progress,yieldFn,rate);validate(p);const pre=p.preTone??'off',post=p.postTone??'off';const src=rcFilter(ch,pre,p.preR??10000,p.preC??47,rate);const done=await (!p.topology||p.topology==='passive'?passiveAudio(src,p,progress,yieldFn):ampAudio(src,p,rate,progress,yieldFn));if(post!=='off'){rcFilter(done.A,post,p.postR??10000,p.postC??22,rate,true);rcFilter(done.B,post,p.postR??10000,p.postC??22,rate,true);}return done;}
function parseWav(buffer){const d=new DataView(buffer),str=(o,n)=>String.fromCharCode(...new Uint8Array(buffer,o,n));if(d.byteLength<12||str(0,4)!=='RIFF'||str(8,4)!=='WAVE')throw Error('RIFF/WAVE（リトルエンディアン）のみ対応');let limit=d.getUint32(4,true)+8;if(limit>d.byteLength||limit<12)throw Error('WAVが途中で切れています');let fmt=null,data=null;for(let o=12;o+8<=limit;){const id=str(o,4),n=d.getUint32(o+4,true),q=o+8;if(q+n>limit)throw Error('WAVチャンクが不正です');if(id==='fmt '&&n>=16){let format=d.getUint16(q,true),channels=d.getUint16(q+2,true),rate=d.getUint32(q+4,true),align=d.getUint16(q+12,true),bits=d.getUint16(q+14,true),valid=bits;if(format===65534){if(n<40||d.getUint16(q+16,true)<22)throw Error('拡張WAVヘッダーが不正');valid=d.getUint16(q+18,true)||bits;format=d.getUint32(q+24,true);const guid=[0,0,16,0,128,0,0,170,0,56,155,113];if(guid.some((v,i)=>d.getUint8(q+28+i)!==v))throw Error('未対応の拡張WAV形式');}fmt={format,channels,rate,align,bits,valid};}else if(id==='data'&&!data)data={q,n};o=q+n+(n&1);}
 if(!fmt||!data)throw Error('fmt/dataがありません');const {format,channels,rate,align,bits,valid}=fmt;if(![1,2].includes(channels)||rate<8000||rate>192000||!((format===1&&[8,16,24,32].includes(bits))||(format===3&&[32,64].includes(bits)))||align!==channels*bits/8||valid<1||valid>bits||data.n%align)throw Error('対応形式: mono/stereo・PCM 8/16/24/32bit または float32/64・8〜192kHz');let n=data.n/align;if(!n||n/rate>120||n*channels>12000000)throw Error('空のWAV、または120秒 / 合計1200万サンプルを超えています');const out=Array.from({length:channels},()=>new Float32Array(n));let q=data.q;for(let i=0;i<n;i++)for(let c=0;c<channels;c++,q+=bits/8){let x;if(format===3)x=bits===32?d.getFloat32(q,true):d.getFloat64(q,true);else if(bits===8)x=(d.getUint8(q)-128)/128;else if(bits===16)x=d.getInt16(q,true)/32768;else if(bits===24){let v=d.getUint8(q)|(d.getUint8(q+1)<<8)|(d.getUint8(q+2)<<16);x=(v<<8>>8)/8388608;}else x=d.getInt32(q,true)/2147483648;if(!Number.isFinite(x)||Math.abs(x)>16)throw Error('非有限値、または±16を超えるサンプルは扱えません');out[c][i]=x;}return {ch:out,rate,format,bits};}
function wav(ch,rate,format='float'){const bytes=format==='float'?4:2,n=ch[0].length,C=ch.length,data=n*C*bytes,header=format==='float'?56:44,b=new ArrayBuffer(header+data),d=new DataView(b);const str=(o,s)=>[...s].forEach((x,i)=>d.setUint8(o+i,x.charCodeAt(0)));str(0,'RIFF');d.setUint32(4,b.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');d.setUint32(16,16,true);d.setUint16(20,format==='float'?3:1,true);d.setUint16(22,C,true);d.setUint32(24,rate,true);d.setUint32(28,rate*C*bytes,true);d.setUint16(32,C*bytes,true);d.setUint16(34,8*bytes,true);let o=36;if(format==='float'){str(o,'fact');d.setUint32(o+4,4,true);d.setUint32(o+8,n,true);o+=12;}str(o,'data');d.setUint32(o+4,data,true);o+=8;let clips=0;for(let i=0;i<n;i++)for(let c=0;c<C;c++,o+=bytes){const x=ch[c][i];if(format==='float')d.setFloat32(o,x,true);else {if(Math.abs(x)>1)clips++;d.setInt16(o,Math.max(-32768,Math.min(32767,Math.round(x*32768))),true);}}return {buffer:b,clips};}
// Original synthetic clavinet-like phrase: repeated notes at different velocities, riff and chord.
// Deterministic original phrases: different rhythms, registers, chords and dynamics.
const CLAV_PATTERNS={
 'clav-funk':{seconds:32,bpm:120,bars:15},
 'clav-blues':{seconds:48,bpm:80,bars:15},
 'clav-session':{seconds:72,bpm:100,bars:29}
};
function clavinetPattern(kind){
 const p=CLAV_PATTERNS[kind],beat=60/p.bpm,events=[],put=(bar,b,semi,vel,len)=>events.push([.08+(bar*4+b)*beat,semi,vel,len*beat]);
 const roots=[0,0,5,0,7,5,0,0],blues=[0,0,0,0,5,5,0,0,7,5,0,7];
 for(let bar=0;bar<p.bars;bar++){
  const last=bar===p.bars-1,root=kind==='clav-blues'?blues[bar%12]:roots[bar%8],section=Math.floor(bar/4)%4;
  const strength=[.48,.83,1,.65][section];
  if(last){for(const [n,v] of [[0,.94],[7,.72],[12,.60]])put(bar,0,n,v,2.5);continue;}
  let phrase;
  if(kind==='clav-funk'){
   const riffs=[[[0,-12,.94,.28],[.5,0,.45,.19],[.75,3,.78,.12],[1.25,7,1,.18],[1.75,5,.56,.16],[2,0,.85,.25],[2.75,10,.68,.16],[3.25,12,.92,.17],[3.75,7,.44,.12]],[[0,-12,.92,.32],[.75,0,.54,.14],[1,7,.85,.18],[1.5,10,.82,.18],[2.25,3,.64,.20],[2.5,5,.95,.12],[3,0,.88,.20],[3.5,7,.51,.18]]];phrase=riffs[bar%2];
  }else if(kind==='clav-blues'){
   phrase=bar%4===3?[[0,0,.82,.64],[1,3,.68,.34],[1.67,5,.86,.20],[2,6,.93,.25],[2.67,7,.80,.28],[3,12,1,.72]]:[[0,-12,.83,.58],[.67,0,.49,.25],[1,3,.71,.54],[1.67,5,.59,.25],[2,7,.96,.56],[2.67,10,.57,.25],[3,7,.81,.62]];
  }else{
   // Alternating sparse soft chords, double-stops, accented riff and sustained notes.
   phrase=[[[0,-12,.63,1.6],[0,0,.42,1.6],[0,7,.38,1.6],[2,3,.70,1.1],[2,10,.51,1.1]],[[0,0,.91,.38],[0,7,.73,.38],[.75,3,.49,.3],[1.5,5,.82,.35],[1.5,12,.70,.35],[2.25,7,.92,.5],[3.25,10,.6,.35]],[[0,-12,.97,.32],[.5,0,.48,.2],[1,3,.97,.32],[1.5,5,.66,.2],[2,7,1,.46],[2.75,10,.71,.18],[3,12,.93,.55]],[[0,0,.91,2.4],[0,3,.74,2.4],[0,7,.65,2.4],[3,-12,.50,.6]]][section];
  }
  for(const [b,n,v,len] of phrase)put(bar,b,root+n,Math.max(.14,Math.min(1,v*strength)),len);
 }
 return {events,seconds:p.seconds};
}
function clavinetDemo(freq,amp,rate,dynamics=1,long=false,variant=null){
 const events=[[.08,0,.25,.37],[.60,0,.50,.37],[1.12,0,.75,.37],[1.64,0,1,.37],[2.20,0,.85,.16],[2.42,3,.45,.16],[2.64,5,.75,.16],[2.86,7,.95,.19],[3.14,0,.50,.22],[3.42,12,.90,.24],[3.74,0,.85,.55],[3.74,7,.70,.55],[3.74,12,.62,.55],[4.38,0,.32,.28]];
 if(long){
  // 8 bars at 112 BPM, with a quiet/strong repeat, syncopation and two-note/chord figures.
  const beat=60/112, start=4.9;
  const riffs=[[[0,-12,.52,.36],[.75,0,.43,.16],[1,3,.75,.34],[1.75,5,.60,.17],[2,7,.83,.36],[2.75,5,.48,.16],[3,3,.66,.30],[3.5,0,.92,.29]],[[0,-12,.94,.42],[.5,0,.65,.24],[1,3,.91,.32],[1.5,5,.68,.19],[2,7,1,.42],[2.75,10,.81,.18],[3,12,.91,.53]],[[0,-5,.70,.6],[0,2,.52,.6],[0,5,.43,.6],[1.5,5,.44,.23],[2,7,.73,.33],[2.5,10,.64,.18],[3,12,.93,.52]],[[0,-12,.39,.62],[.75,0,.32,.2],[1.25,3,.45,.24],[2,5,.40,.4],[3,7,.52,.35],[3.5,3,.30,.25]],[[0,-12,.98,.45],[.75,0,.80,.17],[1,3,.99,.34],[1.75,5,.81,.19],[2,7,1,.38],[2.75,5,.79,.17],[3,3,.98,.31],[3.5,0,1,.30]],[[0,0,.85,.48],[0,7,.65,.48],[0,12,.57,.48],[1,3,.65,.35],[1.5,5,.84,.17],[2,7,.97,.48],[2.75,10,.55,.2],[3,12,.90,.50]],[[0,-5,.77,.6],[0,2,.62,.6],[0,5,.52,.6],[1.25,10,.70,.28],[2,12,.96,.36],[2.75,10,.58,.17],[3,7,.79,.47]],[[0,-12,.82,.45],[.75,0,.42,.24],[1.25,3,.64,.29],[2,0,.94,1.65],[2,7,.78,1.65],[2,12,.65,1.65]]];
  for(let bar=0;bar<riffs.length;bar++)for(const [b,n,v,d] of riffs[bar])events.push([start+(bar*4+b)*beat,n,v,d*beat]);
 }
 let seconds=long?23:4.9;if(variant){const p=clavinetPattern(variant);events.splice(0,events.length,...p.events);seconds=p.seconds;}
 const out=new Float32Array(Math.round(seconds*rate)),notes=[];
 for(const [start,semi,vel,len] of events){const f=freq*2**(semi/12),v=1-dynamics*(1-vel),n0=Math.round(start*rate),n=Math.min(out.length-n0,Math.round((len+.08)*rate)),strength=v**1.45,attack=.0025-.0015*v;notes.push({start,frequency:f,velocity:v,duration:len});
  const partials=[];for(let h=1;h<=24&&h*f<rate*.45;h++){const pickup=(Math.sin(Math.PI*.21*h)-.35*Math.sin(Math.PI*.63*h))/h,weight=pickup*Math.exp(-h*(.065+.18*(1-v))),decay=1.5+.32*h;partials.push({weight,decay,phase:2*Math.PI*f*h*Math.sqrt(1+.000016*h*h),offset:.15*h});}
  for(let i=0;i<n;i++){const t=i/rate,env=(1-Math.exp(-t/attack))*Math.exp(-Math.max(0,t-len)/.012);let y=0;for(const h of partials)y+=h.weight*Math.exp(-t*h.decay)*Math.sin(t*h.phase+h.offset);out[n0+i]+=strength*env*y;}}
 const peak=stats([out]).peak;if(peak>0)for(let i=0;i<out.length;i++)out[i]*=amp/peak;return {ch:[out],rate,notes,dynamics};
}

function demo(kind='sine',freq=440,amp=.8,rate=48000,dynamics=1){if(kind==='clav'||kind==='clav-long'||CLAV_PATTERNS[kind])return clavinetDemo(freq,amp,rate,dynamics,kind==='clav-long',CLAV_PATTERNS[kind]?kind:null);const n=rate*3,a=new Float32Array(n);for(let i=0;i<n;i++){const t=i/rate,fade=Math.min(1,t/.02,(3-t)/.04);if(kind==='sine')a[i]=amp*fade*Math.sin(2*Math.PI*freq*t);else {let y=0;for(let k=1;k<=7;k++)y+=Math.sin(2*Math.PI*freq*k*t+.17*k)*Math.exp(-t*(1.1+k*.28))/k; a[i]=amp*fade*y*.62;}}return {ch:[a],rate};}
function fft(re,im){const N=re.length;for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){[re[i],re[j]]=[re[j],re[i]];[im[i],im[j]]=[im[j],im[i]];}}for(let len=2;len<=N;len*=2){const phi=-2*Math.PI/len;for(let i=0;i<N;i+=len)for(let k=0;k<len/2;k++){const c=Math.cos(phi*k),s=Math.sin(phi*k),u=i+k,v=u+len/2,x=re[v]*c-im[v]*s,y=re[v]*s+im[v]*c;re[v]=re[u]-x;im[v]=im[u]-y;re[u]+=x;im[u]+=y;}}}
function analyze(x,rate,start,f0,requested=8192){let available=x.length-start,n=Math.min(requested,available);if(n<32)return null;let N=2**Math.ceil(Math.log2(n)),re=new Float64Array(N),im=new Float64Array(N),win=new Float64Array(n),sum=0;for(let i=0;i<n;i++){let w=.5-.5*Math.cos(2*Math.PI*i/(n-1));sum+=w;win[i]=x[start+i]*w;re[i]=win[i];}fft(re,im);const spec=Array.from({length:N/2+1},(_,i)=>Math.hypot(re[i],im[i])*(i===0||i===N/2?1:2)/sum);const harmonics=[];for(let h=1;h<=10;h++){let hz=f0*h;if(hz>=rate/2||hz<=0){harmonics.push(null);continue;}let re=0,im=0,w=2*Math.PI*hz/rate;for(let i=0;i<n;i++){re+=win[i]*Math.cos(w*i);im-=win[i]*Math.sin(w*i);}harmonics.push(2*Math.hypot(re,im)/sum);}return {spec,harmonics,n,N,df:rate/N,thd:harmonics[0]>1e-10?Math.sqrt(harmonics.slice(1).reduce((s,x)=>s+(x||0)**2,0))/harmonics[0]:null};}
// Reactive feedback and complementary three-way split. All voltages are relative to Vref.
function validateFeedback(p){for(const k of ['cfPF','cgNF']){const v=p[k]??0;if(!Number.isFinite(v)||v<0||v>(k==='cfPF'?1e7:1e5))throw Error(k+' 容量の範囲外');}}
function reactiveStepper(p,physical,m,post,rail,a0,rate){
 const c=2*Math.PI*p.gbw*1e6/rate,ds=p.slew*1e6/rate,cf=(p.cfPF??0)*1e-12*rate,cg=(p.cgNF??0)*1e-9*rate,rg=p.rg+(cg?1/cg:0),g=1/p.rf+cf,alpha=1/(1+1/c+1/a0),diode=p.topology==='feedback';
 const branches=p.branches??{pos:[{type:p.diode,vf:p.vf,isNa:p.isNa,n:p.n,rs:p.rs}],neg:[{type:p.diode,vf:p.vf,isNa:p.isNa,n:p.n,rs:p.rs}]};
 // Solve G*d+I_D(d)=rhs. For fixed/linear voltage relations G is constant.
 function makeSolver(a){const G=(1-a)/rg+g,R=1/G;if(!diode)return rhs=>rhs*R;if(!physical)return rhs=>m.hard(rhs*R);
  const net=networkModel({...p,branches,r:R}),N=16384,lim=8*rail+1,plus=new Float64Array(N+1),neg=new Float64Array(N+1);for(let i=1;i<=N;i++){plus[i]=net.solve(lim*i/N);neg[i]=net.solve(-lim*i/N);}return rhs=>{const x=rhs*R,z=Math.abs(x)*N/lim;if(z>=N)return net.solve(x);const j=Math.floor(z),t=x<0?neg:plus;return t[j]+(t[j+1]-t[j])*(z-j);};}
 const fixed=makeSolver(0),free=makeSolver(alpha);let y=0,dprev=0,w=0,peakAmp=0,sat=0,slewCount=0,imax=0,pmax=0;
 return {step(x){const old=y,lo=Math.max(-rail,old-ds),hi=Math.min(rail,old+ds),bias=cf*dprev-w/rg,at=z=>fixed(z/rg+bias),dl=at(lo);let d;
  if(lo-old-c*(x-(lo-dl)-lo/a0)>=0){y=lo;d=dl;}else{const dh=at(hi);if(hi-old-c*(x-(hi-dh)-hi/a0)<=0){y=hi;d=dh;}else{const beta=alpha*(x+old/c);d=free(beta/rg+bias);y=clamp(alpha*d+beta,lo,hi);if(y===lo||y===hi)d=at(y);}}
  const ig=(y-d-w)/rg,id=diode?ig-d/p.rf-cf*(d-dprev):0; if(cg)w+=ig/cg;dprev=d;
  peakAmp=Math.max(peakAmp,Math.abs(y));if(Math.abs(y)>=rail-1e-6)sat++;if(Math.abs(y-old)>=ds-1e-6)slewCount++;
  const out=post(y),i=p.topology==='post'?Math.abs(y-out)/p.r:Math.abs(id),v=p.topology==='post'?out:d;imax=Math.max(imax,i);pmax=Math.max(pmax,Math.abs(v)*i);return out;},metrics:()=>({peakAmp,sat,slewCount,imax,pmax})};
}
// Cascaded independent one-pole lowpasses with matched complementary outputs: L+M+H=x.
function splitBands(ch,lo,hi,rate){if(!(lo>0&&lo<hi&&hi<rate/2))throw Error('分割周波数は 0 < 低域境界 < 高域境界 < サンプルレート/2');const a=-Math.expm1(-2*Math.PI*lo/rate),b=-Math.expm1(-2*Math.PI*hi/rate),out=[[],[],[]];for(const src of ch){const L=new Float32Array(src.length),M=new Float32Array(src.length),H=new Float32Array(src.length);let l=0,h=0;for(let i=0;i<src.length;i++){const x=src[i];l+=a*(x-l);h+=b*(x-h);L[i]=l;M[i]=h-l;H[i]=x-h;}out[0].push(L);out[1].push(M);out[2].push(H);}return out;}
function validateBands(p,rate){if(!p.bands)return;if(p.bands.length!==3)throw Error('3帯域を指定してください');if(!Number.isFinite(p.splitLo)||!Number.isFinite(p.splitHi)||!(p.splitLo>=20&&p.splitHi>p.splitLo&&p.splitHi<rate/2))throw Error('分割周波数: 20Hz以上、低域境界 < 高域境界 < サンプルレート/2');for(const b of p.bands){validate(b);if(!['scaled','fixed','linear100k'].includes(b.driveMode??'scaled'))throw Error('帯域のDRIVE連動が不正です');if(!Number.isFinite(b.mixDb)||b.mixDb< -60||b.mixDb>12||!Number.isFinite(b.delayMs)||b.delayMs<0||b.delayMs>20)throw Error('帯域レベル/遅延の範囲外');}}
async function multibandAudio(ch,p,progress,yieldFn,rate){validateBands(p,rate);const bands=splitBands(ch,p.splitLo,p.splitHi,rate),A=ch.map(x=>new Float32Array(x.length)),B=ch.map(x=>new Float32Array(x.length)),bandMetrics=[];let imax=0,pmax=0,hardImax=0;
 for(let k=0;k<3;k++){const b=p.bands[k],src=bands[k];let r;if(b.bypass)r={A:src,B:src,imax:0,pmax:0,hardImax:0};else r=await processAudio(src,b,v=>progress((k+v*.9)/3),yieldFn,rate);const gain=b.mute?0:10**(b.mixDb/20)*(b.invert?-1:1),delay=Math.round(b.delayMs*rate/1000);let ar=r.A,br=r.B;if(b.limit){ar=splitBands(ar,p.splitLo,p.splitHi,rate)[k];br=r.B===r.A?ar:splitBands(br,p.splitLo,p.splitHi,rate)[k];}bandMetrics.push({band:k,params:b,A:stats(ar),B:stats(br),ampA:r.ampA??null,ampB:r.ampB??null,imax:r.imax,pmax:r.pmax,hardImax:r.hardImax,delaySamples:delay});for(let c=0;c<ch.length;c++)for(let i=delay;i<ch[c].length;i++){A[c][i]+=gain*ar[c][i-delay];B[c][i]+=gain*br[c][i-delay];}imax=Math.max(imax,r.imax);pmax=Math.max(pmax,r.pmax);hardImax=Math.max(hardImax,r.hardImax);bands[k]=null;progress((k+1)/3);await yieldFn();}
 return {A,B,params:{...p},bandMetrics,imax,pmax,hardImax};}

// Use the pre-LEVEL effect as the audition reference. Each gain is fixed for the entire clip.
function bypassMatch(dry,wet){
 const matched=dry.rms>1e-12&&wet.rms>1e-12;
 const dryGain=matched?wet.rms/dry.rms:1,wetGain=1;
 const peak=Math.max(dry.peak*dryGain,wet.peak);
 const safe=peak>.98?.98/peak:1;
 return {dryGain,wetGain,safe,matched};
}
const api={tsToneRatio,outputGain,unityPosition,bypassMatch,pedalEffective,pedalToneR,pedalScale,splitBands,validateBands,toneCutoff,rcFilter,part,stringModel,VERSION,DEFAULTS,XDRIVE,FIG3,A25,DIODES,OPAMPS,PRESETS,CABINET_REFERENCES,powerInfo,circuit,validate,model,lut,stats,filters,processAudio,parseWav,wav,demo,analyze};if(typeof module!=='undefined')module.exports=api;else root.DiodeCore=api;
})(globalThis);
