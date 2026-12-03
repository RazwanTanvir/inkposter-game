import { Check } from 'lucide-react';
import { getMonogram } from '../lib/palette';
import type { Player } from '../engine/types';

interface TurnOrderStripProps {
  turnOrder: string[];
  activeTurnIndex: number;
  players: Record<string, Player>;
}

export function TurnOrderStrip({
  turnOrder,
  activeTurnIndex,
  players,
}: TurnOrderStripProps) {
  return (
    <div className="flex items-center gap-1.5 overflow-x-auto py-1">
      {turnOrder.map((uid, idx) => {
        const player = players[uid];
        if (!player) return null;
        const done = idx < activeTurnIndex;
        const active = idx === activeTurnIndex;

        return (
          <div
            key={`${uid}-${idx}`}
            title={player.name}
            style={{
              backgroundColor: done || active ? player.colorHex : '#EAE8E0',
              color: done || active ? '#FFFFFF' : '#5E5C54',
            }}
            className={[
              'flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-bold transition-transform',
              active
                ? 'border-2 border-[#141413] scale-110 shadow-[2px_2px_0_#141413]'
                : 'border-[#141413]/40',
              done ? 'opacity-65' : '',
            ].join(' ')}
          >
            {done ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : getMonogram(player.name)}
          </div>
        );
      })}
    </div>
  );
}
