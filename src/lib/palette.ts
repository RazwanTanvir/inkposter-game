export interface InkSwatch {
  id: string;
  name: string;
  hex: string;
  textOnHex: '#FFFFFF' | '#141413';
}

/**
 * 12 solid high-contrast ink swatches verified >= 3:1 contrast against #FFFFFF canvas.
 */
export const INK_SWATCHES: readonly InkSwatch[] = [
  { id: 'crimson', name: 'Crimson', hex: '#D62828', textOnHex: '#FFFFFF' },
  { id: 'cobalt', name: 'Cobalt', hex: '#1D4ED8', textOnHex: '#FFFFFF' },
  { id: 'emerald', name: 'Emerald', hex: '#047857', textOnHex: '#FFFFFF' },
  { id: 'tangerine', name: 'Tangerine', hex: '#EA580C', textOnHex: '#FFFFFF' },
  { id: 'plum', name: 'Plum', hex: '#7E22CE', textOnHex: '#FFFFFF' },
  { id: 'teal', name: 'Teal', hex: '#0F766E', textOnHex: '#FFFFFF' },
  { id: 'magenta', name: 'Magenta', hex: '#BE185D', textOnHex: '#FFFFFF' },
  { id: 'ochre', name: 'Ochre', hex: '#A16207', textOnHex: '#FFFFFF' },
  { id: 'indigo', name: 'Indigo', hex: '#4338CA', textOnHex: '#FFFFFF' },
  { id: 'olive', name: 'Olive', hex: '#4D7C0F', textOnHex: '#FFFFFF' },
  { id: 'terracotta', name: 'Terracotta', hex: '#9A3412', textOnHex: '#FFFFFF' },
  { id: 'charcoal', name: 'Charcoal', hex: '#1F2937', textOnHex: '#FFFFFF' },
] as const;

export const INK_BY_ID: Record<string, InkSwatch> = Object.fromEntries(
  INK_SWATCHES.map((swatch) => [swatch.id, swatch]),
);

export function getSwatch(colorId: string): InkSwatch {
  return INK_BY_ID[colorId] ?? INK_SWATCHES[0];
}

export function buildTakenColorMap(
  players?: Record<string, { colorId?: string }>,
  takenColors?: Record<string, string>,
): Record<string, string> {
  const merged: Record<string, string> = { ...(takenColors ?? {}) };
  if (players) {
    for (const [uid, player] of Object.entries(players)) {
      if (player?.colorId) {
        merged[player.colorId] = uid;
      }
    }
  }
  return merged;
}

export function findFirstAvailableColorId(
  takenColors: Record<string, string>,
  myUid?: string | null,
): string | null {
  const found = INK_SWATCHES.find((swatch) => {
    const owner = takenColors[swatch.id];
    return !owner || owner === myUid;
  });
  return found ? found.id : null;
}

export function getMonogram(name: string): string {
  const cleaned = name.trim().replace(/[^a-zA-Z0-9\s]/g, '');
  if (!cleaned) return '??';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
