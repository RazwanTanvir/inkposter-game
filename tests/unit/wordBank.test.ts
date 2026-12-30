import { describe, expect, it } from 'vitest';
import { pickWord, WORD_BANK, WORD_CATEGORIES } from '../../src/lib/wordBank';

describe('WORD_BANK descriptions and BD packs', () => {
  it('gives every word a clear non-empty description <= 140 chars', () => {
    expect(WORD_BANK.length).toBeGreaterThan(400);
    for (const entry of WORD_BANK) {
      expect(entry.description.trim().length, entry.word).toBeGreaterThan(10);
      expect(entry.description.length, entry.word).toBeLessThanOrEqual(140);
    }
  });

  it('includes BD Food and BD Culture categories (and NOT BD Campus)', () => {
    expect(WORD_CATEGORIES).toContain('BD Food');
    expect(WORD_CATEGORIES).toContain('BD Culture');
    expect(WORD_CATEGORIES).not.toContain('BD Campus');

    const bdFood = WORD_BANK.filter((w) => w.category === 'BD Food');
    const bdCulture = WORD_BANK.filter((w) => w.category === 'BD Culture');
    expect(bdFood.length).toBeGreaterThanOrEqual(25);
    expect(bdCulture.length).toBeGreaterThanOrEqual(25);
  });

  it('pickWord("BD_PACK") returns only BD Food or BD Culture entries', () => {
    for (let i = 0; i < 30; i += 1) {
      const picked = pickWord('BD_PACK');
      expect(['BD Food', 'BD Culture']).toContain(picked.category);
    }
  });
});
