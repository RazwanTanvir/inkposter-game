import { describe, expect, it } from 'vitest';
import {
  buildTakenColorMap,
  findFirstAvailableColorId,
  INK_SWATCHES,
} from '../../src/lib/palette';

describe('palette taken-color helpers', () => {
  it('merges takenColors and active player colorIds without losing claims', () => {
    const merged = buildTakenColorMap(
      {
        u1: { colorId: 'crimson' },
        u2: { colorId: 'cobalt' },
      },
      {
        emerald: 'u3',
      },
    );
    expect(merged).toEqual({
      crimson: 'u1',
      cobalt: 'u2',
      emerald: 'u3',
    });
  });

  it('finds the first available color not claimed by another player', () => {
    expect(
      findFirstAvailableColorId({ crimson: 'u1', cobalt: 'u2' }, 'u99'),
    ).toBe('emerald');

    // Own claimed color stays valid
    expect(findFirstAvailableColorId({ crimson: 'u1' }, 'u1')).toBe('crimson');

    // Returns null when all 12 swatches are claimed by others
    const allTaken = Object.fromEntries(
      INK_SWATCHES.map((s, idx) => [s.id, `other_${idx}`]),
    );
    expect(findFirstAvailableColorId(allTaken, 'u99')).toBeNull();
  });
});
