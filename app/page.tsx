import NerDemo from "./components/NerDemo";
import { MODEL_REPOSITORY_URL } from "./lib/model-config";

const MODEL_URL = MODEL_REPOSITORY_URL;
const CONTACT_URL = "https://www.shirokane-suri.com/ja/contact";
const SOURCE_URL = process.env.NEXT_PUBLIC_SOURCE_URL;

export default function Home() {
  return (
    <main>
      <header className="site-header">
        <a className="brand" href="#top" aria-label="PII-JA NER Demo ホーム">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span>
          <span>PII-JA / NER</span>
        </a>
        <nav aria-label="メインナビゲーション">
          <a href="#demo">DEMO</a>
          <a href="#about">MODEL</a>
          <a href="#usage">USAGE</a>
          {SOURCE_URL && <a href={SOURCE_URL} target="_blank" rel="noreferrer">SOURCE</a>}
        </nav>
        <a className="header-link" href={MODEL_URL} target="_blank" rel="noreferrer">HUGGING FACE <span>↗</span></a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span>OPEN MODEL</span> Japanese PII token classification</p>
          <h1><span>大切な個人情報が</span><br /><em>流出する前に。</em></h1>
          <p className="hero-lead">氏名、住所、電話番号、メールアドレスなどを検出する日本語NERモデル。ONNX Runtime Webを使い、テキストをサーバーへ送信せずに試せます。</p>
          <div className="hero-actions">
            <a className="primary-action" href="#demo"><span>モデルを試す</span><i>↓</i></a>
            <a className="text-action" href={MODEL_URL} target="_blank" rel="noreferrer">モデルカードを見る <span>↗</span></a>
          </div>
        </div>

        <div className="model-card" aria-label="モデル概要">
          <div className="card-top"><span>MODEL / 001</span><i>PUBLIC</i></div>
          <strong>ssl-jp/<br />pii-ja-ner-onnx</strong>
          <dl>
            <div><dt>FORMAT</dt><dd>ONNX · INT8</dd></div>
            <div><dt>SIZE</dt><dd>105.4 MiB</dd></div>
            <div><dt>LABELS</dt><dd>37 BIO</dd></div>
            <div><dt>LICENSE</dt><dd>Apache-2.0</dd></div>
          </dl>
          <div className="local-badge"><i /><span>ON-DEVICE INFERENCE</span><small>Text stays in your browser</small></div>
        </div>
      </section>

      <NerDemo />

      <section className="about" id="about" aria-labelledby="about-title">
        <div className="about-intro">
          <p className="section-label"><span>02</span> ABOUT THE MODEL</p>
          <h2 id="about-title">PII検出を、<br />自社の環境内で。</h2>
          <p>日本語テキストから個人を特定しうる情報をトークン単位で抽出するBERTベースのNERモデルです。量子化済みONNXを配布しているため、サーバーだけでなくブラウザやモバイル、エッジ環境にも組み込めます。</p>
          <a href={MODEL_URL} target="_blank" rel="noreferrer">Hugging Faceで詳細を見る <span>↗</span></a>
        </div>

        <div className="feature-grid">
          <article><span>01</span><div className="feature-icon people" aria-hidden="true"><i /><i /></div><h3>18種類のPII</h3><p>氏名、組織名、住所、連絡先、各種IDなどをBIO形式の37ラベルで識別します。</p></article>
          <article><span>02</span><div className="feature-icon edge" aria-hidden="true"><i /><i /><i /></div><h3>エッジで実行</h3><p>ONNX Runtime WebのWasmとWebGPUに対応。入力を外部APIへ渡さない構成を選べます。</p></article>
          <article><span>03</span><div className="feature-icon compact" aria-hidden="true"><i /><i /></div><h3>INT8量子化</h3><p>配布モデルは約105.4 MiB。ブラウザで扱えるサイズと推論性能のバランスを取っています。</p></article>
          <article><span>04</span><div className="feature-icon open" aria-hidden="true"><i /></div><h3>Apache-2.0</h3><p>検証からシステム実装まで進めやすい、オープンなモデルとして公開しています。</p></article>
        </div>
      </section>

      <section className="labels" aria-labelledby="labels-title">
        <div className="labels-heading"><p className="section-label"><span>18</span> ENTITY TYPES</p><h2 id="labels-title">検出できる情報</h2></div>
        <div className="label-cloud">
          {[
            ["氏名", "PERSON_NAME"], ["組織名", "ORGANIZATION_NAME"], ["電話番号", "PHONE_NUMBER"],
            ["メール", "EMAIL"], ["住所", "ADDRESS"], ["マイナンバー", "MY_NUMBER"],
            ["旅券番号", "PASSPORT_NUMBER"], ["免許証番号", "DRIVER_LICENSE"], ["保険番号", "INSURANCE_NUMBER"],
            ["社員番号", "EMPLOYEE_ID"], ["学籍番号", "STUDENT_ID"], ["銀行口座", "BANK_ACCOUNT"],
            ["カード番号", "CREDIT_CARD"], ["生年月日", "DATE_OF_BIRTH"], ["年齢", "AGE"],
            ["IPアドレス", "IP_ADDRESS"], ["URL", "URL"], ["ユーザー名", "USERNAME"],
          ].map(([ja, en], index) => <div key={en}><span>{String(index + 1).padStart(2, "0")}</span><strong>{ja}</strong><small>{en}</small></div>)}
        </div>
      </section>

      <section className="usage" id="usage" aria-labelledby="usage-title">
        <div className="usage-heading">
          <p className="section-label"><span>03</span> HOW TO USE</p>
          <h2 id="usage-title">実装までの、<br />シンプルな流れ。</h2>
        </div>
        <ol className="steps">
          <li><span>01</span><div><strong>モデルを取得</strong><p>Hugging Faceから量子化ONNXと語彙を読み込みます。ラベル定義はconfig.jsonに対応するスナップショットを使用します。</p></div></li>
          <li><span>02</span><div><strong>入力をトークナイズ</strong><p>学習時と同じBertJapaneseTokenizerを使い、input_idsとattention_maskを生成します。</p></div></li>
          <li><span>03</span><div><strong>ORTで推論</strong><p>サーバーならONNX Runtime、Webならonnxruntime-webでセッションを作成して実行します。</p></div></li>
          <li><span>04</span><div><strong>BIOラベルを統合</strong><p>トークンごとのB/Iラベルを文字列の範囲へ戻し、マスキングやレビュー画面へ連携します。</p></div></li>
        </ol>

        <div className="code-card" aria-label="ONNX Runtime Webの実装例">
          <div className="code-head"><span>app/lib/ort.ts</span><div><i /><i /><i /></div></div>
          <pre><code>{`// model runs locally in the browser
const session = await ort.InferenceSession.create(
  modelBytes,
  { executionProviders: ["wasm"] },
);

const output = await session.run({
  input_ids,
  attention_mask,
});`}</code></pre>
        </div>
      </section>

      <section className="cta" aria-labelledby="cta-title">
        <div className="cta-signal" aria-hidden="true"><i /><i /><i /></div>
        <div>
          <p>MODEL INTEGRATION / CONSULTING</p>
          <h2 id="cta-title">オープンモデルから実運用へ。</h2>
        </div>
        <div className="cta-copy">
          <p>精度検証やチューニング、モデル組み込み、システム開発のご相談はこちらから。</p>
          <a href={CONTACT_URL} target="_blank" rel="noreferrer">
            <span className="cta-link-copy">お問い合わせ（白金数理合同会社）</span><i>↗</i>
          </a>
        </div>
      </section>

      <footer>
        <div className="brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /></span><span>PII-JA / NER</span></div>
        <p>Japanese PII detection model · Browser demo</p>
        <div>
          <a href={MODEL_URL} target="_blank" rel="noreferrer">Hugging Face ↗</a>
          {SOURCE_URL && <a href={SOURCE_URL} target="_blank" rel="noreferrer">Source ↗</a>}
          <a href={CONTACT_URL} target="_blank" rel="noreferrer">Contact ↗</a>
        </div>
      </footer>
    </main>
  );
}
