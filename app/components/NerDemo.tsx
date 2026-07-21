"use client";

import * as ort from "onnxruntime-web/webgpu";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const MODEL_URL = "https://huggingface.co/ssl-jp/pii-ja-ner-onnx/resolve/main/model_quantized.onnx";
const VOCAB_URL = "https://huggingface.co/ssl-jp/pii-ja-ner-onnx/resolve/main/vocab.txt";
const MODEL_BYTES = 110_572_681;

ort.env.wasm.wasmPaths = { wasm: "/ort/ort-wasm-simd-threaded.asyncify.wasm" };
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;

type Backend = "wasm" | "webgpu";
type Phase = "idle" | "downloading" | "initializing" | "inferencing" | "done" | "error";

type Token = { id: number; start: number; end: number };
type Entity = {
  type: string;
  label: string;
  start: number;
  end: number;
  text: string;
  confidence: number;
};

type Result = {
  entities: Entity[];
  tokens: number;
  inferenceMs: number;
  totalMs: number;
};

const ID_TO_LABEL = [
  "O", "B-PERSON_NAME", "I-PERSON_NAME", "B-ORGANIZATION_NAME", "I-ORGANIZATION_NAME",
  "B-PHONE_NUMBER", "I-PHONE_NUMBER", "B-EMAIL", "I-EMAIL", "B-ADDRESS", "I-ADDRESS",
  "B-MY_NUMBER", "I-MY_NUMBER", "B-PASSPORT_NUMBER", "I-PASSPORT_NUMBER", "B-DRIVER_LICENSE",
  "I-DRIVER_LICENSE", "B-INSURANCE_NUMBER", "I-INSURANCE_NUMBER", "B-EMPLOYEE_ID", "I-EMPLOYEE_ID",
  "B-STUDENT_ID", "I-STUDENT_ID", "B-BANK_ACCOUNT", "I-BANK_ACCOUNT", "B-CREDIT_CARD",
  "I-CREDIT_CARD", "B-DATE_OF_BIRTH", "I-DATE_OF_BIRTH", "B-AGE", "I-AGE",
  "B-IP_ADDRESS", "I-IP_ADDRESS", "B-URL", "I-URL", "B-USERNAME", "I-USERNAME",
] as const;

const LABELS: Record<string, string> = {
  PERSON_NAME: "氏名",
  ORGANIZATION_NAME: "組織名",
  PHONE_NUMBER: "電話番号",
  EMAIL: "メールアドレス",
  ADDRESS: "住所",
  MY_NUMBER: "マイナンバー",
  PASSPORT_NUMBER: "旅券番号",
  DRIVER_LICENSE: "免許証番号",
  INSURANCE_NUMBER: "保険番号",
  EMPLOYEE_ID: "社員番号",
  STUDENT_ID: "学籍番号",
  BANK_ACCOUNT: "銀行口座",
  CREDIT_CARD: "クレジットカード",
  DATE_OF_BIRTH: "生年月日",
  AGE: "年齢",
  IP_ADDRESS: "IPアドレス",
  URL: "URL",
  USERNAME: "ユーザー名",
};

const COLORS: Record<string, string> = {
  PERSON_NAME: "sky",
  ORGANIZATION_NAME: "mint",
  PHONE_NUMBER: "coral",
  EMAIL: "violet",
  ADDRESS: "lime",
};

const EXAMPLES = [
  "山田太郎です。東京都渋谷区神宮前1-2-3に住んでいます。連絡先は090-1234-5678です。",
  "株式会社サンプルの佐藤花子です。メールはhanako.sato@example.jpです。",
  "社員番号A-2048の鈴木一郎さんは、1992年4月18日生まれです。",
];

function formatMs(value: number) {
  return value < 10 ? value.toFixed(2) : value.toFixed(1);
}

function tokenize(text: string, vocab: Map<string, number>, maxTokens = 254) {
  const tokens: Token[] = [];
  const segmenter = typeof Intl.Segmenter === "undefined" ? null : new Intl.Segmenter("ja", { granularity: "word" });
  const segments = segmenter
    ? Array.from(segmenter.segment(text), (item) => ({ value: item.segment, index: item.index }))
    : Array.from(text, (value, index) => ({ value, index }));

  for (const segment of segments) {
    if (!segment.value.trim()) continue;
    const chars = Array.from(segment.value);
    const offsets = [0];
    for (const char of chars) offsets.push(offsets[offsets.length - 1] + char.length);

    let cursor = 0;
    while (cursor < chars.length && tokens.length < maxTokens) {
      let end = chars.length;
      let piece = "";
      let matchedEnd = cursor + 1;
      while (end > cursor) {
        const raw = chars.slice(cursor, end).join("");
        const candidate = cursor === 0 ? raw : `##${raw}`;
        if (vocab.has(candidate)) {
          piece = candidate;
          matchedEnd = end;
          break;
        }
        end -= 1;
      }
      if (!piece) piece = vocab.has(chars[cursor]) ? chars[cursor] : "[UNK]";
      tokens.push({
        id: vocab.get(piece) ?? vocab.get("[UNK]") ?? 1,
        start: segment.index + offsets[cursor],
        end: segment.index + offsets[matchedEnd],
      });
      cursor = matchedEnd;
    }
    if (tokens.length >= maxTokens) break;
  }
  return tokens;
}

function confidence(logits: Float32Array, offset: number, target: number) {
  let max = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < ID_TO_LABEL.length; i += 1) max = Math.max(max, logits[offset + i]);
  let sum = 0;
  for (let i = 0; i < ID_TO_LABEL.length; i += 1) sum += Math.exp(logits[offset + i] - max);
  return Math.exp(logits[offset + target] - max) / sum;
}

function extractEntities(text: string, tokens: Token[], logits: Float32Array) {
  const entities: Entity[] = [];
  let current: Entity | null = null;

  tokens.forEach((token, tokenIndex) => {
    const offset = (tokenIndex + 1) * ID_TO_LABEL.length;
    let best = 0;
    for (let i = 1; i < ID_TO_LABEL.length; i += 1) {
      if (logits[offset + i] > logits[offset + best]) best = i;
    }
    const label = ID_TO_LABEL[best];
    if (label === "O") {
      if (current) entities.push(current);
      current = null;
      return;
    }
    const [prefix, type] = label.split("-");
    const score = confidence(logits, offset, best);
    if (prefix === "I" && current?.type === type && token.start <= current.end + 1) {
      current.end = token.end;
      current.text = text.slice(current.start, current.end);
      current.confidence = Math.min(current.confidence, score);
      return;
    }
    if (current) entities.push(current);
    current = {
      type,
      label: LABELS[type] ?? type,
      start: token.start,
      end: token.end,
      text: text.slice(token.start, token.end),
      confidence: score,
    };
  });
  if (current) entities.push(current);
  return entities;
}

function highlighted(text: string, entities: Entity[]) {
  const pieces: Array<{ text: string; entity?: Entity }> = [];
  let cursor = 0;
  for (const entity of entities) {
    if (entity.start > cursor) pieces.push({ text: text.slice(cursor, entity.start) });
    pieces.push({ text: text.slice(entity.start, entity.end), entity });
    cursor = entity.end;
  }
  if (cursor < text.length) pieces.push({ text: text.slice(cursor) });
  return pieces;
}

function subscribeToWebGpu() {
  return () => undefined;
}

function getWebGpuSnapshot() {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

export default function NerDemo() {
  const [text, setText] = useState(EXAMPLES[0]);
  const [backend, setBackend] = useState<Backend>("wasm");
  const hasWebGpu = useSyncExternalStore(subscribeToWebGpu, getWebGpuSnapshot, () => false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [message, setMessage] = useState("入力テキストはブラウザの外へ送信されません");
  const [result, setResult] = useState<Result | null>(null);
  const modelRef = useRef<Uint8Array | null>(null);
  const vocabRef = useRef<Map<string, number> | null>(null);
  const sessionsRef = useRef<Partial<Record<Backend, ort.InferenceSession>>>({});

  useEffect(() => {
    const sessions = sessionsRef.current;
    return () => { Object.values(sessions).forEach((session) => { void session.release(); }); };
  }, []);

  const loadModel = async () => {
    if (modelRef.current) return modelRef.current;
    setPhase("downloading");
    setMessage("モデルをダウンロードしています");
    const response = await fetch(MODEL_URL);
    if (!response.ok || !response.body) throw new Error(`モデルを取得できませんでした (${response.status})`);
    const total = Number(response.headers.get("content-length")) || MODEL_BYTES;
    const chunks: Uint8Array[] = [];
    const reader = response.body.getReader();
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      setProgress(Math.min(100, (loaded / total) * 100));
    }
    const bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    modelRef.current = bytes;
    setModelReady(true);
    return bytes;
  };

  const loadVocab = async () => {
    if (vocabRef.current) return vocabRef.current;
    const response = await fetch(VOCAB_URL);
    if (!response.ok) throw new Error(`語彙を取得できませんでした (${response.status})`);
    const vocab = new Map<string, number>();
    (await response.text()).split(/\r?\n/).forEach((token, index) => { if (token) vocab.set(token, index); });
    vocabRef.current = vocab;
    return vocab;
  };

  const getSession = async (bytes: Uint8Array) => {
    if (sessionsRef.current[backend]) return sessionsRef.current[backend]!;
    setPhase("initializing");
    setMessage(`${backend === "webgpu" ? "WebGPU" : "Wasm"} セッションを初期化しています`);
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: [backend],
      graphOptimizationLevel: "all",
    });
    sessionsRef.current[backend] = session;
    return session;
  };

  const analyze = async () => {
    const input = text.trim();
    if (!input || ["downloading", "initializing", "inferencing"].includes(phase)) return;
    const started = performance.now();
    setResult(null);
    setProgress(0);
    try {
      const [bytes, vocab] = await Promise.all([loadModel(), loadVocab()]);
      const session = await getSession(bytes);
      setPhase("inferencing");
      setMessage("37種類のBIOラベルを評価しています");
      const tokens = tokenize(input, vocab);
      if (!tokens.length) throw new Error("解析できる文字がありません");
      const ids = new BigInt64Array(tokens.length + 2);
      const mask = new BigInt64Array(tokens.length + 2);
      ids[0] = BigInt(vocab.get("[CLS]") ?? 2);
      mask.fill(1n);
      tokens.forEach((token, index) => { ids[index + 1] = BigInt(token.id); });
      ids[ids.length - 1] = BigInt(vocab.get("[SEP]") ?? 3);
      const inferenceStarted = performance.now();
      const outputs = await session.run({
        input_ids: new ort.Tensor("int64", ids, [1, ids.length]),
        attention_mask: new ort.Tensor("int64", mask, [1, mask.length]),
      });
      const output = Object.values(outputs)[0];
      const logits = await output.getData() as Float32Array;
      const inferenceMs = performance.now() - inferenceStarted;
      const entities = extractEntities(input, tokens, logits);
      Object.values(outputs).forEach((tensor) => tensor.dispose());
      setResult({ entities, tokens: tokens.length + 2, inferenceMs, totalMs: performance.now() - started });
      setPhase("done");
      setMessage(entities.length ? `${entities.length}件のPII候補を検出しました` : "PII候補は検出されませんでした");
    } catch (error) {
      console.error(error);
      setPhase("error");
      setMessage(error instanceof Error ? error.message : "解析に失敗しました");
    }
  };

  const running = phase === "downloading" || phase === "initializing" || phase === "inferencing";

  return (
    <section className="demo" id="demo" aria-labelledby="demo-title">
      <div className="demo-heading">
        <div>
          <p className="section-label"><span>01</span> LIVE INFERENCE</p>
          <h2 id="demo-title">文章を入れて、<br />結果を確かめる。</h2>
        </div>
        <div className="backend-picker" aria-label="推論バックエンド">
          <button className={backend === "wasm" ? "active" : ""} onClick={() => setBackend("wasm")} disabled={running} type="button"><i />ORT Wasm<small>CPU</small></button>
          <button className={backend === "webgpu" ? "active" : ""} onClick={() => setBackend("webgpu")} disabled={!hasWebGpu || running} type="button"><i />WebGPU<small>{hasWebGpu ? "GPU" : "N/A"}</small></button>
        </div>
      </div>

      <div className="demo-console">
        <div className="input-pane">
          <div className="pane-label"><label htmlFor="pii-input">INPUT / JAPANESE TEXT</label><span>{text.length} chars</span></div>
          <textarea id="pii-input" value={text} onChange={(event) => { setText(event.target.value); setResult(null); }} disabled={running} maxLength={1400} />
          <div className="examples"><span>EXAMPLES</span>{EXAMPLES.map((example, index) => <button key={example} type="button" onClick={() => { setText(example); setResult(null); }}>0{index + 1}</button>)}</div>
          <div className={`model-preflight ${modelReady ? "ready" : phase === "downloading" ? "loading" : ""}`}>
            <i />
            <div>
              <span>{modelReady ? "MODEL READY" : phase === "downloading" ? "DOWNLOADING MODEL" : "FIRST RUN DOWNLOAD"}</span>
              <strong>{modelReady ? "モデルはメモリにロード済みです" : "解析の前にモデルを読み込みます"}</strong>
            </div>
            <b>{modelReady ? "READY" : phase === "downloading" ? `${progress.toFixed(0)}%` : "105.4 MiB"}</b>
          </div>
          <button className="analyze" type="button" onClick={analyze} disabled={!text.trim() || running}>
            <span>{phase === "downloading" ? `DOWNLOADING · ${progress.toFixed(0)}%` : phase === "initializing" ? "INITIALIZING" : phase === "inferencing" ? "ANALYZING" : modelReady ? "ANALYZE TEXT" : "LOAD MODEL & ANALYZE"}</span><i>{running ? "•••" : "→"}</i>
          </button>
          <p className={`run-status ${phase}`} role="status"><i />{message}</p>
        </div>

        <div className="output-pane" aria-live="polite">
          <div className="pane-label"><span>OUTPUT / DETECTED ENTITIES</span>{result && <span>{result.entities.length} entities</span>}</div>
          {!result ? <div className="output-empty"><div className="signal" aria-hidden="true"><i /><i /><i /><span>PII</span></div><strong>{running ? "MODEL IS WORKING" : "READY FOR INPUT"}</strong><p>検出箇所・ラベル・信頼度を表示します。</p></div> :
            <div className="result">
              <div className="highlighted-text">{highlighted(text.trim(), result.entities).map((piece, index) => piece.entity ? <mark key={`${piece.entity.start}-${piece.entity.end}`} className={`tone-${COLORS[piece.entity.type] ?? "neutral"}`}>{piece.text}<sup>{piece.entity.label}</sup></mark> : <span key={`text-${index}`}>{piece.text}</span>)}</div>
              {result.entities.length > 0 ? <div className="entities">{result.entities.map((entity, index) => <article key={`${entity.start}-${entity.end}-${index}`}><i className={`tone-${COLORS[entity.type] ?? "neutral"}`} /><div><span>{entity.label}</span><strong>{entity.text}</strong></div><b>{(entity.confidence * 100).toFixed(1)}%</b></article>)}</div> : <p className="nothing-found">PII候補は見つかりませんでした。</p>}
              <dl className="metrics"><div><dt>BACKEND</dt><dd>{backend === "webgpu" ? "WebGPU" : "Wasm"}</dd></div><div><dt>INFERENCE</dt><dd>{formatMs(result.inferenceMs)} ms</dd></div><div><dt>TOKENS</dt><dd>{result.tokens}</dd></div><div><dt>TOTAL</dt><dd>{formatMs(result.totalMs)} ms</dd></div></dl>
            </div>}
        </div>
      </div>
      <p className="demo-note"><span>Tokenizer note</span> このブラウザデモでは Intl.Segmenter + WordPiece を使用します。学習時のMeCabと分割が異なるため、正式な精度評価ではPython版トークナイザーをご利用ください。</p>
    </section>
  );
}
