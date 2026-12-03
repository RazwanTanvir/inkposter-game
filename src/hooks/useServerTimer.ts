import { useEffect, useState } from 'react';
import { getServerNow } from '../lib/serverTime';

export interface ServerTimerState {
  remainingMs: number;
  progress: number; // 0..1 remaining fraction
}

export function useServerTimer(
  deadlineMs: number | null,
  durationMs: number,
  active: boolean,
): ServerTimerState {
  const [state, setState] = useState<ServerTimerState>(() => {
    if (!active || !deadlineMs || durationMs <= 0) {
      return { remainingMs: 0, progress: 0 };
    }
    const rem = Math.max(0, deadlineMs - getServerNow());
    return { remainingMs: rem, progress: Math.min(1, rem / durationMs) };
  });

  useEffect(() => {
    if (!active || !deadlineMs || durationMs <= 0) {
      setState({ remainingMs: 0, progress: 0 });
      return;
    }

    let rafId = 0;
    const tick = () => {
      const rem = Math.max(0, deadlineMs - getServerNow());
      setState({
        remainingMs: rem,
        progress: Math.min(1, rem / durationMs),
      });
      if (rem > 0) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [deadlineMs, durationMs, active]);

  return state;
}
