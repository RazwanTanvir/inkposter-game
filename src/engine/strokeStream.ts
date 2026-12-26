import type { PointNorm, RawStroke, Stroke } from './types';

export const QUANTIZE_SCALE = 10000;
export const MAX_CHUNKS_PER_STROKE = 60;
export const MAX_CHUNKS_UNLIMITED = 300;
export const MAX_POINTS_PER_CHUNK = 40;
const MIN_NORM_DELTA = 35; // 0.35% of canvas dimension

export interface QuantizedPoint {
  x: number; // integer 0..10000
  y: number; // integer 0..10000
}

export function clampQuantized(value: number): number {
  const rounded = Math.round(value);
  if (rounded < 0) return 0;
  if (rounded > QUANTIZE_SCALE) return QUANTIZE_SCALE;
  return rounded;
}

export function quantizePoint(normX: number, normY: number): QuantizedPoint {
  return {
    x: clampQuantized(normX * QUANTIZE_SCALE),
    y: clampQuantized(normY * QUANTIZE_SCALE),
  };
}

export function isNewSegmentChunk(chunkStr: string): boolean {
  return chunkStr.startsWith('|');
}

export function encodeChunk(points: QuantizedPoint[], isNewSegment = false): string {
  if (points.length === 0) return '';
  const body = points
    .slice(0, MAX_POINTS_PER_CHUNK)
    .map((p) => `${clampQuantized(p.x)},${clampQuantized(p.y)}`)
    .join(';');
  return isNewSegment ? `|${body}` : body;
}

export function decodeChunk(chunkStr: string): PointNorm[] {
  if (!chunkStr) return [];
  const cleaned = chunkStr.startsWith('|') ? chunkStr.slice(1) : chunkStr;
  if (!cleaned) return [];
  const pairs = cleaned.split(';');
  const out: PointNorm[] = [];
  for (const pair of pairs) {
    const [xs, ys] = pair.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      out.push({
        x: Math.max(0, Math.min(1, x / QUANTIZE_SCALE)),
        y: Math.max(0, Math.min(1, y / QUANTIZE_SCALE)),
      });
    }
  }
  return out;
}

export function decodeRawStroke(turnIndex: number, raw: RawStroke): Stroke {
  const segments: PointNorm[][] = [];
  if (raw.chunks) {
    const sortedKeys = Object.keys(raw.chunks).sort((a, b) => Number(a) - Number(b));
    for (const key of sortedKeys) {
      const chunkStr = raw.chunks[key];
      const decoded = decodeChunk(chunkStr);
      if (decoded.length === 0) continue;
      if (segments.length === 0 || isNewSegmentChunk(chunkStr)) {
        segments.push([...decoded]);
      } else {
        segments[segments.length - 1].push(...decoded);
      }
    }
  }
  return {
    turnIndex,
    playerUid: raw.playerUid,
    colorHex: raw.colorHex,
    done: Boolean(raw.done),
    skipped: Boolean(raw.skipped),
    points: segments.flat(),
    segments,
  };
}

/**
 * Buffers pointer samples, drops micro-jitter (< 0.35%), and emits compact
 * <=40-point chunks every 50ms up to the configured RTDB chunk cap.
 */
export class StrokeChunkBatcher {
  private buffer: QuantizedPoint[] = [];
  private lastAccepted: QuantizedPoint | null = null;
  private chunkIndex = 0;
  private nextChunkStartsSegment = false;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly flushIntervalMs: number;
  private readonly maxChunks: number;
  private readonly onFlush: (chunkIndex: number, encoded: string) => void;

  constructor(
    onFlush: (chunkIndex: number, encoded: string) => void,
    flushIntervalMs = 50,
    maxChunks = MAX_CHUNKS_PER_STROKE,
  ) {
    this.onFlush = onFlush;
    this.flushIntervalMs = flushIntervalMs;
    this.maxChunks = maxChunks;
  }

  startNewSegment(): void {
    this.flushNow();
    this.lastAccepted = null;
    if (this.chunkIndex > 0) {
      this.nextChunkStartsSegment = true;
    }
  }

  pushNormPoint(normX: number, normY: number, force = false): boolean {
    if (this.chunkIndex >= this.maxChunks) return false;
    const qp = quantizePoint(normX, normY);

    if (!force && this.lastAccepted) {
      const dx = qp.x - this.lastAccepted.x;
      const dy = qp.y - this.lastAccepted.y;
      if (dx * dx + dy * dy < MIN_NORM_DELTA * MIN_NORM_DELTA) {
        return false;
      }
    }

    this.lastAccepted = qp;
    this.buffer.push(qp);

    if (this.buffer.length >= 12) {
      this.flushNow();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => {
        this.flushTimer = null;
        this.flushNow();
      }, this.flushIntervalMs);
    }

    return true;
  }

  flushNow(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    while (this.buffer.length > 0 && this.chunkIndex < this.maxChunks) {
      const slice = this.buffer.splice(0, MAX_POINTS_PER_CHUNK);
      const isNewSeg = this.nextChunkStartsSegment;
      this.nextChunkStartsSegment = false;
      const encoded = encodeChunk(slice, isNewSeg);
      if (encoded) {
        const idx = this.chunkIndex;
        this.chunkIndex += 1;
        this.onFlush(idx, encoded);
      }
    }
    if (this.chunkIndex >= this.maxChunks) {
      this.buffer = [];
    }
  }

  dispose(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
  }
}
