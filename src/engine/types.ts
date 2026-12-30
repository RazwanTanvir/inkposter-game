import type { CategoryFilter } from '../lib/wordBank';

export type GameMode = 'CLASSIC' | 'GAME_MASTER';
export type TieRule = 'IMPOSTER_WINS' | 'REVOTE';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'DRAWING'
  | 'VOTING'
  | 'TALLYING'
  | 'FINAL_GUESS'
  | 'RESULTS';

export type PlayerRoleType = 'PLAYER' | 'GAME_MASTER' | 'SPECTATOR';
export type SecretRole = 'ARTIST' | 'IMPOSTER' | 'GAME_MASTER' | 'SPECTATOR';

export type RoundOutcome =
  | 'ARTISTS_WIN'
  | 'IMPOSTER_STOLE_WIN'
  | 'IMPOSTER_ESCAPED';

export interface RoomMeta {
  roomCode: string;
  hostUid: string;
  createdAt: number;
  expiresAt: number;
  locked: boolean;
  closed?: boolean;
}

export interface RoomSettings {
  mode: GameMode;
  rounds: number; // 1 | 2 | 3
  turnDurationMs: number; // 0 = unlimited | 10000 | 12000 | 15000 | 20000
  unlimitedStrokes?: boolean;
  imposterCount: number; // 1 | 2
  categoryFilter: CategoryFilter;
  tieRule: TieRule;
}

export interface RoomPublic {
  phase: GamePhase;
  roundId: number;
  dealerUid: string;
  category: string | null;
  wordCommitment: string | null;
  usedWordIds?: Record<string, boolean>;
  turnOrder: string[];
  totalTurns: number;
  activeTurnIndex: number;
  activeDrawerUid: string | null;
  handoffMs: number;
  turnStartedAt: number | null;
  voteStartedAt?: number | null;
  guessStartedAt?: number | null;
  guessDurationMs?: number;
  guessDeadline: number | null;
  revoteCount?: number;
  takenColors: Record<string, string>;
}

export interface Player {
  name: string;
  colorId: string;
  colorHex: string;
  joinedAt: number;
  roleType: PlayerRoleType;
  score: number;
}

export interface Presence {
  online: boolean;
  lastSeen: number;
}

export interface PrivateRole {
  role: SecretRole;
  word?: string;
  description?: string;
  salt?: string;
  aliases?: string[];
}

export interface DealerVault {
  word: string;
  description?: string;
  salt: string;
  aliases?: string[];
  imposterUids: Record<string, boolean>;
}

export interface RawStroke {
  playerUid: string;
  colorHex: string;
  done?: boolean;
  skipped?: boolean;
  chunks?: Record<string, string>;
}

export interface PointNorm {
  x: number; // 0..1
  y: number; // 0..1
}

export interface Stroke {
  turnIndex: number;
  playerUid: string;
  colorHex: string;
  done: boolean;
  skipped: boolean;
  points: PointNorm[];
  segments: PointNorm[][];
}

export interface VoteTally {
  accusedUid: string | null;
  isTie: boolean;
  imposterCaught: boolean;
  imposterUids: Record<string, boolean>;
  counts: Record<string, number>;
}

export interface FinalGuess {
  text: string;
  submittedAt: number;
  submittedByUid: string;
}

export type ReactionKind = 'NINJA' | 'SUS' | 'GENIUS' | 'CONFUSED' | 'LMAO' | 'CHAOS';

export interface SpectatorReaction {
  kind: ReactionKind;
  at: number;
  name: string;
  colorHex: string;
}

export interface RoundReveal {
  word: string;
  description?: string;
  salt: string;
  aliases?: string[];
  outcome: RoundOutcome;
  guessMatched?: boolean;
}

export interface RoundData {
  ready?: Record<string, boolean>;
  strokes?: Record<string, RawStroke>;
  reactions?: Record<string, SpectatorReaction>;
  voteStatus?: Record<string, boolean>;
  votes?: Record<string, string>;
  tally?: VoteTally;
  finalGuess?: FinalGuess;
  reveal?: RoundReveal;
}

export interface RoomState {
  meta: RoomMeta;
  settings: RoomSettings;
  public: RoomPublic;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  round: RoundData;
  privateRole: PrivateRole | null;
}
