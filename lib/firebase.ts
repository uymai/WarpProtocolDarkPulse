import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Set NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true to run against the local emulator suite
// (`npx firebase emulators:start --only auth,firestore`).
const useEmulator = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR === 'true';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// initializeFirestore must be called before getFirestore and only once per app.
// experimentalAutoDetectLongPolling makes Firestore fall back to HTTP long-polling
// immediately when WebSockets are blocked (avoids a ~30s connection delay).
// If already initialized (e.g. module hot-reloaded), fall back to getFirestore.
function createDb(): Firestore {
  try {
    const firestore = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
    if (useEmulator) connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
    return firestore;
  } catch {
    return getFirestore(app);
  }
}

export const db = createDb();

// Auth is created lazily and only in the browser. Calling getAuth() at module load
// runs during Next.js prerendering, where it throws auth/invalid-api-key whenever the
// env vars are missing and breaks `next build`.
let authInstance: Auth | null = null;
export function getClientAuth(): Auth {
  if (typeof window === 'undefined') {
    throw new Error('Firebase Auth is only available in the browser');
  }
  if (!authInstance) {
    authInstance = getAuth(app);
    if (useEmulator) {
      connectAuthEmulator(authInstance, 'http://127.0.0.1:9099', { disableWarnings: true });
    }
  }
  return authInstance;
}
