import { useState } from 'react';
import { Check, Lock, Vote } from 'lucide-react';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { HostExitControl } from '../components/HostExitControl';
import { StrokeReplayPanel } from '../components/StrokeReplayPanel';
import { getMonogram } from '../lib/palette';
import type { Player, RoomMeta, RoomPublic, Stroke } from '../engine/types';

interface VotingScreenProps {
  roomCode: string;
  meta: RoomMeta;
  pub: RoomPublic;
  players: Record<string, Player>;
  voteStatus: Record<string, boolean>;
  strokes: Stroke[];
  myUid: string;
  onSubmitVote: (targetUid: string) => Promise<void>;
  onForceTally: () => Promise<void>;
  onReturnToLobby: () => Promise<void>;
  onTransferHost: (newHostUid: string) => Promise<void>;
  onCloseRoom: () => Promise<void>;
}

export function VotingScreen({
  roomCode,
  meta,
  pub,
  players,
  voteStatus,
  strokes,
  myUid,
  onSubmitVote,
  onForceTally,
  onReturnToLobby,
  onTransferHost,
  onCloseRoom,
}: VotingScreenProps) {
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [highlightPlayerUid, setHighlightPlayerUid] = useState<string | null>(null);
  const [maxStrokeCount, setMaxStrokeCount] = useState<number | undefined>(undefined);

  const myPlayer = players[myUid];
  const isPlayer = myPlayer?.roleType === 'PLAYER';
  const hasVoted = Boolean(voteStatus[myUid]);
  const isHostOrDealer = myUid === meta.hostUid || myUid === pub.dealerUid;

  const votingPlayers = Object.entries(players)
    .filter(([, p]) => p.roleType === 'PLAYER')
    .sort(([, a], [, b]) => a.joinedAt - b.joinedAt);

  const votedCount = votingPlayers.filter(([uid]) => voteStatus[uid]).length;

  const handleLockVote = async () => {
    if (!selectedUid || hasVoted || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitVote(selectedUid);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-3.5 px-4 py-4 pb-8">
      <header className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
            Category: {pub.category}
          </span>
          <h1 className="font-display text-2xl font-bold text-[#141413]">
            {pub.revoteCount ? 'Tie-Breaker Vote' : 'Spot the Imposter'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border-2 border-[#141413] bg-[#FFFFFF] px-3 py-1 font-mono-tabular text-xs font-bold text-[#141413]">
            {votedCount}/{votingPlayers.length} Voted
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

      {/* Finished artwork + deduction tools */}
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
        myColorHex={myPlayer?.colorHex ?? '#141413'}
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

      {/* Blind Voting Grid */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
            {hasVoted ? 'Vote Locked In (Blind)' : 'Tap Suspect to Vote'}
          </h2>
          <span className="text-[11px] font-medium text-[#5E5C54]">
            Votes hidden until all lock
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {votingPlayers.map(([uid, p]) => {
            const isSelf = uid === myUid;
            const isSelected = selectedUid === uid;
            const playerVoted = Boolean(voteStatus[uid]);

            return (
              <button
                key={uid}
                type="button"
                disabled={!isPlayer || hasVoted || isSelf}
                onClick={() => setSelectedUid(uid)}
                className={[
                  'flex items-center justify-between rounded-xl border-2 px-3 py-2.5 text-left transition-colors',
                  isSelected
                    ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                    : 'border-[#141413] bg-[#F5F4EF] text-[#141413]',
                  !isPlayer || hasVoted || isSelf
                    ? 'opacity-55 cursor-not-allowed'
                    : 'cursor-pointer',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#141413] text-[11px] font-bold text-white"
                    style={{ backgroundColor: p.colorHex }}
                  >
                    {getMonogram(p.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-bold">{p.name}</p>
                    <p
                      className={[
                        'text-[10px] font-semibold',
                        isSelected ? 'text-[#D6D3C9]' : 'text-[#5E5C54]',
                      ].join(' ')}
                    >
                      {isSelf ? 'You' : playerVoted ? 'Voted' : 'Thinking…'}
                    </p>
                  </div>
                </div>
                {playerVoted && (
                  <Check
                    className={[
                      'h-4 w-4 shrink-0 stroke-[3]',
                      isSelected ? 'text-[#FFFFFF]' : 'text-[#15803D]',
                    ].join(' ')}
                  />
                )}
              </button>
            );
          })}
        </div>

        {isPlayer && !hasVoted && (
          <button
            type="button"
            disabled={!selectedUid || submitting}
            onClick={() => void handleLockVote()}
            className="ink-btn w-full bg-[#DC2626] px-4 py-3 text-sm text-[#FFFFFF]"
          >
            <Vote className="h-4 w-4" />
            <span>
              {selectedUid
                ? `Lock In Vote: ${players[selectedUid]?.name ?? ''}`
                : 'Select a player above'}
            </span>
          </button>
        )}

        {hasVoted && (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[#15803D] bg-[#DCFCE7] py-2.5 text-xs font-bold text-[#141413]">
            <Lock className="h-3.5 w-3.5 text-[#15803D]" />
            <span>Your vote is locked. Waiting for remaining players…</span>
          </div>
        )}

        {isHostOrDealer && votedCount > 0 && votedCount < votingPlayers.length && (
          <button
            type="button"
            onClick={() => void onForceTally()}
            className="w-full rounded-lg border border-[#D6D3C9] bg-[#FFFFFF] py-2 text-xs font-bold text-[#5E5C54] cursor-pointer"
          >
            End Voting Early ({votedCount}/{votingPlayers.length})
          </button>
        )}
      </section>
    </main>
  );
}
