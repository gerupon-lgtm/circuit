// The preview and both exports consume the same drawing primitives and component IDs.
const CircuitDrawing = (() => {
  const width=1200, height=660;
  const number=n=>String(Number(Number(n).toPrecision(6)));
  const ohm=n=>number(n>=1e6?n/1e6:n>=1000?n/1000:n)+(n>=1e6?' MOhm':n>=1000?' kOhm':' Ohm');
  const cap=n=>number(n>=1000?n/1000:n>=1?n:n*1000)+(n>=1000?' uF':n>=1?' nF':' pF');
  const names={passive:'Passive clip',feedback:'Feedback clip',post:'Post clip',amp:'Non-inverting amp',rat:'RAT style',ts9:'TS-9 style',wah:'Auto wah'};
  const diodeNames={si:'1N4148',ge:'1N60',red:'TLHR4400'};
  function sheet(title){
    const shapes=[];
    const line=(x,y,a,b,layer='WIRE')=>shapes.push({k:'L',x,y,a,b,layer});
    const txt=(x,y,s,z=14,layer='VALUE')=>shapes.push({k:'T',x,y,s:String(s),z,layer});
    const dot=(x,y)=>shapes.push({k:'O',x,y,r:2.5,layer:'NODE'});
    const path=(points,layer)=>points.slice(1).forEach(([x,y],i)=>line(...points[i],x,y,layer));
    const box=(x,y,w,h)=>path([[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]],'SYMBOL');
    txt(30,39,title,24,'TITLE');
    return {title,shapes,line,txt,dot,path,box};
  }
  function create(core,params){
    const effective=core.pedalEffective(params), bands=effective.bands||[effective], multi=!!effective.bands;
    const parts=[],counts={},pages=[];
    function component(prefix,value,scope,role,details=''){
      const ref=prefix+(counts[prefix]=(counts[prefix]||0)+1);
      parts.push({ref,value,scope,role,details});return ref;
    }
    const activePedal=params.pedal?.enabled, pedal=params.pedal;
    const commonTone=activePedal&&(multi||!['rat','ts9','wah'].includes(effective.topology))?core.pedalToneR(pedal.tone,pedal.toneR):0;
    const extraPages=[];
    // These sheets expose the implemented stages and the parts used by the model.
    // They are signal diagrams, including the separate detector path on the wah.
    function specialSheet(p,scope,isWah){
      const page=sheet(scope+'  /  '+(isWah?'Auto wah':'TS active tone'));
      const {line,txt,box}=page;
      function stage(x,y,w,title,items){
        box(x,y,w,54+22*items.length);txt(x+12,y+25,title,17,'TITLE');
        items.forEach((item,i)=>{
          const [prefix,value,role,details]=item;
          const id=component(prefix,value,scope,role,details);
          txt(x+12,y+52+22*i,id+' '+value+'  '+role+(prefix==='RV'&&details?' ('+details+')':''),13);
        });
      }
      txt(30,75,'Signal model / '+number(p.supply*2)+' V rail span / '+number(p.vfs)+' V per FS',15);
      if(isWah){
        txt(28,153,'IN');line(55,150,330,150);page.dot(110,150);
        stage(330,115,365,'Tracking filter (behavioral)',[
          ['C',cap(p.wahCap),'Filter C5'],['C',cap(p.wahCap),'Filter C6'],
          ['Q','2SK30A (approx.)','Variable resistance'],
          ['R',ohm(470000),'Filter feedback'],['R',ohm(47000),'Filter input'],
          ['RV','100 kOhm','MIX',number(p.wahMix)+'%']
        ]);
        line(695,150,960,150);txt(972,154,'OUT');
        line(110,150,110,402);line(110,402,130,402);
        stage(130,366,312,'Detector amp',[
          ['U',p.opamp==='4558'?'NJM4558D':p.opamp.toUpperCase(),'Dual stage'],
          ['R',ohm(p.rg),'Gain reference'],['R',ohm(4700),'Sense series'],
          ['RV',ohm(100000),'SENSE setting','Set to '+ohm(p.rf-4700)],...(p.cfPF?[['C',cap(p.cfPF/1000),'Detector feedback']]:[])
        ]);
        line(442,402,460,402);
        const strings=[];
        for(const [key,role] of [['pos','Charge D1'],['neg','Clamp D2']])
          for(const d of p.branches[key])strings.push(['D',diodeNames[d.type],role,'Vf '+number(d.vf)+' V']);
        stage(460,366,290,'Detector diodes',strings);
        line(750,402,780,402);
        stage(780,366,380,'Envelope voltage',[
          ['R',ohm(p.wahAttack),'Charge resistance'],['C',cap(10000),'AC coupling'],
          ['C',cap(p.wahHold*1000),'Hold capacitance'],['R',ohm(p.wahRelease),'Release resistance']
        ]);
        page.path([[930,366],[930,326],[533,326],[533,301]]);
        txt(722,316,'Control voltage',15);
        txt(30,635,'Input and output RC options are shown separately when enabled.',13);
      }else{
        txt(30,200,'FROM CLIP');line(125,196,190,196);
        stage(190,160,305,'Passive low pass',[
          ['R',ohm(1000),'Low pass'],['C',cap(p.tsCap),'Low pass']
        ]);
        line(495,196,560,196);
        stage(560,160,390,'Tone - second half of dual op-amp',[
          ['RV','20 kOhm','TONE',number(p.tsTone)+'%'],['R',ohm(220),'Tone wiper'],
          ['C',cap(220),'Tone wiper'],['R',ohm(1000),'Tone feedback']
        ]);
        line(950,196,1030,196);txt(1040,200,'TO OUTPUT RC');
      }
      return page;
    }
    function drawBand(p,i){
      const scope=multi?['LOW','MID','HIGH'][i]:'MAIN';
      const page=sheet(scope+'  /  '+names[p.topology]),{line,path,txt,dot,box}=page;
      const ref=(prefix,val,role,d)=>component(prefix,val,scope,role,d);
      const wire=(a,b)=>line(a,280,b,280);
      function ground(x,y){
        line(x,y,x,y+7);line(x-9,y+7,x+9,y+7,'SYMBOL');line(x-5,y+11,x+5,y+11,'SYMBOL');
      }
      function element(x,y,kind,value,role,vertical=false){
        const id=ref(kind,value,role,kind==='RV'&&role==='DRIVE setting'?'Set to '+ohm(p.rf-51000):'');
        const pt=(u,v)=>vertical?[x-v,y+u]:[x+u,y+v];
        const seg=(a,b,c,d)=>line(...pt(a,b),...pt(c,d),'SYMBOL');
        if(kind==='R'||kind==='RV'){
          seg(-22,0,-15,0);seg(-15,-5,15,-5);seg(15,-5,15,5);seg(15,5,-15,5);seg(-15,5,-15,-5);seg(15,0,22,0);
          if(kind==='RV'){seg(-7,12,8,-10);seg(8,-10,7,-4);}
        }else{seg(-22,0,-3,0);seg(-3,-9,-3,9);seg(3,-9,3,9);seg(3,0,22,0);}
        txt(vertical?x+12:x-23,vertical?y-4:y-23,id,13);txt(vertical?x+12:x-23,vertical?y+12:y-8,value,12);
      }
      function filter(x,mode,r,c,role){
        if(!mode||mode==='off'){wire(x,x+110);return;}
        const lp=mode==='lp';
        wire(x,x+12);element(x+34,280,lp?'R':'C',lp?ohm(r):cap(c),role);wire(x+56,x+110);
        dot(x+84,280);line(x+84,280,x+84,308);
        element(x+84,330,lp?'C':'R',lp?cap(c):ohm(r),role,true);ground(x+84,352);
      }
      function diodeRow(list,left,right,y,forward,role){
        if(!list.length)return;
        const pitch=(right-left)/list.length;
        list.forEach((d,j)=>{
          const x=left+pitch*(j+.5),sign=forward?1:-1;
          const model=diodeNames[d.type]||'Custom';
          const id=ref('D',model,role,'Vf '+number(d.vf)+' V / Is '+number(d.isNa)+' nA / n '+number(d.n)+' / Rs '+ohm(d.rs));
          line(left+j*pitch,y,x-8,y);line(x+8,y,left+(j+1)*pitch,y);
          path([[x-7*sign,y-7],[x+6*sign,y],[x-7*sign,y+7],[x-7*sign,y-7]],'SYMBOL');
          line(x+7*sign,y-8,x+7*sign,y+8,'SYMBOL');
          txt(x-24,y-25,id+' '+model,11);txt(x-24,y-11,number(d.vf)+' V',11);
        });
      }
      const amp=p.topology!=='passive', fb=['feedback','ts9'].includes(p.topology), rat=p.topology==='rat';
      const power=p.supplyMode==='dual'?'+/-'+number(p.supply)+' V':number(2*p.supply)+' V';
      txt(30,69,amp?'Supply '+power+'   |   Analog ground symbol = signal reference (VREF)':'Ground symbol = signal reference',15);
      txt(30,94,'Input '+number(p.vfs)+' V/FS   |   Gain '+number(p.drive)+' dB   |   '+p.os+'x oversampling',13);
      txt(22,266,'IN');wire(26,50);filter(50,p.preTone,p.preR,p.preC,'Input RC');
      if(p.topology==='wah'){
        const wah=specialSheet(p,scope,true);
        if(p.preTone==='off'&&p.postTone==='off')return wah;
        txt(530,256,'Wah stages on separate sheet',15);wire(160,1010);
        box(535,265,200,30);
        filter(1010,p.postTone,p.postR,p.postC,'Output RC');wire(1120,1171);txt(1136,265,'OUT');
        extraPages.push(wah);return page;
      }
      if(amp){
        wire(160,348);path([[348,272],[348,330],[410,305],[348,272]],'SYMBOL');
        txt(353,292,'+',13);txt(353,318,'-',13);txt(389,268,ref('U',p.opamp==='4558'?'NJM4558':p.opamp.toUpperCase(),'Op-amp','GBW '+number(p.gbw)+' MHz / SR '+number(p.slew)+' V/us / A0 '+number(p.a0db)+' dB')+' '+(p.opamp==='4558'?'NJM4558':p.opamp.toUpperCase()),14);
        path([[410,305],[490,305],[490,280],[530,280]]);
        path([[348,316],[250,316],[250,170]]);line(490,170,490,280);dot(250,316);dot(490,280);
        if(p.topology==='ts9'){
          line(250,170,278,170);element(300,170,'R',ohm(51000),'Fixed feedback');
          line(322,170,378,170);element(400,170,'RV',ohm(500000),'DRIVE setting');txt(393,197,'Set '+ohm(p.rf-51000),11);line(422,170,490,170);
        }else{line(250,170,343,170);element(365,170,'RV',ohm(p.rf),'DRIVE / feedback');line(387,170,490,170);}
        if(p.cfPF>0){
          path([[250,170],[250,120],[343,120]]);element(365,120,'C',cap(p.cfPF/1000),'Feedback capacitor');
          path([[387,120],[490,120],[490,170]]);dot(250,170);dot(490,170);
        }
        if(fb){
          const left=250,right=560;
          for(const [j,side] of ['pos','neg'].entries())if(p.branches[side].length){
            const y=420+j*68;path([[left,316],[left,y]]);diodeRow(p.branches[side],left,right,y,side==='neg','Feedback '+side);
            path([[right,y],[right,305],[490,305]]);dot(490,305);
          }
        }
        const legs=rat?[[120,p.rg,p.cgNF],[235,p.ratR2,p.ratC2]]:[[120,p.rg,p.cgNF]];
        for(const [x,r,c] of legs){
          if(rat&&!c)continue;
          path([[250,316],[x,316],[x,365]]);
          element(x,387,'R',ohm(r),'Gain reference',true);
          if(c>0){line(x,409,x,434);element(x,456,'C',cap(c),'Gain reference',true);ground(x,478);}
          else ground(x,409);
        }
      }else wire(160,530);
      if(!amp||p.topology==='post'||rat){
        wire(530,560);element(582,280,'R',ohm(p.r),'Clip series');wire(604,860);
        const left=614,right=852;let last=0;
        for(const [j,side] of ['pos','neg'].entries())if(p.branches[side].length){
          const y=395+j*74;line(left,last||280,left,y);diodeRow(p.branches[side],left,right,y,side==='pos','Shunt '+side);
          if(last)line(right,last,right,y);last=y;
        }
        if(last){ground(right,last);dot(left,280);}
      }else wire(530,860);
      if(rat){
        // Fixed 1.5 k and the FILTER pot are in series, followed by the shunt capacitor.
        wire(860,871);element(893,280,'R',ohm(1500),'RAT FILTER');wire(915,931);
        element(953,280,'RV',ohm(p.ratFilterR),'RAT FILTER');wire(975,1010);dot(995,280);
        line(995,280,995,325);element(995,347,'C',cap(p.ratFilterC),'RAT FILTER',true);ground(995,369);
      }else if(p.topology==='ts9'){
        wire(860,873);box(873,265,110,32);txt(882,286,'TS tone sheet',13);wire(983,1010);
        extraPages.push(specialSheet(p,scope,false));
      }else wire(860,1010);
      filter(1010,p.postTone,p.postR,p.postC,'Output RC');wire(1120,1171);txt(1136,265,'OUT');
      if(multi)txt(30,568,(p.mute?'MUTED':p.bypass?'BYPASS - dry band':'ACTIVE')+'   |   Mix '+number(p.mixDb)+' dB   |   Delay '+number(p.delayMs)+' ms   |   '+(p.invert?'Inverted':'Normal polarity')+(p.limit?'   |   Band limited':''),15);
      return page;
    }
    const bandPages=bands.map(drawBand);
    const flow=sheet('Signal routing'),{box,line,txt}=flow;
    const node=(x,y,w,top,bottom)=>{box(x,y,w,70);txt(x+12,y+28,top,19);if(bottom)txt(x+12,y+53,bottom,16);};
    node(472,82,256,'INPUT',multi?'3-band crossover':'Single circuit');
    const centers=multi?[220,600,980]:[600];
    centers.forEach((x,i)=>{
      const b=bands[i];line(600,152,600,193);line(600,193,x,193);line(x,193,x,228);
      node(x-150,228,300,(multi?['LOW','MID','HIGH'][i]+' / ':'')+names[b.topology],multi?(b.mute?'MUTE':b.bypass?'DRY BYPASS':'ACTIVE')+'  '+number(b.mixDb)+' dB':'ACTIVE');
      if(multi)txt(x+12,325,[number(params.splitLo)+' Hz and below',number(params.splitLo)+' - '+number(params.splitHi)+' Hz',number(params.splitHi)+' Hz and above'][i]);
      line(x,298,x,365);if(x!==600)line(x,365,600,365);
    });
    line(600,365,600,402);
    node(472,402,256,multi?'SUM / OUTPUT':'OUTPUT',activePedal?'LEVEL '+number(pedal.level)+'%':'Unity level');
    if(commonTone){
      const r=component('RV',ohm(commonTone),'OUT','Common TONE'),c=component('C',cap(pedal.toneC),'OUT','Common TONE');
      txt(355,524,'IN',15);line(380,520,490,520);box(490,512,80,16);txt(490,502,r+' '+ohm(commonTone),14);line(570,520,800,520);txt(810,524,'OUT',15);flow.dot(668,520);
      line(668,520,668,548);line(651,548,685,548,'SYMBOL');line(651,554,685,554,'SYMBOL');line(668,554,668,576);line(658,576,678,576,'SYMBOL');
      txt(698,559,c+' '+cap(pedal.toneC),16);
    }
    if(activePedal){
      const series=pedal.levelSeries??0,pot=pedal.levelPot??100000,curve=pedal.levelCurve??'B';
      const volume=component('RV',ohm(pot)+' '+curve,'OUT','Output level',curve==='A'?'10% at midpoint (approx.)':'Linear');
      txt(68,608,'AFTER TONE / MIX',14);line(214,602,310,602);
      if(series){
        const id=component('R',ohm(series),'OUT','Output pad');
        box(310,595,74,14);txt(302,582,id+' '+ohm(series),14);
      }else line(310,602,384,602);
      line(384,602,595,602);line(595,602,595,609);box(586,609,18,27);
      line(595,636,595,645);line(584,645,606,645,'SYMBOL');line(589,649,601,649,'SYMBOL');
      flow.path([[695,619],[630,619],[606,624]]);flow.path([[612,619],[606,624],[614,626]],'SYMBOL');
      txt(705,623,'OUT',15);txt(624,596,volume+' '+ohm(pot)+' '+curve,14);
      txt(840,623,'LEVEL '+number(pedal.level/10)+' / 10',14);
    }
    // Keep a single circuit immediately visible. The routing sheet also records shared output controls.
    pages.push(...(multi?[flow,...bandPages]:[...bandPages,flow]),...extraPages);
    return {pages,parts,multi,width,height,version:core.VERSION};
  }
  return {create,width,height};
})();
if(typeof module==='object')module.exports=CircuitDrawing;
