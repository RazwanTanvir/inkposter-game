import { useState } from 'react';
import { AlertCircle, Send } from 'lucide-react';
import { CountdownBar } from '../components/CountdownBar';
import { DrawingCanvas } from '../components/DrawingCanvas';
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
  onSubmitGuess: (text: string) => Promise<void>;
}

export function FinalGuessScreen({
  roomCode,
  pub,
  players,
  tally,
  finalGuess,
  strokes,
  myUid,
  onSubmitGuess,
}: FinalGuessScreenProps) {
  const [guess, setGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const accused = tally.accusedUid ? players[tally.accusedUid] : undefined;
  const iAmCaughtImposter = Boolean(tally.imposterUids[myUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guess.trim() || submitting || finalGuess) return;
    setSubmitting(true);
    try {
      await onSubmitGuess(guess);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-5">
      <header className="ink-card bg-[#D97706] p-4 text-white">
        <div className="flex items-center gap-2">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider">
            Imposter Caught!
          </span>
        </div>
        <h1 className="font-display text-2xl font-bold mt-1">
          {accused?.name ?? 'The Imposter'} was spotted — Final Guess!
        </h1>
        <p className="text-xs font-medium text-white/90 mt-1">
          If they guess the secret word in time, they steal the win.
        </p>
      </header>

      <div className="ink-card-flat bg-[#FFFFFF] p-3.5">
        <CountdownBar
          deadlineMs={pub.guessDeadline}
          durationMs={20000}
          active={!finalGuess}
          label="Final Guess Window"
        />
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
            disabled={Boolean(finalGuess) || submitting}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder="Type the secret word…"
            className="ink-input font-display text-lg font-bold"
            required
          />

          <button
            type="submit"
            disabled={!guess.trim() || submitting || Boolean(finalGuess)}
            className="ink-btn w-full bg-[#141413] px-4 py-3 text-sm text-[#FFFFFF]"
          >
            <Send className="h-4 w-4" />
            <span>{finalGuess ? 'Guess Submitted!' : 'Steal the Win'}</span>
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
