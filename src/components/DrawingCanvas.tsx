import { useCallback, useEffect, useRef, useState } from 'react';
import { ref, update } from 'firebase/database';
import { db } from '../lib/firebase';
import { getServerNow } from '../lib/serverTime';
import { renderStrokes } from '../engine/canvasRenderer';
import { advanceTurn } from '../engine/roomService';
import { StrokeChunkBatcher } from '../engine/strokeStream';
import type { PointNorm, Stroke } from '../engine/types';

interface DrawingCanvasProps {
  roomCode: string;
  roundId: number;
  strokes: Stroke[];
  canDraw: boolean;
  isMyTurn: boolean;
  activeTurnIndex: number;
  turnOrder: string[];
  totalTurns: number;
  turnStartedAt: number | null;
  handoffMs: number;
  myUid: string;
  myColorHex: string;
  highlightPlayerUid?: string | null;
  maxStrokeCount?: number;
  onTurnStartHaptic?: () => void;
}

export function DrawingCanvas({
  roomCode,
  roundId,
  strokes,
  canDraw,
  isMyTurn,
  activeTurnIndex,
  turnOrder,
  totalTurns,
  turnStartedAt,
  handoffMs,
  myUid,
  myColorHex,
  highlightPlayerUid = null,
  maxStrokeCount,
  onTurnStartHaptic,
}: DrawingCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef<{ width: number; height: number }>({ width: 320, height: 320 });

  const activePointerIdRef = useRef<number | null>(null);
  const previewPointsRef = useRef<PointNorm[]>([]);
  const batcherRef = useRef<StrokeChunkBatcher | null>(null);
  const strokeCommittedRef = useRef<boolean>(false);
  const metadataSentRef = useRef<boolean>(false);

  const [inHandoff, setInHandoff] = useState(false);

  // Handoff 1.5s lock banner before active drawer can draw
  useEffect(() => {
    if (!canDraw || !isMyTurn || !turnStartedAt) {
      setInHandoff(false);
      return;
    }

    onTurnStartHaptic?.();

    const checkHandoff = () => {
      const rem = turnStartedAt + handoffMs - getServerNow();
      setInHandoff(rem > 0);
      return rem;
    };

    const rem = checkHandoff();
    if (rem <= 0) return;

    const timer = setTimeout(() => {
      setInHandoff(false);
    }, rem);

    return () => clearTimeout(timer);
  }, [canDraw, isMyTurn, turnStartedAt, handoffMs, activeTurnIndex, onTurnStartHaptic]);

  // Reset per-turn drawing refs when turn changes
  useEffect(() => {
    activePointerIdRef.current = null;
    previewPointsRef.current = [];
    strokeCommittedRef.current = false;
    metadataSentRef.current = false;
    batcherRef.current?.dispose();
    batcherRef.current = null;
  }, [roundId, activeTurnIndex]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    renderStrokes(ctx, width, height, strokes, {
      highlightPlayerUid,
      maxStrokeCount,
      previewPoints: previewPointsRef.current,
      previewColorHex: myColorHex,
    });
  }, [strokes, highlightPlayerUid, maxStrokeCount, myColorHex]);

  // HiDPI resize observer
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const size = Math.max(200, Math.floor(rect.width));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);

      sizeRef.current = { width: size, height: size };
      canvas.width = Math.floor(size * dpr);
      canvas.height = Math.floor(size * dpr);
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      redraw();
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [redraw]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const getNormalizedPoint = (clientX: number, clientY: number): PointNorm => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0.5, y: 0.5 };
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const commitTurn = useCallback(async () => {
    if (strokeCommittedRef.current) return;
    strokeCommittedRef.current = true;
    activePointerIdRef.current = null;

    batcherRef.current?.flushNow();
    batcherRef.current?.dispose();
    batcherRef.current = null;
    previewPointsRef.current = [];

    try {
      await advanceTurn({
        roomCode,
        roundId,
        currentTurnIndex: activeTurnIndex,
        turnOrder,
        totalTurns,
      });
    } catch {
      // Turn may have already been advanced by timeout watchdog
    }
  }, [roomCode, roundId, activeTurnIndex, turnOrder, totalTurns]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw || !isMyTurn || inHandoff || strokeCommittedRef.current) return;
    // Ignore secondary touches (palm/thumb rejection)
    if (activePointerIdRef.current !== null) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;

    const pt = getNormalizedPoint(e.clientX, e.clientY);
    previewPointsRef.current = [pt];

    const strokeBase = `rooms/${roomCode}/rounds/${roundId}/strokes/${activeTurnIndex}`;
    const batcher = new StrokeChunkBatcher((chunkIdx, encoded) => {
      const updates: Record<string, unknown> = {
        [`${strokeBase}/chunks/${chunkIdx}`]: encoded,
      };
      if (!metadataSentRef.current) {
        metadataSentRef.current = true;
        updates[`${strokeBase}/playerUid`] = myUid;
        updates[`${strokeBase}/colorHex`] = myColorHex;
      }
      void update(ref(db), updates).catch(() => {});
    }, 50);

    batcherRef.current = batcher;
    batcher.pushNormPoint(pt.x, pt.y, true);
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (strokeCommittedRef.current) return;
    e.preventDefault();

    const pt = getNormalizedPoint(e.clientX, e.clientY);
    const accepted = batcherRef.current?.pushNormPoint(pt.x, pt.y, false);
    if (accepted) {
      previewPointsRef.current.push(pt);
      redraw();
    }
  };

  const handlePointerFinish = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
    void commitTurn();
  };

  const borderColor = isMyTurn && canDraw ? myColorHex : '#141413';
  const borderWidth = isMyTurn && canDraw ? '4px' : '2px';

  return (
    <div
      ref={containerRef}
      className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#FFFFFF] shadow-[3px_3px_0_#141413]"
      style={{
        borderStyle: 'solid',
        borderColor,
        borderWidth,
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerFinish}
        onPointerCancel={handlePointerFinish}
        onContextMenu={(e) => e.preventDefault()}
        className="block h-full w-full no-touch-select"
        style={{
          touchAction: 'none',
          cursor: canDraw && isMyTurn && !inHandoff ? 'crosshair' : 'default',
        }}
      />

      {canDraw && isMyTurn && inHandoff && (
        <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-center">
          <div
            className="rounded-xl border-2 border-[#141413] px-4 py-2 font-display text-sm font-bold text-white shadow-[2px_2px_0_#141413]"
            style={{ backgroundColor: myColorHex }}
          >
            YOUR TURN NEXT — GET READY
          </div>
        </div>
      )}
    </div>
  );
}
