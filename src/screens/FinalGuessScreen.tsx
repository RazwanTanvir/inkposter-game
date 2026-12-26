import { useState } from 'react';
import { AlertCircle, Infinity as InfinityIcon, Send } from 'lucide-react';
import { CountdownBar } from '../components/CountdownBar';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { HostExitControl } from '../components/HostExitControl';
import { getMonogram } from '../lib/palette';
import type {
  FinalGuess,
  Player,
  RoomPublic,
  Stroke,
  VoteTally,
} from '../engine/types';

interface FinalGuessScreenProps {
  roomCode: string;
  pub: RoomPublic;
  players: Record<string, Player>;
  tally: VoteTally;
  finalGuess?: FinalGuess;
  strokes: Stroke[];
  myUid: string;
  isHost: boolean;
  onSubmitGuess: (text: string) => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onTransferHost: (newHostUid: string) => Promise<void>;
  onCloseRoom: () => Promise<void>;
}

export function FinalGuessScreen({
  roomCode,
  pub,
  players,
  tally,
  finalGuess,
  strokes,
  myUid,
  isHost,
  onSubmitGuess,
  onReturnToLobby,
  onTransferHost,
  onCloseRoom,
}: FinalGuessScreenProps) {
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const accused = tally.accusedUid ? players[tally.accusedUid] : undefined;
  const iAmCaughtImposter = Boolean(tally.imposterUids[myUid]);

  const guessDurationMs = pub.guessDurationMs ?? 20000;
  const unlimitedGuessTime = guessDurationMs === 0;
  const deadlineMs = unlimitedGuessTime
    ? null
    : pub.guessStartedAt
      ? pub.guessStartedAt + guessDurationMs
      : pub.guessDeadline;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = guess.trim();
    if (!cleaned || submitting || finalGuess) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitGuess(cleaned);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not submit your guess. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-5">
      <header className="ink-card bg-[#D97706] p-4 text-white">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 shrink-0" />
              <span className="text-xs font-bold uppercase tracking-wider">
                Imposter Caught!
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold mt-1">
              {accused?.name ?? 'The Imposter'} was spotted — Final Guess!
            </h1>
          </div>
          <HostExitControl
            isHost={isHost}
            players={players}
            myUid={myUid}
            onTransferHost={onTransferHost}
            onReturnToLobby={onReturnToLobby}
            onCloseRoom={onCloseRoom}
          />
        </div>
        <p className="text-xs font-medium text-white/90 mt-1">
          If they guess the secret word in time, they steal the win.
        </p>
      </header>

      <div className="ink-card-flat bg-[#FFFFFF] p-3.5">
        {unlimitedGuessTime ? (
          <div className="flex items-center justify-between rounded-lg border-2 border-[#141413] bg-[#F5F4EF] px-3 py-1.5 text-xs font-bold text-[#141413]">
            <span className="uppercase tracking-wider text-[#5E5C54]">
              Final Guess Window
            </span>
            <span className="inline-flex items-center gap-1 font-mono-tabular text-[#15803D]">
              <span>Unlimited</span>
              <InfinityIcon className="h-3.5 w-3.5" />
            </span>
          </div>
        ) : (
          <CountdownBar
            deadlineMs={deadlineMs}
            durationMs={guessDurationMs}
            active={!finalGuess}
            label="Final Guess Window"
          />
        )}
      </div>

      {/* Caught imposter sees guess input */}
      {iAmCaughtImposter ? (
        <form onSubmit={handleSubmit} className="ink-card bg-[#FFFFFF] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              Category Hint
            </span>
            <span className="rounded-md border border-[#141413] bg-[#F5F4EF] px-2 py-0.5 text-xs font-bold text-[#141413]">
              {pub.category}
            </span>
          </div>

          <input
            type="text"
            maxLength={40}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            enterKeyHint="send"
            disabled={Boolean(finalGuess) || submitting}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder="Type the secret word…"
            className="ink-input font-display text-lg font-bold"
            required
          />

          {error && (
            <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={!guess.trim() || submitting || Boolean(finalGuess)}
            className="ink-btn w-full bg-[#141413] px-4 py-3 text-sm text-[#FFFFFF]"
          >
            <Send className="h-4 w-4" />
            <span>
              {finalGuess
                ? 'Guess Submitted! Revealing…'
                : submitting
                  ? 'Submitting…'
                  : 'Steal the Win'}
            </span>
          </button>
        </form>
      ) : (
        <div className="ink-card bg-[#FFFFFF] p-4 text-center space-y-2">
          <div className="flex items-center justify-center gap-2">
            {accused && (
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#141413] text-xs font-bold text-white"
                style={{ backgroundColor: accused.colorHex }}
              >
                {getMonogram(accused.name)}
              </span>
            )}
            <p className="font-display text-base font-bold text-[#141413]">
              {finalGuess
                ? `${accused?.name ?? 'Imposter'} submitted: "${finalGuess.text}"`
                : `${accused?.name ?? 'Imposter'} is typing their final guess…`}
            </p>
          </div>
          <p className="text-xs text-[#5E5C54]">
            Secret word stays sealed until the guess locks.
          </p>
        </div>
      )}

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
      />
    </main>
  );
}
