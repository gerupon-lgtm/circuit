# 開発・検証・公開の手引き

対象は v0.18.9（2026年12月6日）、キャッシュ識別子は `20261206-189` です。公開先は GitHub Pages の `main` ブランチ直下で、独自ドメインは [CNAME](../CNAME) で指定しています。[公開アプリ](https://circuit.sikumilab.com/?v=0.18.9)

音色定義は `sounds.js`、回路図とパーツリストの生成は `schematic.js`、製作用の配線図の配置は `wired-schematic.js`、PDF・DXF変換は `drawing-export.js` にあります。DXFはサクズのR12 ASCII形式に合わせ、回路図にはmmを指定します。線・文字・接続点を個別のレイヤーへ出します。サクズの現行インポーターはLINEを読み込み、TEXTとCIRCLEは読み飛ばします。[サクズ](https://github.com/gerupon-lgtm/sakuzu)

## 内蔵ギター録音

切り出し済みWAVと表示名・SPC使用の情報は `samples/` にあります。`build.py` はWAVヘッダから長さを読み、配信用HTMLに録音を埋め込みます。`node test-guitar-samples.js` で元のWAVとのバイト一致、ループの両端、オフラインの単体HTMLでのPLAY・BUILD操作を検証します。

| 表示名 | 元の録音 | 切り出し区間 | 内蔵SPC |
| --- | --- | --- | --- |
| ピッキングの輪郭 | 3本目 | 0.94〜10.35秒 | ブーストなし |
| 余韻 | 1本目 | 14.38〜19.94秒 | ブーストなし |
| 音の切れ | 2本目 | 1.67〜5.20秒 | 中域をブースト |

録音は48 kHzから32 kHzへ帯域制限付きで変換しました。3本目は左右の最大差が0.00000024未満だったため平均してモノラルにしています。ピークのはみ出しを防ぐため、全クリップに共通で−0.25 dBを適用し、先頭6 ms・末尾24 msに短いフェードをかけて16 bit PCMに変換しています。フレーズ間の音量差は保持しています。

## 手元で動かす

配信する `index.html` は、画面のひな形に回路計算・操作・更新処理のJavaScriptを埋め込んだファイルです。編集後はリポジトリ直下で次を実行します。ビルドにはPython 3を使います。

```sh
python build.py
python -m http.server 8000 --bind 127.0.0.1
```

| 開き方 | 確認できること |
|---|---|
| [通常のPLAY](http://127.0.0.1:8000/) | 利用者と同じ起動経路。クラビ4.9秒とオーバードライブ風が初期状態。 |
| [BUILDから起動](http://127.0.0.1:8000/?view=bench) | 回路全体から編集を開始。直接起動時は単音の検証信号を使い、ペダル連動はオフ。 |
| [BUILDの全項目](http://127.0.0.1:8000/#bench-all) | 数値、分析、保存などの各パネルを一度に確認。 |

オフライン起動と更新確認には、HTTPSまたは自分の端末のループバックアドレス（上の `127.0.0.1`）から開きます。PCで起動したサーバーの `127.0.0.1` は、スマホからは参照できません。スマホでPWAの動作を見るには公開版のHTTPSを利用できます。

## 変更箇所の見つけ方

| 変更するもの | 主に見るファイル・処理 |
|---|---|
| 画面構成、筐体の大きさ、狭い画面の配置、版表示 | [index.template.html](../index.template.html)。生成済みの [index.html](../index.html) はビルド時に書き換わります。 |
| 部品の定数、プリセット、回路計算、内蔵演奏、WAVの入出力 | [core.js](../core.js)。ブラウザを起動せずにNode.jsで計算を検証できます。 |
| PLAY／BUILDの切り替え、回路図の編集、試聴 | [ui.js](../ui.js)。`bootPedal` が起動時の画面と初期音源を決め、`projectParams` が画面の値を計算用にまとめます。 |
| BUILDの項目解説 | [build-help.js](../build-help.js) に項目別の説明と開閉処理をまとめています。解説はビルド時にHTMLに埋め込まれ、オフラインでも使えます。 |
| ツマミを動かしたときの音 | [ui.js](../ui.js) の `applyPots` と `crossfadePlayback`。新しい音が用意できたら再生位置をそろえ、120 ms重ねて切り替えます。LEVELは再生ゲインを変更します。 |
| インストール情報とアイコン | [manifest.webmanifest](../manifest.webmanifest)、[192 px](../icon-192.png)、[512 px](../icon-512.png)。`id`・`start_url`・`scope` は `./` を使用。 |
| 更新の検出と画面表示／オフライン用の保存 | [pwa.js](../pwa.js) が新版を確認し、[sw.js](../sw.js) がHTML・マニフェスト・アイコンを版ごとに保存します。 |
| 配信用ファイルの生成／PWAの自動テスト | [build.py](../build.py) と [PWA regression](../.github/workflows/pwa.yml)。 |

## テストを実行する

`test-*.js` は個別に `node ファイル名` で実行します。計算系の8本はNode.jsの標準機能で実行できます。

| 確認するもの | テスト |
|---|---|
| 基本の入出力、増幅・クリップ、正負のダイオード枝、拡張回路 | [test-core.js](../test-core.js)、[test-amp.js](../test-amp.js)、[test-branches.js](../test-branches.js)、[test-advanced.js](../test-advanced.js) |
| クラビ音源、長尺演奏、ペダルの実効値、帰還回路の数値解の精度 | [test-sample.js](../test-sample.js)、[test-long-samples.js](../test-long-samples.js)、[test-pedal-core.js](../test-pedal-core.js)、[test-inverse.js](../test-inverse.js) |

`test-sample.js` は作業ディレクトリの一つ上に `clavinet-dynamics-demo.wav` を書き出します。同名ファイルを保管している場合は、空の一時フォルダに子フォルダを用意し、その子フォルダを作業ディレクトリにしてテスト本体を絶対パスで指定してください。

ブラウザ操作の検証にはPlaywright（ブラウザを自動操作するツール）とChromiumを使います。ビルドした後、リポジトリ直下で実行します。

```sh
npm install --no-save --package-lock=false playwright@1.55.0
npx playwright install chromium
node test-play-map.js
node test-build-help.js
node test-pwa.js
```

[test-build-help.js](../test-build-help.js) は各画面で解説を開き、範囲外タップ・閉じるボタン・Escで解説だけが閉じることを確認します。

[test-play-map.js](../test-play-map.js) は、回路の選択、枠からの編集、ツマミ操作中の再生、複数の縦横画面サイズ、5 V注意表示の位置と消去を確認します。[test-pwa.js](../test-pwa.js) はローカルHTTPサーバーを自分で起動し、初回保存、切断後の再起動、新旧2版を使った更新を確認します。インストール済みのChromeを使う場合は環境変数 `CHROMIUM_PATH` に実行ファイルの絶対パスを指定できます。GitHub ActionsはNode.js 22とPlaywright 1.55.0を使います。

保存ファイルや分析表示を含む追加試験には [test-browser.py](../test-browser.py)、[test-browser-new.py](../test-browser-new.py)、[test-pedal.py](../test-pedal.py)、[test-dock.py](../test-dock.py) があります。これらはPython版Playwrightと `/usr/bin/chromium` を前提にしています。

## アプリの新版を公開する

1. [core.js](../core.js) の `VERSION`、[index.template.html](../index.template.html) の `app-version` と画面内に表示する版番号を更新します。同じひな形の `cache-version` に新しい識別子を付けます。日付と版を含む識別子を以前の版より大きくすると、更新の前後を判定できます。
2. `python build.py` を実行します。アプリと計算部の版が違うとビルドが止まります。生成後のHTML、ワーカーの `release`・`version`、マニフェストのアイコンURLを確認します。ワーカーの登録先 `./sw.js` は固定です。
3. 現行版を確認する [test-browser.py](../test-browser.py) の期待版（タイトル・JSON）、READMEの公開リンクと版表示、変更履歴を更新します。計算・画面・PWAのテストを行い、生成した配信用ファイルも一緒に `main` に反映します。
4. GitHub ActionsのPages配信完了後、公開URLでヘッダと下部の版表示を確認します。旧版を開いた状態でヘッダの版番号を押し、**更新あり → 新版に切り替える** を確認します。切り替え後、オフラインで再度起動できることも確認します。

公開リンクの `?v=0.18.9` は利用者が開く版付きURLです。アプリ自身が新版に切り替えるときは `?v=20261206-189` の形式で、保存済みの版を指定します。新しいワーカーは必要なファイルをまとめて取得し、HTMLの識別子が一致してから有効になります。通常の起動ではネットワークを先に試し、通信失敗や古いHTMLが返ったときは保存済みの版を使います。試聴中に新版が見つかっても、利用者が切り替えを押すまで開いている画面を再読み込みしません。

検証手順を組み立てた際の参考資料は、[FMオペラボの検証タスク](https://github.com/gerupon-lgtm/fmoplab/blob/main/docs/tasks.md) です。

## v0.9.1で確認できた範囲

| 項目 | 確認方法と結果 |
|---|---|
| 回路・音源の数値とPLAY／BUILD | 上記の計算テスト8本と `test-play-map.js` を実行して成功。5 V注意文の表示と消去、スマホ相当の表示寸法、再生中のツマミ操作をブラウザで確認。 |
| オフラインと更新 | アプリの基準コミットで、GitHub Actionsの [PWA regression](https://github.com/gerupon-lgtm/circuit/actions/runs/47444984637) と [Pages配信](https://github.com/gerupon-lgtm/circuit/actions/runs/47444983212) の成功を確認。 |
| 今回未確認の項目 | Android／iPhoneのホーム画面からの導入・更新、実際のスピーカーやヘッドホンでの切り替え音、実回路の測定値との一致は今回未確認。上記Python版ブラウザ試験4本も今回は再実行していません。 |

[操作ガイド](user-guide.md) · [回路モデルと部品](circuit-model.md) · [変更履歴](../CHANGELOG.md) · [README](../README.md)
