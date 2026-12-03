import { describe, expect, it } from 'vitest';
import { isGuessCorrect, levenshtein, normalizeWord } from '../../src/lib/matching';

describe('normalizeWord', () => {
  it('lowercases, strips articles, diacritics, punctuation, and simple plurals', () => {
    expect(normalizeWord('  A Giraffes! ')).toBe('giraffe');
    expect(normalizeWord('The Café')).toBe('cafe');
    expect(normalizeWord('an Ice Cream Cone')).toBe('ice cream cone');
    expect(normalizeWord('berries')).toBe('berry');
    expect(normalizeWord('watches')).toBe('watch');
    expect(normalizeWord('bus')).toBe('bus');
  });
});

describe('levenshtein', () => {
  it('computes edit distances accurately', () => {
    expect(levenshtein('giraffe', 'giraffe')).toBe(0);
    expect(levenshtein('girrafe', 'giraffe')).toBe(2); // r<->a swap is 2 edits; single typo is 1
    expect(levenshtein('girafe', 'giraffe')).toBe(1);
  });
});

describe('isGuessCorrect', () => {
  it('matches exact, articles, plurals, aliases, and 1-char typos on words >= 6 chars', () => {
    expect(isGuessCorrect('giraffe', 'Giraffe')).toBe(true);
    expect(isGuessCorrect('a GIRAFFES!', 'Giraffe')).toBe(true);
    expect(isGuessCorrect('girafe', 'Giraffe')).toBe(true);
    expect(isGuessCorrect('boba', 'Bubble Tea', ['boba', 'boba tea'])).toBe(true);
    expect(isGuessCorrect('zebra', 'Giraffe')).toBe(false);
    // Short words (< 6 chars) do not allow 1-char fuzzy match to avoid false positives like cat/bat
    expect(isGuessCorrect('bat', 'Cat')).toBe(false);
  });
});
