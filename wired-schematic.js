// Conventional drawing of the existing DIY netlists. Coordinates are on a shared
// drafting grid; symbols and physical pin assignments are taken from the netlist.
const WiredSchematic=(()=>{
 const grid=16;
 const referenceNets=new Set(['VCC','GND','VREF']);
 function create(drawing,title,type,rows,terminals){
  const page=drawing.sheet(title+' / 9 V DIY schematic');
  page.tab='一枚回路図';
  const byRef=new Map(rows.map(row=>[row[0],row]));
  const pins=new Map(),wires=new Map(),labels=new Map();
  const spacedLabels=type==='xdrive';
  const line=(x,y,a,b,layer)=>page.line(x*grid,y*grid,a*grid,b*grid,layer);
  const text=(x,y,s,size=14)=>page.txt(x*grid,y*grid,s,size);
  function symbol(ref,x,y,d='right'){
   const [,,kind,...nets]=byRef.get(ref);
   if(pins.has(ref))throw Error('Duplicate symbol '+ref);
   const value=byRef.get(ref)[1];
   const turn=(u,v)=>d==='down'?[x-v,y+u]:d==='left'?[x-u,y-v]:d==='up'?[x+v,y-u]:[x+u,y+v];
   const stroke=(a,b,c,e)=>line(...turn(a,b),...turn(c,e),'SYMBOL');
   const path=(...points)=>points.slice(1).forEach(([u,v],i)=>stroke(...points[i],u,v));
   const pin=(i,u,v)=>{const [a,b]=turn(u,v);return {x:a,y:b,net:nets[i]};};
   let ends;
   if(kind==='ampA'||kind==='ampB'){
    path([-1.2,-1.55],[-1.2,1.55],[1.4,0],[-1.2,-1.55]);
    stroke(-2,-1,-1.2,-1);stroke(-2,1,-1.2,1);stroke(1.4,0,2,0);
    if(spacedLabels){
     text(x-2.5,y-1.32,terminals[kind][0],11);text(x-2.5,y+1.85,terminals[kind][2],11);
    }else{
     text(x-1.05,y-.75,terminals[kind][0],12);text(x-1.05,y+1.2,terminals[kind][2],12);
    }
    text(x+1.2,y-.35,terminals[kind][1].split(' ')[0],12);
    ends=[pin(0,-2,-1),pin(1,2,0),pin(2,-2,1)];
   }else if(kind==='fet'){
    stroke(-2,0,-.25,0);path([-.62,-.21],[-.25,0],[-.62,.21]);stroke(0,-1,0,1);
    path([0,1],[.8,1],[.8,2]);path([0,-1],[.8,-1],[.8,-2]);
    text(x+.95,y-1.2,'D',12);text(x+.95,y+1.5,'S',12);text(x-.85,y-.3,'G',12);
    ends=[pin(0,-2,0),pin(1,.8,2),pin(2,.8,-2)];
   }else if(kind==='switch'){
    stroke(-2,-1,-1.3,-1);stroke(-2,1,-1.3,1);stroke(1.3,0,2,0);stroke(1.3,0,-1.22,-.84);
    for(const [u,v] of [[-1.3,-1],[-1.3,1],[1.3,0]]){const [a,b]=turn(u,v);page.dot(a*grid,b*grid);}
    if(spacedLabels&&d==='left'){
     text(x+.24,y+1.8,'ON',10);text(x+.24,y-1.35,'OFF',10);text(x-2.9,y+.9,'COM',10);
    }else{
     text(x-1.75,y-1.23,'ON',10);text(x-1.75,y+1.75,'OFF',10);text(x+1,y+.9,'COM',10);
    }
    ends=[pin(0,-2,-1),pin(1,-2,1),pin(2,2,0)];
   }else if(['trs','ts','power'].includes(kind)){
    path([-1.2,-1.7],[-1.2,nets.length===3?1.7:.7],[1.35,nets.length===3?1.7:.7],[1.35,-1.7],[-1.2,-1.7]);
    ends=nets.map((_,i)=>{
     stroke(1.35,i-1,3,i-1);
     const name=spacedLabels&&terminals[kind][i]==='SLEEVE'?'SLV':terminals[kind][i];
     text(x-1,y+i-.75,name,11);return pin(i,3,i-1);
    });
   }else{
    const resistor=kind==='r'||kind==='pot',cap=kind==='cap'||kind==='cap+',battery=kind==='port';
    const half=resistor ? .85 : cap ? .18 : battery ? .38 : .5;
    stroke(-2,0,-half,0);stroke(half,0,2,0);
    if(resistor){
     path([-half,0],[-.65,-.3],[-.4,.3],[-.14,-.3],[.14,.3],[.4,-.3],[.65,.3],[half,0]);
    }else if(cap||battery){
     stroke(-half,-.62,-half,.62);stroke(half,battery?-.32:-.62,half,battery ? .32 : .62);
     if(kind==='cap+'||battery){stroke(-.69,-.64,-.35,-.64);stroke(-.52,-.83,-.52,-.45);}
    }else{
     path([-half,-.49],[half,0],[-half,.49],[-half,-.49]);stroke(half,-.57,half,.57);
     if(kind==='led')for(const u of [-.45,.1]){stroke(u,-.7,u+.4,-1.13);path([u+.15,-1.1],[u+.4,-1.13],[u+.35,-.88]);}
    }
    ends=[pin(0,-2,0),pin(1,2,0)];
    if(kind==='pot'){
     stroke(0,2,0,.12);path([-.2,.47],[0,.12],[.2,.47]);ends.push(pin(2,0,2));
     for(const [i,u,v] of [[0,-1.4,.9],[1,1.15,.9],[2,.38,1.4]]){
      const [a,b]=turn(u,v);text(a,b,terminals[kind][i].charAt(0),10);
     }
    }
   }
   const vertical=d==='down'||d==='up';
   const isAmp=kind==='ampA'||kind==='ampB',isSwitch=kind==='switch',isFet=kind==='fet',isLed=kind==='led';
   let tx=vertical?x+.9:x-(isAmp?1.1:1.2);
   let ty=vertical?y-.6:y-(isSwitch?2.65:isAmp?2.3:isLed?1.95:isFet?1.1:1.4);
   let description=value.replace(' / DIP-8','').replace(' film','').replace(' ceramic','');
   if(spacedLabels){
    ty=vertical?y-.84:y-2.35;
    if(vertical)tx=x+1.32;
    if(isAmp)ty=y-3.8;
    if(isSwitch){ty=y+3.15;description='3PDT';}
    if(kind==='ts'||kind==='trs'){
     ty=y-(kind==='trs'?4.8:5.6);description=kind==='trs'?'TRS input':'TS output';
    }
    if(kind==='power')ty=y-4.3;
    if(ref==='VR_LEVEL'){tx=x+1.65;ty=y+1.48;}
    text(tx,ty,ref,14);
    text(tx,ty+1.12,description,11);
   }else{
    text(tx,ty,ref,15);
    text(tx,ty+.88,description,12);
   }
   pins.set(ref,ends);
  }
  function point(value){
   if(Array.isArray(value))return {x:value[0],y:value[1]};
   const [ref,index='0']=value.split(':');
   const p=pins.get(ref)?.[Number(index)];
   if(!p)throw Error('Unknown pin '+value+' in '+type);
   return p;
  }
  function join(pin,...route){
   let start=point(pin);
   const net=start.net;
   if(!net)throw Error('Wire must start at a pin');
   const segments=wires.get(net)??[];
   for(const next of route){
    const end=point(next);
    if(end.net&&end.net!==net)throw Error(type+': '+pin+' cannot connect to '+next);
    if(start.x!==end.x&&start.y!==end.y)throw Error(type+': bend required near '+pin+' '+JSON.stringify([start,end]));
    if(start.x!==end.x||start.y!==end.y)segments.push([start.x,start.y,end.x,end.y]);
    start=end;
   }
   wires.set(net,segments);
  }
  const s=symbol,j=join;
  function connect(a,b){
   const p=point(a),q=point(b);
   j(a,[q.x,p.y],b);
  }
  function at(pin,x,y){
   const p=point(pin);
   j(pin,[x,p.y],[x,y]);
  }
  function mark(pin,x,y){
   const {net}=point(pin);
   if(!referenceNets.has(net)&&!['NC','UNUSED_OUT'].includes(net))throw Error('Invalid local label '+net);
   const end=[x,y];
   at(pin,...end);
   labels.set(end.join(','),{end,net});
   if(net==='GND'){
    line(x-.6,y,x+.6,y,'SYMBOL');line(x-.38,y+.2,x+.38,y+.2,'SYMBOL');line(x-.16,y+.4,x+.16,y+.4,'SYMBOL');
   }else if(net==='VCC'||net==='VREF'){
    const sign=net==='VCC'?-1:1;
    line(x,y,x,y+sign*.5,'SYMBOL');
    line(x-.4,y+sign*.5,x+.4,y+sign*.5,'SYMBOL');
    if(net==='VCC')text(x-.72,y-.9,net,12);
    else text(x-.8,y+1.5,net,12);
   }else text(x+.25,y+.2,net==='NC'?net:'Unused',12);
  }
  function below(pin,d=1.2){const p=point(pin);mark(pin,p.x,p.y+d);}
  function above(pin,d=1.2){const p=point(pin);mark(pin,p.x,p.y-d);}
  function follow(amp,y){
   const p=point(amp+':1'),q=point(amp+':2');
   j(amp+':1',[p.x+1,p.y],[p.x+1,y],[q.x-1,y],[q.x-1,q.y],amp+':2');
  }
  function jfetInput(y){
   s('C1',13,y);s('R1',25,y);s('Q1',31,y);s('R5',19,y+5,'down');s('R6',32,y+7,'down');
   s('C3',38,y+3);
   j('C1:1','R1');j('R1:1','Q1');connect('R5','C1:1');below('R5:1');
   mark('Q1:2',31.8,y-4);connect('Q1:1','R6');below('R6:1');
   j('Q1:1',[31.8,y+3],[36,y+3],'C3');
   if(type!=='wah'){
    s('R_BIAS',43,y+8,'down');j('R_BIAS',[43,y+3],'C3:1');below('R_BIAS:1');
   }
  }
  function level(ref,x,y,sd=false){
   s('C_OUT',x,y);
   if(sd){s('R_OUT',x+9,y);j('C_OUT:1','R_OUT');}
   const px=x+(sd?17:9);
   s('VR_LEVEL',px,y+3,'up');
   j(sd?'R_OUT:1':'C_OUT:1',[px,y],[px,y+1],'VR_LEVEL:1');
   below('VR_LEVEL',1); // The bottom end of the vertical pot is grounded.
   connect(ref,'C_OUT');
  }
  function gain(amp,x,y,config={}){
   const {rg,cg,rf,vr,cf,diodes=[],branch2}=config;
   s(amp,x,y);
   const n=x-6,o=x+6,ny=y+1;
   j(amp+':2',[n,ny]);j(amp+':1',[o,y]);
   if(rg){
    s(rg,n,y+5,'down');j(amp+':2',[n,ny],rg);
    if(cg){s(cg,n,y+11,'down');j(rg+':1',cg);below(cg+':1');}
    else if(point(rg+':1').net==='VREF')below(rg+':1');
   }
   if(branch2){
    const [r,c]=branch2; s(r,n-7,y+5,'down');s(c,n-7,y+11,'down');
    j(amp+':2',[n-7,ny],r);j(r+':1',c);below(c+':1');
   }
   let row=y-5;
   if(rf||vr){
    const reverseRf=rf&&!vr&&byRef.get(rf)[3]===point(amp+':1').net;
    if(rf)s(rf,vr?x-3:x,row,reverseRf?'left':'right');
    if(vr){
     const reversed=byRef.get(vr)[3]===point(amp+':1').net;
     s(vr,rf?x+4:x,row,reversed?'left':'right');
     const from=reversed?1:0,to=reversed?0:1;
     if(rf){j(amp+':2',[n,ny],[n,row],rf);j(rf+':1',vr+':'+from);}
     else if(point(amp+':2').net===point(vr+':'+from).net) j(amp+':2',[n,ny],[n,row],vr+':'+from);
     j(vr+':'+to,[o,row],[o,y],amp+':1');
     const p=point(vr+':2'),q=point(vr+':'+(reversed?from:to));
     j(vr+':2',[q.x,p.y],vr+':'+(reversed?from:to));
    }else{
     j(amp+':2',[n,ny],[n,row],rf+':'+(reverseRf?1:0));
     j(rf+':'+(reverseRf?0:1),[o,row],[o,y],amp+':1');
    }
    row-=5;
   }
   if(cf){
    const reversed=byRef.get(cf)[3]===point(amp+':1').net;
    s(cf,x,row,reversed?'left':'right');
    j(amp+':2',[n,ny],[n,row],cf+':'+(reversed?1:0));
    j(amp+':1',[o,y],[o,row],cf+':'+(reversed?0:1));
    row-=4;
   }
   for(const branch of diodes){
    const reverse=byRef.get(branch[0])[3]===point(amp+':1').net;
    const ordered=reverse?branch.slice().reverse():branch;
    for(const [i,d] of ordered.entries())s(d,x+7*(i-(ordered.length-1)/2),row,reverse?'left':'right');
    j(amp+':2',[n,ny],[n,row],ordered[0]+':'+(reverse?1:0));
    for(let i=1;i<ordered.length;i++)j(ordered[i-1]+':'+(reverse?0:1),ordered[i]+':'+(reverse?1:0));
    j(amp+':1',[o,y],[o,row],ordered.at(-1)+':'+(reverse?0:1));
    row-=4;
   }
  }
  function shunt(pair,x,y){
   for(const [i,d] of pair.entries()){
    const flip=i===1;
    s(d,x+i*7,y+5,flip?'up':'down');
    below(d+':'+(flip?0:1));
   }
   const a=pair[0],b=pair[1]+':1';
   j(b,[x+7,y],[x,y],a+':0');
   return [x,y];
  }
  function caseHardware(y,inPin,outPin,right){
   // The bypass wire runs over the full circuit. The other two poles are ganged.
   s('J1',4,y-2);s('SW1A',11,y+7,'left');
   s('SW1B',right,y);s('J3',right+9,y+4);
   j('J1',[8,y-3],[8,6],[right-4,6],[right-4,y+1],'SW1B:1');
   j('J1',[8,y-3],[8,y+4],[14,y+4],[14,y+8],'SW1A');
   mark('SW1A:1',13,y+5);
   const a=point(inPin);
   j('SW1A:2',[9,a.y],inPin);
   const b=point(outPin);
   j('SW1B',[right-6,y-1],[right-6,b.y],outPin);
   if(spacedLabels)j('SW1B:2',[right+14,y],[right+14,y+3],'J3');
   else j('SW1B:2',[right+4,y],[right+4,y+3],[right+15,y+3],'J3');
   mark('J1:1',7.5,y-.5);mark('J3:1',right+13,y+5);
   s('R18',right-12,y+15,'down');s('D3',right-12,y+21,'down');s('SW1C',right-12,y+27);
   above('R18');j('R18:1','D3');j('D3:1',[right-12,y+24],[right-15,y+24],[right-15,y+26],'SW1C');
   mark('SW1C:1',right-15,y+29);mark('SW1C:2',right-8,y+29);
   text(right-12,y+(spacedLabels?33.5:31.5),'SW1A/B/C: ganged 3PDT',13);
  }
  function supply(y){
   text(5,y-6,'9 V battery and bias',19);
   s('BT1',8,y,'down');s('D4',15,y-2);
   j('BT1',[8,y-2],'D4');mark('D4:1',20,y-4);
   s('R19',34,y+1,'down');s('R20',34,y+8,'down');
   s('C12',24,y+2,'down');s('C8',spacedLabels?30:29,y+2,'down');s('C13',43,y+8,'down');
   j('D4:1',[34,y-2],[34,y-1],'R19');
   j('C12',[24,y-2]);j('C8',[point('C8').x,y-2]);
   below('C12:1');below('C8:1');below('R20:1');below('C13:1');
   j('R19:1',[34,y+5],[43,y+5],'C13');j('R20',[34,y+5]);
   if(byRef.has('C_PWR2')){
    s('U1B',49,y+5);j('U1B',[45,y+4],[45,y+5],[43,y+5]);follow('U1B',y+9);
    mark('U1B:1',53,y+8);
   }else mark('R19:1',spacedLabels?41:39,y+7);
   const chips=rows.filter(row=>row[2]==='power');
   for(const [i,[ref]] of chips.entries()){
    const x=12+i*14,py=y+18;s(ref,x,py);
    mark(ref,x+4,py-3);mark(ref+':1',x+4,py+2);
    if(i>0){
     const cap='C_PWR'+(i+1),cx=x+8;
     s(cap,cx,py-1,'down');
     mark(cap,cx,py-4);below(cap+':1');
    }
   }
   // Battery return is switched at the input jack, not tied to circuit ground.
   j('BT1:1',[8,y+2],[5,y+2],[5,y-4],[2,y-4],[2,9],[9,9],[9,mainY-1],'J1:2');
  }
  function xDrive(y){
   s('C_HP',14,y);s('R_HP',20,y+6,'down');s('U1A',30,y+1);
   j('C_HP:1','U1A');j('R_HP',[20,y]);below('R_HP:1');follow('U1A',y+7);
   s('R_LP',44,y+1);s('C_LP',51,y+7,'down');
   gain('U1B',68,y+2,{rg:'RG1',cg:'CG1',rf:'RF1',vr:'VR_DRIVE'});
   j('U1A:1','R_LP');j('R_LP:1','U1B');j('C_LP',[51,y+1]);below('C_LP:1');
   s('C_CLIP',83,y+2);s('R_CLIP',94,y+2);
   j('U1B:1','C_CLIP');j('C_CLIP:1','R_CLIP');
   const [x,row]=shunt(['D_CLIPA','D_CLIPB'],101,y+2);
   j('R_CLIP:1',[x,row],'D_CLIPA');
   s('VR_LEVEL',119,y+6,'up');
   j('R_CLIP:1',[119,row],'VR_LEVEL:1');below('VR_LEVEL');
   caseHardware(y,'C_HP','VR_LEVEL:2',140);
   supply(y+45);
   text(15,y-8,'Buffered input filters',18);
   text(80,y-8,'LED clipping and LEVEL',18);
   return [159,y+68];
  }
  function single(y){
   jfetInput(y);
   const passive=type==='passive',rat=type==='rat',ts=type==='ts9',sd=type==='sd1';
   const gainY=y+4;
   if(!passive){
    gain('U1A',64,gainY,{
     rg:'RG1',cg:'CG1',rf:rat?null:'RF1',vr:rat||ts||sd?'VR_DRIVE':null,cf:rat||ts?'CF1':null,
     branch2:rat?['RG2','CG2']:null,
     diodes:sd?[['D_CLIPA','D_CLIPB'],['D_CLIPC']]:ts||type==='feedback'?[['D_CLIPA'],['D_CLIPB']]:[],
    });
    j('C3:1','U1A');
   }
   const tone=ts||sd;
   const output=passive?'U1A:1':'U1B:1';
   if(tone){
    const ty=gainY+1;
    s('R_TONE_IN',78,gainY);s('C_TONE_IN',84,gainY+5,'down');
    j('U1A:1','R_TONE_IN');
    gain('U1B',103,ty,{rf:'R_TONE_FB',cf:sd?'C_TONE_FB':null});
    j('R_TONE_IN:1','U1B');
    j('C_TONE_IN',[84,gainY]);below('C_TONE_IN:1');
    s('VR_TONE',91,ty+8);s('R_TONE_W',91,ty+13,'down');s('C_TONE_W',91,ty+19,'down');
    j('VR_TONE',[86,ty+8],[86,gainY]);j('VR_TONE:1',[97,ty+8],[97,ty+1]);j('VR_TONE:2','R_TONE_W');
    j('R_TONE_W:1','C_TONE_W');below('C_TONE_W:1');
   }else{
    let from=passive?'C3:1':'U1A:1';
    const clipY=passive?y+3:gainY;
    const clip=passive||rat||type==='post';
    if(clip){
     s('R_CLIP',76,clipY);j(from,'R_CLIP');
     const [a,b]=shunt(['D_CLIPA','D_CLIPB'],82,clipY);
     j('R_CLIP:1',[a,b],'D_CLIPA');
     from='R_CLIP:1';
    }
    if(rat){
     s('R_FILTER',97,clipY);s('VR_FILTER',106,clipY);s('C_FILTER',112,clipY+5,'down');
     j(from,'R_FILTER');j('R_FILTER:1','VR_FILTER');
     j('VR_FILTER:2',[108,clipY+2],'VR_FILTER:1');
     j('C_FILTER',[112,clipY],'VR_FILTER:1');below('C_FILTER:1');
     from='VR_FILTER:1';
    }
    const ox=rat?122:101;
    const op=passive?'U1A':'U1B';
    s(op,ox,clipY+1);follow(op,clipY+6);
    j(from,op);
    if(passive){
     s('U1B',67,y+26);follow('U1B',y+31);
     mark('U1B',63,y+28);
    }
   }
   level(output,134,gainY+1,sd);
   caseHardware(y,'C1','VR_LEVEL:2',163);
   supply(y+46);
   return [182,y+69];
  }
  function wah(y){
   jfetInput(y);
   const audio=y+3;
   s('R3',47,audio);s('R9',47,audio-8);s('VR1',55,audio-4,'up');
   j('C3:1','R3');j('C3:1',[42,audio],[42,audio-8],'R9');
   j('R9:1',[55,audio-8],'VR1:1');j('R3:1',[55,audio],'VR1');
   mark('VR1:2',58,audio+2);
   s('R4',65,audio-8);j('VR1',[55,audio],[60,audio],[60,audio-8],'R4');
   s('R8',79,audio-8);s('C5',73,audio-15);s('C6',91,audio-15);
   j('R4:1','R8');j('R4:1',[69,audio-8],[69,audio-15],'C5');j('C5:1','C6');
   s('R10',65,audio+2);j('VR1:1',[55,audio-10],[61,audio-10],[61,audio+2],'R10');
   j('R10:1',[78,audio+2],[78,audio-15],'C5:1');
   s('R11',87,audio+7,'down');j('R11',[87,audio+2],[78,audio+2]);below('R11:1');
   s('Q2',96,audio+7);j('Q2:2',[96.8,audio+2],[87,audio+2]);mark('Q2:1',96.8,audio+11);
   s('U1A',100,audio-5);
   j('R4:1',[69,audio-8],[69,audio-4],'U1A:2');
   j('R8:1',[84,audio-8],[84,audio-11],[106,audio-11],[106,audio-5],'U1A:1');
   j('C6:1',[106,audio-15],[106,audio-5]);mark('U1A',94,audio-2);
   s('C2',114,audio-5);s('R2',124,audio-5);
   j('U1A:1','C2');j('C2:1','R2');
   s('R7',130,audio,'down');s('C4',137,audio,'down');
   j('R2:1',[137,audio-5],[137,audio-2],'C4');j('R7',[130,audio-5]);below('R7:1');below('C4:1');
   const det=y+43;
   s('R15',50,det-1);
   j('C3:1',[42,audio],[42,det-1],'R15');
   gain('U1B',68,det,{rg:'R12',vr:'VR2',cf:'C7'});
   j('R12:1',[58,det+7],[58,det-5],'VR2:1');
   j('R15:1','U1B');
   s('R17',76,det+7);s('C11',84,det+11,'down');
   j('U1B:2',[66,det+8],[70,det+8],[70,det+7],'R17');
   j('R17:1',[84,det+7],'C11');below('C11:1');
   s('R14',83,det);s('C9',92,det);s('D1',104,det);s('D2',98,det+7,'up');
   j('U1B:1','R14');j('R14:1','C9');j('C9:1','D1');
   j('D2:1',[98,det]);below('D2');
   s('C10',111,det+7,'down');s('R16',120,det+7,'down');
   s('VR3',130,det,'left');s('R13',140,det,'left');
   j('D1:1','VR3:1');
   j('C10',[111,det]);j('R16',[120,det]);below('C10:1');below('R16:1');
   j('VR3','R13:1');mark('R13',143,det-3);
   j('VR3:2',[130,det-19],[91,det-19],[91,audio+7],'Q2');
   caseHardware(y,'C1','R2:1',157);
   supply(y+68);
   return [176,y+91];
  }
  function crossover(amp,key,x,y){
   const a='R_'+key+'_A',p='R_'+key+'_P',b='R_'+key+'_B',f='R_'+key+'_F';
   gain(amp,x,y,{rf:f});
   s(a,x-19,y-1);s(b,x-19,y+8);s(p,x-13,y-5,'up');
   j(a+':1',amp);j(p,[x-13,y-1]);above(p+':1');
   j(b+':1',[x-10,y+8],[x-10,y+1],amp+':2');
  }
  function multi(y,lead){
   s('C_IN',13,y);s('R_BIAS',19,y+5,'down');s('U1A',26,y+1);
   j('C_IN:1','U1A');j('R_BIAS',[19,y]);below('R_BIAS:1');follow('U1A',y+6);
   const lo=y-2,up=y+18,mid=y+26,hi=y+62;
   for(const [label,amp,ry] of [['LOW','U2A',lo],['UP','U2B',up]]){
    s('R_'+label,38,ry);s('C_'+label,44,ry+6,'down');s(amp,51,ry+1);
    j('R_'+label+':1',amp);j('C_'+label,[44,ry]);below('C_'+label+':1');follow(amp,ry+6);
    const bus=label==='LOW'?31:34;
    j('U1A:1',[bus,y+1],[bus,ry],'R_'+label);
   }
   crossover('U3A','MID',88,mid);crossover('U3B','HIGH',88,hi);
   // Three branches share the input but enter the mixer independently.
   j('U2A:1',[59,lo+1],[59,mid+8],'R_MID_B');
   j('U2B:1',[56,up+1],[56,mid-1],'R_MID_A');
   j('U2B:1',[56,up+1],[56,hi+8],'R_HIGH_B');
   j('U1A:1',[31,y+1],[31,hi-1],'R_HIGH_A');
   const ampX=120;
   gain('U4A',ampX,mid+1,{rg:'R_MG',cg:'C_MG',rf:'R_MF',vr:lead?'VR_M':null,cf:lead?'C_MF':null,
    diodes:lead?[['D_MA','D_MB'],['D_MC']]:[['D_MA'],['D_MB']]});
   j('U3A:1','U4A');
   gain('U4B',ampX,hi+1,{rg:'R_HG',cg:'C_HG',rf:'R_HF'});
   if(lead){
    s('R_HI_LP',98,hi);s('C_HI_LP',104,hi+5,'down');
    j('U3B:1','R_HI_LP');j('R_HI_LP:1','U4B');j('C_HI_LP',[104,hi]);below('C_HI_LP:1');
   }else j('U3B:1','U4B');
   const high=hi+1;
   s('R_HC',133,high);j('U4B:1','R_HC');
   const [hx,hy]=shunt(['D_HA','D_HB'],138,high);
   j('R_HC:1',[hx,hy],'D_HA');
   s('U5A',153,high+1);j('R_HC:1','U5A');follow('U5A',high+6);
   const middle=mid+1;
   if(lead){
    for(const [suffix,amp,from,x,y] of [['M','U6A','U4A:1',137,middle],['H','U6B','U5A:1',165,high+1]]){
     const cap='C_'+suffix+'_HP',res='R_'+suffix+'_HP';
     s(cap,x,y);s(res,x+6,y+5,'down');s(amp,x+13,y+1);
     j(from,cap);j(cap+':1',amp);j(res,[x+6,y]);below(res+':1');follow(amp,y+6);
    }
   }
   const mix=mid+10,sx=202;
   s('R_SL',181,mix-34);s('R_SM',181,mix-1);s('R_SH',181,mix+35);
   j('U2A:1',[59,lo+1],[59,mix-34],'R_SL');
   const m=lead?'U6A:1':'U4A:1',h=lead?'U6B:1':'U5A:1';
   j(m,[174,point(m).y],[174,mix-1],'R_SM');
   j(h,[177,point(h).y],[177,mix+35],'R_SH');
   gain('U5B',sx,mix,{rg:'R_SG',rf:'R_SF'});
   j('R_SM:1','U5B');
   j('R_SL:1',[189,mix-34],[189,mix-1]);j('R_SH:1',[189,mix+35],[189,mix-1]);
   level('U5B:1',216,mix);
   caseHardware(y,'C_IN','VR_LEVEL:2',246);
   supply(y+92);
   text(56,y-5,'Low band / clean',18);text(76,mid-14,'Mid band / subtraction and drive',18);
   text(76,hi-14,'High band / subtraction and clipping',18);
   return [265,y+115];
  }
  const mainY=24;
  const [width,height]=type==='wah'?wah(mainY):type.startsWith('multi')?multi(mainY,type==='multi-lead'):type==='xdrive'?xDrive(mainY):single(mainY);
  page.width=width*grid;page.height=height*grid;
  text(3,4.4,'Dot = junction   /   Crossing without a dot = separate wires   /   VREF is distinct from GND',15);

  const on=([a,b,c,d],x,y)=>a===c?x===a&&y>=Math.min(b,d)&&y<=Math.max(b,d):y===b&&x>=Math.min(a,c)&&x<=Math.max(a,c);
  // Divide a net at joins and remove duplicate trunk segments before placing dots.
  const normalized=new Map();
  for(const [net,segments] of wires){
   const vertices=new Map();
   const add=(x,y)=>vertices.set(x+','+y,[x,y]);
   segments.forEach(([a,b,c,d])=>{add(a,b);add(c,d);});
   for(const [a,b,c,d] of segments)if(a===c){
    for(const other of segments)if(other[1]===other[3]&&on(other,a,other[1])&&on([a,b,c,d],a,other[1]))add(a,other[1]);
   }
   for(const ends of pins.values())for(const p of ends)if(p.net===net)add(p.x,p.y);
   const edges=new Map(),degree=new Map();
   for(const segment of segments){
    const points=[...vertices.values()].filter(([x,y])=>on(segment,x,y)).sort(([x,y],[a,b])=>x-a||y-b);
    for(let i=1;i<points.length;i++){
     const a=points[i-1],b=points[i],key=a.join(',')+';'+b.join(',');
     if(edges.has(key))continue;
     edges.set(key,[...a,...b]);
     for(const p of [a,b])degree.set(p.join(','),(degree.get(p.join(','))??0)+1);
    }
   }
   for(const edge of edges.values())line(...edge,'WIRE');
   for(const [key,count] of degree)if(count>=3){
    const [x,y]=vertices.get(key);page.dot(x*grid,y*grid);
   }
   normalized.set(net,[...edges.values()]);
  }
  return {page,pins,wires:normalized,labels};
 }
 return {create};
})();
if(typeof module==='object')module.exports=WiredSchematic;
