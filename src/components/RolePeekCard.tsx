import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import type { PrivateRole } from '../engine/types';

interface RolePeekCardProps {
  category: string;
  privateRole: PrivateRole | null;
  onPeeked?: () => void;
  compact?: boolean;
}

/**
 * Uniform-geometry anti-shoulder-surfing peek card.
 * Both Artists and Imposters render the exact same solid white surface,
 * border, height, and typography scale so nearby players cannot read screen
 * color glow or layout differences.
 */
export function RolePeekCard({
  category,
  privateRole,
  onPeeked,
  compact = false,
}: RolePeekCardProps) {
  const [peeking, setPeeking] = useState(false);

  const stopPeeking = useCallback(() => {
    setPeeking(false);
  }, []);

  const startPeeking = useCallback(() => {
    setPeeking(true);
    onPeeked?.();
  }, [onPeeked]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) setPeeking(false);
    };
    window.addEventListener('blur', stopPeeking);
    window.addEventListener('pointerup', stopPeeking);
    window.addEventListener('pointercancel', stopPeeking);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('blur', stopPeeking);
      window.removeEventListener('pointerup', stopPeeking);
      window.removeEventListener('pointercancel', stopPeeking);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [stopPeeking]);

  const isImposter = privateRole?.role === 'IMPOSTER';
  const isGameMaster = privateRole?.role === 'GAME_MASTER';
  const isSpectator = privateRole?.role === 'SPECTATOR';

  return (
    <div
      role="button"
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault();
        startPeeking();
      }}
      onPointerUp={stopPeeking}
      onPointerCancel={stopPeeking}
      onPointerLeave={stopPeeking}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          startPeeking();
        }
      }}
      onKeyUp={stopPeeking}
      className={[
        'ink-card no-touch-select w-full cursor-pointer select-none px-5 text-center transition-colors',
        compact ? 'py-5' : 'py-8',
        peeking ? 'bg-[#FFFFFF]' : 'bg-[#EAE8E0]',
      ].join(' ')}
      style={{ touchAction: 'none' }}
    >
      {!peeking ? (
        <div className="flex flex-col items-center justify-center gap-3 min-h-[140px]">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-[#141413] bg-[#FFFFFF]">
            <EyeOff className="h-6 w-6 text-[#141413]" />
          </div>
          <p className="font-display text-lg font-bold tracking-tight text-[#141413]">
            HOLD TO PEEK AT YOUR WORD
          </p>
          <p className="text-xs font-medium text-[#5E5C54]">
            Release your finger to hide immediately
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 min-h-[140px]">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#141413] bg-[#F5F4EF] px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#141413]">
            <Eye className="h-3.5 w-3.5" />
            Category: {category}
          </div>

          {isSpectator ? (
            <>
              <p className="font-display text-2xl font-bold text-[#141413] mt-1">
                SPECTATOR
              </p>
              <p className="text-sm text-[#5E5C54]">
                You joined mid-round. Watch the drawing and join next round!
              </p>
            </>
          ) : isImposter ? (
            <>
              <p className="font-display text-3xl font-bold tracking-tight text-[#141413] mt-1">
                ???
              </p>
              <p className="text-xs font-medium text-[#5E5C54] max-w-[260px]">
                Watch everyone else&apos;s strokes closely to figure out the word.
              </p>
              <p className="text-xs font-bold text-[#141413]">
                You are the Imposter. Blend in and guess the prompt.
              </p>
            </>
          ) : (
            <>
              <p className="font-display text-3xl font-bold tracking-tight text-[#141413] mt-1">
                {privateRole?.word ?? '...'}
              </p>
              {privateRole?.description && (
                <p className="text-xs font-medium text-[#5E5C54] max-w-[260px]">
                  {privateRole.description}
                </p>
              )}
              <p className="text-xs font-bold text-[#141413]">
                {isGameMaster
                  ? 'You are the Game Master moderating this round.'
                  : 'Draw just enough to prove you know it — not too obvious.'}
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
