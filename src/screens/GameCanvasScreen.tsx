import { useState } from 'react';
import { AlertTriangle, Eye, Volume2, VolumeX } from 'lucide-react';
import { CountdownBar } from '../components/CountdownBar';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { RolePeekCard } from '../components/RolePeekCard';
import { TurnOrderStrip } from '../components/TurnOrderStrip';
import { getMonogram } from '../lib/palette';
import type {
  Player,
  Presence,
  PrivateRole,
  RoomPublic,
  RoomSettings,
  Stroke,
} from '../engine/types';

interface GameCanvasScreenProps {
  roomCode: string;
  pub: RoomPublic;
  settings: RoomSettings;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  privateRole: PrivateRole | null;
  strokes: Stroke[];
  myUid: string;
  hapticsMuted: boolean;
  onToggleHaptics: () => void;
  onVibrate: (pattern: number | number[]) => void;
}

export function GameCanvasScreen({
  roomCode,
  pub,
  settings,
  players,
  presence,
  privateRole,
  strokes,
  myUid,
  hapticsMuted,
  onToggleHaptics,
  onVibrate,
}: GameCanvasScreenProps) {
  const [showPeekModal, setShowPeekModal] = useState(false);

  const activeUid = pub.activeDrawerUid;
  const activePlayer = activeUid ? players[activeUid] : undefined;
  const isMyTurn = activeUid === myUid;
  const myPlayer = players[myUid];

  const turnOrder = pub.turnOrder ?? [];
  const totalTurns = pub.totalTurns || turnOrder.length;
  const playerCount = new Set(turnOrder).size || 1;
  const currentRoundNum = Math.floor(pub.activeTurnIndex / playerCount) + 1;
  const totalRounds = Math.max(1, Math.round(totalTurns / playerCount));

  const deadlineMs = pub.turnStartedAt
    ? pub.turnStartedAt + pub.handoffMs + settings.turnDurationMs
    : null;

  const activeDisconnected = Boolean(activeUid && presence[activeUid]?.online === false);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between gap-3 px-4 py-4">
      <div className="space-y-3">
        {/* Top Active Player Banner */}
        <header className="flex items-center justify-between gap-2">
          <div
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border-2 border-[#141413] px-3 py-2 text-white shadow-[2px_2px_0_#141413]"
            style={{ backgroundColor: activePlayer?.colorHex ?? '#141413' }}
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-black/25 text-[11px] font-bold">
              {getMonogram(activePlayer?.name ?? '?')}
            </span>
            <span className="truncate font-display text-sm font-bold">
              {isMyTurn
                ? 'YOUR TURN — Draw 1 stroke!'
                : `${activePlayer?.name ?? 'Player'} is drawing…`}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleHaptics}
              className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#141413] bg-[#FFFFFF] text-[#141413] cursor-pointer"
              title={hapticsMuted ? 'Unmute haptics' : 'Mute haptics'}
              aria-label="Toggle haptics"
            >
              {hapticsMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowPeekModal((v) => !v)}
              className="inline-flex h-10 items-center gap-1 rounded-xl border-2 border-[#141413] bg-[#FFFFFF] px-2.5 text-xs font-bold text-[#141413] cursor-pointer"
            >
              <Eye className="h-4 w-4" />
              <span>Word</span>
            </button>
          </div>
        </header>

        {/* Sub-info + Countdown */}
        <div className="ink-card-flat bg-[#FFFFFF] px-3.5 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#5E5C54]">
            <span>
              Category: <strong className="text-[#141413]">{pub.category}</strong>
            </span>
            <span className="font-mono-tabular">
              R{currentRoundNum}/{totalRounds} · Turn {pub.activeTurnIndex + 1}/{totalTurns}
            </span>
          </div>
          <CountdownBar
            deadlineMs={deadlineMs}
            durationMs={settings.turnDurationMs + pub.handoffMs}
            active={Boolean(pub.turnStartedAt)}
            label={isMyTurn ? 'Draw 1 continuous stroke' : 'Turn timer'}
          />
        </div>

        {/* Disconnected active player notice */}
        {activeDisconnected && activePlayer && (
          <div className="flex items-center gap-2 rounded-xl border-2 border-[#D97706] bg-[#FFFBEB] px-3 py-2 text-xs font-bold text-[#92400E]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              {activePlayer.name} disconnected — auto-skipping after 10s grace period…
            </span>
          </div>
        )}

        {/* Shared 1:1 Drawing Canvas */}
        <DrawingCanvas
          roomCode={roomCode}
          roundId={pub.roundId}
          strokes={strokes}
          canDraw={myPlayer?.roleType === 'PLAYER'}
          isMyTurn={isMyTurn}
          activeTurnIndex={pub.activeTurnIndex}
          turnOrder={turnOrder}
          totalTurns={totalTurns}
          turnStartedAt={pub.turnStartedAt}
          handoffMs={pub.handoffMs}
          myUid={myUid}
          myColorHex={myPlayer?.colorHex ?? '#141413'}
          onTurnStartHaptic={() => onVibrate(40)}
        />
      </div>

      {/* Turn Order Strip */}
      <footer className="ink-card-flat bg-[#FFFFFF] px-3 py-2">
        <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5E5C54] mb-1">
          <span>Turn Order</span>
          <span>1 Stroke · No Undo</span>
        </div>
        <TurnOrderStrip
          turnOrder={turnOrder}
          activeTurnIndex={pub.activeTurnIndex}
          players={players}
        />
      </footer>

      {/* Discreet Peek Modal */}
      {showPeekModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/75 px-4">
          <div className="w-full max-w-sm space-y-3">
            <RolePeekCard
              category={pub.category ?? 'General'}
              privateRole={privateRole}
              compact
            />
            <button
              type="button"
              onClick={() => setShowPeekModal(false)}
              className="ink-btn w-full bg-[#FFFFFF] py-3 text-sm text-[#141413]"
            >
              Close Peek
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
