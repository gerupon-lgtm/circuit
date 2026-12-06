// Help is keyed to BUILD controls so identical words can have different explanations in context.
const BuildHelp = (() => {
  'use strict';
  const topics = {
    overview: ['回路全体', '上から下へ信号が進みます。枠を押すとその部分を編集でき、音更新で試聴に反映されます。'],
    source: ['入力音', '回路に通す演奏を決めます。同じ音源を繰り返すと、部品交換による違いを聴き取りやすくなります。'],
    route: ['信号の分岐', '同じ回路に全音域を通すか、低・中・高域を別々に加工するかを決めます。3帯域なら低音を残し、中域だけを強く歪ませられます。'],
    input: ['入力換算', '録音の振幅を回路内の電圧に換算します。同じ演奏でも、大きな電圧で入れるほどクリップしやすくなります。'],
    pre: ['前段RC', '抵抗とコンデンサで、歪み回路へ入る音域を整えます。低域を先に削ると、低音で回路を強く歪ませにくくなります。'],
    post: ['後段RC', '歪んだ後の周波数バランスを整えます。高域を削ると、歪みで増えた鋭い倍音が穏やかになります。'],
    layout: ['回路方式', '信号をどこで歪ませるかを決めます。帰還クリップと後段クリップを同じ演奏で比べると、波形の頭の丸まり方を比較できます。'],
    amp: ['増幅器', 'オペアンプが入力を増幅します。抵抗が同じでも、部品の帯域や電圧を変えられる速さによって、高い音への追従が変わります。'],
    power: ['電源', '電源は増幅器の出力が振れる範囲を決めます。電源を下げると、大きい音で出力が頭打ちになりやすくなります。'],
    feedback: ['帰還回路', '出力の一部を入力側に戻して増幅率を決めます。抵抗で増幅の強さを、コンデンサで強く増幅する音域を変えられます。'],
    sdTone:['SD-1風のトーン','前半のローパスと後半の帰還回路で高域を調整します。値を上げると高域が強くなります。'],
    xCompressor:['X100風のコンプレッサー','強く弾いたときの信号を歪み段の前で抑えます。圧縮開始は入力電圧の目安、アタックは効き始め、リリースは元の増幅に戻る速さです。'],
    tsFilter:['TSトーン','1 kΩとコンデンサで高域を落とし、次の増幅段で明るさを調整します。容量を大きくすると音が丸くなります。'],
    wahDetector:['感度と反応時間','検出アンプのRfを上げると小さな入力にも反応します。充電抵抗を増やすと開くのが遅くなり、放電抵抗を増やすと戻りがゆっくりになります。'],
    wahFilter:['ワウの音域とMIX','C5・C6の容量をそろえて大きくすると低い音域で動きます。MIXを上げると動く帯域を強調し、下げると低音を残します。'],
    wahPos:['D1・充電側','検出した電圧で保持コンデンサを充電します。LEDはシリコンより高い電圧で導通し、ワウの開き方が変わります。'],
    wahNeg:['D2・クランプ側','検出信号の負側を基準にそろえます。部品を替えると、次の正側のピークでD1に渡る電圧が変わります。'],
    ratFeedback:['2本の帰還枝','各枝は抵抗とコンデンサの直列です。容量を大きくすると、より低い音から増幅に効きます。RAT風では容量0でその枝を外します。'],
    ratFilter:['RAT FILTER','クリップの後で高音を落とします。抵抗または容量を大きくすると、ピックの擦れる高音が丸くなります。'],
    resistor: ['直列抵抗 R', 'ダイオードに流れ込む電流を制限します。同じ強い入力でRを大きくすると、物理近似では電流が減り、導通時の出力電圧も変わります。'],
    pos: ['正方向のダイオード', '波形の正側を制限する枝です。ここだけ部品を足すと、正側と負側で歪み始める電圧に差をつけられます。'],
    neg: ['負方向のダイオード', '波形の負側を制限する枝です。正側と異なる型番にすると、上下の形が非対称になり、偶数倍音も変わります。'],
    mix: ['合成前の調整', '選んだ帯域の音を、他の帯域へ足す前に調整します。ひとつの帯域をミュートすると、その帯域が担っていた音を聴き分けられます。'],
    sum: ['3帯域の合成', '加工後の低域・中域・高域を足し合わせます。低域だけをバイパスすれば、低音の芯を残して中高域を歪ませられます。'],
    output: ['出力とペダル', '回路を通った音をペダルのツマミで仕上げます。3帯域では最後のTONEとLEVELが合成後の音にかかります。'],
    kind: ['内蔵音源', '正弦波には元から倍音がないので、回路で加わった倍音を見つけやすくなります。ピッキングへの反応は実録ギター、打鍵の強弱はクラビで聴き比べられます。'],
    demoFreq: ['基準音', '検証音の高さをHzで指定します。正弦波を440 Hzから880 Hzにすると、1オクターブ上で同じ回路を試せます。'],
    demoAmp: ['入力振幅', 'デジタル録音で表せる基準の振幅を1として、検証音の大きさを決めます。値を上げると同じ回路でも歪み始めやすくなります。'],
    demoDynamics: ['強弱', 'クラビ演奏で、弱く弾いた音と強く弾いた音の差を決めます。大きくすると、強い打鍵だけが歪む設定を探しやすくなります。'],
    demo: ['音源を適用', '選んだギター録音を読み込むか、指定した条件で検証音を生成します。条件を一つずつ変えれば、その違いを同じ回路で聴けます。'],
    file: ['WAV読み込み', '自分の録音を実験の入力にします。同じギターのフレーズを使うと、回路を替えても弾き方をそろえて比較できます。'],
    splitLo: ['低域境界', '低域と中域を分ける目安の周波数です。上げると、低域側の回路が受け持つ範囲が広がります。'],
    splitHi: ['高域境界', '中域と高域の境目です。下げると、高域側の回路により低い音から入るようになります。'],
    bandSelect: ['編集する帯域', '3帯域のうち、どの回路の部品を編集するか選びます。「中域」でダイオードを替えると、中域の回路だけが変わります。'],
    bandDriveMode: ['DRIVE連動', '固定はDRIVEで増幅を変えません。100 kΩ B可変は中央のRfを基準に、可変抵抗で前後50 kΩの範囲を調整します。'],
    bandMix: ['合成レベル', '選んだ帯域をどれだけ混ぜるか決めます。0 dBが等倍で、値を下げるとその帯域の音が小さくなります。'],
    bandDelay: ['遅延', '選んだ帯域だけを少し遅らせて合成します。境界付近では隣の帯域と重なるタイミングがずれ、強め合い方が変わります。'],
    bandBypass: ['歪み回路バイパス', '選んだ帯域を加工前の音で合成に渡します。低域をオンにすると、低音の元の形を残して他の帯域を歪ませられます。'],
    bandMute: ['ミュート', '選んだ帯域の音を合成から外します。オンとオフを切り替えると、その帯域が全体の音色にどれだけ効いていたか分かります。'],
    bandInvert: ['極性反転', '選んだ帯域の波形の上下を入れ替えます。隣の帯域と重なる音が打ち消し合い、境界付近の音量が変わることがあります。'],
    bandLimit: ['元帯域に再制限', '歪ませた後でもう一度、その帯域のフィルターに通します。オンにすると、歪みで元の帯域の外に生まれた倍音が弱まります。'],
    preset: ['回路プリセット', '回路方式と基準の抵抗値などをまとめて選びます。部品交換の前に「オーバードライブ風」を選ぶと、帰還クリップの構成から試せます。'],
    diode: ['ダイオード一括設定', '正負の枝を選んだ型番1本ずつにそろえます。左右対称の条件を作ってから片側だけ交換すると、違いを追いやすくなります。'],
    rg: ['接地側抵抗 Rg', 'Rfと組み合わせて増幅率を決めます。Rfが同じならRgを小さくするほど、ダイオードが導通する前の増幅率が上がります。'],
    rf: ['帰還抵抗 Rf', '増幅器の出力を入力側に戻す抵抗です。Rgを固定してRfを大きくすると増幅率が上がり、小さな入力でも歪みやすくなります。'],
    supplyMode: ['電源方式', '単電源は電源の中点、両電源は0 Vを信号の中心にします。このモデルでは総電圧と出力余裕が同じなら、音の振幅範囲も同じです。'],
    supply: ['総電源電圧', 'プラス端とマイナス端の間の電圧です。9 Vから5 Vに下げると増幅器の振れる幅が狭まり、大きな入力で飽和しやすくなります。'],
    headroom: ['出力余裕', '出力が各電源端にどこまで近づけるかを仮定します。9 V単電源で両端に2 Vずつ残すと、中点から振れる幅は±2.5 Vです。'],
    gbw: ['利得帯域幅 GBW', '高い増幅率を保ったまま、どのくらい高い周波数まで追えるかに関わります。同じ増幅率なら、大きい値ほど高域まで追従しやすくなります。'],
    slew: ['スルーレート', '出力電圧が1マイクロ秒で変われる最大幅です。小さくすると、大振幅で高い音の急な変化に追いつきにくくなります。'],
    a0db: ['開ループ利得 A0', '出力を入力に戻す前の、増幅器自身の増幅率です。値を大きくすると、低い周波数での実際の利得が抵抗比で決まる値に近づきます。'],
    cfPF: ['帰還コンデンサ Cf', '高い音ほど帰還抵抗を迂回して戻るため、高域の増幅を抑えます。Rfが同じなら、容量を大きくするほど低い周波数から効きます。'],
    cgNF: ['接地側コンデンサ Cg', 'Rgと直列に入れ、低い音の増幅を抑えます。容量を大きくすると低域まで増幅しやすくなり、0にすると通常回路では直結、RAT風ではこの枝を外します。'],
    vfs: ['入力換算 V/FS', 'デジタル振幅1を回路の何Vに対応させるかを決めます。0.1から1 V/FSにすると、同じ録音が10倍の電圧で回路に入ります。'],
    drive: ['入力ドライブ', '回路へ入れる直前の信号を増減します。約+6 dBで入力電圧は約2倍になり、同じ部品でもクリップしやすくなります。'],
    os: ['オーバーサンプリング', '歪みの計算だけを細かい時間刻みで行います。4×や8×は高域の折り返しを抑え、1×は操作後の再計算を早くします。'],
    type: ['ダイオードの型番', 'この1本の特性を交換します。1N4148を赤色LEDに替えると、このモデルでは同じ電流を流すのに必要な順方向電圧が高くなります。'],
    series: ['直列の本数', '同じ枝の素子には同じ電流が流れ、各素子の電圧が足し合わさります。1本足すとその向きで歪み始める電圧が上がり、0本なら枝は開放になります。'],
    vf: ['固定しきい値 Vf', '通常のAで、そのダイオードが波形を制限し始める電圧です。値を上げると、その向きでより大きな信号まで通します。'],
    isNa: ['飽和電流 Is', '物理近似Bで電流と電圧の関係を決める係数です。他が同じなら、Isを大きくすると同じ順方向電圧でより多くの電流が流れます。'],
    n: ['理想係数 n', '物理近似Bでダイオードの電圧と電流の曲線を形作る係数です。他が同じなら、nを大きくすると同じ順方向電流に必要な電圧が高くなります。'],
    rs: ['素子の直列抵抗 Rs', '物理近似Bで、素子の内部にも抵抗があるとして計算します。値を大きくすると、大きい電流ほど追加の電圧降下が目立ちます。'],
    preR: ['前段の抵抗 R', '歪ませる前のフィルターの境界を決めます。容量が同じなら抵抗を2倍にすると境界は半分の周波数に下がります。'],
    preC: ['前段の容量 C', '歪み回路に入る音の周波数バランスを決めます。高域カットで容量を大きくすると、より低い周波数から抑えて歪み回路に渡します。'],
    postR: ['後段の抵抗 R', '歪ませた後のフィルターの境界を決めます。容量が同じなら抵抗を2倍にすると境界は半分になり、削る帯域が変わります。'],
    postC: ['後段の容量 C', '歪みで生じた倍音をどこまで残すか調整します。高域カットで容量を大きくすると、より低い周波数から高域を抑えます。'],
    levelCurve: ['LEVELのカーブ','Bは半回転で出力50%、Aは半回転で約10%になる近似です。Aにすると音量の小さい側を細かく調整できます。'],
    levelPot: ['LEVEL可変抵抗','直列抵抗と組み合わせて出力を分けます。同じ直列抵抗なら、可変抵抗を大きくすると最大出力が上がります。'],
    levelSeries: ['手前の直列抵抗','歪み・TONEの後、LEVELの手前に入れる抵抗です。大きくすると歪みの形を保ったまま最大出力が下がり、同音量の位置が右へ移ります。'],
    buildLevel: ['現在のLEVEL','0が無音、10が最大です。選んだ音源の平均音量がバイパスとそろう位置を表示し、その位置で試聴できます。'],
    pedalLink: ['ペダルつまみの適用', 'PLAYのDRIVE・TONE・LEVELを計算に含めます。オフにすると、BUILDで組んだ回路そのものの音と比較できます。'],
    pedalToneC: ['ペダルのTONE容量', 'PLAYのTONEは出力にかかる高域カットです。ツマミを下げた状態で容量を大きくすると、より低い周波数から高域が落ちます。'],
    pedalToneR: ['TONEの最大抵抗', 'TONEを絞ったときの抵抗値を決めます。大きくすると深く高域を削れるようになり、TONE最大ではこの回路を通りません。'],
    model: ['モデルの根拠', '部品資料から読み取った電圧とBの近似計算を同じ電流で比べます。値の差を見ると、近似がどの範囲で合っているか判断できます。'],
    compare: ['原音・A・Bの試聴', '同じ演奏位置で切り替えて音色を比べます。通常のAは固定しきい値、Bは電流に応じて電圧が変わる部品モデルです。'],
    pinA: ['現在のBをAに固定', '部品交換前のBの条件を比較用に記録します。そのあと片側だけLEDに替えれば、AとBで交換前後を聴き比べられます。'],
    clearA: ['Aの固定を解除', '基準に記録した回路を解除します。Aが固定しきい値に戻り、同じ部品で計算方法の違いを比べられます。'],
    loop: ['ループ', '演奏の最後から先頭へ戻って再生を続けます。同じフレーズを何度も聴きながら設定を試すときに使えます。'],
    match: ['RMS音量合わせ', '全区間の平均的な音の強さを使って試聴音量をそろえます。オンにすると音量差に惑わされにくくなり、書き出すWAVの音量は変わりません。'],
    seek: ['再生位置', '演奏の聴きたい場所に移動します。強い打鍵の直前に合わせて、同じ場所で原音・A・Bを比較できます。'],
    metrics: ['全区間の測定値', '選んだ瞬間ではなく、演奏全体の値を比較します。ピークは一番大きな振幅、RMSは全体の平均的な強さの目安です。'],
    transfer: ['静的入出力特性', '入力電圧に対する出力電圧を表します。曲線の傾きが寝ていく部分では、入力を増しても出力が伸びにくくなります。'],
    iv: ['ダイオードのI–V特性', '正負の枝それぞれで、電流を流すのに必要な電圧を示します。同じ電流で電圧を比べると型番や本数の違いが見えます。'],
    wave: ['波形', '横軸は時間、縦軸は振幅です。同じ強い音で山の先端が平らになるほど、その区間でのクリップを見つけやすくなります。'],
    position: ['分析開始位置', '波形や倍音を調べ始める時刻を指定します。打鍵直後と余韻で位置を変えると、弾く強さに対する歪みの違いが見えます。'],
    fromSeek: ['再生位置へ', 'いま聴いている位置を分析の開始位置に移します。気になった音で一時停止して押すと、その付近の波形を確認できます。'],
    channel: ['表示チャンネル', '分析する左右のチャンネルを選びます。ステレオ素材なら同じ時刻のLとRを切り替えて差を見られます。'],
    span: ['波形幅', '画面に表示する時間の長さです。短くすると一つの波の形が、長くすると音の立ち上がりや減衰が見やすくなります。'],
    f0: ['基音 f0', '倍音の基準にする音の高さです。440 Hzの正弦波なら440 Hzに合わせると、880 Hz、1320 Hzなどの成分を追えます。'],
    fftN: ['FFT窓', '周波数を調べるために切り取るサンプル数です。大きくすると近い周波数を見分けやすく、小さくすると短時間の変化を追いやすくなります。'],
    analyse: ['分析更新', '現在の開始位置・基音・窓の条件で分析表示を計算し直します。同じ加工音のまま、調べる場所や周波数を変えられます。'],
    spectrum: ['周波数スペクトル', '横軸は周波数、縦軸はその成分の強さです。正弦波を歪ませた後に新しい山が出れば、増えた倍音を確認できます。'],
    harmonics: ['倍音レベル', '指定した基音に対する各倍音の強さをdBcで比べます。正弦波なら、歪ませたときにどの次数が目立つかを追えます。'],
    exportLevel: ['保存レベル', 'AとBに共通の減衰をかけると、音量差を保ったまま大きすぎるピークを抑えられます。「回路換算値のまま」では減衰しません。'],
    outFormat: ['出力形式', '32-bit floatは基準の振幅を超えた値も保持できます。16-bit PCMは広く使えますが、範囲を超えた部分は頭打ちになります。'],
    save: ['WAVを保存', '音更新で計算したAまたはBを書き出します。聴き比べ用の音量補正は含まれず、保存レベルの設定が反映されます。'],
    saveReport: ['設定・検証JSON', '音色を作った部品の値と分析結果を記録します。WAVと一緒に残すと、どの条件で聴いた結果かを後で確かめられます。'],
    reset: ['初期値に戻す', '回路の設定を初期値に戻します。作った条件を記録したい場合は、先に設定・検証JSONを保存できます。']
  };
  const aliases = {
    xThreshold:'xCompressor',xAttack:'xCompressor',xRelease:'xCompressor',tsTone:'tsFilter',tsTaper:'tsFilter',tsCap:'tsFilter',wahAttack:'wahDetector',wahRelease:'wahDetector',wahHold:'wahDetector',wahCap:'wahFilter',wahMix:'wahFilter',
    ratR2:'ratFeedback', ratC2:'ratFeedback', ratFilterR:'ratFilter', ratFilterC:'ratFilter', routing:'route', topology:'layout', opamp:'amp', r:'resistor',
    preTone:'pre', postTone:'post', saveA:'save', saveB:'save'
  };
  const dialog = document.getElementById('buildHelpDialog');
  let opener;
  function helpButton(key) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'help-trigger';
    button.dataset.help = key;
    button.textContent = '?';
    button.setAttribute('aria-label', topics[key][0] + 'の解説');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);
    return button;
  }

  function wrap(node, className, key) {
    const group = document.createElement('div');
    group.className = className;
    node.before(group);
    group.append(node, helpButton(key));
    return group;
  }

  // The original label and control stay together when the block editor moves fields.
  function field(control, key) {
    const label = control.closest('label');
    if (!label) {
      wrap(control, 'help-action', key);
      return;
    }
    const group = wrap(label, 'help-field', key);
    if (control.type === 'checkbox' || control.tagName === 'BUTTON') {
      group.classList.add('help-inline');
      return;
    }
    const caption = document.createElement('span');
    caption.className = 'help-caption';
    for (const child of Array.from(label.childNodes)) {
      if (child !== control) caption.append(child);
    }
    label.prepend(caption);
  }

  const sharedFields = ['bandSelect','topology','preset'];
  function shared(enabled) {
    for (const id of sharedFields) {
      const control = document.getElementById(id);
      const label = control.closest('label');
      const group = label.parentElement;
      if (enabled && !group.classList.contains('help-field')) field(control, aliases[id] || id);
      if (!enabled && group.classList.contains('help-field')) {
        const caption = label.querySelector('.help-caption');
        if (caption) caption.replaceWith(...caption.childNodes);
        group.replaceWith(label);
      }
    }
  }

  function branches(area) {
    for (const control of area.querySelectorAll('[data-param]')) {
      field(control, control.dataset.param.split(':')[2]);
    }
    for (const row of area.querySelectorAll('.branch-row')) row.append(helpButton('type'));
    for (const label of area.querySelectorAll('.branch-title')) label.append(helpButton('series'));
  }

  function mapButton(node) {
    const group = wrap(node, 'help-map', node.dataset.block);
    if (node.classList.contains('map-bus')) group.classList.add('help-bus');
    return group;
  }

  function setup() {
    const bench = document.getElementById('benchGrid');
    const benchNote = document.getElementById('benchNote');
    for (const node of [...bench.querySelectorAll('input[id], select[id], button[id]'), ...benchNote.querySelectorAll('input[id],select[id]')]) {
      const key = aliases[node.id] || node.id;
      if (topics[key] && !sharedFields.includes(node.id)) field(node,key);
    }
    for (const [selector,key] of [
      ['#buildOverview h2','overview'], ['#mapSum','sum'],
      ['#partSource','model'], ['#refInfo','compare'], ['#metrics','metrics'],
      ['#transfer','transfer'], ['#iv','iv'], ['#wave','wave'],
      ['#spectrum','spectrum'], ['#harmonics','harmonics']
    ]) {
      const item = document.querySelector(selector);
      const heading = item.closest('section').querySelector('h2');
      const target = key==='model' || key==='compare' || key==='wave' ? heading :
        key==='metrics' ? item.closest('.tablewrap') :
        key==='transfer' || key==='iv' ? item.parentElement.querySelector('h3') :
        key==='harmonics' ? item.previousElementSibling : item;
      const button = helpButton(key);
      if (['metrics','spectrum'].includes(key)) {
        const label = document.createElement('div');
        label.className = 'help-plot-title';
        label.textContent = topics[key][0];
        label.append(button);
        target.before(label);
      } else target.append(button);
    }
    for (const button of document.querySelectorAll('#buildOverview .map-bus')) mapButton(button);
  }

  function position() {
    if (!dialog.open || !opener) return;
    const anchor = opener.getBoundingClientRect();
    const box = dialog.getBoundingClientRect();
    const gap = 8;
    const clamp = (value, max) => Math.max(gap, Math.min(value, max-gap));
    const top = anchor.bottom+gap+box.height <= window.innerHeight
      ? anchor.bottom+gap : anchor.top-gap-box.height;
    dialog.style.top = clamp(top, window.innerHeight-box.height) + 'px';
    dialog.style.left = clamp(anchor.right-box.width, window.innerWidth-box.width) + 'px';
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-help]');
    if (!button || dialog.open) return;
    opener = button;
    const [title, explanation] = topics[button.dataset.help];
    document.getElementById('buildHelpTitle').textContent = title;
    document.getElementById('buildHelpText').textContent = explanation;
    dialog.showModal();
    position();
  });
  const isOutside = event => {
    if (event.target !== dialog) return false;
    const box = dialog.getBoundingClientRect();
    return event.clientX < box.left || event.clientX >= box.right ||
      event.clientY < box.top || event.clientY >= box.bottom;
  };
  let outsidePress = false;
  dialog.addEventListener('pointerdown', event => {
    outsidePress = event.isPrimary && event.button === 0 && isOutside(event);
  });
  dialog.addEventListener('pointercancel', () => { outsidePress = false; });
  dialog.addEventListener('click', event => {
    if (outsidePress && isOutside(event)) dialog.close();
    outsidePress = false;
  });
  document.getElementById('buildHelpClose').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    outsidePress = false;
    if (opener?.isConnected) opener.focus({preventScroll:true});
    opener = null;
  });
  window.addEventListener('resize', position);
  return {setup, shared, branches, mapButton};
})();
