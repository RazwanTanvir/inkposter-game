import {
  endAt,
  get,
  limitToFirst,
  orderByChild,
  query,
  ref,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { db } from '../lib/firebase';
import { isGuessCorrect } from '../lib/matching';
import {
  buildTakenColorMap,
  getSwatch,
} from '../lib/palette';
import { generateRoomCode, sanitizeRoomCode } from '../lib/roomUrl';
import { getServerNow } from '../lib/serverTime';
import type {
  DealerVault,
  GameMode,
  GamePhase,
  Player,
  PrivateRole,
  ReactionKind,
  RoomMeta,
  RoomPublic,
  RoomSettings,
  RoundOutcome,
  VoteTally,
} from './types';

const ROOM_TTL_MS = 86_400_000;

export const DEFAULT_SETTINGS: RoomSettings = {
  mode: 'CLASSIC',
  rounds: 2,
  turnDurationMs: 12000,
  unlimitedStrokes: false,
  imposterCount: 1,
  categoryFilter: 'ALL',
  tieRule: 'IMPOSTER_WINS',
};

function sanitizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 14);
}

/**
 * Piggybacked zero-server garbage collection: cleans up to 5 rooms older than 24h.
 */
async function pruneExpiredRooms(): Promise<void> {
  try {
    const cutoff = getServerNow() - ROOM_TTL_MS;
    const q = query(
      ref(db, 'roomIndex'),
      orderByChild('createdAt'),
      endAt(cutoff),
      limitToFirst(5),
    );
    const snap = await get(q);
    if (!snap.exists()) return;
    const val = snap.val() as Record<string, { createdAt: number }>;
    const updates: Record<string, null> = {};
    for (const code of Object.keys(val)) {
      updates[`roomIndex/${code}`] = null;
      updates[`rooms/${code}`] = null;
    }
    if (Object.keys(updates).length > 0) {
      await update(ref(db), updates);
    }
  } catch {
    // Non-critical cleanup; ignore errors if concurrent clients race
  }
}

export async function createRoom(
  uid: string,
  nickname: string,
  colorId: string,
): Promise<string> {
  const cleanName = sanitizeName(nickname);
  if (!cleanName) throw new Error('Please enter a nickname.');
  const swatch = getSwatch(colorId);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const roomCode = generateRoomCode(4);
    const indexSnap = await get(ref(db, `roomIndex/${roomCode}`));
    if (indexSnap.exists()) continue;

    const updates: Record<string, unknown> = {
      [`roomIndex/${roomCode}`]: {
        createdAt: serverTimestamp(),
      },
      [`rooms/${roomCode}/meta`]: {
        roomCode,
        hostUid: uid,
        createdAt: serverTimestamp(),
        locked: false,
      },
      [`rooms/${roomCode}/settings`]: DEFAULT_SETTINGS,
      [`rooms/${roomCode}/public`]: {
        phase: 'LOBBY',
        roundId: 0,
        dealerUid: uid,
        handoffMs: 1500,
        totalTurns: 0,
        activeTurnIndex: 0,
        takenColors: {
          [swatch.id]: uid,
        },
      },
      [`rooms/${roomCode}/players/${uid}`]: {
        name: cleanName,
        colorId: swatch.id,
        colorHex: swatch.hex,
        joinedAt: serverTimestamp(),
        roleType: 'PLAYER',
        score: 0,
      },
      [`rooms/${roomCode}/presence/${uid}`]: {
        online: true,
        lastSeen: serverTimestamp(),
      },
    };

    await update(ref(db), updates);
    void pruneExpiredRooms();
    return roomCode;
  }

  throw new Error('Could not allocate a unique room code. Please try again.');
}

export async function joinRoom(
  rawRoomCode: string,
  uid: string,
  nickname: string,
  preferredColorId: string,
): Promise<string> {
  const roomCode = sanitizeRoomCode(rawRoomCode);
  if (roomCode.length !== 4) throw new Error('Room code must be 4 characters.');
  const cleanName = sanitizeName(nickname);
  if (!cleanName) throw new Error('Please enter a nickname.');

  const [metaSnap, pubSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${roomCode}/meta`)),
    get(ref(db, `rooms/${roomCode}/public`)),
    get(ref(db, `rooms/${roomCode}/players`)),
  ]);

  if (!metaSnap.exists() || !pubSnap.exists()) {
    throw new Error(`Room ${roomCode} was not found or has expired.`);
  }

  const meta = metaSnap.val() as RoomMeta;
  const pub = pubSnap.val() as RoomPublic;
  const players = (playersSnap.val() ?? {}) as Record<string, Player>;
  const existing = players[uid];

  if (meta.closed) {
    throw new Error('This room has been closed by the host.');
  }

  if (existing) {
    // Rejoin existing seat seamlessly
    await update(ref(db), {
      [`rooms/${roomCode}/players/${uid}/name`]: cleanName,
      [`rooms/${roomCode}/presence/${uid}`]: {
        online: true,
        lastSeen: serverTimestamp(),
      },
    });
    return roomCode;
  }

  if (meta.locked) {
    throw new Error('This room is locked by the host.');
  }

  if (Object.keys(players).length >= 12) {
    throw new Error('Room is full (12 players maximum).');
  }

  const takenColors = buildTakenColorMap(players, pub.takenColors);
  const chosenSwatch = getSwatch(preferredColorId);
  if (takenColors[chosenSwatch.id] && takenColors[chosenSwatch.id] !== uid) {
    throw new Error(
      `${chosenSwatch.name} is already taken in this room. Please pick another ink color.`,
    );
  }
  if (Object.keys(takenColors).length >= 12 && !takenColors[chosenSwatch.id]) {
    throw new Error('All 12 ink colors are currently taken.');
  }

  const roleType = pub.phase === 'LOBBY' ? 'PLAYER' : 'SPECTATOR';

  await update(ref(db), {
    [`rooms/${roomCode}/public/takenColors/${chosenSwatch.id}`]: uid,
    [`rooms/${roomCode}/players/${uid}`]: {
      name: cleanName,
      colorId: chosenSwatch.id,
      colorHex: chosenSwatch.hex,
      joinedAt: serverTimestamp(),
      roleType,
      score: 0,
    },
    [`rooms/${roomCode}/presence/${uid}`]: {
      online: true,
      lastSeen: serverTimestamp(),
    },
  });

  return roomCode;
}

export async function switchPlayerColor(
  roomCode: string,
  uid: string,
  oldColorId: string,
  newColorId: string,
): Promise<void> {
  if (oldColorId === newColorId) return;
  const swatch = getSwatch(newColorId);

  const [takenSnap, playersSnap] = await Promise.all([
    get(ref(db, `rooms/${roomCode}/public/takenColors`)),
    get(ref(db, `rooms/${roomCode}/players`)),
  ]);
  const takenColors = buildTakenColorMap(
    (playersSnap.val() ?? {}) as Record<string, Player>,
    (takenSnap.val() ?? {}) as Record<string, string>,
  );
  if (takenColors[swatch.id] && takenColors[swatch.id] !== uid) {
    throw new Error(`${swatch.name} is already picked by another player.`);
  }

  await update(ref(db), {
    [`rooms/${roomCode}/public/takenColors/${oldColorId}`]: null,
    [`rooms/${roomCode}/public/takenColors/${swatch.id}`]: uid,
    [`rooms/${roomCode}/players/${uid}/colorId`]: swatch.id,
    [`rooms/${roomCode}/players/${uid}/colorHex`]: swatch.hex,
  });
}

export async function updateRoomSettings(
  roomCode: string,
  nextSettings: RoomSettings,
): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/settings`), nextSettings);
}

export async function toggleRoomLock(roomCode: string, locked: boolean): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/meta`), { locked });
}

export async function closeRoom(roomCode: string): Promise<void> {
  await update(ref(db, `rooms/${roomCode}/meta`), {
    closed: true,
    locked: true,
  });
}

export async function transferHost(
  roomCode: string,
  currentHostUid: string,
  newHostUid: string,
  phase: GamePhase,
  mode: GameMode,
): Promise<void> {
  if (currentHostUid === newHostUid) return;
  const updates: Record<string, unknown> = {
    [`rooms/${roomCode}/meta/hostUid`]: newHostUid,
  };
  if (phase === 'LOBBY') {
    updates[`rooms/${roomCode}/public/dealerUid`] = newHostUid;
    if (mode === 'GAME_MASTER') {
      updates[`rooms/${roomCode}/players/${currentHostUid}/roleType`] = 'PLAYER';
      updates[`rooms/${roomCode}/players/${newHostUid}/roleType`] = 'GAME_MASTER';
    }
  }
  await update(ref(db), updates);
}

export async function kickPlayer(
  roomCode: string,
  targetUid: string,
  targetColorId: string,
): Promise<void> {
  await update(ref(db), {
    [`rooms/${roomCode}/players/${targetUid}`]: null,
    [`rooms/${roomCode}/public/takenColors/${targetColorId}`]: null,
  });
}

export async function markPlayerReady(
  roomCode: string,
  roundId: number,
  uid: string,
): Promise<void> {
  await update(ref(db), {
    [`rooms/${roomCode}/rounds/${roundId}/ready/${uid}`]: true,
  });
}

export async function beginDrawingPhase(roomCode: string): Promise<void> {
  await update(ref(db), {
    [`rooms/${roomCode}/public/phase`]: 'DRAWING',
    [`rooms/${roomCode}/public/turnStartedAt`]: serverTimestamp(),
  });
}

export interface AdvanceTurnInput {
  roomCode: string;
  roundId: number;
  currentTurnIndex: number;
  turnOrder: string[];
  totalTurns: number;
  skipped?: boolean;
  drawerUid?: string;
  drawerColorHex?: string;
}

export async function advanceTurn(input: AdvanceTurnInput): Promise<void> {
  const {
    roomCode,
    roundId,
    currentTurnIndex,
    turnOrder,
    totalTurns,
    skipped = false,
    drawerUid,
    drawerColorHex,
  } = input;

  const updates: Record<string, unknown> = {
    [`rooms/${roomCode}/rounds/${roundId}/strokes/${currentTurnIndex}/done`]: true,
  };

  if (skipped && drawerUid && drawerColorHex) {
    updates[`rooms/${roomCode}/rounds/${roundId}/strokes/${currentTurnIndex}/playerUid`] =
      drawerUid;
    updates[`rooms/${roomCode}/rounds/${roundId}/strokes/${currentTurnIndex}/colorHex`] =
      drawerColorHex;
    updates[`rooms/${roomCode}/rounds/${roundId}/strokes/${currentTurnIndex}/skipped`] = true;
  }

  const nextIndex = currentTurnIndex + 1;
  if (nextIndex < totalTurns) {
    updates[`rooms/${roomCode}/public/activeTurnIndex`] = nextIndex;
    updates[`rooms/${roomCode}/public/activeDrawerUid`] = turnOrder[nextIndex];
    updates[`rooms/${roomCode}/public/turnStartedAt`] = serverTimestamp();
  } else {
    updates[`rooms/${roomCode}/public/phase`] = 'VOTING';
    updates[`rooms/${roomCode}/public/activeDrawerUid`] = null;
    updates[`rooms/${roomCode}/public/voteStartedAt`] = serverTimestamp();
  }

  await update(ref(db), updates);
}

export async function submitVote(
  roomCode: string,
  roundId: number,
  voterUid: string,
  targetUid: string,
): Promise<void> {
  await update(ref(db), {
    [`rooms/${roomCode}/rounds/${roundId}/votes/${voterUid}`]: targetUid,
    [`rooms/${roomCode}/rounds/${roundId}/voteStatus/${voterUid}`]: true,
  });
}

export async function lockVotingToTally(roomCode: string): Promise<void> {
  await update(ref(db), {
    [`rooms/${roomCode}/public/phase`]: 'TALLYING',
  });
}

export async function resolveTally(
  roomCode: string,
  roundId: number,
  players: Record<string, Player>,
  settings: RoomSettings,
  revoteCount: number,
): Promise<void> {
  const [votesSnap, vaultSnap] = await Promise.all([
    get(ref(db, `rooms/${roomCode}/rounds/${roundId}/votes`)),
    get(ref(db, `rooms/${roomCode}/rounds/${roundId}/dealerVault`)),
  ]);

  if (!vaultSnap.exists()) {
    throw new Error('Dealer vault missing.');
  }

  const votes = (votesSnap.val() ?? {}) as Record<string, string>;
  const vault = vaultSnap.val() as DealerVault;

  const counts: Record<string, number> = {};
  for (const targetUid of Object.values(votes)) {
    counts[targetUid] = (counts[targetUid] ?? 0) + 1;
  }

  let maxVotes = 0;
  let leaders: string[] = [];
  for (const [uid, count] of Object.entries(counts)) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [uid];
    } else if (count === maxVotes) {
      leaders.push(uid);
    }
  }

  const isTie = leaders.length !== 1 || maxVotes === 0;
  if (isTie && settings.tieRule === 'REVOTE' && revoteCount < 1) {
    await update(ref(db), {
      [`rooms/${roomCode}/public/phase`]: 'VOTING',
      [`rooms/${roomCode}/public/revoteCount`]: revoteCount + 1,
      [`rooms/${roomCode}/public/voteStartedAt`]: serverTimestamp(),
      [`rooms/${roomCode}/rounds/${roundId}/votes`]: null,
      [`rooms/${roomCode}/rounds/${roundId}/voteStatus`]: null,
    });
    return;
  }

  const accusedUid = !isTie ? leaders[0] : null;
  const imposterCaught = Boolean(accusedUid && vault.imposterUids[accusedUid]);

  const tally: VoteTally = {
    accusedUid,
    isTie,
    imposterCaught,
    imposterUids: vault.imposterUids,
    counts: Object.keys(counts).length > 0 ? counts : { _none: 0 },
  };

  if (imposterCaught) {
    const guessDurationMs = settings.turnDurationMs === 0 ? 0 : 30000;
    await update(ref(db), {
      [`rooms/${roomCode}/rounds/${roundId}/tally`]: tally,
      [`rooms/${roomCode}/public/phase`]: 'FINAL_GUESS',
      [`rooms/${roomCode}/public/guessStartedAt`]: serverTimestamp(),
      [`rooms/${roomCode}/public/guessDurationMs`]: guessDurationMs,
      [`rooms/${roomCode}/public/guessDeadline`]:
        guessDurationMs === 0 ? null : getServerNow() + guessDurationMs,
    });
    return;
  }

  const updates: Record<string, unknown> = {
    [`rooms/${roomCode}/rounds/${roundId}/tally`]: tally,
    [`rooms/${roomCode}/rounds/${roundId}/reveal`]: {
      word: vault.word,
      description: vault.description ?? '',
      salt: vault.salt,
      aliases: vault.aliases ?? [],
      outcome: 'IMPOSTER_ESCAPED' as RoundOutcome,
      guessMatched: false,
    },
    [`rooms/${roomCode}/public/phase`]: 'RESULTS',
  };

  for (const impUid of Object.keys(vault.imposterUids)) {
    if (players[impUid]) {
      updates[`rooms/${roomCode}/players/${impUid}/score`] =
        (players[impUid].score ?? 0) + 2;
    }
  }

  await update(ref(db), updates);
}

export async function submitFinalGuess(
  roomCode: string,
  roundId: number,
  uid: string,
  guessText: string,
): Promise<void> {
  const cleaned = guessText.trim().slice(0, 40);
  if (!cleaned) throw new Error('Enter a guess first.');
  await set(ref(db, `rooms/${roomCode}/rounds/${roundId}/finalGuess`), {
    text: cleaned,
    submittedAt: serverTimestamp(),
    submittedByUid: uid,
  });
}

export async function finalizeResults(
  roomCode: string,
  roundId: number,
  players: Record<string, Player>,
  tally: VoteTally,
  guessText: string | null,
  privateRole: PrivateRole | null,
  isDealer: boolean,
): Promise<void> {
  let word = privateRole?.word;
  let description = privateRole?.description;
  let salt = privateRole?.salt;
  let aliases = privateRole?.aliases ?? [];

  if ((!word || !salt) && isDealer) {
    const vaultSnap = await get(ref(db, `rooms/${roomCode}/rounds/${roundId}/dealerVault`));
    if (vaultSnap.exists()) {
      const vault = vaultSnap.val() as DealerVault;
      word = vault.word;
      description = vault.description;
      salt = vault.salt;
      aliases = vault.aliases ?? [];
    }
  }

  if (!word || !salt) {
    throw new Error('Missing word credentials to finalize round.');
  }

  const guessMatched = guessText ? isGuessCorrect(guessText, word, aliases) : false;
  const outcome: RoundOutcome = guessMatched ? 'IMPOSTER_STOLE_WIN' : 'ARTISTS_WIN';

  const updates: Record<string, unknown> = {
    [`rooms/${roomCode}/rounds/${roundId}/reveal`]: {
      word,
      description: description ?? '',
      salt,
      aliases,
      outcome,
      guessMatched,
    },
    [`rooms/${roomCode}/public/phase`]: 'RESULTS',
  };

  for (const [uid, player] of Object.entries(players)) {
    if (player.roleType !== 'PLAYER') continue;
    const isImp = Boolean(tally.imposterUids[uid]);
    if (outcome === 'IMPOSTER_STOLE_WIN' && isImp) {
      updates[`rooms/${roomCode}/players/${uid}/score`] = (player.score ?? 0) + 1;
    } else if (outcome === 'ARTISTS_WIN' && !isImp) {
      updates[`rooms/${roomCode}/players/${uid}/score`] = (player.score ?? 0) + 1;
    }
  }

  await update(ref(db), updates);
}

export async function playAgain(
  roomCode: string,
  players: Record<string, Player>,
  currentDealerUid: string,
  mode: GameMode,
  hostUid: string,
): Promise<void> {
  const sortedPlayers = Object.entries(players).sort(
    ([, a], [, b]) => a.joinedAt - b.joinedAt,
  );

  let nextDealerUid = hostUid;
  if (mode === 'CLASSIC' && sortedPlayers.length > 0) {
    const idx = sortedPlayers.findIndex(([uid]) => uid === currentDealerUid);
    nextDealerUid = sortedPlayers[(idx + 1) % sortedPlayers.length][0];
  }

  const updates: Record<string, unknown> = {
    [`rooms/${roomCode}/public/phase`]: 'LOBBY',
    [`rooms/${roomCode}/public/dealerUid`]: nextDealerUid,
    [`rooms/${roomCode}/public/category`]: null,
    [`rooms/${roomCode}/public/wordCommitment`]: null,
    [`rooms/${roomCode}/public/activeDrawerUid`]: null,
    [`rooms/${roomCode}/public/turnStartedAt`]: null,
    [`rooms/${roomCode}/public/voteStartedAt`]: null,
    [`rooms/${roomCode}/public/guessStartedAt`]: null,
    [`rooms/${roomCode}/public/guessDurationMs`]: null,
    [`rooms/${roomCode}/public/guessDeadline`]: null,
    [`rooms/${roomCode}/public/revoteCount`]: 0,
  };

  for (const [uid, player] of sortedPlayers) {
    if (mode === 'GAME_MASTER' && uid === hostUid) {
      updates[`rooms/${roomCode}/players/${uid}/roleType`] = 'GAME_MASTER';
    } else if (player.roleType === 'SPECTATOR' || player.roleType === 'GAME_MASTER') {
      updates[`rooms/${roomCode}/players/${uid}/roleType`] = 'PLAYER';
    }
  }

  await update(ref(db), updates);
}


export async function sendSpectatorReaction(
  roomCode: string,
  roundId: number,
  uid: string,
  name: string,
  colorHex: string,
  kind: ReactionKind,
): Promise<void> {
  await set(ref(db, `rooms/${roomCode}/rounds/${roundId}/reactions/${uid}`), {
    kind,
    at: serverTimestamp(),
    name: sanitizeName(name) || 'Player',
    colorHex,
  });
}