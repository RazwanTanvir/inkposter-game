/**
 * Normalize a word or guess for deterministic, fair mobile matching.
 */
export function normalizeWord(input: string): string {
  let s = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip leading English articles
  s = s.replace(/^(a|an|the)\s+/, '').trim();

  // Simple plural normalization for trailing tokens >= 4 chars
  const parts = s.split(' ').filter(Boolean);
  if (parts.length > 0) {
    const last = parts[parts.length - 1];
    if (last.length >= 4) {
      if (last.endsWith('ies') && last.length >= 5) {
        parts[parts.length - 1] = `${last.slice(0, -3)}y`;
      } else if (
        (last.endsWith('ches') ||
          last.endsWith('shes') ||
          last.endsWith('xes') ||
          last.endsWith('zes') ||
          last.endsWith('sses')) &&
        last.length >= 5
      ) {
        parts[parts.length - 1] = last.slice(0, -2);
      } else if (last.endsWith('s') && !last.endsWith('ss') && !last.endsWith('us')) {
        parts[parts.length - 1] = last.slice(0, -1);
      }
    }
  }

  return parts.join(' ');
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

export function isGuessCorrect(
  rawGuess: string,
  secretWord: string,
  aliases: string[] = [],
): boolean {
  const guess = normalizeWord(rawGuess);
  if (!guess) return false;

  const targets = [secretWord, ...aliases].map(normalizeWord).filter(Boolean);
  for (const target of targets) {
    if (guess === target) return true;
    // Allow 1-character typo for words >= 6 chars (e.g. "Girrafe" -> "Giraffe")
    if (target.length >= 6 && levenshtein(guess, target) <= 1) {
      return true;
    }
  }

  return false;
}
