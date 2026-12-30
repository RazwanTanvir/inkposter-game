import { ref, update } from 'firebase/database';
import { db } from '../lib/firebase';
import { computeWordCommitment, generateSalt } from '../lib/crypto';
import { pickWord } from '../lib/wordBank';
import type { GameMode, Player, RoomSettings } from './types';

export interface StartRoundInput {
  roomCode: string;
  nextRoundId: number;
  dealerUid: string;
  hostUid: string;
  settings: RoomSettings;
  players: Record<string, Player>;
  usedWordIds?: Record<string, boolean>;
  customCategory?: string;
  customWord?: string;
  customDescription?: string;
}

export interface RoundDealerAdapter {
  startRound(input: StartRoundInput): Promise<void>;
}

function cryptoRandomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % maxExclusive;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = cryptoRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function resolveWordChoice(
  mode: GameMode,
  settings: RoomSettings,
  usedWordIds: Record<string, boolean> | undefined,
  customCategory?: string,
  customWord?: string,
  customDescription?: string,
): {
  wordId: string | null;
  category: string;
  word: string;
  description: string;
  aliases: string[];
} {
  const trimmedWord = customWord?.trim();
  if (mode === 'GAME_MASTER' && trimmedWord) {
    return {
      wordId: null,
      category: customCategory?.trim() || 'Custom',
      word: trimmedWord.slice(0, 40),
      description: (customDescription?.trim() || '').slice(0, 140),
      aliases: [],
    };
  }
  const picked = pickWord(settings.categoryFilter, usedWordIds);
  return {
    wordId: picked.id,
    category: picked.category,
    word: picked.word,
    description: picked.description,
    aliases: picked.aliases ?? [],
  };
}

export const sparkClientDealer: RoundDealerAdapter = {
  async startRound(input: StartRoundInput): Promise<void> {
    const {
      roomCode,
      nextRoundId,
      dealerUid,
      hostUid,
      settings,
      players,
      usedWordIds,
      customCategory,
      customWord,
      customDescription,
    } = input;

    const allEntries = Object.entries(players);
    const activePlayers = allEntries
      .filter(([uid, p]) => {
        if (settings.mode === 'GAME_MASTER' && uid === hostUid) return false;
        return p.roleType === 'PLAYER' || p.roleType === 'GAME_MASTER';
      })
      .map(([uid]) => uid);

    if (activePlayers.length < 3) {
      throw new Error('At least 3 drawing players are required to start.');
    }

    const effectiveImposterCount =
      activePlayers.length >= 6 && settings.imposterCount === 2 ? 2 : 1;

    const shuffledForRoles = shuffle(activePlayers);
    const imposterSet = new Set(shuffledForRoles.slice(0, effectiveImposterCount));
    const imposterUids: Record<string, boolean> = {};
    for (const uid of imposterSet) {
      imposterUids[uid] = true;
    }

    const baseTurnOrder = shuffle(activePlayers);
    const roundsCount = activePlayers.length > 8 ? 1 : settings.rounds;
    const turnOrder: string[] = [];
    for (let r = 0; r < roundsCount; r += 1) {
      turnOrder.push(...baseTurnOrder);
    }

    const { wordId, category, word, description, aliases } = resolveWordChoice(
      settings.mode,
      settings,
      usedWordIds,
      customCategory,
      customWord,
      customDescription,
    );

    const salt = generateSalt();
    const wordCommitment = await computeWordCommitment(salt, word);

    const updates: Record<string, unknown> = {
      [`rooms/${roomCode}/public/phase`]: 'ROLE_REVEAL',
      [`rooms/${roomCode}/public/roundId`]: nextRoundId,
      [`rooms/${roomCode}/public/dealerUid`]: dealerUid,
      [`rooms/${roomCode}/public/category`]: category,
      [`rooms/${roomCode}/public/wordCommitment`]: wordCommitment,
      [`rooms/${roomCode}/public/turnOrder`]: turnOrder,
      [`rooms/${roomCode}/public/totalTurns`]: turnOrder.length,
      [`rooms/${roomCode}/public/activeTurnIndex`]: 0,
      [`rooms/${roomCode}/public/activeDrawerUid`]: turnOrder[0],
      [`rooms/${roomCode}/public/handoffMs`]: 1500,
      [`rooms/${roomCode}/public/turnStartedAt`]: null,
      [`rooms/${roomCode}/public/voteStartedAt`]: null,
      [`rooms/${roomCode}/public/guessDeadline`]: null,
      [`rooms/${roomCode}/public/revoteCount`]: 0,
      [`rooms/${roomCode}/rounds/${nextRoundId}/dealerVault`]: {
        word,
        description,
        salt,
        aliases,
        imposterUids,
      },
    };

    if (wordId) {
      updates[`rooms/${roomCode}/public/usedWordIds/${wordId}`] = true;
    }

    for (const [uid, player] of allEntries) {
      if (settings.mode === 'GAME_MASTER' && uid === hostUid) {
        updates[`rooms/${roomCode}/players/${uid}/roleType`] = 'GAME_MASTER';
        updates[`rooms/${roomCode}/rounds/${nextRoundId}/private/${uid}`] = {
          role: 'GAME_MASTER',
          word,
          description,
          salt,
          aliases,
        };
      } else if (player.roleType === 'SPECTATOR') {
        updates[`rooms/${roomCode}/rounds/${nextRoundId}/private/${uid}`] = {
          role: 'SPECTATOR',
        };
      } else if (imposterSet.has(uid)) {
        updates[`rooms/${roomCode}/players/${uid}/roleType`] = 'PLAYER';
        updates[`rooms/${roomCode}/rounds/${nextRoundId}/private/${uid}`] = {
          role: 'IMPOSTER',
        };
      } else {
        updates[`rooms/${roomCode}/players/${uid}/roleType`] = 'PLAYER';
        updates[`rooms/${roomCode}/rounds/${nextRoundId}/private/${uid}`] = {
          role: 'ARTIST',
          word,
          description,
          salt,
          aliases,
        };
      }
    }

    await update(ref(db), updates);
  },
};
