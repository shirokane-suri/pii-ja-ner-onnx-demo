# PII-JA NER Browser Demo

[ssl-jp/pii-ja-ner-onnx](https://huggingface.co/ssl-jp/pii-ja-ner-onnx) を、ONNX Runtime WebのWasmまたはWebGPUで試せるNext.jsデモです。

入力テキストと推論処理はブラウザ内に留まり、デモ用のバックエンドAPIには送信されません。初回実行時のみ、Hugging Faceから量子化ONNXモデル（約105.4 MiB）と語彙ファイルを取得します。

![PII-JA NER Browser Demo](./public/og.png)

## Features

- 日本語テキストから18種類のPII候補を検出
- ONNX Runtime WebのWasm / WebGPUを切り替え可能
- モデルのダウンロード進捗、初期化、推論状態を表示
- BIOラベルを文字列範囲へ統合し、検出箇所と信頼度を可視化
- サーバーへ入力テキストを送らないオンデバイス推論

## Requirements

- Node.js 20.19以降（Node.js 22系は22.13以降）
- npm
- Wasm対応ブラウザ
- WebGPUを使う場合は、WebGPU対応ブラウザ・端末

## Getting started

```bash
git clone <your-repository-url>
cd pii-ja-ner-onnx-demo
npm install
npm run dev
```

`npm install`時に、`onnxruntime-web`と同じバージョンのWasmバイナリが`public/ort/`へコピーされます。生成されたWasmはGit管理しません。

開発サーバーが起動したら、[http://localhost:3000](http://localhost:3000)を開いてください。

## Commands

```bash
npm run dev    # 開発サーバー
npm run lint   # ESLint
npm run build  # 本番ビルド
npm run check  # lintと本番ビルド
npm run start  # 本番サーバー
```

## Configuration

環境変数なしでも動作します。公開URLやソースコードへのリンクを設定する場合は、`.env.example`を`.env.local`へコピーしてください。

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Open Graph用の正規サイトURL |
| `NEXT_PUBLIC_SOURCE_URL` | 画面に表示する公開ソースコードのURL |
| `NEXT_PUBLIC_MODEL_BASE_URL` | モデルと語彙を取得するベースURL |
| `NEXT_PUBLIC_MODEL_REVISION` | Hugging Faceのrevision。既定値は`main` |

`NEXT_PUBLIC_MODEL_BASE_URL`を設定した場合は、その値が`NEXT_PUBLIC_MODEL_REVISION`より優先されます。

## How it works

1. Hugging Faceから`model_quantized.onnx`と`vocab.txt`を取得します。
2. `Intl.Segmenter`とWordPieceで入力をトークナイズします。
3. ONNX Runtime Webで`input_ids`と`attention_mask`を推論します。
4. トークンごとのBIOラベルを元の文字列範囲へ統合します。

主な実装は次のファイルに分かれています。

- `app/components/NerDemo.tsx`: ダウンロード、セッション管理、画面状態
- `app/lib/model-config.ts`: モデルURL、ラベル、表示設定
- `app/lib/ner.ts`: トークナイズとBIOラベル統合
- `app/lib/ort.ts`: ONNX Runtime Webの初期化
- `scripts/sync-ort-wasm.mjs`: Wasmバイナリの配置

## Deploy to Vercel

このリポジトリをGitHubへpushし、Vercelで「New Project」からインポートしてください。Framework PresetはNext.jsとして自動認識され、通常は追加設定なしでデプロイできます。

本番URLが決まったら、VercelのEnvironment Variablesに`NEXT_PUBLIC_SITE_URL`と`NEXT_PUBLIC_SOURCE_URL`を設定して再デプロイしてください。

モデル本体はHugging Faceからブラウザへ直接配信されます。Vercel Functionsや独自APIを経由させる必要はありません。

## Privacy and limitations

- 入力テキストはブラウザ内で処理されますが、モデルと語彙の取得時にはHugging Faceへのネットワーク通信が発生します。
- このデモは検証用のリファレンス実装です。すべての個人情報の検出を保証するものではありません。
- ブラウザ版Tokenizerは学習時の`BertJapaneseTokenizer` / MeCabと完全には一致しません。正式な精度評価ではPython版Tokenizerを使用してください。
- 本番利用では、対象データでの精度評価、誤検知・見逃しへの対策、ブラウザ互換性、セキュリティ設計が必要です。
- Issue、ログ、スクリーンショットへ実際の個人情報を投稿しないでください。

## Model and license

- Model: [ssl-jp/pii-ja-ner-onnx](https://huggingface.co/ssl-jp/pii-ja-ner-onnx)
- Model license: Apache-2.0
- Demo source license: Apache-2.0

モデルの利用条件、学習データ、評価結果、制限事項はHugging Faceのモデルカードも確認してください。

## Contributing

IssueやPull Requestを歓迎します。変更前に`npm run check`を実行してください。実データや個人情報を再現ケースとして投稿しないでください。

## Commercial support

精度評価、追加学習、既存システムへの組み込み、オンプレミス対応などのご相談は、[白金数理合同会社のお問い合わせフォーム](https://www.shirokane-suri.com/ja/contact)からご連絡ください。
