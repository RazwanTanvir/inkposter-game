import { initializeApp, getApps } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getDatabase, connectDatabaseEmulator, goOffline, goOnline } from 'firebase/database';

const env = import.meta.env;

const useEmulators =
  env.VITE_USE_EMULATORS === 'true' ||
  (env.DEV && !env.VITE_FIREBASE_API_KEY);

const firebaseConfig = useEmulators
  ? {
      apiKey: 'demo-inkposter-key',
      authDomain: 'demo-inkposter.firebaseapp.com',
      databaseURL: 'http://127.0.0.1:9000/?ns=demo-inkposter-default-rtdb',
      projectId: 'demo-inkposter',
      appId: '1:000000000000:web:demoinkposter',
    }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      databaseURL: env.VITE_FIREBASE_DATABASE_URL,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    };

export const isFirebaseConfigured = Boolean(
  useEmulators || (firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId),
);

export const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);

let emulatorsConnected = false;
if (useEmulators && !emulatorsConnected) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  emulatorsConnected = true;
}

export function setDatabaseOnline(online: boolean): void {
  if (online) {
    goOnline(db);
  } else {
    goOffline(db);
  }
}
