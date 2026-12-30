import { useEffect, useMemo, useRef, useState } from 'react';
import { onValue, ref } from 'firebase/database';
import { db } from '../lib/firebase';
import { getServerNow } from '../lib/serverTime';
import { attachPresence, attemptDealerMigration, attemptHostMigration } from '../engine/presenceService';
import {
  advanceTurn,
  finalizeResults,
  lockVotingToTally,
  resolveTally,
} from '../engine/roomService';
import { decodeRawStroke } from '../engine/strokeStream';
import type {
  FinalGuess,
  Player,
  Presence,
  PrivateRole,
  RawStroke,
  RoomMeta,
  RoomPublic,
  RoomSettings,
  RoundData,
  RoundReveal,
  SpectatorReaction,
  Stroke,
  VoteTally,
} from '../engine/types';

export interface UseRoomResult {
  loading: boolean;
  notFound: boolean;
  meta: RoomMeta | null;
  settings: RoomSettings | null;
  pub: RoomPublic | null;
  players: Record<string, Player>;
  presence: Record<string, Presence>;
  round: RoundData;
  privateRole: PrivateRole | null;
  strokes: Stroke[];
}

export function useRoom(roomCode: string | null, uid: string | null): UseRoomResult {
  const [loading, setLoading] = useState(true);
  const [meta, setMeta] = useState<RoomMeta | null>(null);
  const [settings, setSettings] = useState<RoomSettings | null>(null);
  const [pub, setPub] = useState<RoomPublic | null>(null);
  const [players, setPlayers] = useState<Record<string, Player>>({});
  const [presence, setPresence] = useState<Record<string, Presence>>({});
  const [round, setRound] = useState<RoundData>({});
  const [privateRole, setPrivateRole] = useState<PrivateRole | null>(null);
  const [metaLoaded, setMetaLoaded] = useState(false);

  const tallyLockRef = useRef(false);
  const resultsLockRef = useRef(false);
  const turnAdvanceLockRef = useRef<string | null>(null);

  // Presence lifecycle
  useEffect(() => {
    if (!roomCode || !uid) return;
    return attachPresence(roomCode, uid);
  }, [roomCode, uid]);

  // Core room subscriptions (never subscribes to /rooms/$code root)
  useEffect(() => {
    if (!roomCode || !uid) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setMetaLoaded(false);

    const unsubs = [
      onValue(ref(db, `rooms/${roomCode}/meta`), (snap) => {
        setMeta(snap.val() as RoomMeta | null);
        setMetaLoaded(true);
        setLoading(false);
      }),
      onValue(ref(db, `rooms/${roomCode}/settings`), (snap) => {
        setSettings(snap.val() as RoomSettings | null);
      }),
      onValue(ref(db, `rooms/${roomCode}/public`), (snap) => {
        setPub(snap.val() as RoomPublic | null);
      }),
      onValue(ref(db, `rooms/${roomCode}/players`), (snap) => {
        setPlayers((snap.val() ?? {}) as Record<string, Player>);
      }),
      onValue(ref(db, `rooms/${roomCode}/presence`), (snap) => {
        setPresence((snap.val() ?? {}) as Record<string, Presence>);
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [roomCode, uid]);

  const roundId = pub?.roundId ?? 0;
  const phase = pub?.phase ?? 'LOBBY';

  // Round-scoped public/private subscriptions
  useEffect(() => {
    if (!roomCode || !uid || roundId <= 0) {
      setRound({});
      setPrivateRole(null);
      return;
    }

    tallyLockRef.current = false;
    resultsLockRef.current = false;

    const base = `rooms/${roomCode}/rounds/${roundId}`;
    const unsubs = [
      onValue(ref(db, `${base}/ready`), (snap) => {
        setRound((prev) => ({ ...prev, ready: (snap.val() ?? {}) as Record<string, boolean> }));
      }),
      onValue(ref(db, `${base}/strokes`), (snap) => {
        setRound((prev) => ({
          ...prev,
          strokes: (snap.val() ?? {}) as Record<string, RawStroke>,
        }));
      }),
      onValue(ref(db, `${base}/reactions`), (snap) => {
        setRound((prev) => ({
          ...prev,
          reactions: (snap.val() ?? {}) as Record<string, SpectatorReaction>,
        }));
      }),
      onValue(ref(db, `${base}/voteStatus`), (snap) => {
        setRound((prev) => ({
          ...prev,
          voteStatus: (snap.val() ?? {}) as Record<string, boolean>,
        }));
      }),
      onValue(ref(db, `${base}/private/${uid}`), (snap) => {
        setPrivateRole(snap.val() as PrivateRole | null);
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [roomCode, uid, roundId]);

  // Phase-gated subscriptions (prevents PERMISSION_DENIED noise before rules unlock these nodes)
  useEffect(() => {
    if (!roomCode || roundId <= 0) return;
    const base = `rooms/${roomCode}/rounds/${roundId}`;
    const unsubs: Array<() => void> = [];

    if (phase === 'TALLYING' || phase === 'FINAL_GUESS' || phase === 'RESULTS') {
      unsubs.push(
        onValue(ref(db, `${base}/votes`), (snap) => {
          setRound((prev) => ({ ...prev, votes: (snap.val() ?? {}) as Record<string, string> }));
        }),
      );
    }

    if (phase === 'FINAL_GUESS' || phase === 'RESULTS') {
      unsubs.push(
        onValue(ref(db, `${base}/tally`), (snap) => {
          setRound((prev) => ({ ...prev, tally: snap.val() as VoteTally | undefined }));
        }),
        onValue(ref(db, `${base}/finalGuess`), (snap) => {
          setRound((prev) => ({ ...prev, finalGuess: snap.val() as FinalGuess | undefined }));
        }),
      );
    }

    if (phase === 'RESULTS') {
      unsubs.push(
        onValue(ref(db, `${base}/reveal`), (snap) => {
          setRound((prev) => ({ ...prev, reveal: snap.val() as RoundReveal | undefined }));
        }),
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [roomCode, roundId, phase]);

  // Automated room watchdog: turn timeouts, 10s disconnect skip, 15s host/dealer migration, tally & results finalization
  useEffect(() => {
    if (!roomCode || !uid || !meta || !pub || !settings) return;

    const tick = async () => {
      const now = getServerNow();

      // 1. Host & dealer disconnect migration (15s)
      if (meta.hostUid !== uid) {
        void attemptHostMigration(roomCode, meta.hostUid, uid, players, presence).catch(() => {});
      }
      if (pub.dealerUid !== uid) {
        void attemptDealerMigration(roomCode, pub.dealerUid, uid, players, presence).catch(() => {});
      }

      // 2. Drawing phase: turn timeout or 10s drawer disconnect auto-skip
      if (
        pub.phase === 'DRAWING' &&
        pub.activeDrawerUid &&
        pub.turnStartedAt &&
        players[uid]
      ) {
        const turnKey = `${pub.roundId}:${pub.activeTurnIndex}`;
        const hasTimer = settings.turnDurationMs > 0;
        const turnDeadline = pub.turnStartedAt + pub.handoffMs + settings.turnDurationMs;
        const drawerPresence = presence[pub.activeDrawerUid];
        const drawerTimedOut = hasTimer && now >= turnDeadline + 400;
        const drawerDisconnectedTooLong =
          drawerPresence &&
          drawerPresence.online === false &&
          now >= drawerPresence.lastSeen + 10000;

        if ((drawerTimedOut || drawerDisconnectedTooLong) && turnAdvanceLockRef.current !== turnKey) {
          turnAdvanceLockRef.current = turnKey;
          const drawerPlayer = players[pub.activeDrawerUid];
          void advanceTurn({
            roomCode,
            roundId: pub.roundId,
            currentTurnIndex: pub.activeTurnIndex,
            turnOrder: pub.turnOrder ?? [],
            totalTurns: pub.totalTurns,
            skipped: Boolean(drawerDisconnectedTooLong && !drawerTimedOut),
            drawerUid: pub.activeDrawerUid,
            drawerColorHex: drawerPlayer?.colorHex ?? '#141413',
          }).catch(() => {
            turnAdvanceLockRef.current = null;
          });
        }
      }

      // 3. Voting phase: auto-lock when all active PLAYERs have voted
      if (pub.phase === 'VOTING' && (uid === pub.dealerUid || uid === meta.hostUid)) {
        const activePlayerUids = Object.entries(players)
          .filter(([, p]) => p.roleType === 'PLAYER')
          .map(([id]) => id);
        const votedCount = activePlayerUids.filter((id) => round.voteStatus?.[id]).length;
        if (activePlayerUids.length >= 3 && votedCount === activePlayerUids.length) {
          void lockVotingToTally(roomCode).catch(() => {});
        }
      }

      // 4. Tallying phase: dealer computes tally & either starts FINAL_GUESS or jumps to RESULTS
      if (pub.phase === 'TALLYING' && uid === pub.dealerUid && !tallyLockRef.current) {
        tallyLockRef.current = true;
        void resolveTally(
          roomCode,
          pub.roundId,
          players,
          settings,
          pub.revoteCount ?? 0,
        ).catch(() => {
          tallyLockRef.current = false;
        });
      }

      // 5. Final Guess phase: finalize as soon as imposter submits guess or deadline passes
      if (
        pub.phase === 'FINAL_GUESS' &&
        round.tally &&
        !round.reveal &&
        !resultsLockRef.current
      ) {
        const hasGuess = Boolean(round.finalGuess?.text);
        const guessDur = pub.guessDurationMs ?? 20000;
        const guessDeadlineMs =
          guessDur === 0
            ? null
            : pub.guessStartedAt
              ? pub.guessStartedAt + guessDur
              : pub.guessDeadline;
        const deadlinePassed = Boolean(guessDeadlineMs && now >= guessDeadlineMs + 400);
        const canFinalize =
          uid === pub.dealerUid ||
          Boolean(privateRole?.word && privateRole?.salt);

        if (canFinalize && (hasGuess || deadlinePassed)) {
          resultsLockRef.current = true;
          void finalizeResults(
            roomCode,
            pub.roundId,
            players,
            round.tally,
            round.finalGuess?.text ?? null,
            privateRole,
            uid === pub.dealerUid,
          ).catch(() => {
            resultsLockRef.current = false;
          });
        }
      }
    };

    void tick();
    const interval = setInterval(() => {
      void tick();
    }, 1000);

    return () => clearInterval(interval);
  }, [roomCode, uid, meta, pub, settings, players, presence, round, privateRole]);

  const strokes = useMemo<Stroke[]>(() => {
    if (!round.strokes) return [];
    return Object.entries(round.strokes)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([idx, raw]) => decodeRawStroke(Number(idx), raw));
  }, [round.strokes]);

  return {
    loading,
    notFound: metaLoaded && !meta,
    meta,
    settings,
    pub,
    players,
    presence,
    round,
    privateRole,
    strokes,
  };
}
