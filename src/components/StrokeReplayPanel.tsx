import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { getMonogram } from '../lib/palette';
import type { Player } from '../engine/types';

interface StrokeReplayPanelProps {
  players: Record<string, Player>;
  turnOrder: string[];
  totalStrokes: number;
  highlightPlayerUid: string | null;
  onHighlightPlayer: (uid: string | null) => void;
  maxStrokeCount: number | undefined;
  onMaxStrokeCountChange: (count: number | undefined) => void;
}

export function StrokeReplayPanel({
  players,
  turnOrder,
  totalStrokes,
  highlightPlayerUid,
  onHighlightPlayer,
  maxStrokeCount,
  onMaxStrokeCountChange,
}: StrokeReplayPanelProps) {
  const [playing, setPlaying] = useState(false);

  const uniqueDrawingUids = Array.from(new Set(turnOrder)).filter((uid) => players[uid]);
  const currentCount = maxStrokeCount ?? totalStrokes;

  useEffect(() => {
    if (!playing) return;
    if (currentCount >= totalStrokes) {
      setPlaying(false);
      onMaxStrokeCountChange(undefined);
      return;
    }

    const timer = setTimeout(() => {
      onMaxStrokeCountChange(currentCount + 1);
    }, 550);

    return () => clearTimeout(timer);
  }, [playing, currentCount, totalStrokes, onMaxStrokeCountChange]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (currentCount >= totalStrokes) {
      onMaxStrokeCountChange(0);
    }
    setPlaying(true);
  };

  return (
    <div className="ink-card-flat bg-[#FFFFFF] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
          Inspect Strokes
        </span>
        {totalStrokes > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={togglePlay}
              className="inline-flex items-center gap-1 rounded-lg border border-[#141413] bg-[#F5F4EF] px-2.5 py-1 text-xs font-bold text-[#141413] cursor-pointer"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? 'Pause' : 'Replay'}
            </button>
            {maxStrokeCount !== undefined && (
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  onMaxStrokeCountChange(undefined);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#141413] bg-[#FFFFFF] px-2 py-1 text-xs font-semibold text-[#5E5C54] cursor-pointer"
                title="Show all strokes"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                All
              </button>
            )}
          </div>
        )}
      </div>

      {totalStrokes > 0 && (
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={totalStrokes}
            value={currentCount}
            onChange={(e) => {
              setPlaying(false);
              const val = Number(e.target.value);
              onMaxStrokeCountChange(val >= totalStrokes ? undefined : val);
            }}
            className="w-full accent-[#141413]"
            aria-label="Stroke replay scrubber"
          />
          <span className="font-mono-tabular text-xs font-bold text-[#141413] w-12 text-right">
            {currentCount}/{totalStrokes}
          </span>
        </div>
      )}

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => onHighlightPlayer(null)}
          className={[
            'shrink-0 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer',
            highlightPlayerUid === null
              ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
              : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
          ].join(' ')}
        >
          Everyone
        </button>

        {uniqueDrawingUids.map((uid) => {
          const p = players[uid];
          if (!p) return null;
          const active = highlightPlayerUid === uid;
          return (
            <button
              key={uid}
              type="button"
              onClick={() => onHighlightPlayer(active ? null : uid)}
              style={active ? { backgroundColor: p.colorHex, color: '#FFFFFF' } : undefined}
              className={[
                'inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer',
                active
                  ? 'border-[#141413]'
                  : 'border-[#D6D3C9] bg-[#FFFFFF] text-[#141413]',
              ].join(' ')}
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-[#141413]/40"
                style={{ backgroundColor: active ? '#FFFFFF' : p.colorHex }}
              />
              <span>{p.name}</span>
              <span className="opacity-65 text-[10px]">({getMonogram(p.name)})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
