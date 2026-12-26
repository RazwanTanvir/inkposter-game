import { useEffect, useState } from 'react';
import { CheckCircle2, Play } from 'lucide-react';
import { RolePeekCard } from '../components/RolePeekCard';
import { HostExitControl } from '../components/HostExitControl';
import { getMonogram } from '../lib/palette';
import type { Player, PrivateRole, RoomMeta, RoomPublic } from '../engine/types';

interface RoleRevealScreenProps {
  meta: RoomMeta;
  pub: RoomPublic;
  players: Record<string, Player>;
  readyMap: Record<string, boolean>;
  privateRole: PrivateRole | null;
  myUid: string;
  onMarkReady: () => Promise<void>;
  onBeginDrawing: () => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onTransferHost: (newHostUid: string) => Promise<void>;
  onCloseRoom: () => Promise<void>;
}

export function RoleRevealScreen({
  meta,
  pub,
  players,
  readyMap,
  privateRole,
  myUid,
  onMarkReady,
  onBeginDrawing,
  onReturnToLobby,
  onTransferHost,
  onCloseRoom,
}: RoleRevealScreenProps) {
  const [hasPeeked, setHasPeeked] = useState(false);
  const [autoStartCountdown, setAutoStartCountdown] = useState<number | null>(null);

  const isHostOrDealer = myUid === meta.hostUid || myUid === pub.dealerUid;
  const activePlayers = Object.entries(players).filter(
    ([, p]) => p.roleType === 'PLAYER' || p.roleType === 'GAME_MASTER',
  );
  const readyCount = activePlayers.filter(([uid]) => readyMap[uid]).length;
  const iAmReady = Boolean(readyMap[myUid]);
  const allReady = activePlayers.length > 0 && readyCount === activePlayers.length;
  const majorityReady = readyCount > activePlayers.length / 2;

  useEffect(() => {
    if (!isHostOrDealer) return;
    if (allReady) {
      void onBeginDrawing();
    }
  }, [allReady, isHostOrDealer, onBeginDrawing]);

  useEffect(() => {
    if (!majorityReady || allReady) {
      setAutoStartCountdown(null);
      return;
    }
    setAutoStartCountdown(12);
    const interval = setInterval(() => {
      setAutoStartCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(interval);
          if (isHostOrDealer) {
            void onBeginDrawing();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [majorityReady, allReady, isHostOrDealer, onBeginDrawing]);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 py-6">
      <div className="space-y-5">
        <header className="flex items-center justify-between">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
              Round {pub.roundId} · Secret Role
            </span>
            <h1 className="font-display text-2xl font-bold text-[#141413]">
              Check Your Card
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border-2 border-[#141413] bg-[#FFFFFF] px-3 py-1 font-mono-tabular text-xs font-bold text-[#141413]">
              {readyCount}/{activePlayers.length} Ready
            </span>
            <HostExitControl
              isHost={myUid === meta.hostUid}
              players={players}
              myUid={myUid}
              onTransferHost={onTransferHost}
              onReturnToLobby={onReturnToLobby}
              onCloseRoom={onCloseRoom}
            />
          </div>
        </header>

        <RolePeekCard
          category={pub.category ?? 'General'}
          privateRole={privateRole}
          onPeeked={() => setHasPeeked(true)}
        />

        {/* Ready status strip */}
        <div className="ink-card-flat bg-[#FFFFFF] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
            <span>Player Check-In</span>
            {autoStartCountdown !== null && autoStartCountdown > 0 && (
              <span className="font-mono-tabular text-[#D97706]">
                Starting in {autoStartCountdown}s
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {activePlayers.map(([uid, p]) => {
              const ready = Boolean(readyMap[uid]);
              return (
                <div
                  key={uid}
                  className={[
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold',
                    ready
                      ? 'border-[#15803D] bg-[#DCFCE7] text-[#141413]'
                      : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#5E5C54]',
                  ].join(' ')}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: p.colorHex }}
                  />
                  <span>{p.name}</span>
                  <span className="text-[10px] opacity-65">({getMonogram(p.name)})</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="space-y-2.5 pt-4">
        <button
          type="button"
          disabled={!hasPeeked || iAmReady}
          onClick={() => void onMarkReady()}
          className={[
            'ink-btn w-full px-5 py-3.5 text-base',
            iAmReady
              ? 'bg-[#15803D] text-[#FFFFFF]'
              : 'bg-[#141413] text-[#FFFFFF]',
          ].join(' ')}
        >
          <CheckCircle2 className="h-5 w-5" />
          <span>
            {iAmReady
              ? 'Ready — Waiting for others…'
              : hasPeeked
                ? "I'm Ready"
                : 'Hold card above to peek first'}
          </span>
        </button>

        {isHostOrDealer && (
          <button
            type="button"
            onClick={() => void onBeginDrawing()}
            className="ink-btn w-full bg-[#FFFFFF] px-4 py-2.5 text-xs text-[#141413]"
          >
            <Play className="h-4 w-4" />
            <span>Start Drawing Now</span>
          </button>
        )}
      </div>
    </main>
  );
}
