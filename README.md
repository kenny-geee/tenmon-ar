# 天文AR（仮）

マーカーの絵にスマホをかざすと、天体が浮かんでまわるブラウザARです。
アプリのダウンロードもログインも不要です。芝浦工大天文同好会向けに試作中。

**公開URL**: https://kenny-geee.github.io/tenmon-ar/

## 使い方（来場者）

1. QRコードやURLからサイトを開く
2. 「ARをはじめる」を押してカメラを許可する
3. A4に印刷したマーカーの絵全体が入るようにスマホをかざす
4. 天体をタップすると説明が出ます。速さ・日付・大きさも変えられます

カメラが使えない場合は「ARなしで見る（3D表示）」でも楽しめます。
カメラ映像は端末内でのみ処理され、サーバーには送られません。

## コンテンツ

- **太陽系**: 水金地火木土天冥海が公転します。惑星の位置（太陽から見た方向）は
  NASA/JPLの近似式で実際の日付の位置を再現しています（距離と大きさはデフォルメ）。
- **地球と月**: 地球の自転と、月の公転・自転（潮汐固定で同じ面を向ける）・満ち欠けが見られます。

## 管理者の操作（設定ファイル方式）

`config.json` をGitHub上で編集してコミットすると、数分で公開サイトに反映されます。

| 項目 | 意味 |
|---|---|
| `activeContent` | 最初に表示するコンテンツ。`solar-system`（太陽系）または `earth-moon`（地球と月） |
| `allowVisitorContentSwitch` | `true` なら来場者も画面で切り替え可能。`false` なら固定 |
| `markerImage` | マーカー画像のパス（下記） |
| `defaultSpeedDaysPerSecond` | 公転の初期速度（1秒あたり何日進むか） |
| `defaultDate` | 初期表示の日付。`today` または `2026-12-13` 形式 |
| `displayScale` | 天体の表示サイズ倍率 |
| `showLabels` | 天体の名前ラベルの初期表示 |

### マーカー画像を変える

1. 新しいマーカー画像（PNG/JPG、正方形推奨）をリポジトリの `assets/` に
   アップロードする（GitHubのWeb画面でドラッグ＆ドロップ可）
2. `config.json` の `markerImage` をそのパスに書き換えてコミットする
3. デプロイ時に特徴点ファイル（`targets.mind`）とA4印刷シートが自動生成されます

マーカーは、特徴点が多く・偏りなく分布し・コントラストが高く・
繰り返しや対称性の少ない絵ほど安定して認識されます。
シンプルなロゴ単体より、装飾や文字を含めた一枚絵がおすすめです。

### A4印刷シート

公開サイトの `assets/marker-a4.pdf` を「実際のサイズ（100%）」で印刷してください。
光沢紙よりマット紙・普通紙の方が認識しやすいです。

## 技術構成

- [MindAR](https://github.com/hiukim/mind-ar-js)（画像トラッキング、MIT License）
- [Three.js](https://threejs.org/)（3D表示、MIT License）
- 惑星位置: NASA/JPL Keplerian Elements（Standish）Table 1 の近似式
- フォント: M PLUS Rounded 1c（SIL Open Font License）
- ホスティング: GitHub Pages（GitHub Actionsでマーカー生成〜デプロイ）

iPhoneのSafariはWebXRのARに未対応のため、カメラ映像をJavaScriptで解析する
MindAR方式を採用し、iPhone・Android両対応にしています。

## ローカル開発

```sh
npm install --ignore-scripts
node tools/copy_vendor.mjs   # Three.js / MindAR を vendor/ へ
npm run compile-marker   # assets/marker-sample.png -> assets/targets.mind
python3 -m http.server 8000
# http://localhost:8000/?preview=1 で3D表示確認（カメラはHTTPSかlocalhostが必要）
```

マーカー画像の生成は `tools/make_marker.py`（要 Pillow と丸みのある日本語フォント）。

デプロイは `main` へのpushで自動実行されます。
