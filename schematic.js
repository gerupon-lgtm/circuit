// The preview and both exports consume the same drawing primitives and component IDs.
const CircuitDrawing = (() => {
  const width=1200, height=660;
  const number=n=>String(Number(Number(n).toPrecision(6)));
  const ohm=n=>number(n>=1e6?n/1e6:n>=1000?n/1000:n)+(n>=1e6?' MOhm':n>=1000?' kOhm':' Ohm');
  const cap=n=>number(n>=1000?n/1000:n>=1?n:n*1000)+(n>=1000?' uF':n>=1?' nF':' pF');
  const names={passive:'Passive clip',feedback:'Feedback clip',post:'Post clip',amp:'Non-inverting amp',rat:'RAT style',ts9:'TS-9 style',sd1:'SD-1 style',x100:'X100 style',xdrive:'LED drive',wah:'Auto wah'};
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
  // Assemble the complete sheets at their original scale. Keeping labels and
  // reference designators verbatim preserves the existing wiring cross-references.
  function overview(doc){
    const source=doc.pages.slice().sort((a,b)=>Number(b.title==='Signal routing')-Number(a.title==='Signal routing'));
    const page=sheet('Signal model sheets  /  Diode Circuit Lab');
    page.tab='図面一覧';
    const columns=Math.min(2,source.length),margin=24,gap=24,top=105;
    page.width=2*margin+columns*doc.width+(columns-1)*gap;
    page.height=top+Math.ceil(source.length/columns)*(doc.height+gap);
    page.txt(30,73,'Follow Signal routing, then the circuit and output stages. See each section for component values.',18);
    source.forEach((section,i)=>{
      const dx=margin+(i%columns)*(doc.width+gap),dy=top+Math.floor(i/columns)*(doc.height+gap);
      page.box(dx,dy,doc.width,doc.height);
      for(const shape of section.shapes){
        const copy={...shape,x:shape.x+dx,y:shape.y+dy};
        if(shape.k==='L'){copy.a+=dx;copy.b+=dy;}
        page.shapes.push(copy);
      }
    });
    return page;
  }
  function create(core,params){
    const effective=core.pedalEffective(params), bands=effective.bands||[effective], multi=!!effective.bands;
    const parts=[],counts={},pages=[];
    function component(prefix,value,scope,role,details=''){
      const ref=prefix+(counts[prefix]=(counts[prefix]||0)+1);
      parts.push({ref,value,scope,role,details});return ref;
    }
    const activePedal=params.pedal?.enabled, pedal=params.pedal;
    const cabName=core.CABINET_REFERENCES[params.cabinet]?.name
      ?? (params.cabinet==='open112'?'Open-back 1x12 style':'Closed-back 4x12 style');
    const commonTone=activePedal&&(multi||!['rat','ts9','wah','sd1'].includes(effective.topology))?core.pedalToneR(pedal.tone,pedal.toneR):0;
    const extraPages=[];
    function symbols(page,scope,labelClearance=0){
      const {line,path,txt}=page;
      const ref=(prefix,value,role,details)=>component(prefix,value,scope,role,details);
      function ground(x,y){
        line(x,y,x,y+7);line(x-9,y+7,x+9,y+7,'SYMBOL');line(x-5,y+11,x+5,y+11,'SYMBOL');
        txt(x-15,y+28,'VREF',11);
      }
      function element(x,y,kind,value,role,vertical=false,details=''){
        const id=ref(kind,value,role,details);
        const pt=(u,v)=>vertical?[x-v,y+u]:[x+u,y+v];
        const seg=(a,b,c,d)=>line(...pt(a,b),...pt(c,d),'SYMBOL');
        if(kind==='R'||kind==='RV'){
          seg(-22,0,-15,0);seg(-15,-5,15,-5);seg(15,-5,15,5);seg(15,5,-15,5);seg(-15,5,-15,-5);seg(15,0,22,0);
          if(kind==='RV'){seg(-7,12,8,-10);seg(8,-10,7,-4);}
        }else{seg(-22,0,-3,0);seg(-3,-9,-3,9);seg(3,-9,3,9);seg(3,0,22,0);}
        txt(vertical?x+12:x-23,vertical?y-4:y-23-labelClearance,id,13);txt(vertical?x+12:x-23,vertical?y+12:y-8-labelClearance,value,12);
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
          txt(x-24,y-25-2*labelClearance,id+' '+model,11);txt(x-24,y-11-labelClearance,number(d.vf)+' V',11);
        });
      }
      function opamp(x,y,label){
        path([[x,y-38],[x,y+38],[x+76,y],[x,y-38]],'SYMBOL');
        txt(x+8,y-15,'+',14);txt(x+8,y+24,'-',14);txt(x+7,y-48,label,15);
      }
      return {element,ground,diodeRow,opamp};
    }
    function supplyLabel(p){
      const v=core.powerInfo(p);
      return 'Ideal supply: V+ '+number(v.positiveRail)+' V  |  V- '+number(v.negativeRail)+' V  |  VREF '+number(v.referenceVoltage)+' V';
    }
    function opampName(p){return p.opamp==='4558'?'NJM4558':p.opamp.toUpperCase();}
    function toneSheet(p,scope,chip){
      const sd=p.topology==='sd1';
      const toneName=sd?'SD TONE':'TS TONE';
      const inputR=sd?10000:1000,inputC=sd?18:p.tsCap,feedbackR=sd?10000:1000;
      const capValue=sd?27:220,wiperR=sd?470:220;
      const page=sheet(scope+'  /  '+(sd?'SD active tone':'TS active tone'));
      const {line,path,txt,dot,box}=page,{element,ground,opamp}=symbols(page,scope);
      txt(30,78,supplyLabel(p),15);
      txt(30,225,'FROM CLIP',15);
      line(30,245,164,245);element(186,245,'R',ohm(inputR),'Tone low pass');
      line(208,245,575,245);
      line(320,245,320,292);element(320,314,'C',cap(inputC),'Tone low pass',true);
      ground(320,336);
      dot(320,245);dot(460,245);
      opamp(575,265,chip+' B  '+opampName(p));
      line(651,265,1080,265);txt(1010,239,'TO OUTPUT RC',15);
      path([[575,285],[530,285],[530,357],[640,357]]);
      element(662,357,'R',ohm(feedbackR),'Tone feedback');
      path([[684,357],[850,357],[850,265]]);dot(850,265);
      path([[460,245],[460,405],[478,405]]);
      path([[530,357],[530,383],[596,383],[596,405],[522,405]]);dot(530,357);
      if(sd){
        path([[530,357],[530,302],[640,302]]);element(662,302,'C',cap(10),'Tone feedback capacitor');
        path([[684,302],[850,302],[850,357]]);dot(850,302);
      }
      const taper=sd?'B (model)':p.tsTaper??'B',value='20 kOhm '+taper;
      const rotation=sd?p.sdTone:p.tsTone;
      const tone=component('RV',value,scope,toneName,number(rotation)+'% rotation');
      box(485,399,30,12);line(478,405,485,405);line(515,405,522,405);
      path([[500,441],[500,414],[495,421]],'SYMBOL');
      line(500,414,505,421,'SYMBOL');
      txt(520,438,tone+' '+value,14);txt(520,456,'TONE '+number(rotation)+'%',13);
      line(500,441,500,458);element(500,480,'R',ohm(wiperR),'Tone wiper',true);
      line(500,502,500,519);element(500,541,'C',cap(capValue),'Tone wiper',true);ground(500,563);
      txt(30,633,'Ideal second op-amp section; output limited by the modeled rail headroom.',15);
      return page;
    }
    function wahSheet(p,scope){
      const page=sheet(scope+'  /  Auto wah'),{line,path,txt,dot,box}=page;
      const {element,ground,diodeRow}=symbols(page,scope);
      const ref=(prefix,value,role,details)=>component(prefix,value,scope,role,details);
      txt(30,75,supplyLabel(p),15);
      txt(30,110,'Audio path',16,'TITLE');
      txt(30,145,'FROM INPUT RC',14);line(30,155,260,155);dot(155,155);
      box(260,122,370,104);
      const c5=ref('C',cap(p.wahCap),'Filter C5'),c6=ref('C',cap(p.wahCap),'Filter C6');
      const jfet=ref('Q','2SK30A (approx.)','Variable resistance');
      const r1=ref('R',ohm(470000),'Filter feedback'),r2=ref('R',ohm(47000),'Filter input');
      txt(274,146,'Tracking filter / two-pole model',16);
      txt(274,170,c5+' / '+c6+'  '+cap(p.wahCap)+' each  |  '+jfet+'  variable conductance',13);
      txt(274,197,r1+' 470 kOhm  /  '+r2+' 47 kOhm',13);
      path([[630,151],[726,151],[726,147],[815,147]]);
      path([[630,194],[726,194],[726,180],[815,180]]);
      txt(650,142,'Low pass',13);txt(646,186,'Band pass',13);
      box(815,128,140,72);txt(826,152,'MIX',16);txt(826,179,number(p.wahMix)+'% band pass',13);
      line(955,155,1140,155);txt(990,145,'TO OUTPUT RC',14);

      txt(30,337,'Envelope detector',16,'TITLE');
      path([[155,155],[155,373],[196,373]]);
      box(196,348,255,131);
      const chip=ref('U',opampName(p),'Detector amplifier');
      const rg=ref('R',ohm(p.rg),'Gain reference'),rf=ref('R',ohm(4700),'Fixed feedback');
      const sense=ref('RV',ohm(100000),'SENSE setting','Set to '+ohm(p.rf-4700));
      txt(207,372,chip+'  '+opampName(p)+' / SENSE',15);
      txt(207,397,rg+' '+ohm(p.rg)+'  /  '+rf+' 4.7 kOhm',13);
      txt(207,420,sense+' 100 kOhm  /  Set '+ohm(p.rf-4700),13);
      if(p.cfPF){
        const cf=ref('C',cap(p.cfPF/1000),'Detector feedback');
        txt(207,444,cf+' '+cap(p.cfPF/1000)+'  /  feedback',13);
      }
      line(451,373,470,373);
      element(492,373,'C',cap(10000),'Detector AC coupling');
      line(514,373,554,373);
      element(576,373,'R',ohm(p.wahAttack),'Charge resistance');
      line(598,373,645,373);
      const branches=p.branches??{pos:[core.part()],neg:[core.part()]};
      if(branches.pos.length)diodeRow(branches.pos,645,991,373,true,'Charge D1');
      else txt(765,355,'D1 open',13);
      dot(645,373);path([[645,373],[645,526],[667,526]]);
      if(branches.neg.length){
        diodeRow(branches.neg,667,1027,526,false,'Clamp D2');
        ground(1027,526);
      }else txt(777,526,'D2 open',13);
      line(991,373,1120,373);dot(997,373);dot(1120,373);
      line(1120,373,1120,406);element(1120,428,'R',ohm(p.wahRelease),'Release resistance',true);ground(1120,450);
      line(997,373,997,406);element(997,428,'C',cap(p.wahHold*1000),'Hold capacitance',true);ground(997,450);
      path([[997,373],[997,278],[525,278],[525,226]]);
      path([[519,234],[525,226],[531,234]],'SYMBOL');txt(616,269,'Envelope voltage controls filter frequency',15);
      txt(30,614,'Detector feedback sets gain and bandwidth. Filter and MIX are behavioral stages.',15);
      return page;
    }
    function x100Sheet(p,scope,externalCabinet){
      const page=sheet(scope+'  /  X100 dynamics and filters'),{line,txt,box,path}=page;
      const stage=(x,y,title,detail)=>{
        box(x,y,320,102);txt(x+16,y+27,title,18);
        detail.forEach((label,i)=>txt(x+16,y+54+20*i,label,15));
      };
      const direction=(x,y,sign)=>path([[x-8*sign,y-5],[x,y],[x-8*sign,y+5]],'SYMBOL');
      stage(55,115,'INPUT HIGH PASS',['125 Hz']);
      stage(440,115,'COMPRESSOR',['Threshold '+number(p.xThreshold)+' V / peak detector',number(p.xAttack)+' ms attack / '+number(p.xRelease)+' ms release']);
      stage(825,115,'PRE-DISTORTION FILTER',['2.2 kHz low pass']);
      line(375,166,440,166);direction(430,166,1);
      line(760,166,825,166);direction(815,166,1);
      line(985,217,985,345);path([[980,327],[985,335],[990,327]],'SYMBOL');
      stage(825,345,'AMPLIFIER AND CLIPPER',['Component values on the circuit sheet']);
      if(externalCabinet)stage(440,345,'INTERNAL CABINET BYPASSED',['Shared cabinet is on the routing sheet']);
      else stage(440,345,'CABINET FILTER',['EQ bands at 250 / 500 / 1600 Hz','100 Hz high pass / 3.3 kHz low pass']);
      stage(55,345,'MONO OUTPUT',['To output RC and LEVEL']);
      line(760,396,825,396);direction(770,396,-1);
      line(375,396,440,396);direction(385,396,-1);
      txt(55,520,'Compressor and filters represent the signal model.',16);
      return page;
    }
    function drawX100(p,scope,multiLabel){
      const page=sheet(scope+'  /  '+names[p.topology]),{line,path,txt,dot,box}=page;
      const {element,ground,diodeRow,opamp}=symbols(page,scope,8);
      const y=288,wire=(a,b)=>line(a,y,b,y);
      function stage(x,w,title,detail){
        box(x,y-27,w,54);txt(x+12,y-5,title,14);txt(x+12,y+15,detail,12);
      }
      function filter(x,end,mode,r,c,role){
        if(!mode||mode==='off'){wire(x,end);return;}
        const lp=mode==='lp',series=x+30,tap=x+80;
        wire(x,series-22);element(series,y,lp?'R':'C',lp?ohm(r):cap(c),role);wire(series+22,end);
        dot(tap,y);line(tap,y,tap,332);
        element(tap,354,lp?'C':'R',lp?cap(c):ohm(r),role,true);ground(tap,376);
      }
      txt(30,72,supplyLabel(p),15);
      txt(30,98,'Input '+number(p.vfs)+' V/FS   |   Gain '+number(p.drive)+' dB   |   '+p.os+'x oversampling',13);
      txt(24,272,'IN');wire(24,48);filter(48,160,p.preTone,p.preR,p.preC,'Input RC');
      const driveOnly=p.topology==='xdrive';
      if(driveOnly){
        const {highPassR,highPassC,lowPassR,lowPassC}=core.XDRIVE;
        const hp=number(Math.round(core.toneCutoff(highPassR,highPassC)));
        const lp=(core.toneCutoff(lowPassR,lowPassC)/1000).toFixed(2);
        stage(160,176,'INPUT FILTERS','HP '+hp+' Hz / LP '+lp+' kHz');
      }else stage(160,176,'HP / COMP / LP','See dynamics sheet');
      wire(336,412);
      const op=opampName(p);
      const chip=component('U',op,scope,'Op-amp','GBW '+number(p.gbw)+' MHz / SR '+number(p.slew)+' V/us / A0 '+number(p.a0db)+' dB');
      opamp(412,308,chip+' '+op);
      path([[488,308],[520,308],[520,y],[552,y]]);
      path([[412,328],[370,328],[370,425],[423,425]]);dot(370,328);
      element(445,425,'RV',ohm(p.rf),'DRIVE / feedback');
      path([[467,425],[520,425],[520,308]]);dot(520,308);
      if(p.cfPF>0){
        path([[370,425],[370,491],[423,491]]);
        element(445,491,'C',cap(p.cfPF/1000),'Feedback capacitor');
        path([[467,491],[520,491],[520,425]]);dot(370,425);dot(520,425);
      }
      path([[370,328],[276,328],[276,387]]);
      element(276,409,'R',ohm(p.rg),'Gain reference',true);
      if(p.cgNF>0){
        line(276,431,276,462);element(276,484,'C',cap(p.cgNF),'Gain reference',true);ground(276,506);
      }else ground(276,431);
      element(574,y,'R',ohm(p.r),'Clip series');wire(596,864);
      const left=624,right=1032;
      let last=y;
      for(const [index,side] of ['pos','neg'].entries()){
        const branch=p.branches[side];
        if(!branch.length)continue;
        const row=409+index*84;
        line(left,last,left,row);diodeRow(branch,left,right,row,side==='pos','Shunt '+side);
        if(last!==y)line(right,last,right,row);
        last=row;
      }
      if(last!==y){ground(right,last);dot(left,y);}
      if(driveOnly||params.cabinet)wire(864,1015);
      else stage(864,151,'CABINET FILTER','Internal X100 model');
      filter(1015,1138,p.postTone,p.postR,p.postC,'Output RC');wire(1138,1175);txt(1144,272,'OUT');
      txt(30,596,driveOnly?'Signal model / buffered input filters and a post-amplifier LED clipper.':'Signal model / compressor and cabinet are described on the dynamics sheet.',15);
      if(multiLabel)txt(30,626,multiLabel,15);
      return page;
    }
    function drawBand(p,i){
      const scope=multi?['LOW','MID','HIGH'][i]:'MAIN';
      const mixLabel=multi?(p.mute?'MUTED':p.bypass?'BYPASS - dry band':'ACTIVE')+'   |   Mix '+number(p.mixDb)+' dB   |   Delay '+number(p.delayMs)+' ms   |   '+(p.invert?'Inverted':'Normal polarity')+(p.limit?'   |   Band limited':''):'';
      if(p.topology==='x100'||p.topology==='xdrive'){
        const circuit=drawX100(p,scope,mixLabel);
        if(p.topology==='x100')extraPages.push(x100Sheet(p,scope,params.cabinet));
        return circuit;
      }
      const page=sheet(scope+'  /  '+names[p.topology]),{line,path,txt,dot,box}=page;
      const ref=(prefix,val,role,d)=>component(prefix,val,scope,role,d);
      const {element,ground,diodeRow,opamp}=symbols(page,scope);
      const wire=(a,b)=>line(a,280,b,280);
      function filter(x,mode,r,c,role){
        if(!mode||mode==='off'){wire(x,x+110);return;}
        const lp=mode==='lp';
        wire(x,x+12);element(x+34,280,lp?'R':'C',lp?ohm(r):cap(c),role);wire(x+56,x+110);
        dot(x+84,280);line(x+84,280,x+84,308);
        element(x+84,330,lp?'C':'R',lp?cap(c):ohm(r),role,true);ground(x+84,352);
      }
      const amp=p.topology!=='passive', fb=['feedback','ts9','sd1'].includes(p.topology), rat=p.topology==='rat';
      const sd=p.topology==='sd1',activeTone=sd||p.topology==='ts9';
      txt(30,69,amp?supplyLabel(p):'VREF is the signal reference',15);
      txt(30,94,'Input '+number(p.vfs)+' V/FS   |   Gain '+number(p.drive)+' dB   |   '+p.os+'x oversampling',13);
      txt(22,266,'IN');wire(26,50);filter(50,p.preTone,p.preR,p.preC,'Input RC');
      if(p.topology==='wah'){
        const wah=wahSheet(p,scope);
        if(p.preTone==='off'&&p.postTone==='off')return wah;
        wire(160,480);box(480,256,270,48);txt(495,285,'Wah stages on separate sheet',15);
        wire(750,1010);
        filter(1010,p.postTone,p.postR,p.postC,'Output RC');wire(1120,1171);txt(1136,265,'OUT');
        extraPages.push(wah);return page;
      }
      let chip;
      if(amp){
        chip=ref('U',opampName(p),'Op-amp','GBW '+number(p.gbw)+' MHz / SR '+number(p.slew)+' V/us / A0 '+number(p.a0db)+' dB');
        wire(160,350);
        opamp(350,300,(activeTone?chip+' A':chip)+' '+opampName(p));
        path([[426,300],[490,300],[490,280],[530,280]]);
        path([[350,320],[250,320],[250,170]]);line(490,170,490,280);dot(250,320);dot(490,280);
        if(activeTone){
          const fixed=sd?33000:51000,pot=sd?1000000:500000;
          line(250,170,278,170);element(300,170,'R',ohm(fixed),'Fixed feedback');
          line(322,170,378,170);element(400,170,'RV',ohm(pot),'DRIVE setting',false,'Set to '+ohm(p.rf-fixed));txt(393,197,'Set '+ohm(p.rf-fixed),11);line(422,170,490,170);
        }else{line(250,170,343,170);element(365,170,'RV',ohm(p.rf),'DRIVE / feedback');line(387,170,490,170);}
        if(p.cfPF>0){
          path([[250,170],[250,120],[343,120]]);element(365,120,'C',cap(p.cfPF/1000),'Feedback capacitor');
          path([[387,120],[490,120],[490,170]]);dot(250,170);dot(490,170);
        }
        if(fb){
          const left=250,right=560;
          for(const [j,side] of ['pos','neg'].entries())if(p.branches[side].length){
            const y=420+j*68;path([[left,320],[left,y]]);diodeRow(p.branches[side],left,right,y,side==='neg','Feedback '+side);
            path([[right,y],[right,304],[490,304],[490,300]]);dot(490,300);
          }
        }
        const legs=rat?[[120,p.rg,p.cgNF],[205,p.ratR2,p.ratC2]]:[[190,p.rg,p.cgNF]];
        for(const [x,r,c] of legs){
          if(rat&&!c)continue;
          path([[250,320],[x,320],[x,365]]);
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
      }else if(activeTone){
        wire(860,873);box(873,265,110,32);txt(882,286,sd?'SD tone sheet':'TS tone sheet',13);wire(983,1010);
      }else wire(860,1010);
      if(activeTone)extraPages.push(toneSheet(p,scope,chip));
      filter(1010,p.postTone,p.postR,p.postC,'Output RC');wire(1120,1171);txt(1136,265,'OUT');
      if(mixLabel)txt(30,568,mixLabel,15);
      return page;
    }
    const bandPages=bands.map(drawBand);
    const flow=sheet('Signal routing'),{box,line,txt,path}=flow;
    const node=(x,y,w,top,bottom)=>{box(x,y,w,70);txt(x+12,y+28,top,19);if(bottom)txt(x+12,y+53,bottom,16);};
    node(472,74,256,'INPUT TRIM',number(params.inputGainDb??0)+' dB / before processing');
    txt(760,105,params.cabinet?'Dry bypass also feeds the shared cabinet':'Also feeds dry bypass',14);
    if(multi)txt(630,184,'3-band crossover',14);
    const centers=multi?[220,600,980]:[600];
    centers.forEach((x,i)=>{
      const b=bands[i];if(i===0)line(600,144,600,193);if(x!==600)line(600,193,x,193);line(x,193,x,228);
      node(x-150,228,300,(multi?['LOW','MID','HIGH'][i]+' / ':'')+names[b.topology],multi?(b.mute?'MUTE':b.bypass?'DRY BYPASS':'ACTIVE')+'  '+number(b.mixDb)+' dB':'ACTIVE');
      if(multi)txt(x+12,325,[number(params.splitLo)+' Hz and below',number(params.splitLo)+' - '+number(params.splitHi)+' Hz',number(params.splitHi)+' Hz and above'][i]);
      line(x,298,x,365);if(x!==600)line(x,365,600,365);
    });
    line(600,365,600,402);
    if(activePedal){
      const {element,ground}=symbols(flow,'OUT');
      txt(622,392,multi?'SUM':'FROM CIRCUIT',14);
      path([[600,402],[90,402],[90,492]]);
      if(commonTone){
        line(90,492,163,492);element(185,492,'RV',ohm(commonTone),'Common TONE');
        line(207,492,365,492);flow.dot(265,492);
        line(265,492,265,530);element(265,552,'C',cap(pedal.toneC??4.7),'Common TONE',true);ground(265,574);
      }else line(90,492,365,492);
      const series=pedal.levelSeries??0,pot=pedal.levelPot??100000,curve=pedal.levelCurve??'B';
      if(series){
        line(365,492,388,492);element(410,492,'R',ohm(series),'Output pad');line(432,492,530,492);
      }else line(365,492,530,492);
      const volume=component('RV',ohm(pot)+' '+curve,'OUT','Output level',curve==='A'?'10% at midpoint (approx.)':'Linear');
      line(530,492,530,516);box(521,516,18,40);
      ground(530,556);
      path([[760,536],[560,536],[540,536]]);
      path([[550,531],[540,536],[550,541]],'SYMBOL');
      txt(548,507,volume+' '+ohm(pot)+' '+curve,14);
      txt(548,570,'LEVEL '+number(pedal.level/10)+' / 10',14);
      box(760,508,180,56);
      txt(774,532,'Output boost (digital)',15);
      txt(774,551,'+'+number(pedal.outputBoostDb??0)+' dB',14);
      if(params.cabinet){
        line(940,536,965,536);box(965,508,175,56);
        txt(977,532,'Shared cabinet (digital)',15);txt(977,551,cabName,13);
        line(1140,536,1170,536);txt(1144,520,'OUT',13);
      }else{line(940,536,1120,536);txt(1065,520,'OUT',15);}
    }else{
      node(472,402,256,multi?'SUM / OUTPUT':'OUTPUT','Unity level');
      if(params.cabinet){
        line(600,472,600,513);
        node(472,513,256,'SHARED CABINET',cabName+' (digital)');
      }
    }
    // Keep a single circuit immediately visible. The routing sheet also records shared output controls.
    pages.push(...(multi?[flow,...bandPages]:[...bandPages,flow]),...extraPages);
    return {pages,parts,multi,width,height,version:core.VERSION};
  }
  return {create,overview,sheet,width,height};
})();
if(typeof module==='object')module.exports=CircuitDrawing;
