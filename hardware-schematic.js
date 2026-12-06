// Fixed, through-hole DIY reference. Port names are the electrical netlist;
// matching labels on any page represent the same wire.
const HardwareSchematic = (() => {
 const source='https://kandr.biz/hiyokopage/cir_q-triper.html';
 const wahPages=[
  {tab:'入力・MIX',title:'Input buffer and MIX',notes:[
   'Q1: Toshiba 2SK30ATM-GR (TO-92). Pin 1 = S, 2 = G, 3 = D.',
   'C3 is polarized. Connect its positive lead to Q1 source.'
  ], rows:[
   ['C1','47 nF film','cap','FX_IN','IN_BIAS'],
   ['R5','1 MOhm','r','IN_BIAS','VREF'],
   ['R1','1 kOhm','r','IN_BIAS','Q1_G'],
   ['Q1','2SK30ATM-GR','fet','Q1_G','BUF_DC','VCC'],
   ['R6','4.7 kOhm','r','BUF_DC','GND'],
   ['C3','1 uF / 16 V','cap+','BUF_DC','BUF_AC'],
   ['R3','22 kOhm','r','BUF_AC','MIX_A'],
   ['R9','22 kOhm','r','BUF_AC','MIX_B'],
   ['VR1','100 kOhm A / MIX','pot','MIX_A','MIX_B','VREF'],
  ]},
  {tab:'可変フィルター',title:'Bridged-T filter and output',notes:[
   'C5 and C6 are matched 4.7 nF film capacitors. The Q2 channel joins T_NODE to VREF.',
   'U1A: NJM4558D (DIP-8). Pin 8 = VCC, pin 4 = GND (see Power).'
  ], rows:[
   ['R4','470 kOhm','r','MIX_A','FILTER_SUM'],
   ['R8','470 kOhm','r','FILTER_SUM','FILTER_OUT'],
   ['C5','4.7 nF film','cap','FILTER_SUM','T_NODE'],
   ['C6','4.7 nF film','cap','T_NODE','FILTER_OUT'],
   ['R10','47 kOhm','r','MIX_B','T_NODE'],
   ['R11','1 MOhm','r','T_NODE','VREF'],
   ['Q2','2SK30ATM-GR','fet','WAH_GATE','VREF','T_NODE'],
   ['U1A','NJM4558D / A','ampA','VREF','FILTER_OUT','FILTER_SUM'],
   ['C2','1 uF / 16 V','cap+','FILTER_OUT','OUT_AC'],
   ['R2','4.7 kOhm','r','OUT_AC','FX_OUT'],
   ['R7','470 kOhm','r','FX_OUT','GND'],
   ['C4','1 nF film','cap','FX_OUT','GND'],
  ]},
  {tab:'検出アンプ',title:'Detector amplifier and SENSE',notes:[
   'Tie VR2 pins 2 and 3 together. U1B shares the power pins shown on the Power sheet.',
   'Check the finished circuit with SENSE low and DEPTH near mid-travel first.'
  ], rows:[
   ['R15','1 kOhm','r','BUF_AC','DET_PLUS'],
   ['U1B','NJM4558D / B','ampB','DET_PLUS','DET_OUT','DET_MINUS'],
   ['R12','4.7 kOhm','r','DET_MINUS','SENSE_R'],
   ['VR2','100 kOhm A / SENSE','pot','DET_OUT','SENSE_R','SENSE_R'],
   ['C7','1 nF film','cap','DET_MINUS','DET_OUT'],
   ['R17','1 kOhm','r','DET_MINUS','DET_CAP'],
   ['C11','1 uF / 16 V','cap+','DET_CAP','GND'],
   ['R14','1 kOhm','r','DET_OUT','RECT_AC'],
  ]},
  {tab:'整流・DEPTH',title:'Rectifier, envelope and DEPTH',notes:[
   'D1 and D2: bands mark cathodes (K). C9 and C10: observe the positive terminal.',
   'DEPTH moves the Q2 gate bias between the divider side and the envelope side.'
  ], rows:[
   ['C9','10 uF / 16 V','cap+','RECT_AC','RECT'],
   ['D1','1S2076A','diode','RECT','ENV'],
   ['D2','1S2076A','diode','GND','RECT'],
   ['C10','10 uF / 16 V','cap+','ENV','GND'],
   ['R16','22 kOhm','r','ENV','GND'],
   ['R13','47 kOhm','r','VREF','DEPTH_BIAS'],
   ['VR3','50 kOhm B / DEPTH','pot','DEPTH_BIAS','ENV','WAH_GATE'],
  ]},
  {tab:'電源・アース',title:'9 V battery, supply and VREF',notes:[
   'VREF is a signal bias near VCC/2. Keep it separate from GND and the jack sleeves.',
   'Use a fresh 9 V battery. Measure VCC and VREF before inserting U1.'
  ], rows:[
   ['BT1','006P 9 V battery','port','BAT_PLUS','BAT_MINUS'],
   ['D4','1N5817 Schottky','diode','BAT_PLUS','VCC'],
   ['C12','100 uF / 16 V','cap+','VCC','GND'],
   ['R19','10 kOhm','r','VCC','VREF'],
   ['R20','10 kOhm','r','VREF','GND'],
   ['C13','100 uF / 16 V','cap+','VREF','GND'],
   ['C8','100 nF ceramic','cap','VCC','GND'],
   ['U1','NJM4558D / DIP-8','power','VCC','GND'],
  ]},
  {tab:'ジャック・スイッチ',title:'Jack, true bypass and LED wiring',notes:[
   'Identify each 3PDT pole with a continuity meter. COM connects to ON or OFF for all 3 poles.',
   'Use a mono plug in the TRS input. Its sleeve bridges RING to SLEEVE to power the board.'
  ], rows:[
   ['J1','6.35 mm TRS input','trs','INPUT','GND','BAT_MINUS'],
   ['J3','6.35 mm TS output','ts','OUTPUT','GND'],
   ['SW1A','3PDT / input pole','switch','INPUT','GND','FX_IN'],
   ['SW1B','3PDT / output pole','switch','FX_OUT','INPUT','OUTPUT'],
   ['SW1C','3PDT / LED pole','switch','LED_K','NC','GND'],
   ['R18','4.7 kOhm','r','VCC','LED_A'],
   ['D3','Red indicator LED','led','LED_A','LED_K'],
  ]},
 ];
 const terminals={
  r:['1','2'],cap:['1','2'],'cap+':['+','-'],diode:['A','K'],led:['A','K'],
  fet:['2 G','1 S','3 D'],ampA:['3 +','1 OUT','2 -'],ampB:['5 +','7 OUT','6 -'],
  pot:['1','3','2 W'],power:['8 V+','4 V-'],port:['+','-'],
  trs:['TIP','SLEEVE','RING'],ts:['TIP','SLEEVE'],switch:['ON','OFF','COM'],
 };

 const hardwareNames={
  passive:['ダイオードクリッパー','Passive diode clipper'],
  amp:['非反転アンプ','Non-inverting boost'],
  feedback:['帰還クリップ','Feedback overdrive'],
  post:['後段クリップ','Post-amp distortion'],
  sd1:['SD-1風オーバードライブ','SD-1-style overdrive'],
  ts9:['TS-9風オーバードライブ','TS-style overdrive'],
  xdrive:['X100風 LEDドライブ','X100-style LED drive'],
  rat:['RAT風ディストーション','RAT-style distortion'],
  wah:['オートワウ','Auto wah'],
  multi:['3帯域ドライブ','Three-band drive'],
  'multi-lead':['3帯域ドライブ・中域リード','Three-band drive / Mid lead'],
 };
 const dualAmp='NJM4558D / DIP-8';
 const powerPins=(...chips)=>chips.map(chip=>[chip,dualAmp,'power','VCC','GND']);
 const supply= wahPages[4],caseWiring=wahPages[5];
 function powerPages(chips,buffered=false){
  const base=supply.rows.filter(row=>row[0]!=='U1');
  const rows=buffered?base.map(row=>row[0]==='R19'?['R19','10 kOhm','r','VCC','VREF_RAW']:row[0]==='R20'?['R20','10 kOhm','r','VREF_RAW','GND']:row[0]==='C13'?['C13','100 uF / 16 V','cap+','VREF_RAW','GND']:row):base;
  rows.push(...powerPins(...chips));
  if(buffered){
   rows.push(['U1B',dualAmp,'ampB','VREF_RAW','VREF','VREF']);
   chips.slice(1).forEach((chip,i)=>rows.push(['C_PWR'+(i+2),'100 nF ceramic','cap','VCC','GND']));
  }
  return rows.length<=12?[{...supply,rows}]:[
   {...supply,rows:rows.slice(0,12)},
   {tab:'各ICの電源',title:'Power pins and local decoupling',rows:rows.slice(12),notes:[
    'Place one 100 nF capacitor close to pins 8 and 4 of each IC.',
    'C8 is for U1. Match the C_PWR suffix to the IC number for the other chips.'
   ]},
  ];
 }
 const bufferSection={
  tab:'入力バッファ',title:'High-impedance input buffer',
  notes:['Q1: Toshiba 2SK30ATM-GR (TO-92). Pin 1 = S, 2 = G, 3 = D.',
         'C3 positive lead goes to BUF_DC. R_BIAS provides the AC input bias.'],
  rows:[
   ...wahPages[0].rows.slice(0,5),
   ['C3','1 uF / 16 V','cap+','BUF_DC','SIG_IN'],
   ['R_BIAS','1 MOhm','r','SIG_IN','VREF'],
  ],
 };
 function clipPair(name,positive,negative){
  return [
   [name+'A','1N4148','diode',positive,negative],
   [name+'B','1N4148','diode',negative,positive],
  ];
 }
 function outputSection(from){
  return {
   tab:'出力・LEVEL',title:'Output coupling and LEVEL',
   notes:['W is the pot wiper (pin 2). Turn clockwise toward pin 3 for more volume.',
          'Ground the output jack sleeve. FX_OUT goes to the ON throw of SW1B.'],
   rows:[
    ['C_OUT','1 uF / 16 V','cap+',from,'LEVEL_IN'],
    ['VR_LEVEL','100 kOhm A / LEVEL','pot','GND','LEVEL_IN','FX_OUT'],
   ],
  };
 }
 function singlePages(type){
  const rows=[];
  const gain=['feedback','post','amp','ts9','rat'].includes(type);
  if(gain){
   const rg={amp:'10 kOhm',feedback:'4.7 kOhm',post:'4.7 kOhm',ts9:'4.7 kOhm',rat:'560 Ohm'}[type];
   rows.push(['U1A',dualAmp,'ampA','SIG_IN','AMP_OUT','AMP_MINUS'],
             ['RG1',rg,'r','AMP_MINUS','GAIN_REF1'],
             ['CG1',type==='ts9'?'47 nF film':type==='rat'?'4.7 uF bipolar / 16 V':'1 uF film','cap','GAIN_REF1','VREF']);
   if(type==='ts9'){
    rows.push(['RF1','51 kOhm','r','AMP_MINUS','DRIVE_R'],
              ['VR_DRIVE','500 kOhm B / DRIVE','pot','AMP_OUT','DRIVE_R','DRIVE_R'],
              ['CF1','51 pF C0G','cap','AMP_MINUS','AMP_OUT']);
   }else if(type==='rat'){
    rows.push(['VR_DRIVE','100 kOhm A / DRIVE','pot','AMP_OUT','AMP_MINUS','AMP_MINUS'],
              ['RG2','47 Ohm','r','AMP_MINUS','GAIN_REF2'],
              ['CG2','2.2 uF bipolar / 16 V','cap','GAIN_REF2','VREF'],
              ['CF1','100 pF C0G','cap','AMP_MINUS','AMP_OUT']);
   }else{
    rows.push(['RF1',{amp:'10 kOhm',feedback:'22 kOhm',post:'330 kOhm'}[type],'r','AMP_MINUS','AMP_OUT']);
   }
   if(type==='feedback'||type==='ts9')rows.push(...clipPair('D_CLIP','AMP_OUT','AMP_MINUS'));
  }
  const sections=[bufferSection];
  if(rows.length)sections.push({
   tab:'増幅・帰還',title:'Gain and feedback',
   notes:[type==='rat'?'RAT-style adaptation uses NJM4558D in place of LM308. Do not wire LM308 pins here.':'RG1 and CG1 set AC gain. CG1 keeps DC gain close to unity.',
          'For the indicated antiparallel pairs, the cathode bands face opposite nets.'],
   rows,
  });
  if(type==='ts9'){
   sections.push({
    tab:'TSトーン段',title:'TS-style active tone',
    notes:['VR_TONE pin 2 (W) goes to the series R_TONE_W and C_TONE_W branch.',
           'VR_TONE pin 1 receives the low-pass signal; pin 3 goes to U1B inverting input.',
           'Use a reverse-audio (C) taper. At mid travel, pin 1 to wiper is about 18 kOhm.'],
    rows:[
     ['R_TONE_IN','1 kOhm','r','AMP_OUT','TONE_LP'],
     ['C_TONE_IN','220 nF film','cap','TONE_LP','VREF'],
     ['U1B',dualAmp,'ampB','TONE_LP','AMP_B_OUT','TONE_FB'],
     ['R_TONE_FB','1 kOhm','r','TONE_FB','AMP_B_OUT'],
     ['VR_TONE','20 kOhm C / TONE','pot','TONE_LP','TONE_FB','TONE_W'],
     ['R_TONE_W','220 Ohm','r','TONE_W','TONE_CAP'],
     ['C_TONE_W','220 nF film','cap','TONE_CAP','VREF'],
    ],
   });
  }else{
   let bufferInput='AMP_OUT',shape=[];
   if(['passive','post','rat'].includes(type)){
    shape.push(['R_CLIP',type==='rat'?'1 kOhm':'4.7 kOhm','r',gain?'AMP_OUT':'SIG_IN','CLIP'],
               ...clipPair('D_CLIP','CLIP','VREF'));
    bufferInput='CLIP';
   }
   if(type==='rat'){
    shape.push(['R_FILTER','1.5 kOhm','r','CLIP','FILTER_R'],
               ['VR_FILTER','100 kOhm A / FILTER','pot','FILTER_R','FILTER_LP','FILTER_LP'],
               ['C_FILTER','3.3 nF film','cap','FILTER_LP','VREF']);
    bufferInput='FILTER_LP';
   }
   if(type==='passive'){
    shape.push(['U1A',dualAmp,'ampA','CLIP','AMP_B_OUT','AMP_B_OUT'],
               ['U1B',dualAmp,'ampB','VREF','UNUSED_OUT','UNUSED_OUT']);
   }else shape.push(['U1B',dualAmp,'ampB',bufferInput,'AMP_B_OUT','AMP_B_OUT']);
   sections.push({tab:'クリップ・バッファ',title:'Clipping and output buffer',rows:shape,
    notes:[type==='passive'?'U1B is the unused half: connect its pins as shown. Leave UNUSED_OUT otherwise open.':
       'The output buffer isolates this stage from the LEVEL pot.']});
  }
  sections.push(outputSection('AMP_B_OUT'),...powerPages(['U1']),caseWiring);
  return sections;
 }

 function xDrivePages(){
  return [
   {tab:'入力フィルター',title:'Buffered input filters',
    notes:['C_HP/R_HP: 125 Hz HP. U1A isolates it from R_LP/C_LP: 2.26 kHz LP.',
           'VREF is the supply midpoint, about half of VCC.'],
    rows:[
     ['C_HP','2.7 nF film','cap','FX_IN','HP'],
     ['R_HP','470 kOhm','r','HP','VREF'],
     ['U1A',dualAmp,'ampA','HP','BUF_OUT','BUF_OUT'],
     ['R_LP','15 kOhm','r','BUF_OUT','LP'],
     ['C_LP','4.7 nF film','cap','LP','VREF'],
    ]},
   {tab:'増幅・DRIVE',title:'Drive and feedback',
    notes:['DRIVE: tie pins 2 and 3. Total feedback is 318 kOhm at mid travel.',
           'CG1 limits the gain at DC. U1B sees the filtered signal at pin 5.'],
    rows:[
     ['U1B',dualAmp,'ampB','LP','AMP_OUT','AMP_MINUS'],
     ['RG1','4.7 kOhm','r','AMP_MINUS','GAIN_REF1'],
     ['CG1','1 uF film','cap','GAIN_REF1','VREF'],
     ['RF1','68 kOhm','r','AMP_MINUS','DRIVE_R'],
     ['VR_DRIVE','500 kOhm B / DRIVE','pot','DRIVE_R','AMP_OUT','AMP_OUT'],
    ]},
   {tab:'LEDクリップ・LEVEL',title:'Ground-referenced LED clipper and level',
    notes:['C_CLIP positive lead goes to U1B pin 7. The LEDs and LEVEL use GND.',
           'Use through-hole red LEDs. Connect the cathodes in opposite directions.'],
    rows:[
     ['C_CLIP','10 uF / 16 V','cap+','AMP_OUT','CLIP_AC'],
     ['R_CLIP','1 kOhm','r','CLIP_AC','CLIP'],
     ['D_CLIPA','TLHR4400 red','led','CLIP','GND'],
     ['D_CLIPB','TLHR4400 red','led','GND','CLIP'],
     ['VR_LEVEL','100 kOhm B / LEVEL','pot','GND','CLIP','FX_OUT'],
    ]},
   ...powerPages(['U1']),caseWiring,
  ];
 }

 function sdPages(){
  return [
   {...bufferSection,rows:[
    ...bufferSection.rows.filter(row=>!['C3','R_BIAS'].includes(row[0])),
    ['C3','18 nF film','cap','BUF_DC','SIG_IN'],
    ['R_BIAS','100 kOhm','r','SIG_IN','VREF'],
   ],notes:['Q1: 2SK30ATM-GR input buffer from the standard through-hole example.',
            'The 18 nF capacitor isolates DC; R_BIAS sets the AC input bias.']},
   {tab:'増幅・非対称クリップ',title:'Asymmetric feedback overdrive',rows:[
    ['U1A',dualAmp,'ampA','SIG_IN','AMP_OUT','AMP_MINUS'],
    ['RG1','4.7 kOhm','r','AMP_MINUS','GAIN_REF1'],
    ['CG1','47 nF film','cap','GAIN_REF1','VREF'],
    ['RF1','33 kOhm','r','AMP_MINUS','DRIVE_R'],
    ['VR_DRIVE','1 MOhm B / DRIVE','pot','AMP_OUT','DRIVE_R','DRIVE_R'],
    ['D_CLIPA','1N4148','diode','AMP_OUT','CLIP_MID'],
    ['D_CLIPB','1N4148','diode','CLIP_MID','AMP_MINUS'],
    ['D_CLIPC','1N4148','diode','AMP_MINUS','AMP_OUT'],
   ],notes:['The cathode band is on K. The two-series branch faces opposite to D_CLIPC.']},
   {tab:'SDトーン段',title:'SD active tone',rows:[
    ['R_TONE_IN','10 kOhm','r','AMP_OUT','TONE_LP'],
    ['C_TONE_IN','18 nF film','cap','TONE_LP','VREF'],
    ['U1B',dualAmp,'ampB','TONE_LP','AMP_B_OUT','TONE_FB'],
    ['R_TONE_FB','10 kOhm','r','TONE_FB','AMP_B_OUT'],
    ['C_TONE_FB','10 nF film','cap','TONE_FB','AMP_B_OUT'],
    ['VR_TONE','20 kOhm B / TONE','pot','TONE_LP','TONE_FB','TONE_W'],
    ['R_TONE_W','470 Ohm','r','TONE_W','TONE_CAP'],
    ['C_TONE_W','27 nF film','cap','TONE_CAP','VREF'],
   ],notes:['The 20 kOhm linear pot is a through-hole substitution for the original taper.']},
   {tab:'出力・LEVEL',title:'Output coupling and LEVEL',rows:[
    ['C_OUT','1 uF / 16 V','cap+','AMP_B_OUT','LEVEL_R'],
    ['R_OUT','4.7 kOhm','r','LEVEL_R','LEVEL_IN'],
    ['VR_LEVEL','10 kOhm B / LEVEL','pot','GND','LEVEL_IN','FX_OUT'],
   ],notes:['Pass the wiper to the ON throw of the shared 3PDT wiring.']},
   ...powerPages(['U1']),caseWiring,
  ];
 }

 function differenceRows(chip,part,a,b,out){
  const positive=out+'_PLUS',negative=out+'_MINUS';
  return [
   ['R_'+out+'_A','10 kOhm 1%','r',a,positive],
   ['R_'+out+'_P','10 kOhm 1%','r',positive,'VREF'],
   ['R_'+out+'_B','10 kOhm 1%','r',b,negative],
   ['R_'+out+'_F','10 kOhm 1%','r',out,negative],
   [chip+part,dualAmp,part==='A'?'ampA':'ampB',positive,out,negative],
  ];
 }
 function multiPages(){
  return [
   {tab:'入力・分割RC',title:'Input and 250 Hz / 2 kHz split',
    notes:['LP_LO and LP_UP are independent first-order low passes. LOW = LP_LO.',
           'Nominal frequencies: 251 Hz and 1999 Hz. Use 1% resistors and film capacitors.'],
    rows:[
     ['C_IN','100 nF film','cap','FX_IN','INPUT_BIAS'],
     ['R_BIAS','1 MOhm','r','INPUT_BIAS','VREF'],
     ['U1A',dualAmp,'ampA','INPUT_BIAS','SIG_IN','SIG_IN'],
     ['R_LOW','6.34 kOhm 1%','r','SIG_IN','LOW_RC'],
     ['C_LOW','100 nF film','cap','LOW_RC','VREF'],
     ['U2A',dualAmp,'ampA','LOW_RC','LP_LO','LP_LO'],
     ['R_UP','7.96 kOhm 1%','r','SIG_IN','UP_RC'],
     ['C_UP','10 nF film','cap','UP_RC','VREF'],
     ['U2B',dualAmp,'ampB','UP_RC','LP_UP','LP_UP'],
    ]},
   {tab:'中域・高域の差分',title:'Complementary subtraction',
    notes:['MID = LP_UP - LP_LO. HIGH = SIG_IN - LP_UP.',
           'With three linear unity paths, LOW + MID + HIGH reconstructs the input.'],
    rows:[...differenceRows('U3','A','LP_UP','LP_LO','MID'),...differenceRows('U3','B','SIG_IN','LP_UP','HIGH')]},
   {tab:'中域・高域の歪み',title:'Mid overdrive and high distortion',
    notes:['LOW stays clean (LP_LO). MID uses feedback clipping and HIGH uses shunt clipping.',
           'Bands have fixed gain; the software delay, polarity, and limit controls are digital.'],
    rows:[
     ['U4A',dualAmp,'ampA','MID','MID_WET','MID_INV'],
     ['R_MG','4.7 kOhm','r','MID_INV','MID_REF'],
     ['C_MG','1 uF film','cap','MID_REF','VREF'],
     ['R_MF','22 kOhm','r','MID_INV','MID_WET'],
     ...clipPair('D_M','MID_WET','MID_INV'),
     ['U4B',dualAmp,'ampB','HIGH','HIGH_AMP','HIGH_INV'],
     ['R_HG','4.7 kOhm','r','HIGH_INV','HIGH_REF'],
     ['C_HG','1 uF film','cap','HIGH_REF','VREF'],
     ['R_HF','47 kOhm','r','HIGH_INV','HIGH_AMP'],
     ...clipPair('D_H','HIGH_CLIP','VREF'),
    ]},
   {tab:'合成・出力',title:'Band summing and output',
    notes:['U5A buffers HIGH after clipping. Three equal resistors average LOW, MID and HIGH.',
           'U5B multiplies that average by 3. Its output can saturate with all bands strong.'],
    rows:[
     ['R_HC','4.7 kOhm','r','HIGH_AMP','HIGH_CLIP'],
     ['U5A',dualAmp,'ampA','HIGH_CLIP','HIGH_WET','HIGH_WET'],
     ['R_SL','100 kOhm 1%','r','LP_LO','SUM_PLUS'],
     ['R_SM','100 kOhm 1%','r','MID_WET','SUM_PLUS'],
     ['R_SH','100 kOhm 1%','r','HIGH_WET','SUM_PLUS'],
     ['U5B',dualAmp,'ampB','SUM_PLUS','SUM_OUT','SUM_MINUS'],
     ['R_SG','10 kOhm 1%','r','SUM_MINUS','VREF'],
     ['R_SF','20 kOhm 1%','r','SUM_MINUS','SUM_OUT'],
     ...outputSection('SUM_OUT').rows,
    ]},
   ...powerPages(['U1','U2','U3','U4','U5'],true),caseWiring,
  ];
 }
 function midLeadPages(){
  const pages=multiPages().slice(0,4);
  const [input,,drive,mix]=pages;
  input.title='Input and 500 Hz / 1.6 kHz split';
  input.notes[1]='Nominal frequencies: 504 Hz and 1592 Hz. Use 1% resistors and film capacitors.';
  input.rows.find(row=>row[0]==='R_LOW')[1]='3.16 kOhm 1%';
  input.rows.find(row=>row[0]==='R_UP')[1]='10 kOhm 1%';
  drive.tab='中域の歪み・DRIVE';
  drive.title='Mid overdrive and DRIVE';
  drive.notes=[
   'D_MA and D_MB are in series. D_MC is the opposing germanium branch.',
   'Tie DRIVE pins 2 and 3. At midpoint the feedback resistance totals 220 kOhm.'
  ];
  drive.rows.splice(drive.rows.findIndex(row=>row[0]==='D_MA'),2,
   ['D_MA','1N4148','diode','MID_WET','MID_D_SERIES'],
   ['D_MB','1N4148','diode','MID_D_SERIES','MID_INV'],
   ['D_MC','1N60','diode','MID_INV','MID_WET']);
  const high={
   tab:'高域の歪み',title:'High distortion with fixed gain',
   notes:['R_HI_LP and C_HI_LP round off high harmonics before clipping.',
          'High-band gain is fixed. DRIVE controls the mid band.'],
   rows:drive.rows.splice(drive.rows.findIndex(row=>row[0]==='U4B')),
  };
  drive.rows.find(row=>row[0]==='R_MG')[1]='2.7 kOhm';
  drive.rows.find(row=>row[0]==='C_MG')[1]='1.8 uF film / bipolar';
  drive.rows.push(['C_MF','1 nF film','cap','MID_WET','MID_INV']);
  const feedback=drive.rows.find(row=>row[0]==='R_MF');
  feedback[1]='170 kOhm';feedback[4]='MID_DRIVE';
  drive.rows.push(['VR_M','100 kOhm B / DRIVE','pot','MID_DRIVE','MID_WET','MID_WET']);
  high.rows.find(row=>row[0]==='U4B')[3]='HIGH_PRE';
  high.rows.unshift(['R_HI_LP','10 kOhm 1%','r','HIGH','HIGH_PRE'],
                    ['C_HI_LP','3.9 nF film','cap','HIGH_PRE','VREF']);

  const filters={
   tab:'クリップ後のRC',title:'Post-clip RC filters',
   notes:['U5A buffers the high shunt clipper before its RC filter.',
          'U6A and U6B buffer the RC nodes so the summing network does not load the filters.'],
   rows:[
    ...mix.rows.slice(0,2),
    ['C_M_HP','39 nF film','cap','MID_WET','MID_HP'],
    ['R_M_HP','10 kOhm 1%','r','MID_HP','VREF'],
    ['U6A',dualAmp,'ampA','MID_HP','MID_MIX','MID_MIX'],
    ['C_H_HP','10 nF film','cap','HIGH_WET','HIGH_HP'],
    ['R_H_HP','10 kOhm 1%','r','HIGH_HP','VREF'],
    ['U6B',dualAmp,'ampB','HIGH_HP','HIGH_MIX','HIGH_MIX'],
   ],
  };
  mix.notes=['The summing resistors set the nominal mix: LOW +5 dB, MID -14 dB, HIGH -12 dB.',
             'The output amplifier clips if the sum exceeds its available headroom.'];
  mix.rows.splice(0,8,
   ['R_SL','47.5 kOhm 1%','r','LP_LO','SUM_PLUS'],
   ['R_SM','422 kOhm 1%','r','MID_MIX','SUM_PLUS'],
   ['R_SH','340 kOhm 1%','r','HIGH_MIX','SUM_PLUS'],
   ['U5B',dualAmp,'ampB','SUM_PLUS','SUM_OUT','SUM_MINUS'],
   ['R_SG','100 kOhm 1%','r','SUM_MINUS','VREF'],
   ['R_SF','124 kOhm 1%','r','SUM_MINUS','SUM_OUT']);
  pages.splice(3,0,high,filters);
  return [...pages,...powerPages(['U1','U2','U3','U4','U5','U6'],true),caseWiring];
 }
 function drawRow(page,row,x,y){
  const [ref,value,kind,...nets]=row;
  const {line,path,box,txt}=page,symbol=(a,b,c,d)=>line(x+a,y+b,x+c,y+d,'SYMBOL');
  function net(name,terminal,offset,edge,right){
   const start=right?x+edge:x-147,end=right?x+147:x-edge;
   line(start,y+offset,end,y+offset);
   txt(right?x+154:x-280,y+offset+5,name,16);
   if(terminal)txt(right?x+edge+7:x-103,y+offset-6,terminal,12);
  }
  const pins=terminals[kind];
  txt(x-123,y-37,ref+'  '+value,17,'TITLE');
  if(kind==='fet'){
   net(nets[0],pins[0],0,24,false);
   net(nets[1],pins[1],17,27,true);
   net(nets[2],pins[2],-17,27,true);
   symbol(2,-17,2,17);symbol(2,-17,27,-17);symbol(2,17,27,17);
   symbol(-24,0,-1,0);path([[x-8,y-4],[x-1,y],[x-8,y+4]],'SYMBOL');
  }else if(kind==='ampA'||kind==='ampB'){
   net(nets[0],pins[0],-13,25,false);
   net(nets[1],pins[1],0,24,true);
   net(nets[2],pins[2],13,25,false);
   path([[x-25,y-24],[x-25,y+24],[x+24,y],[x-25,y-24]],'SYMBOL');
  }else if(kind==='switch'){
   net(nets[0],pins[0],-13,22,false);
   net(nets[1],pins[1],13,22,false);
   net(nets[2],pins[2],0,22,true);
   page.dot(x-22,y-13);page.dot(x-22,y+13);page.dot(x+22,y);
   symbol(22,0,-18,-12);
  }else{
   const naming=kind==='r'||kind==='cap'?['','']:pins;
   net(nets[0],naming[0],0,23,false);
   net(nets[1],naming[1],0,23,true);
   if(kind==='r'||kind==='pot'){
    box(x-19,y-6,38,12);
    symbol(-23,0,-19,0);symbol(19,0,23,0);
    if(kind==='pot'){
     path([[x,y+8],[x,y+21],[x+23,y+21]],'SYMBOL');
     path([[x-5,y+13],[x,y+8],[x+5,y+13]],'SYMBOL');
     net(nets[2],pins[2],21,23,true);
    }
   }else if(kind==='cap'||kind==='cap+'){
    symbol(-23,0,-4,0);symbol(4,0,23,0);
    symbol(-4,-11,-4,11);symbol(4,-11,4,11);
   }else if(kind==='diode'||kind==='led'){
    symbol(-23,0,-8,0);symbol(8,0,23,0);symbol(8,-9,8,9);
    path([[x-8,y-8],[x+7,y],[x-8,y+8],[x-8,y-8]],'SYMBOL');
    if(kind==='led'){
     for(const dx of [-10,0]){
      symbol(dx,-13,dx+6,-19);symbol(dx+2,-18,dx+6,-19);symbol(dx+5,-15,dx+6,-19);
     }
    }
   }else{
    box(x-23,y-13,46,nets.length===3?43:26);
    if(nets.length===3)net(nets[2],pins[2],21,23,true);
   }
  }
 }

 // Conventional schematics for nodes that are easiest to trace with continuous wiring.
 // The neighboring terminal sheets give the same connections one component at a time.
 function foldedFilter(drawing){
  const page=drawing.sheet('Auto wah / Bridged-T filter schematic');
  page.tab='ワウ回路図';
  const {line,path,txt,dot,box}=page;
  const wire=(...points)=>path(points);
  function resistor(x,y,text,vertical=false){
   if(vertical){
    box(x-6,y-19,12,38);
    txt(x+13,y+4,text,16);
   }else{
    box(x-19,y-6,38,12);
    txt(x-35,y-16,text,16);
   }
  }
  function capacitor(x,y,text,vertical=false){
   if(vertical){
    line(x-11,y-4,x+11,y-4,'SYMBOL');line(x-11,y+4,x+11,y+4,'SYMBOL');
    txt(x+18,y+5,text,16);
   }else{
    line(x-4,y-11,x-4,y+11,'SYMBOL');line(x+4,y-11,x+4,y+11,'SYMBOL');
    txt(x-42,y-17,text,16);
   }
  }
  txt(30,75,'Follow MIX_A and MIX_B to Input buffer and MIX. Follow WAH_GATE to Detector.',16);
  txt(50,243,'MIX_A',17);wire([50,255],[160,255]);resistor(179,255,'R4 470 kOhm');
  wire([198,255],[320,255],[320,285],[540,285]);dot(320,255);
  wire([320,255],[320,139],[474,139]);resistor(493,139,'R8 470 kOhm');
  wire([512,139],[716,139],[716,267]);dot(716,267);
  wire([320,285],[320,363],[403,363]);dot(320,285);capacitor(407,363,'C5 4.7 nF');
  wire([411,363],[604,363]);capacitor(608,363,'C6 4.7 nF');wire([612,363],[716,363],[716,267]);dot(484,363);
  path([[540,230],[540,304],[612,267],[540,230]],'SYMBOL');
  txt(548,252,'+',17);txt(548,290,'-',17);txt(526,245,'3',12);txt(526,282,'2',12);txt(623,259,'1',12);
  txt(550,221,'U1A NJM4558D',17);
  txt(417,242,'VREF',17);wire([417,250],[540,250]);wire([612,267],[779,267]);dot(716,267);
  capacitor(783,267,'C2 1 uF');txt(769,288,'+',16);wire([787,267],[843,267]);resistor(862,267,'R2 4.7 kOhm');
  wire([881,267],[1130,267]);txt(1065,251,'FX_OUT',17);
  dot(914,267);dot(1036,267);
  wire([914,267],[914,335]);resistor(914,354,'',true);txt(775,359,'R7 470 kOhm',16);wire([914,373],[914,420],[1036,420],[1036,358]);
  wire([1036,267],[1036,350]);capacitor(1036,354,'C4 1 nF',true);txt(1010,443,'GND',17);
  txt(50,407,'MIX_B',17);wire([50,420],[160,420]);resistor(179,420,'R10 47 kOhm');
  wire([198,420],[484,420],[484,363]);dot(352,420);dot(484,420);
  wire([352,420],[352,466]);resistor(352,485,'R11 1 MOhm',true);wire([352,504],[352,553],[484,553],[484,526]);
  wire([484,420],[484,473]);path([[484,473],[471,473],[471,526],[484,526]],'SYMBOL');
  path([[531,500],[481,500],[487,496]],'SYMBOL');line(481,500,487,504,'SYMBOL');
  wire([531,500],[645,500]);txt(652,505,'WAH_GATE (2 G)',16);
  txt(494,474,'3 D',13);txt(494,528,'1 S',13);txt(570,480,'Q2 2SK30ATM-GR',16);
  txt(463,579,'VREF',17);
  txt(30,624,'U1 pin 8 = VCC, pin 4 = GND. Q2 pins: 1 source, 2 gate, 3 drain.',15);
  return page;
 }
 function detectorSchematic(drawing){
  const page=drawing.sheet('Auto wah / Detector and DEPTH schematic');
  page.tab='ワウ検出回路図';
  const {line,path,box,dot,txt}=page;
  const wire=(...points)=>path(points);
  function resistor(x,y,label,vertical=false){
   if(vertical){box(x-6,y-17,12,34);txt(x+11,y+5,label,15);}
   else{box(x-19,y-6,38,12);txt(x-24,y-16,label,15);}
  }
  function capacitor(x,y,label,vertical=false,polar=false){
   if(vertical){
    line(x-10,y-4,x+10,y-4,'SYMBOL');line(x-10,y+4,x+10,y+4,'SYMBOL');
    txt(x+12,y+16,label,15);
    if(polar)txt(x+11,y-12,'+',15);
   }else{
    line(x-4,y-10,x-4,y+10,'SYMBOL');line(x+4,y-10,x+4,y+10,'SYMBOL');
    txt(x-28,y-17,label,15);
    if(polar)txt(x-18,y+21,'+',15);
   }
  }
  function diode(x,y,label,vertical=false){
   if(vertical){
    path([[x-8,y+9],[x,y-8],[x+8,y+9],[x-8,y+9]],'SYMBOL');line(x-9,y-9,x+9,y-9,'SYMBOL');
    txt(x+15,y+5,label,15);
   }else{
    path([[x-9,y-8],[x+8,y],[x-9,y+8],[x-9,y-8]],'SYMBOL');line(x+9,y-9,x+9,y+9,'SYMBOL');
    txt(x-32,y-18,label,15);
   }
  }
  txt(30,69,'U1 pin 8 = VCC, pin 4 = GND. DEPTH wiper connects to Q2 pin 2 (gate).',16);
  txt(33,269,'BUF_AC',17);wire([33,245],[107,245]);resistor(126,245,'R15 1 kOhm');wire([145,245],[428,245]);
  path([[428,226],[428,310],[513,268],[428,226]],'SYMBOL');txt(439,250,'+',17);txt(439,295,'-',17);
  txt(411,242,'5',12);txt(411,287,'6',12);txt(524,260,'7',12);txt(454,223,'U1B NJM4558D',16);
  wire([428,290],[278,290],[278,140],[375,140]);dot(278,290);
  resistor(394,140,'R12 4.7 kOhm');wire([413,140],[471,140]);resistor(490,140,'');txt(464,109,'VR2 100 kOhm A',15);
  wire([509,140],[554,140],[554,268]);dot(554,268);
  path([[490,162],[490,147],[486,153]],'SYMBOL');line(490,147,494,153,'SYMBOL');
  wire([490,162],[459,162],[459,140]);dot(459,140);
  wire([278,198],[403,198]);capacitor(407,198,'C7 1 nF');wire([411,198],[554,198]);dot(278,198);dot(554,198);
  wire([278,290],[278,364]);resistor(278,381,'R17 1 kOhm',true);
  wire([278,398],[278,437]);capacitor(278,441,'C11 1 uF',true,true);wire([278,445],[278,541]);txt(256,567,'GND',17);
  wire([513,268],[616,268]);resistor(635,268,'R14 1 kOhm');wire([654,268],[737,268]);capacitor(741,268,'C9 10 uF',false,true);
  wire([745,268],[846,268]);diode(855,268,'D1 1S2076A');wire([864,268],[1100,268]);dot(790,268);
  wire([790,268],[790,381]);diode(790,390,'D2 1S2076A',true);wire([790,399],[790,541],[1100,541],[1100,426]);
  dot(941,268);wire([941,268],[941,386]);capacitor(941,390,'C10 10 uF',true,true);wire([941,394],[941,541]);dot(941,541);
  dot(1100,268);wire([1100,268],[1100,392]);resistor(1100,409,'',true);txt(1109,405,'R16',15);txt(1109,424,'22 kOhm',15);
  txt(954,568,'GND',17);
  txt(656,162,'VREF',17);wire([656,140],[700,140]);resistor(719,140,'R13 47 kOhm');wire([738,140],[825,140]);
  resistor(844,140,'VR3 50 kOhm B / DEPTH');wire([863,140],[1100,140],[1100,268]);
  path([[844,163],[844,147],[840,153]],'SYMBOL');line(844,147,848,153,'SYMBOL');
  wire([844,163],[844,189],[1070,189]);txt(940,179,'WAH_GATE',16);
  txt(806,155,'1',12);txt(870,155,'3',12);txt(850,176,'2 W',12);
  txt(30,626,'D1/D2 cathodes are shown by bars. The + marks identify polarized capacitor leads.',15);
  return page;
 }
 function gainSchematic(drawing,type,sections){
  const stage=sections.find(section=>section.tab==='増幅・帰還');
  if(!stage)return null;
  const page=drawing.sheet(hardwareNames[type][1]+' / Gain and clipping schematic');
  page.tab='増幅・クリップ図';
  const {line,box,path,txt,dot}=page;
  const wire=(...points)=>path(points);
  const tag=(x,y,t)=>txt(x,y,t,17);
  const part=(ref)=>stage.rows.find(row=>row[0]===ref)?.[1];
  function resistance(x,y,label,vertical=false){
   if(vertical){box(x-6,y-19,12,38);txt(x+13,y+5,label,15);}
   else{box(x-19,y-6,38,12);txt(x-37,y-15,label,15);}
  }
  function capacitance(x,y,label,vertical=false){
   if(vertical){line(x-10,y-4,x+10,y-4,'SYMBOL');line(x-10,y+4,x+10,y+4,'SYMBOL');txt(x+13,y+5,label,15);}
   else{line(x-4,y-10,x-4,y+10,'SYMBOL');line(x+4,y-10,x+4,y+10,'SYMBOL');txt(x-32,y-15,label,15);}
  }
  function arrow(x,y){
   path([[x,y+23],[x,y+7],[x-4,y+13]],'SYMBOL');line(x,y+7,x+4,y+13,'SYMBOL');
  }
  function diode(x,y,direction,name){
   path([[x-9*direction,y-8],[x+7*direction,y],[x-9*direction,y+8],[x-9*direction,y-8]],'SYMBOL');
   line(x+9*direction,y-10,x+9*direction,y+10,'SYMBOL');txt(x-44,y-17,name,14);
  }
  tag(34,251,'SIG_IN');wire([34,263],[480,263]);wire([480,309],[273,309]);
  path([[480,240],[480,334],[566,287],[480,240]],'SYMBOL');
  tag(490,269,'+');tag(490,314,'-');txt(464,260,'3',12);txt(464,305,'2',12);txt(576,280,'1',12);
  tag(512,227,'U1A NJM4558D');wire([566,287],[776,287]);dot(690,287);
  wire([273,309],[273,183],[439,183]);dot(273,309);
  if(type==='ts9'){
   resistance(458,183,'RF1 51 kOhm');wire([477,183],[547,183]);
   resistance(566,183,'VR_DRIVE 500 kOhm');arrow(566,183);
   wire([566,206],[530,206],[530,183]);dot(530,183);wire([585,183],[690,183],[690,287]);
  }else if(type==='rat'){
   resistance(458,183,'VR_DRIVE 100 kOhm');arrow(458,183);
   wire([458,206],[407,206],[407,183]);dot(407,183);wire([477,183],[690,183],[690,287]);
  }else{
   resistance(458,183,'RF1 '+part('RF1'));wire([477,183],[690,183],[690,287]);
  }
  if(part('CF1')){
   wire([273,183],[273,107],[454,107]);capacitance(458,107,'CF1 '+part('CF1'));
   wire([462,107],[690,107],[690,183]);dot(273,183);dot(690,183);
  }
  wire([273,309],[160,309],[160,376]);resistance(160,395,'RG1 '+part('RG1'),true);
  wire([160,414],[160,467]);capacitance(160,471,'CG1 '+part('CG1'),true);wire([160,475],[160,535]);
  tag(140,560,'VREF');
  if(type==='rat'){
   dot(220,309);wire([220,309],[220,421],[339,421],[339,451]);resistance(339,470,'RG2 '+part('RG2'),true);
   wire([339,489],[339,517]);capacitance(339,521,'CG2 '+part('CG2'),true);wire([339,525],[339,550]);
   tag(322,575,'VREF');
  }
  if(type==='feedback'||type==='ts9'){
   wire([273,309],[273,497],[442,497]);diode(451,497,-1,'D_CLIPA 1N4148');
   wire([460,497],[690,497],[690,287]);
   wire([273,497],[273,570],[442,570]);diode(451,570,1,'D_CLIPB 1N4148');
   wire([460,570],[690,570],[690,497]);dot(273,497);dot(690,497);
  }
  tag(716,272,'AMP_OUT');
  if(type==='post'||type==='rat'){
   wire([776,287],[837,287]);resistance(856,287,'R_CLIP '+(type==='rat'?'1':'4.7')+' kOhm');
   wire([875,287],[1060,287]);tag(1030,267,'CLIP');dot(940,287);
   wire([940,287],[940,394],[986,394]);diode(995,394,1,'D_CLIPA 1N4148');
   wire([1004,394],[1116,394],[1116,526]);
   wire([940,394],[940,473],[986,473]);diode(995,473,-1,'D_CLIPB 1N4148');
   wire([1004,473],[1116,473]);dot(940,394);dot(1116,473);tag(1090,550,'VREF');
  }
  txt(30,626,'Connector names and component refs match the terminal sheets. U1 pin 8 = VCC, pin 4 = GND.',15);
  return page;
 }
 const wired=typeof module==='object'?require('./wired-schematic'):WiredSchematic;
 function create(drawing,version,type='wah'){
  const reference=type==='wah';
  const pagesData=reference?wahPages:type==='multi-lead'?midLeadPages():type==='multi'?multiPages():type==='sd1'?sdPages():type==='xdrive'?xDrivePages():singlePages(type);
  const [name,title]=hardwareNames[type];
  const parts=[],pages=[];
  for(const [index,section] of pagesData.entries()){
   const sheetNumber=index+1+(type==='wah'?2:['passive','multi','multi-lead','sd1','xdrive'].includes(type)?0:1);
   const page=drawing.sheet(title+' / DIY 9 V / '+sheetNumber+'  '+section.title);
   page.tab=section.tab;
   page.txt(30,76,'Connect every matching net label. NC = leave open. GND and VREF are different nets.',17);
   const split=Math.ceil(section.rows.length/2);
   section.rows.forEach((row,i)=>{
    drawRow(page,row,i<split?311:911,144+(i%split)*75);
    const [ref,value,kind,...nets]=row;
    parts.push({ref,value,scope:String(sheetNumber),role:section.title,details:nets.map((net,j)=>terminals[kind][j]+' = '+net).join(' / ')});
   });
   section.notes?.forEach((note,i)=>page.txt(30,568+i*23,note,16));
   page.txt(30,631,reference?'Q-Tripper topology (K&R, DIY reference)  |  '+source:'Diode Circuit Lab / 9 V through-hole prototype / Bench test pending',13);
   pages.push(page);
  }
  if(reference)pages.unshift(foldedFilter(drawing),detectorSchematic(drawing));
  else if(type!=='sd1'){
   const schematic=gainSchematic(drawing,type,pagesData);
   if(schematic)pages.unshift(schematic);
  }
  const wiring=()=>wired.create(drawing,title,type,pagesData.flatMap(section=>section.rows),terminals);
  return {pages,parts,wiring,width:drawing.width,height:drawing.height,version,name,type,label:'DIY wiring reference / Bench test pending'};
 }
 return {create,source};
})();
if(typeof module==='object')module.exports=HardwareSchematic;
