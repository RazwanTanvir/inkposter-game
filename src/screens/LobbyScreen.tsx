import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Lock,
  Play,
  QrCode,
  Share2,
  Unlock,
  UserMinus,
  Users,
} from 'lucide-react';
import { InkPicker } from '../components/InkPicker';
import { HostExitControl } from '../components/HostExitControl';
import { QrInviteModal } from '../components/QrInviteModal';
import { buildTakenColorMap, getMonogram } from '../lib/palette';
import { getRoomShareUrl } from '../lib/roomUrl';
import { WORD_CATEGORIES, type CategoryFilter } from '../lib/wordBank';
import type { Player, Presence, RoomMeta, RoomPublic, RoomSettings } from '../engine/types';

interface LobbyScreenProps {
  meta: RoomMeta;
  pub: RoomPublic;
  settings: RoomSettings;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  myUid: string;
  busy: boolean;
  error: string | null;
  onUpdateSettings: (next: RoomSettings) => Promise<void>;
  onToggleLock: (locked: boolean) => Promise<void>;
  onKickPlayer: (targetUid: string, colorId: string) => Promise<void>;
  onTransferHost: (newHostUid: string) => Promise<void>;
  onSwitchColor: (oldColorId: string, newColorId: string) => Promise<void>;
  onStartRound: (
    customCategory?: string,
    customWord?: string,
    customDescription?: string,
  ) => Promise<void>;
  onCloseRoom: () => Promise<void>;
  onLeaveRoom: () => void;
}

export function LobbyScreen({
  meta,
  pub,
  settings,
  players,
  presence,
  myUid,
  busy,
  error,
  onUpdateSettings,
  onToggleLock,
  onKickPlayer,
  onTransferHost,
  onSwitchColor,
  onStartRound,
  onCloseRoom,
  onLeaveRoom,
}: LobbyScreenProps) {
  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showColorEdit, setShowColorEdit] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [customWord, setCustomWord] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [confirmHostUid, setConfirmHostUid] = useState<string | null>(null);

  const isHost = meta.hostUid === myUid;
  const shareUrl = getRoomShareUrl(meta.roomCode);

  const sortedPlayers = Object.entries(players).sort(
    ([, a], [, b]) => a.joinedAt - b.joinedAt,
  );
  const drawingPlayerCount = sortedPlayers.filter(([uid, p]) => {
    if (settings.mode === 'GAME_MASTER' && uid === meta.hostUid) return false;
    return p.roleType === 'PLAYER' || p.roleType === 'GAME_MASTER';
  }).length;

  const canStart = drawingPlayerCount >= 3;
  const myPlayer = players[myUid];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join Inkposter Room ${meta.roomCode}`,
          text: `Draw one stroke and spot the imposter! Room ${meta.roomCode}`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or unsupported
      }
    }
    await handleCopy();
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-4 px-4 py-5 pb-24">
      {/* Top Bar */}
      <header className="flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E5C54]">
            Room Lobby
          </span>
          <h1 className="font-mono-tabular text-3xl font-bold leading-none text-[#141413]">
            {meta.roomCode}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {isHost && (
            <button
              type="button"
              onClick={() => void onToggleLock(!meta.locked)}
              className={[
                'inline-flex items-center gap-1 rounded-lg border-2 border-[#141413] px-2.5 py-1.5 text-xs font-bold cursor-pointer',
                meta.locked ? 'bg-[#D97706] text-white' : 'bg-[#FFFFFF] text-[#141413]',
              ].join(' ')}
            >
              {meta.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {meta.locked ? 'Locked' : 'Open'}
            </button>
          )}
          {isHost ? (
            <HostExitControl
              isHost
              inLobby
              players={players}
              myUid={myUid}
              onTransferHost={onTransferHost}
              onCloseRoom={onCloseRoom}
            />
          ) : (
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg border-2 border-[#141413] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#141413] cursor-pointer"
            >
              Leave
            </button>
          )}
        </div>
      </header>

      {/* Share Invite Card */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              Invite Link
            </p>
            <p className="truncate font-mono-tabular text-xs font-semibold text-[#141413]">
              {shareUrl}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="ink-btn bg-[#F5F4EF] px-2.5 py-2.5 text-xs text-[#141413]"
          >
            {copied ? <Check className="h-4 w-4 text-[#15803D]" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'Copied!' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowQr(true)}
            className="ink-btn bg-[#FFFFFF] px-2.5 py-2.5 text-xs text-[#141413]"
          >
            <QrCode className="h-4 w-4" />
            <span>QR Code</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="ink-btn bg-[#141413] px-2.5 py-2.5 text-xs text-[#FFFFFF]"
          >
            <Share2 className="h-4 w-4" />
            <span>Share</span>
          </button>
        </div>
      </section>

      {/* Player Roster */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-[#141413]" />
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
              Players ({sortedPlayers.length}/12)
            </h2>
          </div>
          {myPlayer && (
            <button
              type="button"
              onClick={() => setShowColorEdit((v) => !v)}
              className="text-xs font-bold text-[#1D4ED8] underline cursor-pointer"
            >
              {showColorEdit ? 'Done' : 'Change Ink'}
            </button>
          )}
        </div>

        {showColorEdit && myPlayer && (
          <div className="rounded-xl border border-[#D6D3C9] bg-[#F5F4EF] p-3">
            <InkPicker
              selectedColorId={myPlayer.colorId}
              onSelect={(newId) => {
                void onSwitchColor(myPlayer.colorId, newId);
                setShowColorEdit(false);
              }}
              takenColors={buildTakenColorMap(players, pub.takenColors)}
              myUid={myUid}
            />
          </div>
        )}

        <div className="space-y-2">
          {sortedPlayers.map(([uid, p]) => {
            const isOnline = presence[uid]?.online ?? true;
            const playerIsHost = uid === meta.hostUid;
            const isSelf = uid === myUid;
            const isGM = settings.mode === 'GAME_MASTER' && playerIsHost;

            return (
              <div
                key={uid}
                className="flex items-center justify-between rounded-xl border-2 border-[#141413] bg-[#F5F4EF] px-3 py-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#141413] text-xs font-bold text-white"
                    style={{ backgroundColor: p.colorHex }}
                  >
                    {getMonogram(p.name)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-display text-sm font-bold text-[#141413]">
                        {p.name}
                      </span>
                      {isSelf && (
                        <span className="rounded bg-[#141413] px-1.5 py-0.5 text-[10px] font-bold text-white">
                          YOU
                        </span>
                      )}
                      {playerIsHost && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-[#EAE8E0] border border-[#141413] px-1.5 py-0.5 text-[10px] font-bold text-[#141413]">
                          <Crown className="h-2.5 w-2.5" />
                          {isGM ? 'GM' : 'HOST'}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#5E5C54]">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: isOnline ? '#15803D' : '#D97706' }}
                      />
                      <span>{isOnline ? 'Connected' : 'Reconnecting…'}</span>
                      {p.score > 0 && (
                        <span className="font-mono-tabular font-bold text-[#141413]">
                          · {p.score} pts
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isHost && !isSelf && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmHostUid === uid) {
                          setConfirmHostUid(null);
                          void onTransferHost(uid);
                        } else {
                          setConfirmHostUid(uid);
                        }
                      }}
                      className={[
                        'inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer',
                        confirmHostUid === uid
                          ? 'border-[#141413] bg-[#D97706] text-white'
                          : 'border-[#D97706] bg-[#FFFFFF] text-[#92400E]',
                      ].join(' ')}
                      title={`Make ${p.name} host`}
                    >
                      <Crown className="h-3.5 w-3.5" />
                      <span>{confirmHostUid === uid ? 'Confirm?' : 'Host'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onKickPlayer(uid, p.colorId)}
                      className="rounded-lg border border-[#DC2626] bg-[#FFFFFF] p-1.5 text-[#DC2626] cursor-pointer"
                      title={`Remove ${p.name}`}
                    >
                      <UserMinus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Host Settings */}
      <section className="ink-card bg-[#FFFFFF] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#141413]">
            Game Rules
          </h2>
          {!isHost && (
            <span className="text-xs font-medium text-[#5E5C54]">Host controls rules</span>
          )}
        </div>

        {/* Mode */}
        <div className="space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
            Mode
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['CLASSIC', 'Classic (All Draw)'],
                ['GAME_MASTER', 'Game Master'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                disabled={!isHost}
                onClick={() => void onUpdateSettings({ ...settings, mode: val })}
                className={[
                  'rounded-xl border-2 px-3 py-2 text-xs font-bold cursor-pointer',
                  settings.mode === val
                    ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                    : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                  !isHost ? 'cursor-default opacity-80' : '',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
          {settings.mode === 'GAME_MASTER' && (
            <p className="text-[11px] text-[#5E5C54]">
              Host moderates and picks a word (or random) without drawing — 100% zero-trust.
            </p>
          )}
        </div>

        {/* Custom prompt option in Game Master mode */}
        {isHost && settings.mode === 'GAME_MASTER' && (
          <div className="space-y-2 rounded-xl border border-[#141413] bg-[#F5F4EF] p-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={24}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Category (optional)"
                className="ink-input py-2 text-xs"
              />
              <input
                type="text"
                maxLength={40}
                value={customWord}
                onChange={(e) => setCustomWord(e.target.value)}
                placeholder="Custom word (or random)"
                className="ink-input py-2 text-xs"
              />
            </div>
            <input
              type="text"
              maxLength={140}
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              placeholder="Short meaning / description (optional)"
              className="ink-input py-2 text-xs"
            />
          </div>
        )}

        {/* Category */}
        <div className="space-y-1.5">
          <label
            htmlFor="cat-select"
            className="block text-xs font-bold uppercase tracking-wider text-[#5E5C54]"
          >
            Word Category
          </label>
          <select
            id="cat-select"
            disabled={!isHost}
            value={settings.categoryFilter}
            onChange={(e) =>
              void onUpdateSettings({
                ...settings,
                categoryFilter: e.target.value as CategoryFilter,
              })
            }
            className="ink-input text-sm font-semibold"
          >
            <option value="ALL">All Categories (400+ Words)</option>
            <option value="BD_PACK">BD Special (BD Food &amp; Culture)</option>
            {WORD_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Rounds & Turn Timer */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              Rounds
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[1, 2, 3].map((r) => {
                const effectiveRounds = drawingPlayerCount > 8 ? 1 : settings.rounds;
                const disabled = !isHost || (drawingPlayerCount > 8 && r > 1);
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={disabled}
                    onClick={() => void onUpdateSettings({ ...settings, rounds: r })}
                    className={[
                      'rounded-lg border-2 py-1.5 font-mono-tabular text-xs font-bold cursor-pointer',
                      effectiveRounds === r
                        ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                        : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                      disabled ? 'opacity-50 cursor-not-allowed' : '',
                    ].join(' ')}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              Turn Timer
            </span>
            <div className="grid grid-cols-5 gap-1">
              {[10000, 12000, 15000, 20000, 0].map((ms) => (
                <button
                  key={ms}
                  type="button"
                  disabled={!isHost}
                  onClick={() => void onUpdateSettings({ ...settings, turnDurationMs: ms })}
                  className={[
                    'rounded-lg border-2 py-1.5 font-mono-tabular text-[11px] font-bold cursor-pointer',
                    settings.turnDurationMs === ms
                      ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                      : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                  ].join(' ')}
                  title={ms === 0 ? 'Unlimited time' : `${ms / 1000} seconds`}
                >
                  {ms === 0 ? '∞' : `${ms / 1000}s`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Strokes Per Turn */}
        <div className="space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
            Strokes Per Turn
          </span>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [false, '1 Stroke (Classic)'],
                [true, 'Unlimited Strokes'],
              ] as const
            ).map(([val, label]) => {
              const selected = Boolean(settings.unlimitedStrokes) === val;
              return (
                <button
                  key={String(val)}
                  type="button"
                  disabled={!isHost}
                  onClick={() => void onUpdateSettings({ ...settings, unlimitedStrokes: val })}
                  className={[
                    'rounded-xl border-2 px-3 py-2 text-xs font-bold cursor-pointer',
                    selected
                      ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                      : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                    !isHost ? 'cursor-default opacity-80' : '',
                  ].join(' ')}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Imposters & Tie Rule */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              Imposters
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {[1, 2].map((cnt) => {
                const locked = cnt === 2 && drawingPlayerCount < 6;
                return (
                  <button
                    key={cnt}
                    type="button"
                    disabled={!isHost || locked}
                    onClick={() => void onUpdateSettings({ ...settings, imposterCount: cnt })}
                    className={[
                      'rounded-lg border-2 py-1.5 font-mono-tabular text-xs font-bold cursor-pointer',
                      settings.imposterCount === cnt
                        ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                        : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                      locked ? 'opacity-40 cursor-not-allowed' : '',
                    ].join(' ')}
                  >
                    {cnt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-bold uppercase tracking-wider text-[#5E5C54]">
              On Vote Tie
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['IMPOSTER_WINS', 'Escapes'],
                  ['REVOTE', 'Revote'],
                ] as const
              ).map(([rule, lbl]) => (
                <button
                  key={rule}
                  type="button"
                  disabled={!isHost}
                  onClick={() => void onUpdateSettings({ ...settings, tieRule: rule })}
                  className={[
                    'rounded-lg border-2 py-1.5 text-[11px] font-bold cursor-pointer',
                    settings.tieRule === rule
                      ? 'border-[#141413] bg-[#141413] text-[#FFFFFF]'
                      : 'border-[#D6D3C9] bg-[#F5F4EF] text-[#141413]',
                  ].join(' ')}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {drawingPlayerCount > 8 && (
          <p className="rounded-lg border border-[#D97706] bg-[#FFFBEB] px-3 py-2 text-xs font-semibold text-[#92400E]">
            9+ players detected: automatically using 1 drawing round to keep the canvas crisp.
          </p>
        )}
      </section>

      {error && (
        <div className="rounded-xl border-2 border-[#DC2626] bg-[#FEF2F2] px-3.5 py-2.5 text-sm font-semibold text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Sticky Bottom Start Bar */}
      <div className="fixed inset-x-0 bottom-0 border-t-2 border-[#141413] bg-[#F5F4EF] px-4 py-3">
        <div className="mx-auto max-w-md">
          {isHost ? (
            <button
              type="button"
              disabled={busy || !canStart}
              onClick={() => void onStartRound(customCategory, customWord, customDescription)}
              className="ink-btn w-full bg-[#15803D] px-5 py-3.5 text-base text-[#FFFFFF]"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>
                {!canStart
                  ? `Need ${3 - drawingPlayerCount} more player${3 - drawingPlayerCount === 1 ? '' : 's'}`
                  : busy
                    ? 'Dealing Roles…'
                    : 'Start Game'}
              </span>
            </button>
          ) : (
            <div className="rounded-xl border-2 border-[#141413] bg-[#FFFFFF] px-4 py-3 text-center text-sm font-bold text-[#5E5C54]">
              Waiting for host to start ({drawingPlayerCount} players ready)
            </div>
          )}
        </div>
      </div>

      <QrInviteModal
        open={showQr}
        roomCode={meta.roomCode}
        shareUrl={shareUrl}
        onClose={() => setShowQr(false)}
      />
    </main>
  );
}
