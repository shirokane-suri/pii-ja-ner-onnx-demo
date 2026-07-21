"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { InferenceSession } from "onnxruntime-web";
import {
  ENTITY_COLORS,
  EXAMPLES,
  ID_TO_LABEL,
  MODEL_BYTES,
  MODEL_URL,
  VOCAB_URL,
} from "../lib/model-config";
import {
  extractEntities,
  formatMilliseconds,
  type InferenceResult,
  splitHighlightedText,
  tokenize,
} from "../lib/ner";
import { getOrt } from "../lib/ort";

type Backend = "wasm" | "webgpu";
type Phase =
  | "idle"
  | "downloading"
  | "initializing"
  | "inferencing"
  | "done"
  | "error";

const ACTIVE_PHASES: Phase[] = [
  "downloading",
  "initializing",
  "inferencing",
];

function subscribeToWebGpu() {
  return () => undefined;
}

function getWebGpuSnapshot() {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

export default function NerDemo() {
  const [text, setText] = useState(EXAMPLES[0]);
  const [backend, setBackend] = useState<Backend>("wasm");
  const hasWebGpu = useSyncExternalStore(
    subscribeToWebGpu,
    getWebGpuSnapshot,
    () => false,
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [modelReady, setModelReady] = useState(false);
  const [message, setMessage] = useState(
    "入力テキストはブラウザの外へ送信されません",
  );
  const [result, setResult] = useState<InferenceResult | null>(null);

  const modelRef = useRef<Uint8Array | null>(null);
  const vocabRef = useRef<Map<string, number> | null>(null);
  const sessionsRef = useRef<Partial<Record<Backend, InferenceSession>>>({});

  useEffect(() => {
    const sessions = sessionsRef.current;
    return () => {
      Object.values(sessions).forEach((session) => {
        void session.release();
      });
    };
  }, []);

  async function loadModel() {
    if (modelRef.current) return modelRef.current;

    setPhase("downloading");
    setMessage("モデルをダウンロードしています");
    const response = await fetch(MODEL_URL);
    if (!response.ok || !response.body) {
      throw new Error(`モデルを取得できませんでした (${response.status})`);
    }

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
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }

    modelRef.current = bytes;
    setModelReady(true);
    return bytes;
  }

  async function loadVocab() {
    if (vocabRef.current) return vocabRef.current;

    const response = await fetch(VOCAB_URL);
    if (!response.ok) {
      throw new Error(`語彙を取得できませんでした (${response.status})`);
    }

    const vocab = new Map<string, number>();
    (await response.text()).split(/\r?\n/).forEach((token, index) => {
      if (token) vocab.set(token, index);
    });
    vocabRef.current = vocab;
    return vocab;
  }

  async function getSession(bytes: Uint8Array) {
    if (sessionsRef.current[backend]) return sessionsRef.current[backend];

    setPhase("initializing");
    setMessage(
      `${backend === "webgpu" ? "WebGPU" : "Wasm"} セッションを初期化しています`,
    );
    const ort = await getOrt();
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: [backend],
      graphOptimizationLevel: "all",
    });
    sessionsRef.current[backend] = session;
    return session;
  }

  async function analyze() {
    const input = text.trim();
    if (!input || ACTIVE_PHASES.includes(phase)) return;

    const started = performance.now();
    setResult(null);
    setProgress(0);

    try {
      const [bytes, vocab] = await Promise.all([loadModel(), loadVocab()]);
      const session = await getSession(bytes);
      if (!session) throw new Error("推論セッションを初期化できませんでした");

      setPhase("inferencing");
      setMessage(`${ID_TO_LABEL.length}種類のBIOラベルを評価しています`);

      const tokens = tokenize(input, vocab);
      if (!tokens.length) throw new Error("解析できる文字がありません");

      const inputIds = new BigInt64Array(tokens.length + 2);
      const attentionMask = new BigInt64Array(tokens.length + 2);
      inputIds[0] = BigInt(vocab.get("[CLS]") ?? 2);
      attentionMask.fill(BigInt(1));
      tokens.forEach((token, index) => {
        inputIds[index + 1] = BigInt(token.id);
      });
      inputIds[inputIds.length - 1] = BigInt(vocab.get("[SEP]") ?? 3);

      const ort = await getOrt();
      const inferenceStarted = performance.now();
      const outputs = await session.run({
        input_ids: new ort.Tensor("int64", inputIds, [1, inputIds.length]),
        attention_mask: new ort.Tensor("int64", attentionMask, [
          1,
          attentionMask.length,
        ]),
      });
      const output = Object.values(outputs)[0];
      const logits = (await output.getData()) as Float32Array;
      const inferenceMs = performance.now() - inferenceStarted;
      const entities = extractEntities(input, tokens, logits);
      Object.values(outputs).forEach((tensor) => tensor.dispose());

      setResult({
        entities,
        tokens: tokens.length + 2,
        inferenceMs,
        totalMs: performance.now() - started,
      });
      setPhase("done");
      setMessage(
        entities.length
          ? `${entities.length}件のPII候補を検出しました`
          : "PII候補は検出されませんでした",
      );
    } catch (error) {
      console.error(error);
      setPhase("error");
      setMessage(error instanceof Error ? error.message : "解析に失敗しました");
    }
  }

  const running = ACTIVE_PHASES.includes(phase);

  return (
    <section className="demo" id="demo" aria-labelledby="demo-title">
      <div className="demo-heading">
        <div>
          <p className="section-label">
            <span>01</span> LIVE INFERENCE
          </p>
          <h2 id="demo-title">
            文章を入れて、<br />結果を確かめる。
          </h2>
        </div>
        <div className="backend-picker" aria-label="推論バックエンド">
          <button
            className={backend === "wasm" ? "active" : ""}
            onClick={() => setBackend("wasm")}
            disabled={running}
            type="button"
          >
            <i />ORT Wasm<small>CPU</small>
          </button>
          <button
            className={backend === "webgpu" ? "active" : ""}
            onClick={() => setBackend("webgpu")}
            disabled={!hasWebGpu || running}
            type="button"
          >
            <i />WebGPU<small>{hasWebGpu ? "GPU" : "N/A"}</small>
          </button>
        </div>
      </div>

      <div className="demo-console">
        <div className="input-pane">
          <div className="pane-label">
            <label htmlFor="pii-input">INPUT / JAPANESE TEXT</label>
            <span>{text.length} chars</span>
          </div>
          <textarea
            id="pii-input"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setResult(null);
            }}
            disabled={running}
            maxLength={1400}
          />
          <div className="examples">
            <span>EXAMPLES</span>
            {EXAMPLES.map((example, index) => (
              <button
                key={example}
                type="button"
                onClick={() => {
                  setText(example);
                  setResult(null);
                }}
              >
                0{index + 1}
              </button>
            ))}
          </div>
          <div
            className={`model-preflight ${
              modelReady ? "ready" : phase === "downloading" ? "loading" : ""
            }`}
          >
            <i />
            <div>
              <span>
                {modelReady
                  ? "MODEL READY"
                  : phase === "downloading"
                    ? "DOWNLOADING MODEL"
                    : "FIRST RUN DOWNLOAD"}
              </span>
              <strong>
                {modelReady
                  ? "モデルはメモリにロード済みです"
                  : "解析の前にモデルを読み込みます"}
              </strong>
            </div>
            <b>
              {modelReady
                ? "READY"
                : phase === "downloading"
                  ? `${progress.toFixed(0)}%`
                  : "105.4 MiB"}
            </b>
          </div>
          <button
            className="analyze"
            type="button"
            onClick={analyze}
            disabled={!text.trim() || running}
          >
            <span>
              {phase === "downloading"
                ? `DOWNLOADING · ${progress.toFixed(0)}%`
                : phase === "initializing"
                  ? "INITIALIZING"
                  : phase === "inferencing"
                    ? "ANALYZING"
                    : modelReady
                      ? "ANALYZE TEXT"
                      : "LOAD MODEL & ANALYZE"}
            </span>
            <i>{running ? "•••" : "→"}</i>
          </button>
          <p className={`run-status ${phase}`} role="status">
            <i />{message}
          </p>
        </div>

        <div className="output-pane" aria-live="polite">
          <div className="pane-label">
            <span>OUTPUT / DETECTED ENTITIES</span>
            {result && <span>{result.entities.length} entities</span>}
          </div>
          {!result ? (
            <div className="output-empty">
              <div className="signal" aria-hidden="true">
                <i /><i /><i /><span>PII</span>
              </div>
              <strong>{running ? "MODEL IS WORKING" : "READY FOR INPUT"}</strong>
              <p>検出箇所・ラベル・信頼度を表示します。</p>
            </div>
          ) : (
            <div className="result">
              <div className="highlighted-text">
                {splitHighlightedText(text.trim(), result.entities).map(
                  (piece, index) =>
                    piece.entity ? (
                      <mark
                        key={`${piece.entity.start}-${piece.entity.end}`}
                        className={`tone-${ENTITY_COLORS[piece.entity.type] ?? "neutral"}`}
                      >
                        {piece.text}<sup>{piece.entity.label}</sup>
                      </mark>
                    ) : (
                      <span key={`text-${index}`}>{piece.text}</span>
                    ),
                )}
              </div>
              {result.entities.length > 0 ? (
                <div className="entities">
                  {result.entities.map((entity, index) => (
                    <article key={`${entity.start}-${entity.end}-${index}`}>
                      <i
                        className={`tone-${ENTITY_COLORS[entity.type] ?? "neutral"}`}
                      />
                      <div>
                        <span>{entity.label}</span>
                        <strong>{entity.text}</strong>
                      </div>
                      <b>{(entity.confidence * 100).toFixed(1)}%</b>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="nothing-found">PII候補は見つかりませんでした。</p>
              )}
              <dl className="metrics">
                <div><dt>BACKEND</dt><dd>{backend === "webgpu" ? "WebGPU" : "Wasm"}</dd></div>
                <div><dt>INFERENCE</dt><dd>{formatMilliseconds(result.inferenceMs)} ms</dd></div>
                <div><dt>TOKENS</dt><dd>{result.tokens}</dd></div>
                <div><dt>TOTAL</dt><dd>{formatMilliseconds(result.totalMs)} ms</dd></div>
              </dl>
            </div>
          )}
        </div>
      </div>
      <p className="demo-note">
        <span>Tokenizer note</span>
        このブラウザデモでは Intl.Segmenter + WordPiece
        を使用します。学習時のMeCabと分割が異なるため、正式な精度評価ではPython版トークナイザーをご利用ください。
      </p>
    </section>
  );
}
