// Factory sounds are assembled afresh so edits never mutate another sound or band.
const FactorySounds = (() => {
  const C = typeof module === 'object' ? require('./core') : DiodeCore;
  const families = {
    passive: ['ダイオード・クリッパー', [
      ['シリコン対称', '正負1本ずつ。波形の上下を同じように制限。', {}],
      ['ゲルマニウム', '小さい入力から柔らかく歪む。', {pair:'ge', drive:18}],
      ['片側LED', '片側の余裕を広げて非対称に歪ませる。', {pos:['red'], neg:['si'], drive:20}]
    ]],
    clean: ['クリーンブースト', [
      ['素直なブースト', '全帯域を軽く持ち上げる。', {}],
      ['トレブル', '低音を削り、弦の輪郭を強く出す。', {preTone:'hp',preR:10000,preC:47,rf:47000}],
      ['ウォーム', '高音を丸めて太い単音向きに。', {postTone:'lp',postR:10000,postC:15,rf:33000}]
    ]],
    od: ['帰還クリップOD', [
      ['標準', '対称の帰還クリップ。ピッキングの強弱を残す。', {}],
      ['ミッド押し', '低音を整理し、中域を強く歪ませる。', {cgNF:68,rf:150000,postTone:'lp',postC:6.8}],
      ['太い非対称', '片側を深くクリップ。強いピッキングのピークが増幅だけで飛び出さないよう、早めに歪み始めます。', {
        rg:2200,rf:120000,vfs:.35,cfPF:1000,postTone:'hp',postR:10000,postC:680,pos:['si','si'],neg:['ge']
      }]
    ]],
    ts9: ['TS-9風', [
      ['標準', '対称の帰還クリップ。低音の芯を残して中域を押し出す。', {}],
      ['軽いドライブ', '帰還抵抗を下げ、ピッキングの強弱を比較。', {rf:61000}],
      ['太めのリード', '帰還抵抗と接地側容量を増やし、低い弦も深く歪ませる。', {rf:351000,cgNF:100}]
    ]],
    sd1: ['SD-1風', [
      ['非対称ドライブ', '正負で1本と2本の帰還クリップと、SD-1風のトーン段。', {pos:['si','si'],neg:['si']}]
    ]],
    x100: ['X100風', [
      ['DIST', '増幅を強めてLEDクリップを深くしたモノラル試聴モデル。', {pair:'red'}],
      ['EDGE', '弱い入力では輪郭を残し、強いピッキングで歪むモノラル試聴モデル。', {pair:'red',rf:33000,xThreshold:.12}]
    ]],
    xdrive: ['LEDドライブ', [
      ['LEDドライブ', '低域と高域を整えて増幅し、赤色LEDでクリップ。共通キャビで出音を調整できます。', {pair:'red'}]
    ]],
    wah: ['オートワウ', [
      ['シリコン標準', '弾く強さでワウが開く。検出用ダイオードはシリコン。', {}],
      ['赤色LED', '同じ設定で検出用の2本だけをLEDに交換。強く弾いたときの反応を比較。', {pair:'red'}],
      ['ベース向けLED', '赤色LEDのままフィルターの容量を増やし、低い音域で動かす実験。', {pair:'red',wahCap:10}]
    ]],
    dist: ['後段クリップ・ディストーション', [
      ['標準', '330 kΩで増幅し、シリコン2本の後段クリップで歪ませます。', {rf:330000,cgNF:1000}],
      ['タイト', '増幅前に低音を削り、刻みの輪郭を出す。', {preTone:'hp',preC:82,rf:390000}],
      ['太いLED', 'LEDの広い振幅と高域カットを組み合わせる。', {pair:'red',rf:470000,postTone:'lp',postC:10}]
    ]],
    fuzz: ['ハイゲイン・ファズ風', [
      ['標準', '深い対称クリップで音を伸ばす。', {}],
      ['ざらつく非対称', '正側を開放し、負側だけを低い電圧で制限。', {pos:[],neg:['ge'],preTone:'hp',preC:100}],
      ['丸いファズ', '高音を大きく落とし、太い旋律向きに。', {pair:'ge',postTone:'lp',postC:22}]
    ]],
    sat: ['オペアンプ・サチュレーション', [
      ['標準', '増幅器が電源の振幅上限に当たる歪み。', {}],
      ['軽い飽和', '増幅量を下げ、強く弾いた音だけをつぶす。', {rf:100000}],
      ['鋭い飽和', '低音を削り、高い音を強く増幅。', {preTone:'hp',preC:47,rf:680000}]
    ]],
    rat: ['RAT風', [
      ['アタック', '試聴で選んだ33 kΩ。ピッキング直後の歪みを基準に。', {}],
      ['浅め', '4.7 kΩ。弦の強弱が残る軽い歪み。', {rf:4700}],
      ['クランチ', '12 kΩ。弦の輪郭と歪みを両立。', {rf:12000}],
      ['ディープ', '82 kΩ。強い圧縮感と長いサステイン。', {rf:82000}]
    ]],
    multi: ['3帯域ドライブ', [
      ['低音クリーン', '低域は原音、中域は帰還クリップ、高域は後段クリップ。', {}],
      ['中域リード', '中域は非対称の帰還クリップ。DRIVEは中域だけを調整し、低域の原音と高域の歪みを加えます。', {}, {hidden:true}],
      ['全帯域ドライブ', '低域はシリコン、中域は非対称、高域はLEDで歪ませて合成。', {}]
    ]]
  };
  function single(family, variation = {}) {
    const {pair='si',pos=[pair],neg=[pair],...values} = variation;
    return {...C.DEFAULTS,...C.PRESETS[family],...values,
      branches:{pos:pos.map(t=>C.part(t)),neg:neg.map(t=>C.part(t))}};
  }
  function create(family, index) {
    const variation = families[family][1][index][2];
    if (family !== 'multi') return single(family,variation);
    const settings = [
      [['clean',{bypass:true}],['od',{pair:'ge',rf:100000}],['dist',{pair:'red'}]],
      [['clean',{bypass:true,mixDb:5,driveMode:'fixed'}],['od',{rf:220000,rg:2700,cgNF:1800,cfPF:1000,mixDb:-14,pos:['si','si'],neg:['ge'],postTone:'hp',postC:39,driveMode:'linear100k'}],['dist',{rf:47000,cgNF:1000,mixDb:-12,preTone:'lp',preC:3.9,postTone:'hp',postC:10,driveMode:'fixed'}]],
      [['dist',{}],['dist',{pos:['ge','si'],neg:['si']}],['dist',{pair:'red'}]]
    ][index];
    const bands = settings.map(([family,values]) => ({
      mixDb:0,delayMs:0,bypass:false,mute:false,invert:false,limit:false,...single(family,values)
    }));
    return {bands,splitLo:index===1?500:250,splitHi:index===1?1600:2000};
  }
  return {families,create};
})();
if (typeof module === 'object') module.exports=FactorySounds;
