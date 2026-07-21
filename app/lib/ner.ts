import { ENTITY_LABELS, ID_TO_LABEL } from "./model-config";

export type Token = { id: number; start: number; end: number };

export type Entity = {
  type: string;
  label: string;
  start: number;
  end: number;
  text: string;
  confidence: number;
};

export type InferenceResult = {
  entities: Entity[];
  tokens: number;
  inferenceMs: number;
  totalMs: number;
};

export function formatMilliseconds(value: number) {
  return value < 10 ? value.toFixed(2) : value.toFixed(1);
}

/**
 * Lightweight browser tokenizer for the interactive demo.
 * Production evaluation should use the training-time BertJapaneseTokenizer.
 */
export function tokenize(
  text: string,
  vocab: Map<string, number>,
  maxTokens = 254,
) {
  const tokens: Token[] = [];
  const segmenter =
    typeof Intl.Segmenter === "undefined"
      ? null
      : new Intl.Segmenter("ja", { granularity: "word" });

  let fallbackOffset = 0;
  const segments = segmenter
    ? Array.from(segmenter.segment(text), (item) => ({
        value: item.segment,
        index: item.index,
      }))
    : Array.from(text, (value) => {
        const item = { value, index: fallbackOffset };
        fallbackOffset += value.length;
        return item;
      });

  for (const segment of segments) {
    if (!segment.value.trim()) continue;

    const chars = Array.from(segment.value);
    const offsets = [0];
    for (const char of chars) {
      offsets.push(offsets[offsets.length - 1] + char.length);
    }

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

function softmaxConfidence(
  logits: Float32Array,
  offset: number,
  target: number,
) {
  let max = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < ID_TO_LABEL.length; index += 1) {
    max = Math.max(max, logits[offset + index]);
  }

  let sum = 0;
  for (let index = 0; index < ID_TO_LABEL.length; index += 1) {
    sum += Math.exp(logits[offset + index] - max);
  }

  return Math.exp(logits[offset + target] - max) / sum;
}

export function extractEntities(
  text: string,
  tokens: Token[],
  logits: Float32Array,
) {
  const entities: Entity[] = [];
  let current: Entity | null = null;

  tokens.forEach((token, tokenIndex) => {
    // The first output row belongs to [CLS].
    const offset = (tokenIndex + 1) * ID_TO_LABEL.length;
    let best = 0;
    for (let index = 1; index < ID_TO_LABEL.length; index += 1) {
      if (logits[offset + index] > logits[offset + best]) best = index;
    }

    const label = ID_TO_LABEL[best];
    if (label === "O") {
      if (current) entities.push(current);
      current = null;
      return;
    }

    const [prefix, type] = label.split("-");
    const score = softmaxConfidence(logits, offset, best);
    if (
      prefix === "I" &&
      current?.type === type &&
      token.start <= current.end + 1
    ) {
      current.end = token.end;
      current.text = text.slice(current.start, current.end);
      current.confidence = Math.min(current.confidence, score);
      return;
    }

    if (current) entities.push(current);
    current = {
      type,
      label: ENTITY_LABELS[type] ?? type,
      start: token.start,
      end: token.end,
      text: text.slice(token.start, token.end),
      confidence: score,
    };
  });

  if (current) entities.push(current);
  return entities;
}

export function splitHighlightedText(text: string, entities: Entity[]) {
  const pieces: Array<{ text: string; entity?: Entity }> = [];
  let cursor = 0;

  for (const entity of entities) {
    if (entity.start > cursor) {
      pieces.push({ text: text.slice(cursor, entity.start) });
    }
    pieces.push({ text: text.slice(entity.start, entity.end), entity });
    cursor = entity.end;
  }

  if (cursor < text.length) pieces.push({ text: text.slice(cursor) });
  return pieces;
}
