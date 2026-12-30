import { useEffect, useRef, useState } from 'react';
import { getServerNow } from '../lib/serverTime';
import type { ReactionKind, SpectatorReaction } from '../engine/types';
import { REACTION_BY_KIND, ReactionEmoji, REACTIONS } from './ReactionIcons';

interface ActiveToast {
  id: string;
  name: string;
  colorHex: string;
  kind: ReactionKind;
  expiresAt: number;
}

interface ReactionToastOverlayProps {
  reactions?: Record<string, SpectatorReaction>;
}

/**
 * Floating flat pill toasts for live spectator reactions.
 * Strictly pointer-events-none so drawing is never blocked.
 */
export function ReactionToastOverlay({ reactions }: ReactionToastOverlayProps) {
  const seenRef = useRef<Record<string, number>>({});
  const [toasts, setToasts] = useState<ActiveToast[]>([]);

  useEffect(() => {
    if (!reactions) return;
    const now = getServerNow();
    const added: ActiveToast[] = [];

    for (const [uid, r] of Object.entries(reactions)) {
      if (!r || typeof r.at !== 'number') continue;
      if (seenRef.current[uid] === r.at) continue;
      seenRef.current[uid] = r.at;

      // Ignore stale reactions from > 4s ago (e.g. on page refresh)
      if (now - r.at > 4000) continue;

      added.push({
        id: `${uid}-${r.at}`,
        name: r.name,
        colorHex: r.colorHex,
        kind: r.kind,
        expiresAt: Date.now() + 2400,
      });
    }

    if (added.length > 0) {
      setToasts((prev) => [...prev, ...added].slice(-3));
    }
  }, [reactions]);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setToasts((prev) => prev.filter((t) => t.expiresAt > now));
    }, 250);
    return () => clearInterval(timer);
  }, [toasts.length]);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex flex-col items-center gap-1.5 px-4">
      {toasts.map((toast) => {
        const meta = REACTION_BY_KIND[toast.kind] ?? REACTIONS[0];
        return (
          <div
            key={toast.id}
            className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#141413] bg-[#FFFFFF] px-3 py-1 text-xs font-bold text-[#141413] shadow-[2px_2px_0_#141413]"
          >
            <ReactionEmoji kind={toast.kind} className="h-4 w-4 shrink-0" />
            <span
              className="h-2.5 w-2.5 rounded-full border border-[#141413]/40 shrink-0"
              style={{ backgroundColor: toast.colorHex }}
            />
            <span className="max-w-[90px] truncate">{toast.name}</span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: meta.bgHex }}
            >
              {meta.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

interface ReactionBarProps {
  onReact: (kind: ReactionKind) => Promise<void>;
}

export function ReactionBar({ onReact }: ReactionBarProps) {
  const [cooldown, setCooldown] = useState(false);

  const handleTap = async (kind: ReactionKind) => {
    if (cooldown) return;
    setCooldown(true);
    try {
      await onReact(kind);
    } catch {
      // Ignore rate-limit race errors
    } finally {
      setTimeout(() => setCooldown(false), 1600);
    }
  };

  return (
    <div className="ink-card-flat bg-[#FFFFFF] px-2.5 py-2">
      <div className="grid grid-cols-6 gap-1">
        {REACTIONS.map((item) => (
          <button
            key={item.kind}
            type="button"
            disabled={cooldown}
            onClick={() => void handleTap(item.kind)}
            className={[
              'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-[#141413] bg-[#F5F4EF] px-0.5 py-1.5 font-bold text-[#141413] transition-opacity',
              cooldown ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer active:bg-[#EAE8E0]',
            ].join(' ')}
            aria-label={`React ${item.label}`}
          >
            <ReactionEmoji kind={item.kind} className="h-5 w-5" />
            <span className="max-w-full truncate px-0.5 text-[9px] leading-tight">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
