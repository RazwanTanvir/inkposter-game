import { useState } from 'react';
import { LogOut, RotateCcw, XCircle } from 'lucide-react';

interface HostExitControlProps {
  isHost: boolean;
  inLobby?: boolean;
  onReturnToLobby?: () => Promise<void>;
  onCloseRoom: () => Promise<void>;
}

export function HostExitControl({
  isHost,
  inLobby = false,
  onReturnToLobby,
  onCloseRoom,
}: HostExitControlProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'LOBBY' | 'CLOSE' | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isHost) return null;

  const handleReturnLobby = async () => {
    if (!onReturnToLobby || busy) return;
    setBusy('LOBBY');
    setError(null);
    try {
      await onReturnToLobby();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not return to lobby.');
    } finally {
      setBusy(null);
    }
  };

  const handleCloseRoom = async () => {
    if (busy) return;
    setBusy('CLOSE');
    setError(null);
    try {
      await onCloseRoom();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not close room.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setOpen(true);
        }}
        className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border-2 border-[#DC2626] bg-[#FFFFFF] px-2.5 text-xs font-bold text-[#DC2626] cursor-pointer"
        title="Host exit options"
        aria-label="Exit game"
      >
        <LogOut className="h-3.5 w-3.5" />
        <span>Exit</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/75 px-4">
          <div className="ink-card w-full max-w-sm bg-[#FFFFFF] p-5 space-y-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
                Host Controls
              </p>
              <h2 className="font-display text-xl font-bold text-[#141413]">
                {inLobby ? 'Close this room?' : 'Exit current game?'}
              </h2>
              <p className="mt-1 text-xs text-[#5E5C54]">
                {inLobby
                  ? 'Closing the room will end the session for all players.'
                  : 'Return everyone to the lobby to adjust settings, or close the room completely.'}
              </p>
            </div>

            {error && (
              <div className="rounded-lg border-2 border-[#DC2626] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#DC2626]">
                {error}
              </div>
            )}

            <div className="space-y-2 pt-1">
              {!inLobby && onReturnToLobby && (
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleReturnLobby()}
                  className="ink-btn w-full bg-[#F5F4EF] px-4 py-3 text-sm text-[#141413]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>
                    {busy === 'LOBBY' ? 'Returning…' : 'Return Everyone to Lobby'}
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleCloseRoom()}
                className="ink-btn w-full bg-[#DC2626] px-4 py-3 text-sm text-[#FFFFFF]"
              >
                <XCircle className="h-4 w-4" />
                <span>{busy === 'CLOSE' ? 'Closing…' : 'Close Room & Exit'}</span>
              </button>

              <button
                type="button"
                disabled={busy !== null}
                onClick={() => setOpen(false)}
                className="w-full rounded-xl border-2 border-[#D6D3C9] bg-[#FFFFFF] py-2.5 text-xs font-bold text-[#5E5C54] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
