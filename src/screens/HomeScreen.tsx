import { useEffect, useState } from 'react';
import { ArrowRight, Plus, RotateCcw } from 'lucide-react';
import { InkPicker } from '../components/InkPicker';
import { findFirstAvailableColorId, INK_SWATCHES } from '../lib/palette';
import { sanitizeRoomCode } from '../lib/roomUrl';
import type { Player } from '../engine/types';

interface HomeScreenProps {
  initialRoomCode?: string | null;
  lastRoomCode?: string | null;
  savedName: string;
  savedColorId: string;
  takenColors?: Record<string, string>;
  existingPlayers?: Record<string, Player>;
  myUid?: string | null;
  busy: boolean;
  error: string | null;
  onPreviewCodeChange?: (code: string | null) => void;
  onCreateRoom: (nickname: string, colorId: string) => Promise<void>;
  onJoinRoom: (roomCode: string, nickname: string, colorId: string) => Promise<void>;
  onDismissInvite?: () => void;
}

export function HomeScreen({
  initialRoomCode,
  lastRoomCode,
  savedName,
  savedColorId,
  takenColors = {},
  existingPlayers,
  myUid,
  busy,
  error,
  onPreviewCodeChange,
  onCreateRoom,
  onJoinRoom,
  onDismissInvite,
}: HomeScreenProps) {
  const [nickname, setNickname] = useState(savedName);
  const [colorId, setColorId] = useState(savedColorId || INK_SWATCHES[0].id);
  const [joinCode, setJoinCode] = useState(initialRoomCode ?? '');
  const [mode, setMode] = useState<'CREATE' | 'JOIN'>(initialRoomCode ? 'JOIN' : 'CREATE');

  const isInviteMode = Boolean(initialRoomCode);
  const isJoining = isInviteMode || mode === 'JOIN';
  const activeTakenColors = isJoining ? takenColors : {};
  const playerCount = existingPlayers ? Object.keys(existingPlayers).length : null;

  const isSelectedColorTaken = Boolean(
    isJoining && activeTakenColors[colorId] && activeTakenColors[colorId] !== myUid,
  );
  const hasAvailableColor =
    !isJoining || findFirstAvailableColorId(activeTakenColors, myUid) !== null;

  useEffect(() => {
    if (!onPreviewCodeChange) return;
    if (isInviteMode) {
      onPreviewCodeChange(initialRoomCode ?? null);
    } else if (mode === 'JOIN' && joinCode.length === 4) {
      onPreviewCodeChange(joinCode);
    } else {
      onPreviewCodeChange(null);
    }
  }, [isInviteMode, initialRoomCode, mode, joinCode, onPreviewCodeChange]);

  useEffect(() => {
    if (!isJoining) return;
    const owner = activeTakenColors[colorId];
    if (owner && owner !== myUid) {
      const nextFree = findFirstAvailableColorId(activeTakenColors, myUid);
      if (nextFree) {
        setColorId(nextFree);
      }
    }
  }, [isJoining, activeTakenColors, colorId, myUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isJoining) {
      if (isSelectedColorTaken || !hasAvailableColor) return;
      await onJoinRoom(joinCode, nickname, colorId);
    } else {
      await onCreateRoom(nickname, colorId);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 py-6">
      <div className="space-y-5">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo.png"
              alt="Inkposter ninja mascot"
              className="h-11 w-11 rounded-xl border-2 border-[#141413] bg-[#F5F4EF] object-cover shadow-[2px_2px_0_#D62828]"
            />
            <div>
              <h1 className="font-display text-2xl font-bold leading-none tracking-tight text-[#141413]">
                INKPOSTER
              </h1>
              <p className="font-mono-tabular text-[11px] font-medium text-[#5E5C54]">
                inkposter.razwantanvir.com
              </p>
            </div>
          </div>
          {isInviteMode && onDismissInvite && (
            <button
              type="button"
              onClick={onDismissInvite}
              className="rounded-lg border border-[#141413] bg-[#FFFFFF] px-2.5 py-1 text-xs font-bold text-[#141413] cursor-pointer"
            >
              Home
            </button>
          )}
        </header>

        {/* Rejoin Banner if returning from accidental refresh/close */}
        {!isInviteMode && lastRoomCode && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onJoinRoom(lastRoomCode, nickname || 'Player', colorId)}
            className="ink-card flex w-full items-center justify-between bg-[#FFFFFF] px-4 py-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <RotateCcw className="h-4 w-4 text-[#1D4ED8]" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
                  Active Session Found
                </p>
                <p className="font-display text-sm font-bold text-[#141413]">
                  Return to Room <span className="font-mono-tabular">{lastRoomCode}</span>
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-[#141413]" />
          </button>
        )}

        {/* Main Card */}
        <form onSubmit={handleSubmit} className="ink-card p-5 space-y-5">
          {isInviteMode ? (
            <div className="rounded-xl border-2 border-[#141413] bg-[#F5F4EF] px-4 py-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
                Joining Room
              </p>
              <div className="mt-0.5 flex items-baseline justify-between">
                <span className="font-mono-tabular text-2xl font-bold text-[#141413]">
                  {initialRoomCode}
                </span>
                {playerCount !== null && (
                  <span className="text-xs font-semibold text-[#5E5C54]">
                    {playerCount} / 12 players in lobby
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 rounded-xl border-2 border-[#141413] bg-[#EAE8E0] p-1">
              <button
                type="button"
                onClick={() => setMode('CREATE')}
                className={[
                  'rounded-lg py-2 font-display text-sm font-bold transition-colors cursor-pointer',
                  mode === 'CREATE'
                    ? 'bg-[#141413] text-[#FFFFFF]'
                    : 'bg-transparent text-[#5E5C54]',
                ].join(' ')}
              >
                Create Room
              </button>
              <button
                type="button"
                onClick={() => setMode('JOIN')}
                className={[
                  'rounded-lg py-2 font-display text-sm font-bold transition-colors cursor-pointer',
                  mode === 'JOIN'
                    ? 'bg-[#141413] text-[#FFFFFF]'
                    : 'bg-transparent text-[#5E5C54]',
                ].join(' ')}
              >
                Join with Code
              </button>
            </div>
          )}

          {!isInviteMode && mode === 'JOIN' && (
            <div className="space-y-1.5">
              <label
                htmlFor="room-code-input"
                className="block text-xs font-bold uppercase tracking-wider text-[#5E5C54]"
              >
                Room Code
              </label>
              <input
                id="room-code-input"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                placeholder="X7K9"
                className="ink-input font-mono-tabular text-center text-2xl font-bold tracking-[0.25em] uppercase"
                required
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="nickname-input"
              className="block text-xs font-bold uppercase tracking-wider text-[#5E5C54]"
            >
              Your Nickname
            </label>
            <input
              id="nickname-input"
              type="text"
              maxLength={14}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Maya"
              className="ink-input font-semibold"
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
                Pick Your Ink
              </span>
              <span className="text-xs font-medium text-[#5E5C54]">
                {INK_SWATCHES.find((s) => s.id === colorId)?.name}
              </span>
            </div>
            <InkPicker
              selectedColorId={colorId}
              onSelect={setColorId}
              takenColors={activeTakenColors}
              myUid={myUid}
            />
          </div>

          {error && (
            <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] px-3.5 py-2.5 text-sm font-semibold text-[#DC2626]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={
              busy ||
              !nickname.trim() ||
              (isJoining && (joinCode.length !== 4 || isSelectedColorTaken || !hasAvailableColor))
            }
            className="ink-btn w-full bg-[#141413] px-5 py-3.5 text-base text-[#FFFFFF]"
          >
            {isJoining ? (
              <>
                <span>
                  {!hasAvailableColor
                    ? 'All Colors Taken'
                    : busy
                      ? 'Joining…'
                      : 'Join Room'}
                </span>
                <ArrowRight className="h-5 w-5" />
              </>
            ) : (
              <>
                <Plus className="h-5 w-5" />
                <span>{busy ? 'Creating Room…' : 'Create Room'}</span>
              </>
            )}
          </button>
        </form>

        {/* How to Play */}
        <section className="ink-card-flat bg-[#FFFFFF] p-4 space-y-2">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
            How It Works
          </h2>
          <ol className="space-y-1.5 text-xs leading-relaxed text-[#5E5C54]">
            <li>
              <strong className="text-[#141413]">1. Secret Word &amp; Hint:</strong> Hold to
              peek at the category, secret word, and its meaning — except the{' '}
              <strong className="text-[#141413]">Imposter(s)</strong>, who only see the
              category. <em>(Or use Game Master mode so the host sets custom words.)</em>
            </li>
            <li>
              <strong className="text-[#141413]">2. Take Turns Drawing:</strong> Add to the
              shared canvas in turn order — <strong className="text-[#141413]">1 stroke</strong>{' '}
              (Classic) or <strong className="text-[#141413]">Unlimited Strokes</strong>, with a{' '}
              <strong className="text-[#141413]">10–20s</strong> or{' '}
              <strong className="text-[#141413]">Unlimited (∞)</strong> timer. Spectators can
              send live reactions while watching.
            </li>
            <li>
              <strong className="text-[#141413]">3. Blind Vote &amp; Steal:</strong> Filter or
              replay strokes, then lock a hidden vote. If the Imposter escapes (or ties under
              Classic rules), they win (<strong className="text-[#141413]">+2 pts</strong>). If
              caught, they get one final guess to steal the win (
              <strong className="text-[#141413]">+1 pt</strong>); otherwise Artists win (
              <strong className="text-[#141413]">+1 pt</strong> each).
            </li>
          </ol>
        </section>
      </div>

      <footer className="pt-4 text-center text-[11px] font-medium text-[#5E5C54]">
        No app install · Real-time party canvas
      </footer>
    </main>
  );
}
