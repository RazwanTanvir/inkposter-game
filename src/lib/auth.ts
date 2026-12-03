import { onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { auth } from './firebase';

let pendingSignIn: Promise<User> | null = null;

export function ensureSignedIn(): Promise<User> {
  if (auth.currentUser) {
    return Promise.resolve(auth.currentUser);
  }
  if (pendingSignIn) {
    return pendingSignIn;
  }

  pendingSignIn = new Promise<User>((resolve, reject) => {
    const unsub = onAuthStateChanged(
      auth,
      async (user) => {
        if (user) {
          unsub();
          pendingSignIn = null;
          resolve(user);
        } else {
          try {
            const cred = await signInAnonymously(auth);
            unsub();
            pendingSignIn = null;
            resolve(cred.user);
          } catch (err) {
            unsub();
            pendingSignIn = null;
            reject(err);
          }
        }
      },
      (err) => {
        unsub();
        pendingSignIn = null;
        reject(err);
      },
    );
  });

  return pendingSignIn;
}
