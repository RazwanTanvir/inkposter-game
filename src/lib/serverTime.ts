import { onValue, ref } from 'firebase/database';
import { db } from './firebase';

let currentOffsetMs = 0;
let subscribed = false;

export function initServerTimeSync(): () => void {
  if (subscribed) return () => {};
  subscribed = true;
  const offsetRef = ref(db, '.info/serverTimeOffset');
  const unsub = onValue(offsetRef, (snap) => {
    const val = snap.val();
    if (typeof val === 'number' && Number.isFinite(val)) {
      currentOffsetMs = val;
    }
  });
  return () => {
    unsub();
    subscribed = false;
  };
}

export function getServerNow(): number {
  return Date.now() + currentOffsetMs;
}
