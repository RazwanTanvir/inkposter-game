import { useCallback, useState } from 'react';

const MUTE_KEY = 'inkposter_haptics_muted';

export function useHaptics() {
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleMuted = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const vibrate = useCallback(
    (pattern: number | number[]) => {
      if (muted) return;
      try {
        navigator.vibrate?.(pattern);
      } catch {
        // Ignore unsupported browsers
      }
    },
    [muted],
  );

  return { muted, toggleMuted, vibrate };
}
