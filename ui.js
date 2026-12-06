(()=>{'use strict';const C=DiodeCore,$=id=>document.getElementById(id),keys=['r','vfs','drive','os','rg','rf','supply','headroom','gbw','slew','a0db','preR','preC','postR','postC','cfPF','cgNF'], selectors=['topology','diode','opamp','preset','supplyMode','preTone','postTone','tsTaper'],modes=['dry','A','B'],colors=['#aabac9','#f2ae73','#55d4c3'];let input=null,result=null,filename='demo-sine',demoKind='sine',busy=false,dirty=false,analysis=null,analysisState=null,mode='dry',ctx=null,voice=null,buffers=null,playing=false,startTime=0,startOffset=0,offset=0,raf=0,reference=null,branches={pos:[C.part()],neg:[C.part()]};
let outputAudition=false;
let cabinetEnabled=false;
let cabinetType='open112',cabinetClarity=false;
try{cabinetClarity=localStorage.getItem('circuit-cabinet-clarity')==='true';}catch{}
const cabinetLabels={closed412:'密閉4×12風',open112:'開放1×12風',...Object.fromEntries(
 Object.entries(C.CABINET_REFERENCES).map(([id,{label}])=>[id,label])
)};
let sampleTicket=0,lastSampleGroup='guitar';
const sampleMenu=new Map();
const recordings=new Map(JSON.parse($('recordedSamples').textContent).map(clip=>[clip.id,clip]));
function pickupSetting(clip){return clip.spc===true?'SPCで中域ブースト':clip.spc===false?'SPCブーストなし':'';}
function setupRecordings(){
 const list=$('guitarChoices'),buttons=[];
 for(const clip of recordings.values()){
  for(const id of ['kind','pedalSample'])$(id).add(new Option(clip.name+(clip.spc?'［SPC］':'')+' ('+clip.seconds+'秒)',clip.id));
  const b=document.createElement('button'),title=document.createElement('strong'),detail=document.createElement('span');
  b.type='button';b.dataset.sample=clip.id;b.setAttribute('aria-pressed','false');
  title.textContent=clip.name;detail.textContent=[clip.seconds+'秒',clip.description,pickupSetting(clip)].filter(Boolean).join(' · ');b.append(title,detail);buttons.push(b);
 }
 list.prepend(...buttons);
 for(const button of document.querySelectorAll('[data-sample-panel] [data-sample]')){
  const id=button.dataset.sample,name=button.querySelector('strong').textContent,group=button.closest('[data-sample-panel]').dataset.samplePanel;
  const short=id==='clav-long'?'クラビ23秒':name.replace('実録ギター・','').replace('クラビ・','')+(recordings.get(id)?.spc?' SPC':'');
  sampleMenu.set(id,{name,short,group});
 }
 for(const button of document.querySelectorAll('[data-sample-group]'))button.onclick=()=>showSampleGroup(button.dataset.sampleGroup);
 $('prevSample').onclick=()=>stepSample(-1);$('nextSample').onclick=()=>stepSample(1);
}
function syncDemoControls(){
 const kind=$('kind').value,recorded=recordings.has(kind);
 $('demoFreq').disabled=$('demoAmp').disabled=busy||recorded;
 $('demoDynamics').disabled=busy||!kind.startsWith('clav');
}
const tsKeys=['tsTone','tsCap'],wahKeys=['wahAttack','wahRelease','wahHold','wahCap','wahMix'];
const sdKeys=['sdTone'],xKeys=['xThreshold','xAttack','xRelease'];
const topologyKeys=type=>({rat:ratKeys,ts9:tsKeys,wah:wahKeys,sd1:sdKeys,x100:xKeys}[type]??[]);
const dedicatedTone=type=>['rat','ts9','wah','sd1'].includes(type);
const ratKeys=['ratR2','ratC2','ratFilterR','ratFilterC'];
let chosenSound=null;
const liveVoices=new Set();
const FADE_SECONDS=.12;
const RENDER_DELAY_MS=300;
const supersededRender=Symbol('superseded render');
const renderValues=new Map();
let renderTimer=0,renderDue=0,liveRender=false,swapTimer=0;
const db=x=>x>0?20*Math.log10(x):-Infinity, fmt=(x,d=2)=>Number.isFinite(x)?x.toFixed(d):'—', dbstr=x=>x===-Infinity?'−∞':fmt(x,1), yieldUI=()=>new Promise(r=>setTimeout(r,0));
function params(){const p={...C.DEFAULTS,branches:{pos:branches.pos.map(d=>({...d})),neg:branches.neg.map(d=>({...d}))}};for(const k of keys){if($(k).value.trim()==='')throw Error('空欄の特性値があります');p[k]=Number($(k).value);}p.supply/=2;for(const k of ['topology','opamp','supplyMode','preTone','postTone'])p[k]=$(k).value;for(const key of topologyKeys(p.topology))p[key]=$(key).valueAsNumber;if(p.topology==='ts9')p.tsTaper=$('tsTaper').value;return C.validate(p);}
function setStatus(s,kind=''){ $('status').textContent=s;$('status').className='status '+kind;pedalRefresh();}
function setBusy(v){busy=v;for(const b of document.querySelectorAll('[data-sounds]'))b.disabled=v;renderRouting();for(const id of ['file','demo','demoFreq','demoAmp','demoDynamics','outputBoost','kind','reset','run','clearA',...selectors,...keys,...ratKeys,...tsKeys,...wahKeys,...sdKeys,...xKeys])$(id).disabled=v;$('inputGain').disabled=$('inputGainReset').disabled=v&&!liveRender;setBranchDisabled(v||$('topology').value==='amp');syncDemoControls();$('progress').hidden=!v;enable();pedalRefresh();if(!v){try{renderCircuit(params());}catch{}}renderOverview();}
function enable(){let ok=!!result&&!busy&&!dirty;for(const id of ['saveA','saveB','saveReport','play','stop','loop','match','seek','fromSeek','position','channel','span','f0','fftN','analyse','outFormat','exportLevel'])$(id).disabled=!ok;for(const b of document.querySelectorAll('[data-mode]'))b.disabled=!ok;$('pinA').disabled=!ok;$('clearA').disabled=busy||!reference;pedalRefresh();}
function markDirty(keep=false){refreshSoundLabel();if(keep!==true){clearScheduledRender();pause();}dirty=true;enable();setStatus('設定が変更されました。再処理してください。','warn');$('current').textContent='設定変更後の処理待ち。グラフ・数値は前回処理結果です。';try{const p=params();renderFit(p);renderCircuit(p);}catch(e){$('officialCheck').textContent=e.message;}renderOverview();}
function sourceIntent(){return {resume:playing,mode:input?mode:(pedalView?'B':'dry'),ticket:++sampleTicket};}
async function renderSource(intent){
 await run();
 if(intent.resume&&intent.ticket===sampleTicket&&!dirty&&!busy&&!playing)await play();
}
function stopTransport(){sampleTicket++;stop();}
function loadSource(obj,name,kind,sourceMode){clearScheduledRender();stop();input=obj;result=null;buffers=null;analysis=null;analysisState=null;dirty=true;filename=name;demoKind=kind;selectMode(sourceMode);$('info').textContent=`${name} / ${obj.rate.toLocaleString()} Hz / ${obj.ch.length===1?'mono':'stereo'} / ${(obj.ch[0].length/obj.rate).toFixed(3)} s${obj.bits?' / '+obj.bits+' bit':''}`;const length=obj.ch[0].length/obj.rate;$('seek').max=length;$('position').max=Math.max(0,length-1/obj.rate);$('position').value=Math.min(.25,length*.25);$('channel').innerHTML='<option value="0">L / mono</option>'+(obj.ch.length===2?'<option value="1">R</option>':'');$('saveStatus').textContent='';renderClock();enable();renderOverview();}
async function newDemo(){if(busy)return;const intent=sourceIntent();try{
 const clip=recordings.get($('kind').value);
 if(clip){
  const bytes=Uint8Array.from(atob(clip.audio),c=>c.charCodeAt(0));
  loadSource(C.parseWav(bytes.buffer),clip.name,clip.id,intent.mode);
  $('info').textContent+=' / '+[$('guitarRig').textContent,pickupSetting(clip)].filter(Boolean).join(' / ');
  await renderSource(intent);return;
 }
 let f=Number($('demoFreq').value),a=Number($('demoAmp').value);if(!Number.isFinite(f)||f<20||f>5000||!Number.isFinite(a)||a<.001||a>1)throw Error('検証信号の範囲: 20–5000 Hz、振幅0.001–1');let k=$('kind').value,d=Number($('demoDynamics').value)/100;if(k.startsWith('clav')&&(!Number.isFinite(d)||d<0||d>1))throw Error('強弱は0〜100%');const obj=C.demo(k,f,a,48000,d);loadSource(obj,`demo-${k}-${f}Hz`,k,intent.mode);if(k.startsWith('clav')){$('info').textContent+=' / 強弱 '+Math.round(d*100)+'%（合成クラビネット風）';$('position').value=.12;} $('f0').value=f;await renderSource(intent);}catch(e){setStatus(e.message,'warn');}}
function clearScheduledRender(){
 clearTimeout(renderTimer);
 renderTimer=0;renderDue=0;
}
function armScheduledRender(){
 clearTimeout(renderTimer);
 if(!renderDue||busy)return;
 renderTimer=setTimeout(()=>run({keepPlayback:true}),Math.max(0,renderDue-performance.now()));
}
function syncRenderValues(){
 for(const control of renderValues.keys())renderValues.set(control,control.value);
}
function scheduleRender(){
 syncRenderValues();
 if(!input)return;
 const first=!renderDue;
 renderDue=performance.now()+RENDER_DELAY_MS;
 dirty=true;
 if(first){
  enable();
  setStatus('設定の反映待ち…','warn');
 }
 armScheduledRender();
}
async function run(opts){
 if(busy||!input)return;
 clearScheduledRender();
 syncRenderValues();
 const keep=opts?.keepPlayback===true;
 let p;
 try{p=projectParams();}catch(e){setStatus(e.message,'warn');return;}
 if(!keep){stop();result=null;buffers=null;}
 analysis=null;analysisState=null;
 liveRender=keep;
 setBusy(true);
 $('progress').value=0;
 setStatus('オフライン処理中…');
 function checkCurrent(){if(renderDue)throw supersededRender;}
 async function yieldRender(){
  await yieldUI();
  checkCurrent();
 }
 try{
  await yieldRender();
  const ref=reference?{...reference,cabinet:p.cabinet}:null;
  let percent=-1;
  function update(v){
   $('progress').value=v;
   const next=Math.round(v*100);
   if(next===percent)return;
   percent=next;
   $('status').textContent='オフライン処理中… '+percent+'%';
   pedalRefresh();
  }
  const r=await C.processAudio(input.ch,p,v=>update(v*(ref ? .5 : 1)),yieldRender,input.rate);
  checkCurrent();
  const dry=r.dry??input.ch;
  let rawA=r.pedalRaw?.A??r.A;
  const rawB=r.pedalRaw?.B??r.B,levelB=p.pedal?.enabled?100*C.outputGain(p.pedal):100;
  let levelA=levelB;
  if(ref){
   const a=await C.processAudio(input.ch,ref,v=>update(.5+v*.5),yieldRender,input.rate);
   checkCurrent();
   r.A=a.B;
   rawA=a.pedalRaw?.B??a.B;
   levelA=ref.pedal?.enabled?100*C.outputGain(ref.pedal):100;
   r.hardImax=a.imax;
   r.ampA=a.ampB;
   r.referenceBandMetrics=a.bandMetrics??null;
   r.reference=ref;
  }
  buffers=null;
  result={...r,playRaw:[dry,rawA,rawB],playLevel:[100,levelA,levelB],playRawStats:[dry,rawA,rawB].map(C.stats),stats:[dry,r.A,r.B].map(C.stats),version:C.VERSION};
  if(p.pedal && p.pedal.level!==+$('potLevel').value)storeLevel(+$('potLevel').value);
  if(keep&&playing)crossfadePlayback();
  dirty=false;
  updateAll();
  setStatus('処理完了。同じ入力からA/Bを生成しました。','good');
 }catch(e){
  dirty=true;
  if(e===supersededRender)setStatus('設定の反映待ち…','warn');
  else{setStatus('処理失敗: '+e.message,'warn');console.error(e);}
 }finally{
  liveRender=false;
  setBusy(false);
  armScheduledRender();
 }
}
$('file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;const intent=sourceIntent();try{if(file.size>100000000)throw Error('ファイルサイズが100 MBを超えています');setBusy(true);setStatus('WAVを読み込み中…');let obj=C.parseWav(await file.arrayBuffer());loadSource(obj,file.name.replace(/\.wav$/i,''),null,intent.mode);setBusy(false);await renderSource(intent);}catch(err){setBusy(false);setStatus('読込失敗: '+err.message,'warn');}finally{e.target.value='';}});
$('tsTaper').onchange=()=>markDirty();
$('kind').onchange=()=>{const k=$('kind').value;syncDemoControls();if(recordings.has(k))return;if(k.startsWith('clav')&&Number($('demoFreq').value)===440)$('demoFreq').value=165;else if(!k.startsWith('clav')&&Number($('demoFreq').value)===165)$('demoFreq').value=440;};$('demo').onclick=()=>{const item=sampleMenu.get($('kind').value);if(item)lastSampleGroup=item.group;newDemo();};$('run').onclick=run;$('reset').onclick=()=>{chosenSound=null;resetOutputStage();resetPots(false);$('pedalToneC').value=4.7;$('pedalToneR').value=100000;$('pedalLink').checked=false;$('routing').value='single';bandConfigs=null;singleConfig=null;activeBand=0;renderRouting();applyValues(C.DEFAULTS);branches={pos:[C.part()],neg:[C.part()]};$('diode').value='';renderBranches();$('preset').value='passive';reference=null;refLabel();markDirty();};for(const k of [...keys,...ratKeys,...tsKeys,...wahKeys,...sdKeys,...xKeys])$(k).addEventListener('input',markDirty);
function applyValues(obj){for(const k of [...keys,...selectors,...ratKeys,...tsKeys,...wahKeys,...sdKeys,...xKeys])if(k in obj)$(k).value=k==='supply'?2*obj[k]:obj[k];}
function circuitChoiceChanged(){
 if(pedalView)scheduleRender();
 else markDirty();
}
$('preset').onchange=()=>{
 const family=$('preset').value;
 const bandOnly=$('routing').value==='multi' && family!=='multi' && !(pedalView && chosenSound?.family==='multi');
 activateSound(family,family==='multi'?2:0,bandOnly);
};
$('topology').onchange=()=>{
 const type=$('topology').value;
 if(['sd1','x100','xdrive'].includes(type)){
  const preset=FactorySounds.create(type,0);
  applyValues({...C.PRESETS[type]});
  branches=clone(preset.branches);
 }else if(dedicatedTone(type))applyValues(C.PRESETS[type]);
 renderBranches();
 circuitChoiceChanged();
};
// Values in the editor are total rail-to-rail voltages.
function voltageLabel(total,dual){return (dual?'±'+total/2:total)+' V';}
let lastSupplyNotice='',supplyNoticeTimer;
function updateSupplyNotice(message){
 if(message===lastSupplyNotice)return;
 lastSupplyNotice=message;
 clearTimeout(supplyNoticeTimer);
 const note=$('playSupplyNote'),select=$('playSupply');
 note.textContent=message;
 note.hidden=!message;
 if(message){
  select.setAttribute('aria-describedby',note.id);
  supplyNoticeTimer=setTimeout(()=>{note.hidden=true;},3000);
 }else select.removeAttribute('aria-describedby');
}
function syncPlaySupply(){
 const select=$('playSupply'),total=$('supply').valueAsNumber,dual=$('supplyMode').value==='dual';
 const passive=$('topology').value==='passive',headroom=$('headroom').valueAsNumber;
 const presets=dual?[9,12,18,24,30]:[5,9,12,18];
 const custom=Number.isFinite(total)&&!presets.includes(total);
 const signature=[dual,passive,headroom,custom?total:''].join('/');
 if(select.dataset.options!==signature){
  select.replaceChildren();
  if(passive)select.add(new Option('電源不要',''));
  else{
   if(custom){
    const group=document.createElement('optgroup');
    group.label='BUILDで設定した電圧';
    group.append(new Option(voltageLabel(total,dual),String(total)));
    select.append(group);
   }
   for(const volts of presets){
    const option=new Option(voltageLabel(volts,dual),String(volts));
    option.disabled=volts/2<=headroom;
    select.add(option);
   }
  }
  select.dataset.options=signature;
 }
 select.value=passive?'':String(total);
 select.disabled=busy||passive;
 const op=C.OPAMPS[$('opamp').value];
 const outOfSpec=pedalView&&!passive&&Number.isFinite(total)&&(total<2*op.min||total>2*op.max);
 updateSupplyNotice(outOfSpec?voltageLabel(total,dual)+' は '+op.name+' の電源仕様（総電圧 '+2*op.min+'〜'+2*op.max+' V）の範囲外です。音は近似計算です。':'');
 $('pedalPower').textContent=passive?'電源不要':(Number.isFinite(total)?'DC '+voltageLabel(total,dual):'—');
}
$('playSupply').onchange=()=>{
 $('supply').value=$('playSupply').value;
 syncPlaySupply();
 circuitChoiceChanged();
};

$('supplyMode').onchange=markDirty;for(const k of ['preTone','postTone'])$(k).onchange=markDirty;$('diode').onchange=()=>{const type=$('diode').value;if(!type)return;branches={pos:[C.part(type)],neg:[C.part(type)]};$('diode').value='';renderBranches();markDirty();};$('opamp').onchange=()=>{applyValues(C.OPAMPS[$('opamp').value]);markDirty();};
function toneName(mode){return ({off:'バイパス',lp:'高域カット',hp:'低域カット'})[mode]||'バイパス';}
function toneDescribe(p,k){return !p[k+'Tone']||p[k+'Tone']==='off'?'OFF':toneName(p[k+'Tone'])+' '+p[k+'R']+' Ω / '+p[k+'C']+' nF';}
function renderTone(p){for(const k of ['pre','post']){const mode=p[k+'Tone'];$(k+'Tone').disabled=busy;$(k+'R').disabled=$(k+'C').disabled=busy||mode==='off';const fc=C.toneCutoff(p[k+'R'],p[k+'C']);$(k+'Info').textContent=mode==='off'?'バイパス：信号をそのまま通過':toneName(mode)+' / 遮断周波数（アナログ） '+(fc>=1000?fmt(fc/1000,2)+' kHz':fmt(fc,2)+' Hz')+(input&&fc>=input.rate/2?' / 注意：ナイキスト周波数以上（デジタル近似）':'');}}
function describe(p){if(p.bands)return `3帯域 ${p.splitLo} / ${p.splitHi} Hz`;return ({passive:'ダイオード・クリッパー',feedback:'帰還クリップ',post:'後段クリップ',amp:'オペアンプのみ',rat:'RAT風',ts9:'TS-9風',sd1:'SD-1風',x100:'X100風',xdrive:'LEDドライブ',wah:'オートワウ'}[p.topology])+' / '+(p.topology==='passive'?'':C.OPAMPS[p.opamp].name+' / ')+(p.topology==='amp'?'ダイオードなし':'+ '+branchLabel(p.branches.pos)+' / − '+branchLabel(p.branches.neg))+(p.topology==='passive'?' / R='+p.r+'Ω':(p.topology==='rat'?' / Rf '+ohms(p.rf):' / G='+fmt(1+p.rf/p.rg,1))+' / '+(p.supplyMode==='dual'?'±'+p.supply+'V':(2*p.supply)+'V単電源'))+' / 前段RC '+toneDescribe(p,'pre')+' / 後段RC '+toneDescribe(p,'post');}
function refLabel(){const name=reference?'A 基準回路':'A 固定';document.querySelector('[data-mode="A"]').textContent=name;$('transferA').textContent=name;$('waveA').textContent=name;$('refInfo').textContent=reference?'Aに固定：'+describe(reference)+'（物理近似）'+(reference.bands?' / 帯域別設定を保持':' / 入出力換算 '+reference.vfs+' V/FS、ドライブ '+reference.drive+' dB'):'Aは固定しきい値。部品交換前のBをAに記録できます。';}
$('pinA').onclick=()=>{if(!result||dirty||busy)return;reference={...result.params};refLabel();markDirty();run();};$('clearA').onclick=()=>{reference=null;refLabel();markDirty();run();};
function renderCircuit(p){
 const rat=p.topology==='rat';
 $('ratFields').hidden=!rat;
 const wah=p.topology==='wah',ts=p.topology==='ts9',sd=p.topology==='sd1',x=p.topology==='x100';
 $('sdFields').hidden=!sd;$('xFields').hidden=!x;
 $('wahFields').hidden=!wah;$('tsFields').hidden=!ts;
 $('rf').closest('label').title=wah?'検出アンプの帰還抵抗（固定4.7 kΩを含む）':ts?'固定51 kΩを含む合計値':'帰還抵抗';
 $('rf').min=wah?4700:ts?51000:sd?33000:100;$('rf').max=wah?104700:ts?551000:sd?1033000:rat?100000:10000000;
 $('diodeTitle').textContent=wah?'検出部のダイオード':'クリッピング素子の構成';$('clipHelp').hidden=wah;
 $('branchDiagram').style.display=wah?'none':'';
 
 const preset=Object.entries(C.PRESETS).find(([,settings])=>Object.entries(settings).every(([key,value])=>p[key]===value));
 $('preset').value=pedalView&&$('routing').value==='multi'&&chosenSound?.family==='multi'?'multi':(dedicatedTone(p.topology)||x||p.topology==='xdrive')?p.topology:preset?.[0]??'';
 renderRouting();renderFeedback(p);renderTone(p);drawPots();const pass=p.topology==='passive',fb=p.topology==='feedback'||ts||sd,post=p.topology==='post'||rat||x||p.topology==='xdrive';$('ampFields').hidden=pass;$('opamp').disabled=busy||pass;$('diode').disabled=busy||p.topology==='amp';$('r').disabled=busy||(!pass&&!post);setBranchDisabled(busy||p.topology==='amp');renderBranchDiagram(p.branches);const gain=1+p.rf/p.rg,op=C.OPAMPS[p.opamp],pw=C.powerInfo(p);$('powerInfo').textContent=(pw.mode==='single'?`単電源 ${fmt(pw.totalVoltage,1)} V / 仮想GND ${fmt(pw.referenceVoltage,2)} V`:`両電源 ±${fmt(p.supply,2)} V / GND 0 V`)+` / 出力範囲（近似） ${fmt(pw.outputMin,2)} ～ ${fmt(pw.outputMax,2)} V`+(!pw.inSupplyRange?' / 注意：メーカー電源範囲外（動作保証なし・計算は可能）':'');$('gainInfo').textContent=`抵抗比の理想利得（Cf/Cgなし） ${fmt(gain,2)} 倍 / ${fmt(db(gain),1)} dB ・ 信号振幅上限 ±${fmt(p.supply-p.headroom,1)} V ・ 抵抗のみの帯域目安 ≈ ${fmt(p.gbw*1e6/gain/1000,2)} kHz`+(p.supply<op.min||p.supply>op.max?' / 注意：メーカーの電源範囲外':'');$('circuitNote').textContent=pass?'直列抵抗＋逆並列ダイオード。前版と同じ構成。':fb?'Rfと並列に逆並列ダイオード。導通すると帰還量が増え、増幅率が下がる。':post?'非反転増幅器の後に直列抵抗と逆並列ダイオード。増幅後の信号をクリップ。':'非反転増幅器だけ。電源・出力余裕による飽和を比較。';if(!pass)$('circuitNote').textContent+=' 図中の基準点は'+(pw.mode==='single'?'仮想GND '+fmt(pw.referenceVoltage,2)+' V（理想中点）':'GND 0 V')+'。信号は基準点との差分で計算。回路図では有効なCf・Cgの接続も表示します。';if(rat){
 $('gainInfo').textContent='増幅量は周波数ごとに変化します。接地側の2枝は並列、容量0の枝は開放です。';
 $('circuitNote').textContent='RAT風：増幅 → 対地クリップ → FILTER。下図は増幅・クリップ段の略図です。帰還の2枝とFILTERは回路全体図から個別に編集できます。';
 }
 if(wah){
  $('cgNF').disabled=true;
  $('gainInfo').textContent='検出アンプの利得 '+fmt(gain,1)+' 倍。Rfを上げると弱い入力でもワウが動きます。';
  $('feedbackInfo').textContent='Rf・Rg・Cfは弾く強さを検出する増幅段に適用します。';
  $('circuitNote').textContent='音は可変フィルターへ、検出信号はダイオードと保持コンデンサへ分岐します。検出電圧でワウの中心周波数を動かします。';
 }
 if(sd)$('circuitNote').textContent='非対称の帰還クリップと専用トーン近似。Rfは固定33 kΩとDRIVE可変抵抗の合計です。';
 if(p.topology==='xdrive')$('circuitNote').textContent='前段ハイパス → バッファ → ローパス → 増幅 → 赤色LEDクリップ。共通キャビは固定バーで切り替えられます。';
 if(x)$('circuitNote').textContent='モノラル試聴モデル。入力帯域調整 → 圧縮 → 歪み前フィルター → LEDクリップ → スピーカー特性の近似。';
 if(ts)$('circuitNote').textContent='対称の帰還クリップと専用トーン段。Rfは固定51 kΩとDRIVE可変抵抗を足した値です。';
}

const branchLabel=b=>b.length?b.map(d=>C.DIODES[d.type].name.split(' ')[0]).join(' + '):'開放';
function setBranchDisabled(v){$('branchFields').querySelectorAll('button:not([data-help]),select,input').forEach(el=>{el.disabled=v||(el.dataset.add!==undefined&&branches[el.dataset.add].length>=4);});}
function renderBranches(){for(const side of ['pos','neg']){const label=$('topology').value==='wah'?(side==='pos'?'D1 充電側':'D2 クランプ側'):(side==='pos'?'正方向 D+':'負方向 D−'),box=$('branch-'+side);box.className='branch branch-'+side;box.innerHTML=`<div class="branch-title">${label} · ${branches[side].length}/4</div>`+(branches[side].length?'':'<p class="muted">開放（導通経路なし）</p>')+branches[side].map((d,i)=>`<div class="branch-row"><span>${i+1}</span><select aria-label="${label} ${i+1} 型番" data-type="${side}:${i}">${Object.entries(C.DIODES).map(([k,v])=>`<option value="${k}" ${d.type===k?'selected':''}>${v.name}</option>`).join('')}</select><button data-remove="${side}:${i}" aria-label="${label} ${i+1} 削除">削除</button></div><details><summary>素子${i+1}の近似値 / 固定Vf</summary><div class="fields">${[['vf','Vf (V)・仮定',.05,4],['isNa','Is (nA)・推定',1e-20,100000],['n','n・仮定',1,6],['rs','Rs (Ω)・推定',0,1000]].map(([k,label,lo,hi])=>`<label>${label}<input type="number" step="any" min="${lo}" max="${hi}" value="${Number.isFinite(d[k])?d[k]:''}" data-param="${side}:${i}:${k}"></label>`).join('')}</div></details>`).join('')+`<button class="full" data-add="${side}">＋ 直列に追加</button>`;}
 const area=$('branchFields');area.querySelectorAll('[data-type]').forEach(el=>el.onchange=()=>{const [s,i]=el.dataset.type.split(':');branches[s][i]=C.part(el.value);renderBranches();markDirty();});area.querySelectorAll('[data-param]').forEach(el=>el.oninput=()=>{const [s,i,k]=el.dataset.param.split(':');branches[s][i][k]=el.value.trim()===''?NaN:Number(el.value);markDirty();});area.querySelectorAll('[data-add]').forEach(el=>el.onclick=()=>{const s=el.dataset.add;if(branches[s].length>=4)return;branches[s].push(C.part());renderBranches();markDirty();});area.querySelectorAll('[data-remove]').forEach(el=>el.onclick=()=>{const [s,i]=el.dataset.remove.split(':');branches[s].splice(Number(i),1);renderBranches();markDirty();});BuildHelp.branches(area);setBranchDisabled(busy||$('topology').value==='amp');}
function renderBranchDiagram(b){let svg='<g fill="none" stroke="#aabac9" stroke-width="1.5"><path d="M20 28V115 M340 28V115"/><circle cx="20" cy="72" r="3"/><circle cx="340" cy="72" r="3"/>';let labels='';for(const [side,y,dir] of [['pos',38,1],['neg',105,-1]]){const a=b[side];if(!a.length){svg+=`<path d="M20 ${y}H145 M215 ${y}H340"/><circle cx="145" cy="${y}" r="3"/><circle cx="215" cy="${y}" r="3"/>`;labels+=`<text x="180" y="${y-12}" text-anchor="middle">開放</text>`;continue;}let xs=a.map((d,i)=>20+(i+.5)*320/a.length),last=20;for(let i=0;i<a.length;i++){const x=xs[i],d=a[i];svg+=`<path d="M${last} ${y}H${x-12} M${x+12} ${y}H${i===a.length-1?340:x+12}"/><g transform="translate(${x} ${y}) scale(${dir} 1)"><path d="M-12 -10V10L8 0Z M9 -10V10 M9 0H12"/></g>`;if(d.type==='red')svg+=`<path d="M${x+2} ${y-12}l8 -8m-3 0h3v3 M${x+9} ${y-9}l8 -8m-3 0h3v3"/>`;last=x+12;labels+=`<text x="${x}" y="${y+23}" text-anchor="middle">${C.DIODES[d.type].name.split(' ')[0]}</text>`;} }$('branchDiagram').innerHTML=svg+'</g><g fill="#aabac9" font-size="10">'+labels+'<text x="22" y="15">D+ →</text><text x="22" y="88">D− ←</text></g>';$('thresholds').textContent='固定モデルの枝しきい値： + '+(b.pos.length?fmt(b.pos.reduce((s,d)=>s+d.vf,0),2)+' V':'開放')+' / − '+(b.neg.length?fmt(b.neg.reduce((s,d)=>s+d.vf,0),2)+' V':'開放');}
function renderFit(p){const op=C.OPAMPS[p.opamp],parts=p.topology==='amp'?[]:[...p.branches.pos.map((d,i)=>({d,label:'D+'+(i+1)})),...p.branches.neg.map((d,i)=>({d,label:'D−'+(i+1)}))];$('partSource').innerHTML=[...new Set(parts.map(x=>x.d.type))].map(k=>{const d=C.DIODES[k];return `<a target="_blank" rel="noopener" href="${d.source}">${d.name}</a>：${d.official}`;}).join('<br>')||'ダイオードなし';$('ampSource').innerHTML=p.topology==='passive'?'オペアンプなし':`<a target="_blank" rel="noopener" href="${op.source}">${op.name}</a>：GBW ${op.gbw} MHz / SR ${op.slew} V/µs。${op.note}。電源 ±${op.min}〜±${op.max} V。出力余裕は仮定。`;$('fit').innerHTML=parts.map(({d,label})=>C.DIODES[d.type].points.map(([i,v])=>`<tr><td>${label} ${i*1000} mA</td><td>${v.toFixed(2)}</td><td>${C.stringModel([d]).forwardV(i).toFixed(3)}</td></tr>`).join('')).join('');$('officialCheck').textContent=parts.length?'素子ごとの近似： '+[...new Set(parts.map(x=>x.d.type))].map(k=>C.DIODES[k].note).join(' / ')+'。直列枝は共通電流で計算。逆方向降伏は未実装。':'クリッピング素子なし。';}
function allChannels(){return [result.playRaw[0],result.A,result.B];}
function listenFactors(){
 if(!pedalView&&outputAudition){
  const peak=Math.max(result.playRawStats[0].peak,result.playRawStats[2].peak*result.playLevel[2]/100);
  const safe=peak>.98?.98/peak:1;
  return {f:[safe,0,safe],safe,matched:false};
 }
 if(pedalView&&$('pedalMatch').checked){
  const pedal=result.params.pedal;
  const base=pedal?.enabled?C.outputGain({...pedal,outputBoostDb:0},100):1;
  const [dry,,wet]=result.playRawStats;
  const {dryGain,matched}=C.bypassMatch(dry,{rms:wet.rms*base,peak:wet.peak*base});
  const peak=Math.max(dry.peak*dryGain,wet.peak*result.playLevel[2]/100);
  const safe=peak>.98?.98/peak:1;
  return {f:[dryGain*safe,0,safe],safe,matched};
 }
 let st=result.stats,m=!pedalView&&$('match').checked&&st.every(s=>s.rms>1e-12),target=Math.min(...st.map(s=>s.rms)),f=st.map(s=>m?target/s.rms:1),basis=m?st:result.playRawStats.map((s,i)=>({peak:s.peak*result.playLevel[i]/100})),peak=Math.max(...basis.map((s,i)=>s.peak*f[i])),safe=peak>.98?.98/peak:1;return {f:f.map(x=>x*safe),safe,matched:m};}
function renderMetrics(){let st=result.stats,lf=listenFactors();$('metrics').innerHTML=`<tr><td>Peak (dBFS)</td>${st.map(s=>`<td>${dbstr(db(s.peak))}</td>`).join('')}</tr><tr><td>RMS (dBFS)</td>${st.map(s=>`<td>${dbstr(db(s.rms))}</td>`).join('')}</tr><tr><td>試聴補正 (dB)</td>${lf.f.map(s=>`<td>${dbstr(db(s))}</td>`).join('')}</tr>`;$('listenStatus').textContent=(outputAudition?'出力段の試聴・RMS補正なし':$('match').checked&&!lf.matched?'無音のためRMS補正なし':lf.matched?'RMS一致（試聴のみ）':'RMS補正なし')+(lf.safe<1?' / 安全減衰 '+dbstr(db(lf.safe))+' dB':'');}
function updateAll(){syncDryLabel(result.params.cabinet);renderFit(result.params);renderCircuit(result.params);renderMetrics();renderCurrent();if(!pedalView){renderTransfer();renderIV();renderAnalysis();}renderClock();renderOverview();}
function renderCurrent(){if(result.bandMetrics){$('current').textContent=result.bandMetrics.map((b,i)=>bandNames[i]+' B RMS '+dbstr(db(b.B.rms))+' dBFS（合成前）'+(b.params.bypass?' / バイパス':' / 最大電流 '+fmt(b.imax*1000,4)+' mA')+(b.params.mute?' / ミュート':'')).join(' | ');return;}const r=result,i=r.imax,p=r.params,ds=[...p.branches.pos,...p.branches.neg].map(d=>C.DIODES[d.type]),parts=[`Bの推定最大ダイオード正味電流：${(i*1000).toFixed(4)} mA`,`A：${(r.hardImax*1000).toFixed(4)} mA`,`Bの推定最大瞬時電力：${(r.pmax*1000).toFixed(4)} mW`];if(p.topology!=='amp'&&ds.length&&ds.some(d=>i<d.points[0][0]))parts.push('一部素子の読取最小電流未満（外挿域・正味電流による参考判定）');if(p.topology!=='amp'&&ds.some(d=>i>d.points.at(-1)[0]))parts.push('一部素子の読取上限を超過（参考）');if(r.ampB){parts.push(`B オペアンプ出力最大 ${fmt(r.ampB.peakAmp,3)} V / 飽和 ${r.ampB.sat} / SR制限 ${r.ampB.slewCount} 内部サンプル`);if(r.ampB.imax>.01)parts.push('出力電流制限未実装・実機成立性に注意');}$('current').textContent=parts.join(' / ');}
function selectMode(m,rawOutput=false){outputAudition=rawOutput;mode=m;pedalRefresh();document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===m)));applyGains();}document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));
function playbackLevels(){
 const factors=listenFactors().f;
 return modes.map((name,i)=>name===mode?factors[i]*result.playLevel[i]/100:0);
}
function applyGains(){
 if(!result)return;
 if(playing&&voice){
  const levels=playbackLevels(),now=ctx.currentTime;
  voice.gains.forEach((node,i)=>{
   // Successive targets continue from the current envelope value, including fast reversals.
   node.gain.setTargetAtTime(levels[i],now,.018);
  });
 }
 renderMetrics();
}
function duration(){return input?input.ch[0].length/input.rate:0;}
function position(at=ctx?.currentTime){if(!playing||!ctx)return offset;const t=startOffset+Math.max(0,at-startTime),d=duration();return $('loop').checked&&d>0?t%d:Math.min(t,d);}
function renderClock(){const pos=position();$('seek').value=pos;$('clock').textContent=`${pos.toFixed(3)} / ${duration().toFixed(3)} s`;$('play').textContent=playing?'一時停止':'再生';if($('pedalClock')){$('pedalClock').textContent=$('clock').textContent;$('pedalSeek').max=duration();$('pedalSeek').value=pos;$('pedalPlay').textContent=$('play').textContent;}dockClock();}
function tick(){if(!playing)return;if(!$('loop').checked&&position()>=duration()){stop();return;}renderClock();raf=requestAnimationFrame(tick);}
function disconnectVoice(group){
 if(!liveVoices.delete(group))return;
 for(const source of group.sources){source.onended=null;try{source.stop();}catch{}source.disconnect();}
 for(const gain of group.gains)gain.disconnect();
 group.output.disconnect();
}
function teardown(){
 clearTimeout(swapTimer);swapTimer=0;
 cancelAnimationFrame(raf);
 for(const group of liveVoices)disconnectVoice(group);
 voice=null;playing=false;
}
function prepareVoice(){
 if(!buffers)buffers=result.playRaw.map(ch=>{
  const buffer=ctx.createBuffer(ch.length,ch[0].length,input.rate);
  ch.forEach((a,i)=>buffer.copyToChannel(a,i));
  return buffer;
 });
 const group={output:ctx.createGain(),sources:[],gains:[],fadeEnd:0};
 const levels=playbackLevels();
 group.output.gain.value=0;
 group.output.connect(ctx.destination);
 liveVoices.add(group);
 try{
  buffers.forEach((buffer,i)=>{
   const source=ctx.createBufferSource(),gain=ctx.createGain();
   source.buffer=buffer;source.loop=$('loop').checked;
   gain.gain.value=levels[i];
   source.connect(gain);gain.connect(group.output);
   group.sources.push(source);group.gains.push(gain);
  });
 }catch(e){disconnectVoice(group);throw e;}
 return group;
}
function startVoice(group,when,pos,fade){
 group.fadeEnd=when+fade;
 group.output.gain.setValueAtTime(0,when);
 group.output.gain.linearRampToValueAtTime(1,group.fadeEnd);
 for(const source of group.sources)source.start(when,pos);
}
function crossfadePlayback(){
 clearTimeout(swapTimer);swapTimer=0;
 const remaining=voice.fadeEnd-ctx.currentTime;
 if(remaining>.025){
  // Keep only the most recent render if short sources finish faster than the fade.
  swapTimer=setTimeout(()=>{if(playing)crossfadePlayback();},Math.ceil(remaining*1000));
  return;
 }
 const previous=voice,next=prepareVoice();
 // Prepare all PCM buffers before reading the clock. Both groups use the same transport origin.
 const when=Math.max(ctx.currentTime+.025,previous.fadeEnd);
 const pos=position(when);
 if(!$('loop').checked&&pos>=duration()){disconnectVoice(next);return;}
 startVoice(next,when,pos,FADE_SECONDS);
 previous.output.gain.setValueAtTime(1,when);
 previous.output.gain.linearRampToValueAtTime(0,next.fadeEnd);
 previous.sources[0].onended=()=>disconnectVoice(previous);
 for(const source of previous.sources)source.stop(next.fadeEnd+.003);
 voice=next;
}
function pause(){if(playing){offset=position();teardown();renderClock();dockRefresh();}}
function stop(){teardown();offset=0;renderClock();dockRefresh();}
async function play(){
 if(playing){pause();return;}
 if(!result||dirty||busy)return;
 try{
  if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio非対応');ctx=new AC();}
  const ticket=sampleTicket;await ctx.resume();
  if(ticket!==sampleTicket||!result||dirty||busy||playing)return;
  voice=prepareVoice();
  if(offset>=duration())offset=0;
  startOffset=offset;startTime=ctx.currentTime+.025;
  startVoice(voice,startTime,startOffset,.012);
  playing=true;tick();dockRefresh();
 }catch(e){teardown();$('listenStatus').textContent='再生エラー: '+e.message;}
}
$('play').onclick=play;$('stop').onclick=stopTransport;$('match').onchange=applyGains;$('pedalMatch').onchange=()=>{applyGains();pedalRefresh();};$('loop').onchange=()=>{if(playing){pause();play();}};$('seek').oninput=()=>{let t=Number($('seek').value),was=playing;pause();offset=t;renderClock();if(was)play();};
function plot(id){const el=$(id),r=el.getBoundingClientRect(),w=Math.max(200,r.width),h=Math.max(150,r.height),dpr=Math.min(2,window.devicePixelRatio||1);el.width=Math.round(w*dpr);el.height=Math.round(h*dpr);const g=el.getContext('2d');g.scale(dpr,dpr);g.fillStyle='#11191f';g.fillRect(0,0,w,h);const l=47,t=16,b=h-30,rr=w-12;g.font='10px ui-monospace, monospace';return {g,w,h,l,t,b,r:rr};}
function axes(P,xt,yt,X,Y){const {g,l,r,t,b}=P;g.lineWidth=1;g.font='10px ui-monospace, monospace';for(const [v,s] of yt){let y=Y(v);g.strokeStyle='#293740';g.beginPath();g.moveTo(l,y);g.lineTo(r,y);g.stroke();g.textAlign='right';g.textBaseline='middle';g.fillStyle='#9dafb8';g.fillText(s,l-5,y);}for(const [v,s] of xt){let x=X(v);g.strokeStyle='#293740';g.beginPath();g.moveTo(x,t);g.lineTo(x,b);g.stroke();g.fillStyle='#9dafb8';g.textAlign='center';g.textBaseline='top';g.fillText(s,x,b+6);}g.strokeStyle='#52616a';g.strokeRect(l,t,r-l,b-t);}
function line(P,pts,color,width=1.5){let {g,l,t,r,b}=P;g.save();g.beginPath();g.rect(l,t,r-l,b-t);g.clip();g.strokeStyle=color;g.lineWidth=width;g.beginPath();let begun=false;for(let [x,y] of pts){if(!Number.isFinite(x)||!Number.isFinite(y)){begun=false;continue;}if(!begun){g.moveTo(x,y);begun=true;}else g.lineTo(x,y);}g.stroke();g.restore();}
function linTicks(min,max,n,formatter=x=>fmt(x,1)){return Array.from({length:n+1},(_,i)=>{let x=min+(max-min)*i/n;return [x,formatter(x)];});}
function renderTransfer(){if(!result)return;const P=plot('transfer');if([result.params.topology,result.reference?.topology].some(type=>['wah','x100'].includes(type))){P.g.fillStyle='#9dafb8';P.g.fillText('演奏の強さと時間で応答が変わるため、波形・スペクトルで比較します',P.l,P.t+18);return;}if(result.params.bands||result.reference?.bands){P.g.fillStyle='#9dafb8';P.g.fillText('3帯域合成では静的入出力曲線を定義しないため非表示',P.l,P.t+18);return;}const p=C.pedalEffective(result.params),ra=C.pedalEffective(result.reference||result.params),ca=C.circuit(ra,!!result.reference),cb=C.circuit(p,true),actual=result.stats[0].peak*p.vfs*10**(p.drive/20),max=Math.max(.01,actual*1.15),scaleA=ra.vfs/p.vfs*10**((ra.drive-p.drive+(ra.inputGainDb??0)-(p.inputGainDb??0))/20),fa=x=>ca.dc(x*scaleA)*p.vfs/ra.vfs*(result.playLevel?.[1]??100)/100,fb=x=>cb.dc(x)*(result.playLevel?.[2]??100)/100,ym=Math.max(max,Math.abs(fa(max)),Math.abs(fb(max)),Math.abs(fa(-max)),Math.abs(fb(-max)))*1.05,X=x=>P.l+(x+max)/(2*max)*(P.r-P.l),Y=y=>P.b-(y+ym)/(2*ym)*(P.b-P.t);axes(P,linTicks(-max,max,4,x=>fmt(x,2)),linTicks(-ym,ym,4,x=>fmt(x,2)),X,Y);line(P,[[X(-max),Y(-max)],[X(max),Y(max)]],colors[0],1);for(const [j,fn] of [[1,fa],[2,fb]])line(P,Array.from({length:401},(_,i)=>{const x=-max+2*max*i/400;return [X(x),Y(fn(x))];}),colors[j],2);}
function renderIV(){if(!result)return;const P=plot('iv'),p=result.params.bands?.[activeBand]??result.params,b=p.branches,series=p.topology==='amp'?[]:[['pos',colors[2]],['neg',colors[1]]].filter(([s])=>b[s].length).map(([s,color])=>({m:C.stringModel(b[s]),color})),lo=-9,hi=-1,xmax=Math.max(1.5,...series.map(z=>z.m.forwardV(10**hi)*1.08)),X=x=>P.l+x/xmax*(P.r-P.l),Y=i=>P.b-(Math.log10(i)-lo)/(hi-lo)*(P.b-P.t);axes(P,linTicks(0,xmax,4),[[-9,'1 nA'],[-6,'1 µA'],[-3,'1 mA'],[-2,'10 mA'],[-1,'100 mA']].map(([e,s])=>[10**e,s]),X,Y);for(const z of series)line(P,Array.from({length:401},(_,i)=>{const c=10**(lo+(hi-lo)*i/400);return [X(z.m.forwardV(c)),Y(c)];}),z.color,2);P.g.fillStyle=colors[2];P.g.fillText('D+ 緑',P.l+4,P.t+10);P.g.fillStyle=colors[1];P.g.fillText('D− 橙',P.l+4,P.t+23);if(!series.length){P.g.fillStyle=colors[0];P.g.fillText('導通枝なし',P.l+4,P.t+39);}}
function renderWave(){if(!result)return;const P=plot('wave'),c=Number($('channel').value),rate=input.rate,st=Math.min(input.ch[0].length-1,Math.round(Number($('position').value)*rate)),ms=Number($('span').value),n=Math.min(input.ch[0].length-st,Math.max(1,Math.round(rate*ms/1000))),data=allChannels().map(ch=>ch[c]);let yMax=.1;for(const a of data)for(let i=st;i<st+n;i++)yMax=Math.max(yMax,Math.abs(a[i])*1.07);const X=i=>P.l+i/Math.max(1,n-1)*(P.r-P.l),Y=y=>P.b-(y+yMax)/(2*yMax)*(P.b-P.t);axes(P,linTicks(0,Math.max(1,n-1),4,x=>fmt(x/rate*1000,1)+'ms'),linTicks(-yMax,yMax,4),X,Y);data.forEach((a,j)=>{const count=Math.floor(P.r-P.l);if(n<=count*2){line(P,Array.from({length:n},(_,i)=>[X(i),Y(a[st+i])]),colors[j],1.5);}else{let pts=[];for(let k=0;k<count;k++){let i0=Math.floor(k*n/count),i1=Math.max(i0+1,Math.floor((k+1)*n/count)),lo=Infinity,hi=-Infinity;for(let i=i0;i<i1;i++){lo=Math.min(lo,a[st+i]);hi=Math.max(hi,a[st+i]);}pts.push([X(i0),Y(lo)],[X(i0),Y(hi)]);}line(P,pts,colors[j],1);}});$('posValue').textContent=(st/rate).toFixed(3)+' s';}
function renderSpectrum(){const P=plot('spectrum');if(!analysis)return;const hi=input.rate/2,lo=20,min=-110,max=Math.max(0,Math.ceil(Math.max(...analysis.map(a=>a?db(Math.max(...a.spec)):-110))/10)*10),X=f=>P.l+Math.log(f/lo)/Math.log(hi/lo)*(P.r-P.l),Y=v=>P.b-(v-min)/(max-min)*(P.b-P.t);axes(P,[20,100,1000,10000,20000,50000].filter(f=>f<hi*.58).map(f=>[f,f>=1000?f/1000+'k':String(f)]).concat([[hi,(hi/1000).toFixed(1)+'k']]),linTicks(min,max,5,x=>fmt(x,0)),X,Y);analysis.forEach((a,j)=>{if(!a)return;let bins=new Map();for(let i=1;i<a.spec.length;i++){let f=i*a.df;if(f<lo)continue;let x=Math.round(X(f)),v=db(a.spec[i]);bins.set(x,Math.max(v,bins.get(x)??-Infinity));}line(P,Array.from(bins,([x,v])=>[x,Y(Math.max(min,v))]),colors[j],1.4);});}
function harmonicDb(a,h){if(!a||a.harmonics[h]==null||a.harmonics[0]<=1e-10)return null;return db(a.harmonics[h]/a.harmonics[0]);}
function renderHarmonics(){const P=plot('harmonics');if(!analysis)return;const lo=-100,hi=Math.max(0,Math.ceil(Math.max(0,...analysis.flatMap(a=>Array.from({length:10},(_,h)=>harmonicDb(a,h)??0)))/20)*20),X=h=>P.l+(h-.5)/10*(P.r-P.l),Y=v=>P.b-(v-lo)/(hi-lo)*(P.b-P.t),bar=(P.r-P.l)/10/4;axes(P,Array.from({length:10},(_,i)=>[i+1,'H'+(i+1)]),linTicks(lo,hi,5,x=>fmt(x,0)),X,Y);const {g}=P;for(let h=0;h<10;h++)analysis.forEach((a,j)=>{let v=harmonicDb(a,h);if(v==null)return;g.fillStyle=colors[j];let y=Y(Math.max(lo,Math.min(hi,v)));g.fillRect(X(h+1)+(j-1)*bar-bar/2,y,bar-1,Math.max(0,P.b-y));});}
function renderAnalysis(){if(!result)return;renderWave();let f=Number($('f0').value),c=Number($('channel').value),n=Number($('fftN').value),st=Math.min(input.ch[0].length-1,Math.round(Number($('position').value)*input.rate));if(!Number.isFinite(f)||f<=0||f>=input.rate/2){analysis=null;analysisState=null;$('analysisInfo').textContent='基音は0より大きく、ナイキスト周波数未満を指定してください。';$('harmTable').innerHTML='';$('thd').textContent='';plot('spectrum');plot('harmonics');return;}analysis=allChannels().map(ch=>C.analyze(ch[c],input.rate,st,f,n));analysisState={channel:c,startSample:st,f0:f,requestedWindow:n,actualWindow:analysis[0]?.n??0};if(!analysis[0]){$('analysisInfo').textContent='分析するには32サンプル以上必要です。開始位置を前にしてください。';$('harmTable').innerHTML='';$('thd').textContent='';plot('spectrum');plot('harmonics');return;}$('analysisInfo').textContent=`Hann窓 / ${analysis[0].n} サンプル (${(analysis[0].n/input.rate*1000).toFixed(1)} ms) / FFT ${analysis[0].N} / Δf ${analysis[0].df.toFixed(2)} Hz / dBFS・共通軸`+(analysis[0].n/input.rate*f<8?' / 注意：基音8周期未満':'');$('harmTable').innerHTML=Array.from({length:10},(_,h)=>`<tr><td>H${h+1} / ${fmt(f*(h+1),1)}</td>${analysis.map(a=>{let v=harmonicDb(a,h);return `<td>${v==null?'—':dbstr(v)}</td>`;}).join('')}</tr>`).join('');$('thd').textContent=(demoKind==='sine'?'THD（H2〜H10、帯域内のみ）':'指定成分比（H2〜H10、参考値）')+'：'+analysis.map((a,i)=>`${modes[i]} ${a?.thd==null?'—':(a.thd*100).toFixed(2)+'%'}`).join(' / ');renderSpectrum();renderHarmonics();}
let debounce=0;for(const id of ['position','channel','fftN','f0'])$(id).addEventListener('input',()=>{if(result&&!dirty){clearTimeout(debounce);renderWave();debounce=setTimeout(renderAnalysis,100);}});$('span').onchange=renderWave;$('analyse').onclick=renderAnalysis;$('fromSeek').onclick=()=>{$('position').value=position();renderAnalysis();};let resizeTimer=0;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(result){renderTransfer();renderIV();renderWave();renderSpectrum();renderHarmonics();}},120);});
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function exportFactor(){return $('exportLevel').value==='raw'?1:Math.min(1,10**(-1/20)/Math.max(result.stats[1].peak,result.stats[2].peak,1e-12));}
function save(which){if(!result||dirty||busy)return;const format=$('outFormat').value,st=result.stats[which==='A'?1:2];try{const factor=exportFactor(),ch=factor===1?result[which]:result[which].map(a=>Float32Array.from(a,x=>x*factor));const {buffer,clips}=C.wav(ch,input.rate,format);download(new Blob([buffer],{type:'audio/wav'}),`${filename}_${which}_v${C.VERSION}_${format==='float'?'f32':'pcm16'}.wav`);$('saveStatus').textContent=`${which} WAV 保存要求を送信。`+(factor<1?` A/B共通減衰 ${dbstr(db(factor))} dB。`:'')+(clips?` ${clips}サンプルをクリップしました。`:st.peak*factor>1?' float出力は±1超を保持。再生側のクリップに注意。':'');}catch(e){$('saveStatus').textContent='保存失敗: '+e.message;}}$('saveA').onclick=()=>save('A');$('saveB').onclick=()=>save('B');$('saveReport').onclick=()=>{if(!result||dirty)return;renderAnalysis();let report={version:C.VERSION,utc:new Date().toISOString(),filename,source:{rate:input.rate,channels:input.ch.length,frames:input.ch[0].length,bits:input.bits??null,kind:demoKind,notes:input.notes??null,dynamics:input.dynamics??null},params:result.params,effective:result.effective??null,reference:result.reference||null,bandMetrics:result.bandMetrics??null,referenceBandMetrics:result.referenceBandMetrics??null,power:result.params.bands||result.params.topology==='passive'?null:C.powerInfo(result.params),referencePower:result.reference&&!result.reference.bands&&result.reference.topology!=='passive'?C.powerInfo(result.reference):null,fit:{temperatureC:25,branches:result.params.branches,diodeCatalog:C.DIODES,opamp:C.OPAMPS[result.params.opamp]},amp:{A:result.ampA??null,B:result.ampB??null},stats:result.stats,current:{physicalNetA:result.imax,hardA:result.hardImax,physicalPairInstantW:result.pmax},listen:{rmsMatch:!outputAudition&&$('match').checked,...listenFactors()},analysis:analysisState?{...analysisState,results:analysis?.map((a,i)=>a?{mode:modes[i],harmonicsAmplitude:a.harmonics,harmonicsDbc:a.harmonics.map((_,h)=>harmonicDb(a,h)),ratio:a.thd}:null)}:null,exportFormat:$('outFormat').value,exportLevel:$('exportLevel').value,exportFactor:exportFactor(),calibration:'not measured against real hardware'};download(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),`${filename}_report_v${C.VERSION}.json`);$('saveStatus').textContent='設定・分析JSONの保存要求を送信。';};
// A single circuit editor is shared by three independent saved configurations.
const bandNames=['低域','中域','高域'];let activeBand=0,singleConfig=null,bandConfigs=null;
const clone=x=>JSON.parse(JSON.stringify(x));
function captureEditor(){const p=params();return {...p,driveMode:$('bandDriveMode').value,mixDb:Number($('bandMix').value),delayMs:Number($('bandDelay').value),bypass:$('bandBypass').checked,mute:$('bandMute').checked,invert:$('bandInvert').checked,limit:$('bandLimit').checked};}
function loadEditor(p){applyValues(p);branches=clone(p.branches);$('diode').value='';$('preset').value='';renderBranches();$('bandDriveMode').value=p.driveMode??'scaled';$('bandMix').value=p.mixDb??0;$('bandDelay').value=p.delayMs??0;for(const [id,k] of [['bandBypass','bypass'],['bandMute','mute'],['bandInvert','invert'],['bandLimit','limit']])$(id).checked=!!p[k];}
function makeBands(p){return [0,1,2].map((i)=>({...clone(p),...C.PRESETS[['clean','od','dist'][i]],...C.OPAMPS[['tl072','4558','4558'][i]],opamp:['tl072','4558','4558'][i],branches:{pos:[C.part(['si','ge','red'][i])],neg:[C.part(['si','ge','red'][i])]},mixDb:0,delayMs:0,bypass:i===0,mute:false,invert:false,limit:false,cfPF:0,cgNF:0}));}
function projectParams(){const p={...params(),inputGainDb:$('inputGain').valueAsNumber,cabinet:cabinetEnabled?cabinetType:false,cabinetClarity:cabinetEnabled&&cabinetClarity},pedal=pedalSettings();if($('routing').value!=='multi')return pedal.enabled?{...p,pedal}:p;bandConfigs[activeBand]=captureEditor();const q={...p,bands:clone(bandConfigs),splitLo:Number($('splitLo').value),splitHi:Number($('splitHi').value),analysisBand:activeBand};C.validateBands(q,input?.rate??48000);return pedal.enabled?{...q,pedal}:q;}
function renderRouting(){syncPlaySupply();const multi=$('routing').value==='multi';$('multiFields').hidden=!multi;
 $('bandSelect').closest('label').hidden=!multi;
 for(const id of ['routing','bandSelect','splitLo','splitHi','bandDriveMode','bandMix','bandDelay','bandBypass','bandMute','bandInvert','bandLimit'])$(id).disabled=busy;$('bandEditorTitle').textContent=multi?bandNames[activeBand]+'の回路を編集中':'単一回路';$('bandSelect').value=String(activeBand);$('analysisScope').textContent=!multi&&$('topology').value==='wah'?'ワウの動きは波形とスペクトルで比較します。I–V曲線は検出用ダイオードの特性です。':multi?'波形・FFT・倍音は3帯域合成音。静的入出力曲線は非表示。I–V曲線とメーカー値は編集対象の'+bandNames[activeBand]+'単独（DC条件、RC・分割・合成除外）。':'波形・FFT・倍音は回路全体。静的特性は前後段RCを除くDC条件。';}
$('routing').onchange=()=>{chosenSound=null;try{if($('routing').value==='multi'){singleConfig=captureEditor();if(!bandConfigs)bandConfigs=makeBands(singleConfig);loadEditor(bandConfigs[activeBand]);}else{bandConfigs[activeBand]=captureEditor();loadEditor(singleConfig);}renderRouting();markDirty();}catch(e){$('routing').value=$('routing').value==='multi'?'single':'multi';renderRouting();setStatus(e.message,'warn');}};
$('bandSelect').onchange=()=>{const next=Number($('bandSelect').value);try{bandConfigs[activeBand]=captureEditor();activeBand=next;loadEditor(bandConfigs[activeBand]);
 if(pedalView){renderCircuit(params());renderFit(params());pedalRefresh();}
 else{renderRouting();markDirty();}
 }catch(e){$('bandSelect').value=String(activeBand);setStatus(e.message,'warn');}};
for(const id of ['splitLo','splitHi','bandDriveMode','bandMix','bandDelay','bandBypass','bandMute','bandInvert','bandLimit'])$(id).addEventListener('input',markDirty);
function renderFeedback(p){const off=busy||p.topology==='passive';$('cfPF').disabled=$('cgNF').disabled=off;const f=p.cfPF?1/(2*Math.PI*p.rf*p.cfPF*1e-12):0,g=p.cgNF?1/(2*Math.PI*p.rg*p.cgNF*1e-9):0;$('feedbackInfo').textContent=(p.topology==='passive'?'受動回路では無効（設定保持）':'Cf 高域側: '+(f?fmt(f,1)+' Hz':'なし')+' / Cg 低域側: '+(g?fmt(g,1)+' Hz':'なし'))+'。理想小信号の折点目安。';if(p.topology==='rat')$('feedbackInfo').textContent='第1枝 '+(g?fmt(g,0)+' Hz':'開放')+' / 第2枝 '+(p.ratC2?fmt(C.toneCutoff(p.ratR2,p.ratC2),0)+' Hz':'開放')+' · 各枝の折点目安';}

// The same circuit is edited in BUILD and played through the three controls in PLAY.
let pedalView=true;

let buildPage='overview';
const buildSections=Array.from(document.querySelectorAll('#benchGrid > div > section'));
const buildGroups=['input','circuit','analysis','compare','analysis','analysis','save'];
function showBuildPage(page,scroll=true){
 if(page!==buildPage)endOutputAudition();
 if(!['overview','input','circuit','compare','analysis','save','all'].includes(page))return;
 buildPage=page;const visible=!pedalView;
 $('buildNav').hidden=!visible;$('buildOverview').hidden=!visible||!['overview','all'].includes(page);$('benchNote').hidden=!visible||!['circuit','all'].includes(page);$('benchGrid').hidden=!visible||page==='overview';$('benchGrid').dataset.layout=page;
 buildSections.forEach((el,i)=>el.hidden=page!=='all'&&buildGroups[i]!==page);
 for(const col of $('benchGrid').children)col.hidden=Array.from(col.querySelectorAll('section')).every(el=>el.hidden);
 document.querySelectorAll('[data-build-page]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.buildPage===page)));
 if(visible){renderOverview();if(scroll)window.scrollTo(0,0);if(result&&!dirty&&['analysis','all'].includes(page))requestAnimationFrame(()=>{renderTransfer();renderIV();renderAnalysis();});}
}
function overviewRC(p,k){return !p[k+'Tone']||p[k+'Tone']==='off'?'バイパス':(p[k+'Tone']==='lp'?'LPF':'HPF')+' · '+ohms(p[k+'R'])+' / '+p[k+'C']+' nF · '+fmt(C.toneCutoff(p[k+'R'],p[k+'C']),0)+' Hz';}
const blockFields={
 source:['inputGainControl','file','kind','demoFreq','demoAmp','demoDynamics','demo'],
 route:['routing','splitLo','splitHi'],
 input:['vfs','drive','os'],
 pre:['preTone','preR','preC','preInfo'],post:['postTone','postR','postC','postInfo'],
 layout:['preset','topology'],amp:['opamp','gbw','slew','a0db'],
 power:['supplyMode','supply','headroom','powerInfo'],
 sdTone:sdKeys,xCompressor:xKeys,tsFilter:[...tsKeys,'tsTaper'],wahFilter:['wahCap','wahMix'],wahDetector:['rf','rg','cfPF','wahAttack','wahRelease','wahHold'],wahPos:['branchFields'],wahNeg:['branchFields'],
 feedback:['rf','rg','cfPF','cgNF','feedbackInfo'],ratFeedback:['rf','cfPF','rg','cgNF','ratR2','ratC2','feedbackInfo'],ratFilter:['ratFilterR','ratFilterC'],resistor:['r'],
 pos:['branchFields'],neg:['branchFields'],
 mix:['bandDriveMode','bandMix','bandDelay','bandMute','bandBypass','bandInvert','bandLimit'],
 output:['pedalLink','pedalToneC','pedalToneR','benchPedalInfo','outputStage']
};
let blockSelection=null;
function blockButton(key,title,detail,band){
 const button=document.createElement('button');
 button.type='button';button.className='map-block';button.dataset.block=key;
 if(band!=null)button.dataset.band=String(band);
 const name=document.createElement('strong'),value=document.createElement('span');
 name.textContent=title;value.textContent=detail;
 button.append(name,value);button.disabled=busy;return BuildHelp.mapButton(button);
}
function selectBlock(button){
 if(busy||blockSelection)return;
 const key=button.dataset.block,band=button.dataset.band;
 if(band!=null&&$('routing').value==='multi'&&Number(band)!==activeBand){
  const next=Number(band);
  bandConfigs[activeBand]=captureEditor();activeBand=next;loadEditor(bandConfigs[next]);
  renderCircuit(params());renderFit(params());renderOverview();
 }
 const title=button.querySelector('strong').textContent;
 $('blockTitle').textContent=(band!=null&&$('routing').value==='multi'?bandNames[activeBand]+' / ':'')+title;
 const fieldBox=$('blockFields');fieldBox.dataset.block=key;
 blockSelection={key,band,slots:[]};
 for(const id of blockFields[key]){
  const control=$(id),node=control.closest('.help-field,.help-action')||control.closest('label')||control;
  const marker=document.createComment(id);
  node.before(marker);blockSelection.slots.push({node,marker});
  fieldBox.append(node);
 }
 syncBlockDialog();
 $('blockDialog').showModal();
}
function syncBlockDialog(){
 if(blockSelection?.key==='route'){
  for(const id of ['splitLo','splitHi'])$(id).closest('label').hidden=$('routing').value!=='multi';
 }
}
function finishBlock(){
 if(!blockSelection)return;
 const {key,band,slots}=blockSelection;
 if(key==='output')endOutputAudition();
 for(const {node,marker} of slots){node.hidden=false;marker.replaceWith(node);}
 blockSelection=null;renderOverview();
 const selector='[data-block="'+key+'"]'+(band==null?'':'[data-band="'+band+'"]');
 $('buildOverview').querySelector(selector)?.focus({preventScroll:true});
}
function bandCard(p,band,range,multi,pedal){
 const actual=multi?C.pedalEffective({...p,bands:[p],pedal}).bands[0]:C.pedalEffective({...p,pedal});
 const card=document.createElement('article');card.className='overview-card'+(multi&&band===activeBand?' is-active':'');
 const head=document.createElement('div');head.className='overview-card-head';
 const name=document.createElement('strong');name.textContent=multi?bandNames[band]+' · '+range:'回路';
 const edit=document.createElement('button');edit.textContent='編集';edit.disabled=busy;
 edit.onclick=()=>{
  if(multi&&band!==activeBand){$('bandSelect').value=String(band);$('bandSelect').dispatchEvent(new Event('change'));}
  showBuildPage('circuit');
 };
 head.append(name,edit);card.append(head);
 const block=(key,title,value)=>blockButton(key,title,value,band);
 const type={passive:'受動クリップ',feedback:'帰還クリップ',post:'後段クリップ',amp:'増幅のみ',rat:'RAT風',ts9:'TS-9風',sd1:'SD-1風',x100:'X100風',xdrive:'LEDドライブ',wah:'オートワウ'}[p.topology];
 card.append(block('layout','回路方式',type),block('input','入力換算',p.vfs+' V/FS · '+actual.drive+' dB · '+p.os+'×'),block('pre','前段RC',overviewRC(p,'pre')));
 if(p.topology==='xdrive'){
  const {highPassR,highPassC,lowPassR,lowPassC}=C.XDRIVE;
  const filters=document.createElement('div');filters.className='map-network';
  filters.textContent='固定入力フィルター · HP '+fmt(C.toneCutoff(highPassR,highPassC),0)+' Hz / LP '+fmt(C.toneCutoff(lowPassR,lowPassC),0)+' Hz';
  card.append(filters);
 }
 if(p.topology==='x100')card.append(block('xCompressor','コンプレッサー',p.xThreshold+' V · '+p.xAttack+' / '+p.xRelease+' ms'));
 const stage=document.createElement('div');stage.className='map-stage';
 if(p.topology!=='passive'){
  stage.append(block('amp','増幅器',C.OPAMPS[p.opamp].name),block('power','電源',p.supplyMode==='dual'?'±'+p.supply+' V':p.supply*2+' V 単電源'));
  const feedback=document.createElement('div');feedback.className='map-network';
  const label=document.createElement('span');label.textContent='増幅器の帰還回路';feedback.append(label);
  if(p.topology==='wah'){
   label.textContent='弾く強さの検出';
   feedback.append(block('wahDetector','感度・反応時間','Rf '+ohms(actual.rf)+' · 充電 '+ohms(p.wahAttack)+' / 放電 '+ohms(p.wahRelease)),
    block('wahPos','D1 · 充電',branchLabel(p.branches.pos)),block('wahNeg','D2 · クランプ',branchLabel(p.branches.neg)));
  }else if(p.topology==='rat')feedback.append(block('ratFeedback','2本の帰還枝','Rf '+ohms(actual.rf)+' · 第1枝 '+ohms(p.rg)+' / '+p.cgNF+' nF · 第2枝 '+ohms(p.ratR2)+' / '+p.ratC2+' nF'));
  else feedback.append(block('feedback','抵抗・コンデンサ','Rf '+ohms(p.rf)+(actual.rf!==p.rf?' → '+ohms(actual.rf):'')+' / Rg '+ohms(p.rg)+' · Cf '+p.cfPF+' pF / Cg '+p.cgNF+' nF'));
  if(['feedback','ts9','sd1'].includes(p.topology))diodeBlocks(feedback);
  stage.append(feedback);card.append(stage);
 }
 function diodeBlocks(parent){
  const pair=document.createElement('div');pair.className='map-pair';
  pair.append(block('pos','正方向 D＋',branchLabel(p.branches.pos)),block('neg','負方向 D−',branchLabel(p.branches.neg)));parent.append(pair);
 }
 if(['passive','post','rat','x100','xdrive'].includes(p.topology)){
  const clip=document.createElement('div');clip.className='map-network';
  const title=document.createElement('span');title.textContent=p.topology!=='passive'?'増幅後のクリップ回路':'受動クリップ回路';
  clip.append(title,block('resistor','直列抵抗 R',ohms(p.r)));diodeBlocks(clip);card.append(clip);
 }
 if(p.topology==='sd1')card.append(block('sdTone','SDトーン',fmt(actual.sdTone,0)+'%'));
 if(p.topology==='x100'&&!cabinetEnabled){
  const cab=document.createElement('div');
  cab.className='map-network';cab.textContent='スピーカー特性フィルター（固定近似）';
  card.append(cab);
 }
 if(p.topology==='ts9')card.append(block('tsFilter','TSトーン',p.tsCap+' nF · '+fmt(actual.tsTone,0)+'%'));
 if(p.topology==='wah')card.append(block('wahFilter','ワウの音域・MIX',p.wahCap+' nF × 2 · '+fmt(actual.wahMix,0)+'%'));
 if(p.topology==='rat')card.append(block('ratFilter','RAT FILTER',ohms(actual.ratFilterR)+' + 1.5 kΩ / '+p.ratFilterC+' nF'));
 card.append(block('post','後段RC',overviewRC(p,'post')));
 if(multi)card.append(block('mix','合成前の調整',[
  p.mute?'ミュート':p.bypass?'回路バイパス':'処理ON',p.mixDb+' dB',p.invert?'逆相':'正相',p.delayMs+' ms',p.limit?'帯域再制限':'倍音保持'
 ].join(' · ')));
 return card;
}
function renderOverview(){
 if(!$('buildOverview')||$('buildOverview').hidden)return;
 syncBlockDialog();
 const out=$('overviewBands');$('overviewError').textContent='';
 $('overviewInput').textContent=(input?$('info').textContent:'音源なし')+' · 入力ゲイン '+$('inputGainReadout').textContent;
 const multi=$('routing').value==='multi',lo=Number($('splitLo').value),hi=Number($('splitHi').value);
 $('overviewRouting').textContent=multi?'低・中・高の並列回路 · '+lo+' / '+hi+' Hz':'単一回路';
 $('mapSum').hidden=!multi;out.dataset.multi=String(multi);
 try{
  const current=captureEditor(),pedal=pedalSettings(),bands=multi?bandConfigs.map((b,i)=>i===activeBand?current:b):[current];
  if(multi)C.validateBands({bands,splitLo:lo,splitHi:hi},input?.rate??48000);
  const ranges=[lo+' Hz以下',lo+'–'+hi+' Hz',hi+' Hz以上'];
  out.replaceChildren(...bands.map((p,i)=>bandCard(p,i,ranges[i],multi,pedal)));
  const toneR=C.pedalToneR(pedal.tone,pedal.toneR);
  $('overviewOutput').textContent=pedal.enabled?'TONE '+(pedal.tone/10).toFixed(1)+(toneR?' · '+fmt(C.toneCutoff(toneR,pedal.toneC),0)+' Hz':' · バイパス')+' / LEVEL '+levelText(pedal.level):'ペダルつまみ未適用';
  if(!multi && ['ts9','wah','sd1'].includes(current.topology) && pedal.enabled)$('overviewOutput').textContent='専用'+(current.topology==='wah'?'MIX':'TONE')+' / LEVEL '+levelText(pedal.level);
  if(!multi && current.topology==='rat' && pedal.enabled)$('overviewOutput').textContent='RAT FILTER · '+fmt(C.toneCutoff(1500+C.pedalEffective({...current,pedal}).ratFilterR,current.ratFilterC),0)+' Hz / LEVEL '+levelText(pedal.level);
  if(cabinetEnabled)$('overviewOutput').textContent+=' / '+cabinetLabels[cabinetType]+(cabinetClarity?'・抜け重視':'');
 }catch(e){$('overviewError').textContent=e.message;}
 $('blockError').textContent=$('overviewError').textContent;
 for(const button of $('buildOverview').querySelectorAll('[data-block]'))button.disabled=busy;
}
const cabinetDialog=$('cabinetDialog'),cabinetChoices=new Map();
for(const [id,label] of Object.entries(cabinetLabels)){
 const button=document.createElement('button');
 button.type='button';
 button.textContent=label;
 button.onclick=()=>{
  const changed=cabinetType!==id;
  cabinetType=id;
  updateCabinetChoice();
  cabinetDialog.close();
  if(changed&&cabinetEnabled){renderOverview();scheduleRender();}
 };
 cabinetChoices.set(id,button);
 $('cabinetChoices').append(button);
}
function updateCabinetChoice(){
 const label=cabinetLabels[cabinetType];
 $('cabinetName').textContent=label;
 $('cabinetClarityLabel').hidden=!cabinetClarity;
 $('cabinetType').setAttribute('aria-label','キャビネットの種類：'+label+(cabinetClarity?'・抜け重視':''));
 $('cabinetStandard').setAttribute('aria-pressed',String(!cabinetClarity));
 $('cabinetClear').setAttribute('aria-pressed',String(cabinetClarity));
 for(const [id,button] of cabinetChoices)button.setAttribute('aria-pressed',String(id===cabinetType));
}
function setCabinetClarity(value){
 if(cabinetClarity===value)return;
 cabinetClarity=value;
 try{localStorage.setItem('circuit-cabinet-clarity',String(value));}catch{}
 updateCabinetChoice();
 if(cabinetEnabled){renderOverview();scheduleRender();}
}
updateCabinetChoice();
$('cabinetType').onclick=()=>cabinetDialog.showModal();
$('closeCabinet').onclick=()=>cabinetDialog.close();
$('cabinetStandard').onclick=()=>setCabinetClarity(false);
$('cabinetClear').onclick=()=>setCabinetClarity(true);
cabinetDialog.addEventListener('click',event=>{
 if(event.target===cabinetDialog&&event.clientY<cabinetDialog.getBoundingClientRect().top)cabinetDialog.close();
});
$('cabinetToggle').onclick=()=>{
 cabinetEnabled=!cabinetEnabled;
 $('cabinetToggle').setAttribute('aria-pressed',String(cabinetEnabled));
 $('cabinetToggle').textContent=cabinetEnabled?'キャビ ON':'キャビ OFF';
 renderOverview();
 scheduleRender();
};
function syncDryLabel(enabled){
 const label=enabled?'バイパス＋キャビ':'原音';
 $('pedalStomp').setAttribute('aria-label',enabled?'エフェクト／バイパスを切替':'エフェクト／原音を切替');
 for(const node of document.querySelectorAll('[data-mode="dry"],[data-dry-label]'))node.textContent=label;
}
function dockRefresh(){
 if(!$('dock'))return;
 if(!pedalView){$('outputStop').disabled=!playing;for(const [id,m] of [['outputDry','dry'],['outputWet','B']])$(id).setAttribute('aria-pressed',String(playing&&outputAudition&&mode===m));}
 $('dockPedal').hidden=$('pedalApply').hidden=!pedalView;
 $('dockBench').hidden=$('run').hidden=pedalView;
 $('stop').disabled=!input;$('play').disabled=!playing&&(!result||busy||dirty);$('run').disabled=busy||!input;
 $('pedalApply').disabled=busy||!input;$('dockSample').disabled=busy;
 for(const id of ['run','pedalApply'])$(id).classList.toggle('needs-update',dirty&&!busy);
 const status=$('status').textContent;
 const failure=status.startsWith('処理失敗')||status.startsWith('読込失敗');
 let state='';
 if(busy)state=playing?'旧音で再生中':'処理中';
 else if(failure)state=status.split(':',1)[0];
 else if(dirty)state=renderDue?'反映待ち':'要更新';
 else if(!result)state='準備中';
 const notice=$('dockState');
 if(notice.textContent!==state)notice.textContent=state;
 notice.title=state?status:'';
 notice.classList.toggle('warn',failure||(dirty&&!busy));
}
function dockClock(){
 const clock=$('dockClock');
 const stamp=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,'0')}`;
 const time=stamp(position())+' / '+stamp(duration());
 if(clock.textContent!==time)clock.textContent=time;
}
function showSampleGroup(group){
 lastSampleGroup=group;
 for(const panel of document.querySelectorAll('[data-sample-panel]'))panel.hidden=panel.dataset.samplePanel!==group;
 for(const tab of document.querySelectorAll('[data-sample-group]'))tab.setAttribute('aria-pressed',String(tab.dataset.sampleGroup===group));
}
function stepSample(step){
 const group=sampleMenu.get(demoKind)?.group||lastSampleGroup;
 const ids=[...sampleMenu.keys()].filter(id=>sampleMenu.get(id).group===group);
 const index=ids.indexOf(demoKind);
 loadPedalSample(ids[index<0?(step>0?0:ids.length-1):(index+step+ids.length)%ids.length]);
}
function openSampleDialog(){
 if(busy)return;
 showSampleGroup(lastSampleGroup);$('sampleCurrent').textContent='選択中：'+(sampleMenu.get(demoKind)?.name||filename);
 document.querySelectorAll('[data-sample]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sample===(demoKind??'wav'))));
 $('sampleDialog').showModal();
}
function chooseDockSample(kind){
 if(busy)return;
 $('sampleDialog').close();
 if(kind==='wav'){$('file').click();return;}
 loadPedalSample(kind);
}
function setupBuildNavigation(){
 $('buildOverview').addEventListener('click',event=>{
  const button=event.target.closest('button[data-block]');
  if(button)try{selectBlock(button);}catch(e){$('overviewError').textContent=e.message;}
 });
 const editor=$('blockDialog');
 const onBackdrop=event=>{
  if(event.target!==editor)return false;
  const rect=editor.getBoundingClientRect();
  return event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom;
 };
 let pressedOutside=false;
 editor.addEventListener('pointerdown',event=>{
  pressedOutside=event.isPrimary&&event.button===0&&onBackdrop(event);
 });
 editor.addEventListener('pointercancel',()=>{pressedOutside=false;});
 editor.addEventListener('click',event=>{
  if(pressedOutside&&onBackdrop(event))editor.close();
  pressedOutside=false;
 });
 $('blockDone').onclick=()=>editor.close();
 editor.addEventListener('close',()=>{pressedOutside=false;finishBlock();});
 $('dockSample').onclick=openSampleDialog;$('closeSample').onclick=()=>$('sampleDialog').close();
 document.querySelectorAll('[data-sample]').forEach(b=>b.onclick=()=>chooseDockSample(b.dataset.sample));
 $('sampleDialog').addEventListener('click',e=>{if(e.target!==$('sampleDialog'))return;const r=$('sampleDialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('sampleDialog').close();});
 document.querySelectorAll('[data-build-page]').forEach(b=>b.onclick=()=>showBuildPage(b.dataset.buildPage));
 document.querySelectorAll('[data-open-build]').forEach(b=>b.onclick=()=>{showBuildPage(b.dataset.openBuild);if(b.dataset.target)requestAnimationFrame(()=>$(b.dataset.target).scrollIntoView({block:'start'}));});
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>document.documentElement.style.setProperty('--dock-height',$('dock').getBoundingClientRect().height+'px')).observe($('dock'));
}

const pots=['Drive','Tone','Level'];
const adjustedPlayPots=new Set();
const potBase={Drive:50,Tone:100,Level:100};
const toneBase=()=>{
 if($('routing').value!=='single')return potBase.Tone;
 const topology=$('topology').value;
 return topology==='ts9'?C.PRESETS.ts9.tsTone:dedicatedTone(topology)?50:potBase.Tone;
};
const defaultPlaySample='clav';
const potDefault=k=>k==='Tone'?toneBase():potBase[k];
function pedalSettings(){return {enabled:$('pedalLink').checked,drive:+$('potDrive').value,tone:+$('potTone').value,level:+$('potLevel').value,toneC:+$('pedalToneC').value,toneR:+$('pedalToneR').value,levelCurve:$('levelCurve').value,levelPot:+$('levelPot').value,levelSeries:+$('levelSeries').value,outputBoostDb:+$('outputBoost').value};}
function resetPots(redraw=true){adjustedPlayPots.clear();for(const [k,v] of Object.entries(potBase))$('pot'+k).value=v;if(redraw)drawPots();}
function levelText(percent){
 const n=Number((percent/10).toFixed(3));
 return Number.isInteger(n)?n.toFixed(1):String(n);
}
function resetOutputStage(sd=false){
 $('levelCurve').value='B';$('levelPot').value=sd?'10000':'100000';$('levelSeries').value=sd?'4700':'0';
}
function endOutputAudition(){
 if(!outputAudition)return;
 outputAudition=false;
 stopTransport();
}
function renderOutputStage(){
 if(pedalView)return;
 const p=pedalSettings(),ready=!!result&&!dirty&&!busy&&p.enabled&&!!result.params.pedal?.enabled;
 if(document.activeElement!==$('buildLevel'))$('buildLevel').value=levelText(p.level);
 for(const id of ['levelCurve','levelPot','levelSeries','buildLevel'])$(id).disabled=busy;
 $('outputMeasure').disabled=busy||!input;
 $('outputDry').disabled=$('outputWet').disabled=!ready;
 $('outputStop').disabled=!playing;
 for(const [id,m] of [['outputWet','B'],['outputDry','dry']])$(id).setAttribute('aria-pressed',String(outputAudition&&playing&&mode===m));
 $('useUnity').disabled=true;
 $('outputHeadroom').textContent='LEVEL 10 の出力は、歪み・TONE通過後の '+fmt(100*C.outputGain(p,100),1)+'%（'+dbstr(db(C.outputGain(p,100)))+' dB、出力ブースト込み）。';
 let message;
 if(!ready)message=busy?'計算中…':!input?'測定する音源を選んでください。':'「回路を適用して測定」で、現在の設定と音源を反映します。';
 else {
  const dry=result.playRawStats[0].rms,wet=result.playRawStats[2].rms;
  const target=C.unityPosition(p,dry,wet);
  const delta=db(wet*C.outputGain(p)/dry);
  const source=sampleMenu.get(demoKind)?.name||filename;
  if(dry<=1e-12||wet<=1e-12)message=source+'：無音の信号を含むため、同音量の位置を測定できません。';
  else {
   const sign=x=>(x>0?'+':'')+dbstr(x)+' dB';
   message=source+'（入力 '+dbstr(db(dry))+' dBFS RMS） ｜ '+(target===null?'LEVEL 10でもバイパスより '+dbstr(-db(wet*C.outputGain(p,100)/dry))+' dB小さく、同音量には届きません。':'同音量になる LEVEL は '+levelText(target)+' / 10。')+' 現在の音量差 '+sign(delta)+'（ON − バイパス、RMS）。';
   $('useUnity').disabled=target===null;
  }
 }
 if($('unityReadout').textContent!==message)$('unityReadout').textContent=message;
}
function changeBuildLevel(value){
 $('potLevel').value=value;
 if(result?.params.pedal?.enabled&&!dirty&&!busy)commitLevel();
 drawPots();renderOutputStage();
}
$('buildLevel').onchange=()=>{
 if($('buildLevel').value!==''&&$('buildLevel').validity.valid)changeBuildLevel(10*$('buildLevel').valueAsNumber);
 else $('buildLevel').value=levelText(+$('potLevel').value);
};
$('useUnity').onclick=()=>{
 const target=C.unityPosition(pedalSettings(),result.playRawStats[0].rms,result.playRawStats[2].rms);
 if(target!==null)changeBuildLevel(target);
};
for(const id of ['levelCurve','levelPot','levelSeries','outputBoost'])$(id).onchange=()=>{
 if(result?.params.pedal?.enabled&&$('pedalLink').checked&&!dirty&&!busy){
  const p=pedalSettings();
  result.params={...result.params,pedal:{...result.params.pedal,levelPot:p.levelPot,levelCurve:p.levelCurve,levelSeries:p.levelSeries,outputBoostDb:p.outputBoostDb}};
  commitLevel();
 }
 drawPots();renderOutputStage();
};
$('inputGain').oninput=()=>{
 const gain=$('inputGain').valueAsNumber;
 $('inputGainReadout').textContent=(gain>0?'+':'')+gain+' dB';
};
bindRenderChanges($('inputGain'));
function bindRenderChanges(control){
 renderValues.set(control,control.value);
 const onEdit=()=>{if(renderValues.get(control)!==control.value)scheduleRender();};
 control.addEventListener('input',onEdit);
 control.addEventListener('change',onEdit);
}
function resetControl(control,value){
 if(control.value===String(value))return;
 control.value=value;
 control.dispatchEvent(new Event('input',{bubbles:true}));
 control.dispatchEvent(new Event('change',{bubbles:true}));
}
function bindDoubleReset(target,reset,maxMovement=10){
 let start,last;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const cancel=()=>{start=null;last=null;};
 target.addEventListener('pointerdown',event=>{
  if(!event.isPrimary){cancel();return;}
  if(event.button!==0)return;
  start={id:event.pointerId,x:event.clientX,y:event.clientY,type:event.pointerType};
 });
 target.addEventListener('pointermove',event=>{
  if(start?.id===event.pointerId&&distance({x:event.clientX,y:event.clientY},start)>maxMovement)cancel();
 });
 target.addEventListener('pointerup',event=>{
  if(start?.id!==event.pointerId)return;
  const tap={x:event.clientX,y:event.clientY,time:event.timeStamp,type:start.type};
  const moved=distance(tap,start);
  start=null;
  if(moved>maxMovement){last=null;return;}
  if(last&&last.type===tap.type&&tap.time-last.time<=350&&distance(tap,last)<=24){
   last=null;
   event.preventDefault();
   reset();
  }else last=tap;
 });
 target.addEventListener('pointercancel',cancel);
 target.addEventListener('pointerleave',event=>{if(start?.id===event.pointerId)cancel();});
 if(target instanceof HTMLButtonElement)target.addEventListener('click',event=>{
  if(event.detail===0){cancel();reset();}
 });
}
$('inputGainReset').onclick=()=>resetControl($('inputGain'),0);
bindDoubleReset($('inputGainLabel'),$('inputGainReset').onclick);
bindDoubleReset($('outputBoostTitle'),()=>{if(!$('outputBoost').disabled)resetControl($('outputBoost'),0);});
bindDoubleReset($('buildLevelTitle'),()=>{if(!$('buildLevel').disabled)resetControl($('buildLevel'),potBase.Level/10);});
$('outputMeasure').onclick=()=>{$('pedalLink').checked=true;drawPots();run();};
for(const [id,m] of [['outputDry','dry'],['outputWet','B']])$(id).onclick=async()=>{
 selectMode(m,true);
 if(!playing)await play();
 renderOutputStage();
};
$('outputStop').onclick=()=>{stopTransport();renderOutputStage();};
function ohms(v){return v>=1e6?fmt(v/1e6,2)+' MΩ':v>=1e3?fmt(v/1e3,2)+' kΩ':fmt(v,0)+' Ω';}
function drawPots(){const p=pedalSettings();for(const k of pots){const v=+$('pot'+k).value;$('dial'+k).style.setProperty('--angle',(-135+2.7*v)+'deg');$('dial'+k).style.setProperty('--sweep',(2.7*v)+'deg');$('read'+k).textContent=k==='Level'?levelText(v):(v/10).toFixed(1);}
 const r=C.pedalToneR(p.tone,p.toneR);$('mapTone').textContent=r?'fc '+(C.toneCutoff(r,p.toneC)/1000).toFixed(2)+' kHz':'RC バイパス';const output=C.outputGain(p);$('mapLevel').textContent=output?Number((100*output).toFixed(2))+'% / '+dbstr(db(output))+' dB':'無音';
 try{const b=params(),actual=C.pedalEffective({...b,pedal:{...p,enabled:true}}),multi=$('routing').value==='multi';if(!multi&&b.topology==='rat')$('mapTone').textContent='FILTER '+fmt(C.toneCutoff(1500+actual.ratFilterR,b.ratFilterC)/1000,2)+' kHz';$('mapDrive').textContent=multi?'各帯域の増幅設定':b.topology==='passive'?dbstr(actual.drive)+' dB':'Rf '+ohms(actual.rf);const wah=!multi&&b.topology==='wah';
 if(multi){
  const active=bandConfigs.map((band,i)=>i===activeBand?captureEditor():band)
   .map((band,i)=>!band.bypass&&band.driveMode!=='fixed'?bandNames[i]:null).filter(Boolean);
  $('mapDrive').textContent=active.length===1?active[0]+'のみ':active.length?'各帯域の増幅設定':'固定';
 }
 document.querySelector('label[for=potDrive]').textContent=wah?'SENSE':'DRIVE';
 document.querySelector('label[for=potTone]').textContent=wah?'MIX':'TONE';
 if(wah)$('mapDrive').textContent='感度 '+ohms(actual.rf-4700);
 if(wah)$('mapTone').textContent='帯域通過 '+fmt(actual.wahMix,0)+'%';
 if(!multi&&b.topology==='sd1')$('mapTone').textContent='SD TONE '+fmt(actual.sdTone,0)+'%';
 if(!multi&&b.topology==='ts9')$('mapTone').textContent='TS TONE '+(actual.tsTaper??'B')+' · '+fmt(actual.tsTone,0)+'%';
 $('pedalCircuit').textContent=(multi?bandNames[activeBand]+' · ':'')+(b.topology==='passive'?'対地クリップ':C.OPAMPS[b.opamp].name+' / '+(b.topology==='feedback'?'帰還クリップ':b.topology==='post'?'後段クリップ':b.topology==='rat'?'RAT風':b.topology==='ts9'?'TS-9風':b.topology==='sd1'?'SD-1風':b.topology==='x100'?'X100風':b.topology==='xdrive'?'LEDドライブ':b.topology==='wah'?'オートワウ':'非反転増幅'))+' · '+(b.topology==='passive'?'受動回路':voltageLabel(2*b.supply,b.supplyMode==='dual'))+' · '+(b.topology==='amp'?'クリップなし':branchLabel(b.branches.pos)+' / '+branchLabel(b.branches.neg));$('benchPedalInfo').textContent=(p.enabled?'適用中：':'未適用：')+'DRIVE '+(p.drive/10).toFixed(1)+' · TONE '+(p.tone/10).toFixed(1)+' · LEVEL '+(p.level/10).toFixed(1)+'。組立欄は基準部品値、試聴・保存は操作後の値。';}catch(e){$('mapDrive').textContent='回路設定を確認';$('pedalCircuit').textContent='設定値を確認してください';}refreshSoundLabel();renderOverview();
}
function pedalRefresh(){if(!$('pedalView'))return;const ok=!!result&&!dirty&&!busy;$('pedalSource').textContent=$('info').textContent;$('pedalStatus').textContent=$('status').textContent+(busy&&playing?'（前の音で再生中）':'');$('pedalStatus').className=$('status').className+' pedal-status';$('pedalProgress').hidden=!busy;$('pedalProgress').value=$('progress').value;$('pedalPlay').disabled=!playing&&!ok;$('pedalStop').disabled=!playing&&!input;$('pedalDefaultSample').disabled=$('pedalFile').disabled=$('pedalApply').disabled=$('pedalReset').disabled=$('pedalLink').disabled=busy;$('viewBench').disabled=$('viewPedal').disabled=busy;$('pedalQuality').disabled=$('pedalSample').disabled=$('pedalToneC').disabled=$('pedalToneR').disabled=busy;if($('routing').value==='single'&&dedicatedTone($('topology').value))$('pedalToneR').disabled=$('pedalToneC').disabled=true;$('pedalQuality').value=$('os').value;$('pedalSample').value=sampleMenu.has(demoKind)?demoKind:'other';$('prevSample').disabled=$('nextSample').disabled=busy;const currentSample=sampleMenu.get(demoKind)?.short||filename;$('dockSourceName').textContent=currentSample;$('dockSample').setAttribute('aria-label','音源・サンプルを選択：'+currentSample);$('pedalSeek').disabled=!playing&&!ok;$('pedalLoop').disabled=!input;$('pedalStomp').disabled=!result||(!playing&&!ok);for(const k of pots){const locked=busy&&!liveRender;$('pot'+k).disabled=$('read'+k).disabled=locked;$('dial'+k).style.opacity=locked?'.55':'1';}const on=mode!=='dry';$('pedalLed').classList.toggle('on',on);$('pedalStomp').setAttribute('aria-pressed',String(on));$('pedalOnText').textContent=on?'EFFECT ON':'BYPASS';$('pedalLoop').checked=$('loop').checked;if(result&&pedalView){
 const {safe,matched}=listenFactors();
 const adjustment=matched?'出力ブースト前のON音量を基準にバイパス調整中':$('pedalMatch').checked?'無音を含むため補正なし':'音量合わせOFF';
 $('pedalSafe').textContent=adjustment+(safe<1?' · ピーク保護 '+dbstr(db(safe))+' dB':'');
 }else $('pedalSafe').textContent='';renderOutputStage();dockRefresh();}
function switchView(to,auto=true){if(busy)return;if(auto&&pedalView&&to==='bench')buildPage='overview';endOutputAudition();pedalView=to==='pedal';
 $(pedalView?'playInputGain':'buildInputGain').append($('inputGainControl'));
 $(pedalView?'playOutputBoost':'buildOutputBoost').append($('outputBoostControl'));
 $(pedalView?'playCircuitSlot':'buildCircuitSlot').append($('circuitSelectors'));
 BuildHelp.shared(!pedalView);
 $('topology').closest('label').hidden=pedalView;
 $('playSupply').closest('label').hidden=!pedalView;
 syncPlaySupply();try{renderCircuit(params());}catch{}
 $('pedalView').hidden=!pedalView;showBuildPage(buildPage,false);$('viewPedal').setAttribute('aria-pressed',String(pedalView));$('viewBench').setAttribute('aria-pressed',String(!pedalView));if(pedalView){if(!$('pedalLink').checked){$('pedalLink').checked=true;markDirty(true);}if(mode==='A')selectMode('B');applyGains();drawPots();if(auto&&dirty&&input)scheduleRender();}else{applyGains();drawPots();}window.scrollTo(0,0);pedalRefresh();}
function setAudibleLevel(level){
 const gain=100*C.outputGain(result.params.pedal,level);
 result.playLevel[2]=gain;
 if(!result.reference)result.playLevel[1]=gain;
}
function previewLevel(){
 if(!result?.params.pedal?.enabled)return;
 setAudibleLevel(+$('potLevel').value);
 applyGains();
}
function storeLevel(level){
 result.params={...result.params,pedal:{...result.params.pedal,level}};
 setAudibleLevel(level);
 result.B=C.pedalScale(result.playRaw[2],result.playLevel[2]);
 if(!result.reference)result.A=C.pedalScale(result.playRaw[1],result.playLevel[1]);
 result.stats=[result.playRawStats[0],C.stats(result.A),C.stats(result.B)];
}
function commitLevel(){
 if(!result?.params.pedal?.enabled)return;
 if(dirty||busy){previewLevel();return;}
 storeLevel(+$('potLevel').value);
 applyGains();renderCurrent();
 if(!pedalView){renderTransfer();renderAnalysis();}
 pedalRefresh();setStatus('処理完了。LEVELを反映（回路再計算なし）。','good');
}
for(const k of pots){
 const range=$('pot'+k),dial=$('dial'+k);
 const dragThreshold=4;
 const reset=()=>{
  if(range.disabled)return;
  adjustedPlayPots.delete(k);
  resetControl(range,potDefault(k));
 };
 const trackAdjustment=()=>{
  if(!pedalView)return;
  if(range.valueAsNumber===potDefault(k))adjustedPlayPots.delete(k);
  else adjustedPlayPots.add(k);
 };
 range.addEventListener('input',trackAdjustment);
 range.addEventListener('change',trackAdjustment);
 bindDoubleReset(dial,reset,dragThreshold);
 bindDoubleReset($('read'+k),reset);
 range.addEventListener('input',()=>{drawPots();if(k==='Level')previewLevel();});
 if(k==='Level')range.addEventListener('change',commitLevel);
 else bindRenderChanges(range);
 let drag=null;
 dial.addEventListener('pointerdown',event=>{
  if(range.disabled||!event.isPrimary||event.button!==0)return;
  event.preventDefault();
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,value:+range.value,moved:false};
  dial.setPointerCapture(event.pointerId);
 });
 dial.addEventListener('pointermove',event=>{
  if(!drag||event.pointerId!==drag.id)return;
  const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<=dragThreshold)return;
  drag.moved=true;
  const value=Math.max(0,Math.min(100,Math.round(drag.value+(dx-dy)*.75)));
  if(value!==+range.value){range.value=value;range.dispatchEvent(new Event('input',{bubbles:true}));}
 });
 const end=event=>{
  if(drag?.id!==event.pointerId)return;
  const changed=drag.moved&&drag.value!==+range.value;
  drag=null;
  if(changed)range.dispatchEvent(new Event('change',{bubbles:true}));
 };
 for(const type of ['pointerup','pointercancel','lostpointercapture'])dial.addEventListener(type,end);
}
bindDoubleReset($('pedalReset'),()=>{resetPots(false);$('potTone').value=toneBase();drawPots();scheduleRender();});
$('viewPedal').onclick=()=>switchView('pedal');$('viewBench').onclick=()=>{if(pedalView){switchView('bench');}else showBuildPage('overview');};$('pedalLink').onchange=()=>{drawPots();markDirty();};for(const id of ['pedalToneC','pedalToneR'])$(id).oninput=()=>{drawPots();markDirty();};$('pedalApply').onclick=()=>run({keepPlayback:true});$('pedalPlay').onclick=()=>{if(playing)pause();else play();pedalRefresh();};$('pedalStop').onclick=()=>{stopTransport();pedalRefresh();};$('pedalStomp').onclick=()=>{selectMode(mode==='dry'?'B':'dry');pedalRefresh();};$('pedalSeek').oninput=()=>{$('seek').value=$('pedalSeek').value;$('seek').dispatchEvent(new Event('input'));};$('pedalLoop').onchange=()=>{$('loop').checked=$('pedalLoop').checked;$('loop').dispatchEvent(new Event('change'));};$('pedalFile').onclick=()=>$('file').click();$('pedalDefaultSample').onclick=()=>{loadPedalSample(defaultPlaySample);};function loadPedalSample(kind){
 if(busy||!sampleMenu.has(kind))return;
 $('kind').value=kind;$('kind').dispatchEvent(new Event('change'));lastSampleGroup=sampleMenu.get(kind).group;newDemo();
}$('pedalSample').onchange=()=>{if($('pedalSample').value!=='other')loadPedalSample($('pedalSample').value);};$('pedalQuality').onchange=()=>{const v=$('pedalQuality').value;$('os').value=v;try{if($('routing').value==='multi'){bandConfigs=bandConfigs.map(b=>({...b,os:Number(v)}));}}catch{}scheduleRender();};
function soundFingerprint() {
 const multi=$('routing').value==='multi',current=captureEditor();
 const band=b=>[...keys.map(k=>b[k]),b.topology,b.opamp,b.supplyMode,b.preTone,b.postTone,
  ...topologyKeys(b.topology).map(k=>b[k]),b.tsTaper,b.branches,
  ...(multi?[b.driveMode??'scaled',b.mixDb??0,b.delayMs??0,!!b.bypass,!!b.mute,!!b.invert,!!b.limit]:[])];
 const pedal=pedalSettings();
 return JSON.stringify([multi?bandConfigs.map((b,i)=>band(i===activeBand?current:b)):band(current),
  multi?[$('splitLo').valueAsNumber,$('splitHi').valueAsNumber]:null,pedal.drive,pedal.tone,pedal.level,pedal.toneC,pedal.toneR,pedal.levelCurve,pedal.levelPot,pedal.levelSeries]);
}
function rememberSound(family,index){
 chosenSound={family,index,signature:soundFingerprint()};
 refreshSoundLabel();
}
function refreshSoundLabel(){
 let label='音色パターン',exact=false;
 if(chosenSound){
  try{exact=chosenSound.signature===soundFingerprint();}catch{}
  label=FactorySounds.families[chosenSound.family][1][chosenSound.index][0]+(exact?'':' ＊');
  if(exact && (pedalView||chosenSound.family!=='multi'))$('preset').value=chosenSound.family;
 }
 for(const button of document.querySelectorAll('[data-sounds]')){
  button.textContent=chosenSound?'音色 · '+label:label;
  button.setAttribute('aria-label','音色パターンを選択 · '+label);
 }
 return exact;
}
function activateSound(family,index,bandOnly=false){
 if(busy||!FactorySounds.families[family])return;
 const multi=$('routing').value==='multi';
 const preservedPots=pedalView?new Set(pots.filter(k=>adjustedPlayPots.has(k)||$('pot'+k).valueAsNumber!==potDefault(k))):null;
 let current;
 try{current=captureEditor();}catch{current=multi?bandConfigs[activeBand]:singleConfig??C.DEFAULTS;}
 const keepPower=(next,prev)=>({...next,supply:prev.supply,supplyMode:prev.supplyMode,headroom:prev.headroom,os:next.topology==='rat'?4:prev.os});
 const patch=FactorySounds.create(family,index);
 if(bandOnly){
  const next=keepPower(patch,current);
  for(const key of ['driveMode','mixDb','delayMs','bypass','mute','invert','limit'])next[key]=current[key];
  bandConfigs[activeBand]=next;loadEditor(next);
 }else if(family==='multi'){
  if(!multi)singleConfig=current;
  bandConfigs=patch.bands.map((b,i)=>keepPower(b,multi?bandConfigs[i]:current));
  activeBand=0;$('routing').value='multi';
  $('splitLo').value=patch.splitLo;$('splitHi').value=patch.splitHi;loadEditor(bandConfigs[0]);
 }else{
  if(multi)bandConfigs[activeBand]=current;
  const next=keepPower(patch,multi?singleConfig??current:current);
  if(family==='passive'){next.rf=current.rf;next.rg=current.rg;}
  singleConfig=next;activeBand=0;$('routing').value='single';loadEditor(next);
 }
 if(!bandOnly){
  resetOutputStage(family==='sd1');
  if(preservedPots){
   for(const k of pots)if(!preservedPots.has(k))$('pot'+k).value=potDefault(k);
  }else{
   resetPots(false);
   $('potTone').value=toneBase();
  }
  $('pedalToneC').value=4.7;$('pedalToneR').value=100000;
 }
 renderRouting();renderCircuit(params());
 if(!bandOnly)rememberSound(family,index);
 drawPots();circuitChoiceChanged();
}
function setupDiagram(){
 const dialog=$('diagramDialog'),paper=$('diagramPaper'),tabs=$('sheetTabs'),zoom=$('diagramZoom');
 const scopes={LOW:'低域',MID:'中域',HIGH:'高域',MAIN:'回路',OUT:'出力'};
 const roles={'Input RC':'前段RC','Output RC':'後段RC','Op-amp':'オペアンプ','DRIVE / feedback':'DRIVE・帰還抵抗','Feedback capacitor':'帰還コンデンサ','Gain reference':'増幅率を決める枝','Clip series':'クリップ直列抵抗','Feedback pos':'帰還・正方向','Feedback neg':'帰還・負方向','Shunt pos':'対地・正方向','Shunt neg':'対地・負方向','Common TONE':'共通TONE','Output pad':'LEVEL手前の直列抵抗','Output level':'LEVEL可変抵抗'};
 const ns='http://www.w3.org/2000/svg';
 let doc,model,hardware,caption,drawingPages,selectedPage;
 function display(index){
  for(const [i,b] of [...tabs.children].entries())b.setAttribute('aria-pressed',String(i===index));
  selectedPage=drawingPages[index];
  const page=selectedPage,svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 '+(page.width??doc.width)+' '+(page.height??doc.height));
  svg.style.setProperty('--drawing-width',Math.round((page.width??doc.width)*.86)+'px');
  paper.classList.toggle('whole-sheet',Boolean(page.width));
  svg.setAttribute('role','img');svg.setAttribute('aria-label',page.title);
  for(const [id,kind] of [['exportPdf','PDF'],['exportDxf','DXF']])
   $(id).textContent=page.width?page.tab+'の'+kind+'保存':kind+'保存';
  $('diagramScope').textContent=doc===hardware
   ?(page.width?'信号線を入力から出力までたどれます。':'同名の配線ラベルを結びます。')+' 線が交差しても接続点の●がなければ別の線です。GNDはアース、VREFは信号の中点です。固定値の製作例です。実機での動作確認は未実施です。'
   :'試聴モデルの接続と部品値です。VREFは信号の基準電圧です。'+(hardware?'':' この回路の製作用図面は準備中です。');
  for(const s of page.shapes){
   const node=document.createElementNS(ns,{T:'text',O:'circle',L:'line'}[s.k]);
   const attrs=s.k==='T'?{x:s.x,y:s.y,'font-size':s.z,'font-family':'Arial, sans-serif',fill:'#172b32'}:
    s.k==='L'?{x1:s.x,y1:s.y,x2:s.a,y2:s.b,stroke:s.layer==='SYMBOL'?'#205c51':'#33464c','stroke-width':1.8}:
    {cx:s.x,cy:s.y,r:s.r,fill:'#172b32'};
   for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
   if(s.k==='T')node.textContent=s.s;
   svg.append(node);
  }
  paper.replaceChildren(svg);paper.scrollTo(0,0);
 }
 function showDiagram(hardwareMode){
  doc=hardwareMode?hardware:model;
  paper.replaceChildren();tabs.replaceChildren();$('partsRows').replaceChildren();$('partsDetails').open=false;
  paper.classList.remove('zoom');zoom.setAttribute('aria-pressed','false');zoom.textContent='拡大';
  $('diagramHardware').setAttribute('aria-pressed',String(hardwareMode));
  $('diagramModel').setAttribute('aria-pressed',String(!hardwareMode));
  $('diagramCaption').textContent=hardwareMode?hardware.name+' · 製作例（9V電池・挿入部品）':caption;
  $('diagramSource').hidden=!hardwareMode||hardware.type!=='wah';
  $('partsSummary').textContent=hardwareMode?'部品・端子ごとの接続先':'パーツリスト';
  $('diagramPartDetails').textContent=hardwareMode?'端子と接続先':'役割・特性';
  const multi=model.multi;
  const overview=hardwareMode?doc.wiring().page:CircuitDrawing.overview(doc);
  drawingPages=[overview,...doc.pages];
  drawingPages.forEach((page,i)=>{
   const button=document.createElement('button'),scope=scopes[page.title.split('  /  ')[0]];
   button.textContent=page.tab??(page.title.endsWith('SD active tone')?'SDトーン段':page.title.endsWith('X100 dynamics and filters')?'圧縮とフィルター':page.title.endsWith('TS active tone')?(multi?scope+'・':'')+'TSトーン段':page.title.endsWith('Auto wah')?(multi?scope+'・':'')+'ワウ検出・音声経路':page.title==='Signal routing'?'信号の流れ':scope+'図');
   button.onclick=()=>display(i);tabs.append(button);
  });
  for(const p of doc.parts){
   const tr=document.createElement('tr');
   for(const value of [p.ref,p.value,hardwareMode?p.scope:scopes[p.scope],hardwareMode?p.details:(roles[p.role]||p.role)+(p.details?' · '+p.details:'')]){
    const cell=document.createElement('td');cell.textContent=value;tr.append(cell);
   }
   $('partsRows').append(tr);
  }
  display(hardwareMode?0:1);
 }
 $('wahSourceLink').href=HardwareSchematic.source;
 $('diagramHardware').onclick=()=>showDiagram(true);
 $('diagramModel').onclick=()=>showDiagram(false);
 $('openOverviewDiagram').onclick=$('openBuildDiagram').onclick=$('openDiagram').onclick=()=>{
  doc=null;model=null;hardware=null;
  paper.replaceChildren();tabs.replaceChildren();$('partsRows').replaceChildren();
  $('partsDetails').open=false;$('diagramScope').textContent='';$('diagramSource').hidden=true;
  try{
   const current=projectParams();
   model=CircuitDrawing.create(C,current);
   const active=p=>p.mute?'ミュート':p.bypass?'原音':({rat:'RAT風',ts9:'TS-9風',sd1:'SD-1風',x100:'X100風',xdrive:'LEDドライブ',wah:'オートワウ',feedback:'帰還クリップ',post:'後段クリップ',amp:'増幅',passive:'受動クリップ'}[p.topology]);
   caption=current.bands?current.bands.map((p,i)=>bandNames[i]+'：'+active(p)).join(' ／ '):active(current)+' · '+(chosenSound?FactorySounds.families[chosenSound.family][1][chosenSound.index][0]:'個別設定');
   const midLead=current.bands&&chosenSound?.family==='multi'&&chosenSound.index===1;
   if(current.bands||current.topology!=='x100')
    hardware=HardwareSchematic.create(CircuitDrawing,C.VERSION,current.bands?(midLead?'multi-lead':'multi'):current.topology);
   showDiagram(Boolean(hardware));
  }catch(e){doc=null;$('diagramCaption').textContent='回路設定を確認してください。'+e.message;}
  $('diagramModes').hidden=!hardware;
  for(const id of ['diagramZoom','exportPdf','exportDxf'])$(id).disabled=!doc;
  dialog.showModal();
 };
 zoom.onclick=()=>{const on=paper.classList.toggle('zoom');zoom.setAttribute('aria-pressed',String(on));zoom.textContent=on?'全体表示':'拡大';};
 for(const [id,ext,mime] of [['exportPdf','pdf','application/pdf'],['exportDxf','dxf','application/dxf']]){
  $(id).onclick=()=>{
   if(!doc)return;
   const whole=Boolean(selectedPage?.width);
   const data=whole?{...doc,pages:[selectedPage],parts:[],width:selectedPage.width,height:selectedPage.height}:doc;
   const name=doc===hardware?hardware.type+'-DIY-9V':chosenSound?chosenSound.family+'-'+(chosenSound.index+1):'custom';
   download(new Blob([DrawingExport[ext](data)],{type:mime}),'Diode-Circuit-Lab_'+name+(whole?'_overview':'')+'_v'+C.VERSION+'.'+ext);
  };
 }
 closeOnOutside(dialog);
}
function setupSoundDialog(){
 const dialog=$('soundsDialog'),select=$('soundFamily');
 for(const [id,[name]] of Object.entries(FactorySounds.families))select.add(new Option(name,id));
 function showChoices(){
  const family=select.value,exact=refreshSoundLabel();
  $('soundList').replaceChildren(...FactorySounds.families[family][1].flatMap(([name,description,,options],i)=>{
   if(options?.hidden)return [];
   const b=document.createElement('button'),title=document.createElement('strong'),detail=document.createElement('small');
   title.textContent=name;detail.textContent=description;b.append(title,detail);
   b.setAttribute('aria-pressed',String(exact&&chosenSound?.family===family&&chosenSound?.index===i));
   b.onclick=()=>{dialog.close();activateSound(family,i);};return [b];
  }));
 }
 select.onchange=showChoices;
 for(const b of document.querySelectorAll('[data-sounds]'))b.onclick=()=>{
  select.value=chosenSound?.family||($('routing').value==='multi'?'multi':$('preset').value)||'od';
  showChoices();dialog.showModal();
 };
 closeOnOutside(dialog);
}
function closeOnOutside(dialog){
 const outside=e=>{
  const r=dialog.getBoundingClientRect();
  return e.target===dialog&&(e.clientX<r.left||e.clientX>=r.right||e.clientY<r.top||e.clientY>=r.bottom);
 };
 let started=false;
 dialog.addEventListener('pointerdown',e=>{started=outside(e);});
 dialog.addEventListener('click',e=>{if(started&&outside(e))dialog.close();started=false;});
}
function bootPedal(){const bench=(location.hash==='#bench'||location.hash==='#bench-all')||new URLSearchParams(location.search).get('view')==='bench';if(bench){buildPage=new URLSearchParams(location.search).get('layout')==='all'||location.hash==='#bench-all'?'all':'overview';$('pedalLink').checked=false;switchView('bench',false);drawPots();newDemo();return;}$('pedalLink').checked=true;applyValues(C.PRESETS.od);$('os').value='1';$('preset').value='od';$('kind').value=defaultPlaySample;$('demoFreq').value=165;$('demoDynamics').disabled=false;$('loop').checked=true;switchView('pedal',false);rememberSound('od',0);drawPots();newDemo().then(()=>{selectMode('B');pedalRefresh();});}

window.addEventListener('pagehide',()=>{stopTransport();if(ctx)ctx.close();});setupRecordings();BuildHelp.setup();setupSoundDialog();setupDiagram();setupBuildNavigation();renderBranches();renderRouting();bootPedal();
})();
