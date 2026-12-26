import { describe, expect, it } from 'vitest';
import {
  decodeChunk,
  decodeRawStroke,
  encodeChunk,
  quantizePoint,
  StrokeChunkBatcher,
} from '../../src/engine/strokeStream';

describe('strokeStream quantization and packing', () => {
  it('quantizes normalized points to 0..10000 and clamps out-of-bounds inputs', () => {
    expect(quantizePoint(-0.2, 1.4)).toEqual({ x: 0, y: 10000 });
    expect(quantizePoint(0.2512, 0.7501)).toEqual({ x: 2512, y: 7501 });
  });

  it('encodes and decodes chunks losslessly within precision', () => {
    const encoded = encodeChunk([
      { x: 1000, y: 2000 },
      { x: 5000, y: 9999 },
    ]);
    expect(encoded).toBe('1000,2000;5000,9999');
    expect(decodeChunk(encoded)).toEqual([
      { x: 0.1, y: 0.2 },
      { x: 0.5, y: 0.9999 },
    ]);
  });

  it('sorts numeric chunk keys when reconstructing a stroke', () => {
    const stroke = decodeRawStroke(2, {
      playerUid: 'u1',
      colorHex: '#D62828',
      done: true,
      chunks: {
        '10': '3000,3000',
        '2': '2000,2000',
        '0': '1000,1000',
      },
    });
    expect(stroke.points).toEqual([
      { x: 0.1, y: 0.1 },
      { x: 0.2, y: 0.2 },
      { x: 0.3, y: 0.3 },
    ]);
  });

  it('filters micro-jitter and flushes buffered chunks', () => {
    const flushed: Array<{ idx: number; data: string }> = [];
    const batcher = new StrokeChunkBatcher((idx, data) => {
      flushed.push({ idx, data });
    }, 500);

    expect(batcher.pushNormPoint(0.5, 0.5, true)).toBe(true);
    // Tiny movement (< 0.35%) is filtered
    expect(batcher.pushNormPoint(0.501, 0.501, false)).toBe(false);
    // Larger movement is accepted
    expect(batcher.pushNormPoint(0.6, 0.6, false)).toBe(true);

    batcher.flushNow();
    expect(flushed).toEqual([{ idx: 0, data: '5000,5000;6000,6000' }]);
    batcher.dispose();
  });

  it('encodes and decodes multi-segment strokes marked with |', () => {
    const flushed: Array<{ idx: number; data: string }> = [];
    const batcher = new StrokeChunkBatcher((idx, data) => {
      flushed.push({ idx, data });
    }, 500, 300);

    expect(batcher.pushNormPoint(0.1, 0.2, true)).toBe(true);
    expect(batcher.pushNormPoint(0.2, 0.3, false)).toBe(true);
    batcher.startNewSegment();
    expect(batcher.pushNormPoint(0.8, 0.9, true)).toBe(true);
    batcher.flushNow();

    expect(flushed).toEqual([
      { idx: 0, data: '1000,2000;2000,3000' },
      { idx: 1, data: '|8000,9000' },
    ]);

    const reconstructed = decodeRawStroke(0, {
      playerUid: 'u1',
      colorHex: '#1D4ED8',
      done: true,
      chunks: Object.fromEntries(flushed.map((f) => [String(f.idx), f.data])),
    });
    expect(reconstructed.segments).toEqual([
      [
        { x: 0.1, y: 0.2 },
        { x: 0.2, y: 0.3 },
      ],
      [{ x: 0.8, y: 0.9 }],
    ]);
    expect(reconstructed.points).toEqual([
      { x: 0.1, y: 0.2 },
      { x: 0.2, y: 0.3 },
      { x: 0.8, y: 0.9 },
    ]);
    batcher.dispose();
  });
});
