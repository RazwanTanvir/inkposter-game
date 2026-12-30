import { useEffect, useState } from 'react';
import { Download, RotateCcw, ShieldAlert, ShieldCheck, Trophy } from 'lucide-react';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { HostExitControl } from '../components/HostExitControl';
import { StrokeReplayPanel } from '../components/StrokeReplayPanel';
import { verifyWordCommitment } from '../lib/crypto';
import { getMonogram } from '../lib/palette';
import { exportArtworkPng } from '../lib/pngExport';
import type {
  FinalGuess,
  Player,
  RoomMeta,
  RoomPublic,
  RoundReveal,
  Stroke,
  VoteTally,
} from '../engine/types';

interface ResultsScreenProps {
  roomCode: string;
  meta: RoomMeta;
  pub: RoomPublic;
  players: Record<string, Player>;
  tally?: VoteTally;
  votes?: Record<string, string>;
  finalGuess?: FinalGuess;
  reveal?: RoundReveal;
  strokes: Stroke[];
  myUid: string;
  onPlayAgain: () => Promise<void>;
  onTransferHost: (newHostUid: string) => Promise<void>;
  onCloseRoom: () => Promise<void>;
}

export function ResultsScreen({
  roomCode,
  meta,
  pub,
  players,
  tally,
  votes = {},
  finalGuess,
  reveal,
  strokes,
  myUid,
  onPlayAgain,
  onTransferHost,
  onCloseRoom,
}: ResultsScreenProps) {
  const [commitmentValid, setCommitmentValid] = useState<boolean | null>(null);
  const [highlightPlayerUid, setHighlightPlayerUid] = useState<string | null>(null);
  const [maxStrokeCount, setMaxStrokeCount] = useState<number | undefined>(undefined);
  const [resetting, setResetting] = useState(false);

  const isHost = meta.hostUid === myUid;

  useEffect(() => {
    let cancelled = false;
    if (!reveal?.word || !reveal?.salt || !pub.wordCommitment) {
      setCommitmentValid(null);
      return;
    }
    void verifyWordCommitment(reveal.salt, reveal.word, pub.wordCommitment).then((ok) => {
      if (!cancelled) setCommitmentValid(ok);
    });
    return () => {
      cancelled = true;
    };
  }, [reveal?.word, reveal?.salt, pub.wordCommitment]);

  const outcome = reveal?.outcome ?? 'ARTISTS_WIN';
  const bannerConfig =
    outcome === 'ARTISTS_WIN'
      ? {
          bg: '#15803D',
          title: 'Artists Win!',
          sub: finalGuess?.text
            ? `Imposter guessed "${finalGuess.text}" — wrong!`
            : 'Imposter ran out of time on their guess.',
        }
      : outcome === 'IMPOSTER_STOLE_WIN'
        ? {
            bg: '#DC2626',
            title: 'Imposter Stole the Win!',
            sub: `Caught, but guessed "${finalGuess?.text ?? reveal?.word}" correctly!`,
          }
        : {
            bg: '#DC2626',
            title: 'Imposter Escaped!',
            sub: tally?.isTie
              ? 'The vote ended in a tie — the imposter slipped away.'
              : 'The group voted out an innocent artist.',
          };

  const imposterNames = Object.keys(tally?.imposterUids ?? {})
    .map((uid) => players[uid]?.name)
    .filter(Boolean)
    .join(', ');

  const scoreboard = Object.entries(players)
    .filter(([, p]) => p.roleType !== 'SPECTATOR')
    .sort(([, a], [, b]) => b.score - a.score || a.joinedAt - b.joinedAt);

  const handlePlayAgain = async () => {
    setResetting(true);
    try {
      await onPlayAgain();
    } finally {
      setResetting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-5 pb-24">
      {/* Outcome Banner */}
      <header
        className="ink-card p-4 text-white"
        style={{ backgroundColor: bannerConfig.bg }}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-white/85">
              Round {pub.roundId} Complete
            </span>
            <h1 className="font-display text-2xl font-bold mt-0.5">{bannerConfig.title}</h1>
          </div>
          <HostExitControl
            isHost={isHost}
            players={players}
            myUid={myUid}
            onTransferHost={onTransferHost}
            onReturnToLobby={onPlayAgain}
            onCloseRoom={onCloseRoom}
          />
        </div>
        <p className="text-xs font-medium text-white/95 mt-1">{bannerConfig.sub}</p>
      </header>

      {/* Secret Word & Imposter Card */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
              Secret Word ({pub.category})
            </p>
            <p className="font-display text-3xl font-bold text-[#141413]">
              {reveal?.word ?? '…'}
            </p>
            {reveal?.description && (
              <p className="mt-1 text-xs font-medium text-[#5E5C54]">
                {reveal.description}
              </p>
            )}
          </div>
          {commitmentValid !== null && (
            <span
              className={[
                'inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold',
                commitmentValid
                  ? 'border-[#15803D] bg-[#DCFCE7] text-[#15803D]'
                  : 'border-[#DC2626] bg-[#FEF2F2] text-[#DC2626]',
              ].join(' ')}
              title="SHA-256 commitment verification"
            >
              {commitmentValid ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Verified</span>
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Mismatch</span>
                </>
              )}
            </span>
          )}
        </div>

        <div className="rounded-xl border border-[#141413] bg-[#F5F4EF] px-3 py-2 text-sm">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
            Imposter:{' '}
          </span>
          <strong className="font-display text-[#141413]">{imposterNames || 'Unknown'}</strong>
        </div>
      </section>

      {/* Artwork + Export + Replay */}
      <DrawingCanvas
        roomCode={roomCode}
        roundId={pub.roundId}
        strokes={strokes}
        canDraw={false}
        isMyTurn={false}
        activeTurnIndex={pub.activeTurnIndex}
        turnOrder={pub.turnOrder ?? []}
        totalTurns={pub.totalTurns}
        turnStartedAt={null}
        handoffMs={pub.handoffMs}
        myUid={myUid}
        myColorHex={players[myUid]?.colorHex ?? '#141413'}
        highlightPlayerUid={highlightPlayerUid}
        maxStrokeCount={maxStrokeCount}
      />

      <StrokeReplayPanel
        players={players}
        turnOrder={pub.turnOrder ?? []}
        totalStrokes={strokes.length}
        highlightPlayerUid={highlightPlayerUid}
        onHighlightPlayer={setHighlightPlayerUid}
        maxStrokeCount={maxStrokeCount}
        onMaxStrokeCountChange={setMaxStrokeCount}
      />

      {reveal && tally && (
        <button
          type="button"
          onClick={() =>
            exportArtworkPng({
              roomCode,
              category: pub.category ?? 'General',
              word: reveal.word,
              strokes,
              players,
              imposterUids: tally.imposterUids,
            })
          }
          className="ink-btn w-full bg-[#FFFFFF] px-4 py-3 text-sm text-[#141413]"
        >
          <Download className="h-4 w-4" />
          <span>Save Drawing Poster (PNG)</span>
        </button>
      )}

      {/* Vote Breakdown */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-2.5">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
          Vote Breakdown
        </h2>
        <div className="space-y-1.5">
          {Object.entries(votes).map(([voterUid, targetUid]) => {
            const voter = players[voterUid];
            const target = players[targetUid];
            if (!voter || !target) return null;
            const hitImposter = Boolean(tally?.imposterUids[targetUid]);
            return (
              <div
                key={voterUid}
                className="flex items-center justify-between rounded-lg border border-[#D6D3C9] bg-[#F5F4EF] px-3 py-1.5 text-xs"
              >
                <span className="font-semibold text-[#141413]">{voter.name}</span>
                <span className="text-[#5E5C54]">voted for</span>
                <span
                  className={[
                    'font-bold',
                    hitImposter ? 'text-[#15803D]' : 'text-[#141413]',
                  ].join(' ')}
                >
                  {target.name} {hitImposter ? '✓' : ''}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Cumulative Session Scoreboard */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Trophy className="h-4 w-4 text-[#141413]" />
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
            Session Scoreboard
          </h2>
        </div>
        <div className="space-y-1.5">
          {scoreboard.map(([uid, p]) => {
            const isImp = Boolean(tally?.imposterUids[uid]);
            return (
              <div
                key={uid}
                className="flex items-center justify-between rounded-lg border border-[#D6D3C9] bg-[#F5F4EF] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-6 w-6 items-center justify-center rounded-md border border-[#141413] text-[10px] font-bold text-white"
                    style={{ backgroundColor: p.colorHex }}
                  >
                    {getMonogram(p.name)}
                  </span>
                  <span className="font-display text-sm font-bold text-[#141413]">
                    {p.name}
                  </span>
                  {isImp && (
                    <span className="rounded bg-[#141413] px-1.5 py-0.5 text-[10px] font-bold text-white">
                      IMPOSTER
                    </span>
                  )}
                </div>
                <span className="font-mono-tabular text-sm font-bold text-[#141413]">
                  {p.score} pts
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Play Again Sticky Footer */}
      <div className="fixed inset-x-0 bottom-0 border-t-2 border-[#141413] bg-[#F5F4EF] px-4 py-3">
        <div className="mx-auto max-w-md">
          {isHost ? (
            <button
              type="button"
              disabled={resetting}
              onClick={() => void handlePlayAgain()}
              className="ink-btn w-full bg-[#141413] px-5 py-3.5 text-base text-[#FFFFFF]"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{resetting ? 'Returning to Lobby…' : 'Play Again (Same Room)'}</span>
            </button>
          ) : (
            <div className="rounded-xl border-2 border-[#141413] bg-[#FFFFFF] px-4 py-3 text-center text-sm font-bold text-[#5E5C54]">
              Waiting for host to start the next round…
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
