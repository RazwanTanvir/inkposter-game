import { onDisconnect, onValue, ref, serverTimestamp, set, update } from 'firebase/database';
import { db } from '../lib/firebase';
import { getServerNow } from '../lib/serverTime';
import type { Player, Presence } from './types';

export function attachPresence(roomCode: string, uid: string): () => void {
  const connectedRef = ref(db, '.info/connected');
  const presenceRef = ref(db, `rooms/${roomCode}/presence/${uid}`);

  const unsub = onValue(connectedRef, (snap) => {
    if (snap.val() !== true) return;
    void onDisconnect(presenceRef)
      .set({
        online: false,
        lastSeen: serverTimestamp(),
      })
      .then(() =>
        set(presenceRef, {
          online: true,
          lastSeen: serverTimestamp(),
        }),
      );
  });

  return () => {
    unsub();
    void set(presenceRef, {
      online: false,
      lastSeen: serverTimestamp(),
    }).catch(() => {});
  };
}

export function getFirstOnlinePlayerUid(
  players: Record<string, Player>,
  presence: Record<string, Presence>,
): string | null {
  const sorted = Object.entries(players).sort(([, a], [, b]) => a.joinedAt - b.joinedAt);
  for (const [uid] of sorted) {
    if (presence[uid]?.online) return uid;
  }
  return null;
}

export async function attemptHostMigration(
  roomCode: string,
  currentHostUid: string,
  myUid: string,
  players: Record<string, Player>,
  presence: Record<string, Presence>,
): Promise<void> {
  const hostPresence = presence[currentHostUid];
  if (!hostPresence || hostPresence.online) return;
  if (getServerNow() < hostPresence.lastSeen + 15000) return;

  const candidate = getFirstOnlinePlayerUid(players, presence);
  if (candidate !== myUid) return;

  await update(ref(db), {
    [`rooms/${roomCode}/meta/hostUid`]: myUid,
  });
}

export async function attemptDealerMigration(
  roomCode: string,
  currentDealerUid: string,
  myUid: string,
  players: Record<string, Player>,
  presence: Record<string, Presence>,
): Promise<void> {
  const dealerPresence = presence[currentDealerUid];
  if (!dealerPresence || dealerPresence.online) return;
  if (getServerNow() < dealerPresence.lastSeen + 15000) return;

  const candidate = getFirstOnlinePlayerUid(players, presence);
  if (candidate !== myUid) return;

  await update(ref(db), {
    [`rooms/${roomCode}/public/dealerUid`]: myUid,
  });
}
