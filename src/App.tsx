import { useCallback, useEffect, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { ensureSignedIn } from './lib/auth';
import { db, isFirebaseConfigured, setDatabaseOnline } from './lib/firebase';
import { buildTakenColorMap, INK_SWATCHES } from './lib/palette';
import { sanitizeRoomCode } from './lib/roomUrl';
import { initServerTimeSync } from './lib/serverTime';
import { sparkClientDealer } from './engine/dealerAdapter';
import {
  beginDrawingPhase,
  closeRoom,
  createRoom,
  joinRoom,
  kickPlayer,
  lockVotingToTally,
  markPlayerReady,
  playAgain,
  sendSpectatorReaction,
  submitFinalGuess,
  submitVote,
  switchPlayerColor,
  toggleRoomLock,
  transferHost,
  updateRoomSettings,
} from './engine/roomService';
import type { Player, RoomSettings } from './engine/types';
import { useHaptics } from './hooks/useHaptics';
import { useRoom } from './hooks/useRoom';
import { FinalGuessScreen } from './screens/FinalGuessScreen';
import { GameCanvasScreen } from './screens/GameCanvasScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { ResultsScreen } from './screens/ResultsScreen';
import { RoleRevealScreen } from './screens/RoleRevealScreen';
import { VotingScreen } from './screens/VotingScreen';

const STORAGE_NAME_KEY = 'inkposter_nickname';
const STORAGE_COLOR_KEY = 'inkposter_color';
const STORAGE_LAST_ROOM_KEY = 'inkposter_last_room';

function parseRoomCodeFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/room\/([a-zA-Z0-9]{4})\/?$/);
  return match ? sanitizeRoomCode(match[1]) : null;
}

export function App() {
  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [routeRoomCode, setRouteRoomCode] = useState<string | null>(() =>
    parseRoomCodeFromPath(window.location.pathname),
  );
  const [joinedRoomCode, setJoinedRoomCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [savedName, setSavedName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_NAME_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [savedColorId, setSavedColorId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_COLOR_KEY) ?? INK_SWATCHES[0].id;
    } catch {
      return INK_SWATCHES[0].id;
    }
  });
  const [lastRoomCode, setLastRoomCode] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_LAST_ROOM_KEY);
    } catch {
      return null;
    }
  });

  // Preview info when visiting /room/:code or typing a 4-char join code
  const [typedJoinCode, setTypedJoinCode] = useState<string | null>(null);
  const [invitePreview, setInvitePreview] = useState<{
    roomCode: string;
    takenColors: Record<string, string>;
    players: Record<string, Player>;
  } | null>(null);

  const previewCode = !joinedRoomCode ? (routeRoomCode ?? typedJoinCode) : null;

  const { muted: hapticsMuted, toggleMuted: toggleHaptics, vibrate } = useHaptics();

  // Sync browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const code = parseRoomCodeFromPath(window.location.pathname);
      setRouteRoomCode(code);
      if (!code) {
        setJoinedRoomCode(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Auth + server clock initialization
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let unsubTime: (() => void) | undefined;
    ensureSignedIn()
      .then((user) => {
        setUid(user.uid);
        unsubTime = initServerTimeSync();
      })
      .catch((err) => {
        setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
      });
    return () => unsubTime?.();
  }, []);

  // Conserve Firebase Spark 100-connection limit while idle on HomeScreen
  useEffect(() => {
    if (!uid) return;
    setDatabaseOnline(Boolean(joinedRoomCode || previewCode));
  }, [uid, joinedRoomCode, previewCode]);

  // Live subscription to takenColors & players for invite links AND Join-by-Code
  useEffect(() => {
    if (!uid || !previewCode) {
      setInvitePreview(null);
      return;
    }

    let latestTaken: Record<string, string> = {};
    let latestPlayers: Record<string, Player> = {};

    const syncPreview = () => {
      if (routeRoomCode === previewCode && latestPlayers[uid]) {
        // Returning player after accidental page refresh: restore seat immediately!
        setJoinedRoomCode(previewCode);
        return;
      }
      setInvitePreview({
        roomCode: previewCode,
        takenColors: buildTakenColorMap(latestPlayers, latestTaken),
        players: latestPlayers,
      });
    };

    const unsubTaken = onValue(
      ref(db, `rooms/${previewCode}/public/takenColors`),
      (snap) => {
        latestTaken = (snap.val() ?? {}) as Record<string, string>;
        syncPreview();
      },
      () => {},
    );
    const unsubPlayers = onValue(
      ref(db, `rooms/${previewCode}/players`),
      (snap) => {
        latestPlayers = (snap.val() ?? {}) as Record<string, Player>;
        syncPreview();
      },
      () => {},
    );

    return () => {
      unsubTaken();
      unsubPlayers();
    };
  }, [uid, previewCode, routeRoomCode]);

  const room = useRoom(joinedRoomCode, uid);

  const navigateToRoom = useCallback((code: string) => {
    const target = `/room/${code}`;
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setRouteRoomCode(code);
    setJoinedRoomCode(code);
    try {
      localStorage.setItem(STORAGE_LAST_ROOM_KEY, code);
      setLastRoomCode(code);
    } catch {
      // Ignore
    }
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setRouteRoomCode(null);
    setTypedJoinCode(null);
    setJoinedRoomCode(null);
    setInvitePreview(null);
    setActionError(null);
  }, []);

  const persistPrefs = (nickname: string, colorId: string) => {
    const clean = nickname.trim();
    setSavedName(clean);
    setSavedColorId(colorId);
    try {
      localStorage.setItem(STORAGE_NAME_KEY, clean);
      localStorage.setItem(STORAGE_COLOR_KEY, colorId);
    } catch {
      // Ignore
    }
  };

  const handleCreateRoom = async (nickname: string, colorId: string) => {
    if (!uid) return;
    setBusy(true);
    setActionError(null);
    setDatabaseOnline(true);
    try {
      persistPrefs(nickname, colorId);
      const code = await createRoom(uid, nickname, colorId);
      navigateToRoom(code);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (roomCode: string, nickname: string, colorId: string) => {
    if (!uid) return;
    setBusy(true);
    setActionError(null);
    setDatabaseOnline(true);
    try {
      persistPrefs(nickname, colorId);
      const code = await joinRoom(roomCode, uid, nickname, colorId);
      navigateToRoom(code);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  if (!isFirebaseConfigured) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card p-6 space-y-2">
          <h1 className="font-display text-xl font-bold text-[#141413]">
            Firebase Config Missing
          </h1>
          <p className="text-sm text-[#5E5C54]">
            Copy <code>.env.example</code> to <code>.env.local</code> and add your Firebase
            keys, or set <code>VITE_USE_EMULATORS=true</code> for local emulator mode.
          </p>
        </div>
      </main>
    );
  }

  if (authError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card p-6 space-y-2">
          <h1 className="font-display text-xl font-bold text-[#DC2626]">Connection Error</h1>
          <p className="text-sm text-[#5E5C54]">{authError}</p>
        </div>
      </main>
    );
  }

  if (!uid) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card px-6 py-4 font-display text-sm font-bold text-[#141413]">
          Connecting to Inkposter…
        </div>
      </main>
    );
  }

  // Not yet joined a room -> Home / Direct Link Join
  if (!joinedRoomCode) {
    const activePreview =
      invitePreview && invitePreview.roomCode === previewCode ? invitePreview : null;
    return (
      <HomeScreen
        initialRoomCode={routeRoomCode}
        lastRoomCode={lastRoomCode}
        savedName={savedName}
        savedColorId={savedColorId}
        takenColors={activePreview?.takenColors}
        existingPlayers={activePreview?.players}
        myUid={uid}
        busy={busy}
        error={actionError}
        onPreviewCodeChange={setTypedJoinCode}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onDismissInvite={navigateHome}
      />
    );
  }

  if (room.loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card px-6 py-4 font-display text-sm font-bold text-[#141413]">
          Loading Room <span className="font-mono-tabular">{joinedRoomCode}</span>…
        </div>
      </main>
    );
  }

  if (room.notFound || !room.meta || !room.pub || !room.settings) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card w-full p-6 space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-[#141413]">
            Room {joinedRoomCode} Not Found
          </h1>
          <p className="text-sm text-[#5E5C54]">
            This room may have expired (24h limit) or been closed.
          </p>
          <button
            type="button"
            onClick={navigateHome}
            className="ink-btn w-full bg-[#141413] py-3 text-sm text-[#FFFFFF]"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  // If kicked from the room, return cleanly to join screen
  if (!room.players[uid]) {
    return (
      <HomeScreen
        initialRoomCode={joinedRoomCode}
        savedName={savedName}
        savedColorId={savedColorId}
        takenColors={buildTakenColorMap(room.players, room.pub.takenColors)}
        existingPlayers={room.players}
        myUid={uid}
        busy={busy}
        error="You were removed or left this room. Rejoin below if invited."
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onDismissInvite={navigateHome}
      />
    );
  }

  const { meta, pub, settings, players, presence, round, privateRole, strokes } = room;

  const handleReturnToLobby = () =>
    playAgain(meta.roomCode, players, pub.dealerUid, settings.mode, meta.hostUid);

  const handleTransferHost = (newHostUid: string) =>
    transferHost(meta.roomCode, meta.hostUid, newHostUid, pub.phase, settings.mode);

  const handleCloseRoom = async () => {
    await closeRoom(meta.roomCode);
    try {
      localStorage.removeItem(STORAGE_LAST_ROOM_KEY);
      setLastRoomCode(null);
    } catch {
      // Ignore
    }
    navigateHome();
  };

  if (meta.closed) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <div className="ink-card w-full p-6 space-y-4 text-center">
          <h1 className="font-display text-xl font-bold text-[#141413]">
            Room {meta.roomCode} Closed
          </h1>
          <p className="text-sm text-[#5E5C54]">
            The host ended the game.
          </p>
          <button
            type="button"
            onClick={() => {
              try {
                localStorage.removeItem(STORAGE_LAST_ROOM_KEY);
                setLastRoomCode(null);
              } catch {
                // Ignore
              }
              navigateHome();
            }}
            className="ink-btn w-full bg-[#141413] py-3 text-sm text-[#FFFFFF]"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  if (pub.phase === 'LOBBY') {
    return (
      <LobbyScreen
        meta={meta}
        pub={pub}
        settings={settings}
        players={players}
        presence={presence}
        myUid={uid}
        busy={busy}
        error={actionError}
        onUpdateSettings={(next: RoomSettings) => updateRoomSettings(meta.roomCode, next)}
        onToggleLock={(locked: boolean) => toggleRoomLock(meta.roomCode, locked)}
        onKickPlayer={(targetUid, colorId) => kickPlayer(meta.roomCode, targetUid, colorId)}
        onTransferHost={handleTransferHost}
        onSwitchColor={(oldId, newId) => switchPlayerColor(meta.roomCode, uid, oldId, newId)}
        onStartRound={async (customCategory, customWord, customDescription) => {
          setBusy(true);
          setActionError(null);
          try {
            await sparkClientDealer.startRound({
              roomCode: meta.roomCode,
              nextRoundId: pub.roundId + 1,
              dealerUid: pub.dealerUid,
              hostUid: meta.hostUid,
              settings,
              players,
              usedWordIds: pub.usedWordIds,
              customCategory,
              customWord,
              customDescription,
            });
          } catch (err) {
            setActionError(err instanceof Error ? err.message : 'Could not start round.');
          } finally {
            setBusy(false);
          }
        }}
        onCloseRoom={handleCloseRoom}
        onLeaveRoom={navigateHome}
      />
    );
  }

  if (pub.phase === 'ROLE_REVEAL') {
    return (
      <RoleRevealScreen
        meta={meta}
        pub={pub}
        players={players}
        readyMap={round.ready ?? {}}
        privateRole={privateRole}
        myUid={uid}
        onMarkReady={() => markPlayerReady(meta.roomCode, pub.roundId, uid)}
        onBeginDrawing={() => beginDrawingPhase(meta.roomCode)}
        onReturnToLobby={handleReturnToLobby}
        onTransferHost={handleTransferHost}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  if (pub.phase === 'DRAWING') {
    return (
      <GameCanvasScreen
        roomCode={meta.roomCode}
        pub={pub}
        settings={settings}
        players={players}
        presence={presence}
        privateRole={privateRole}
        reactions={round.reactions}
        strokes={strokes}
        myUid={uid}
        isHost={meta.hostUid === uid}
        hapticsMuted={hapticsMuted}
        onToggleHaptics={toggleHaptics}
        onVibrate={vibrate}
        onReact={(kind) =>
          sendSpectatorReaction(
            meta.roomCode,
            pub.roundId,
            uid,
            players[uid]?.name ?? 'Player',
            players[uid]?.colorHex ?? '#141413',
            kind,
          )
        }
        onReturnToLobby={handleReturnToLobby}
        onTransferHost={handleTransferHost}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  if (pub.phase === 'VOTING' || pub.phase === 'TALLYING') {
    return (
      <VotingScreen
        roomCode={meta.roomCode}
        meta={meta}
        pub={pub}
        players={players}
        voteStatus={round.voteStatus ?? {}}
        strokes={strokes}
        myUid={uid}
        onSubmitVote={(targetUid) => submitVote(meta.roomCode, pub.roundId, uid, targetUid)}
        onForceTally={() => lockVotingToTally(meta.roomCode)}
        onReturnToLobby={handleReturnToLobby}
        onTransferHost={handleTransferHost}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  if (pub.phase === 'FINAL_GUESS') {
    if (!round.tally) {
      return (
        <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
          <div className="ink-card px-6 py-4 font-display text-sm font-bold text-[#141413]">
            Tallying votes…
          </div>
        </main>
      );
    }
    return (
      <FinalGuessScreen
        roomCode={meta.roomCode}
        pub={pub}
        players={players}
        tally={round.tally}
        finalGuess={round.finalGuess}
        strokes={strokes}
        myUid={uid}
        isHost={meta.hostUid === uid}
        onSubmitGuess={(text) => submitFinalGuess(meta.roomCode, pub.roundId, uid, text)}
        onReturnToLobby={handleReturnToLobby}
        onTransferHost={handleTransferHost}
        onCloseRoom={handleCloseRoom}
      />
    );
  }

  return (
    <ResultsScreen
      roomCode={meta.roomCode}
      meta={meta}
      pub={pub}
      players={players}
      tally={round.tally}
      votes={round.votes}
      finalGuess={round.finalGuess}
      reveal={round.reveal}
      strokes={strokes}
      myUid={uid}
      onPlayAgain={handleReturnToLobby}
      onTransferHost={handleTransferHost}
      onCloseRoom={handleCloseRoom}
    />
  );
}

export default App;
