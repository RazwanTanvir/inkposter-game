import { describe, expect, it } from 'vitest';
import { computeWordCommitment, generateSalt, verifyWordCommitment } from '../../src/lib/crypto';

describe('SHA-256 word commitment', () => {
  it('verifies matching salt + word and rejects tampering', async () => {
    const salt = generateSalt();
    expect(salt).toHaveLength(32);

    const commitment = await computeWordCommitment(salt, 'Giraffe');
    expect(commitment).toHaveLength(64);

    expect(await verifyWordCommitment(salt, 'Giraffe', commitment)).toBe(true);
    expect(await verifyWordCommitment(salt, 'a giraffes!', commitment)).toBe(true);
    expect(await verifyWordCommitment(salt, 'Elephant', commitment)).toBe(false);
    expect(await verifyWordCommitment('wrong-salt', 'Giraffe', commitment)).toBe(false);
  });
});
