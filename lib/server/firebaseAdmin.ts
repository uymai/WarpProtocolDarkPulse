/**
 * Firebase Admin SDK — server only (API routes). Bypasses Firestore rules, so it
 * is the only thing allowed to write game state.
 *
 * Credentials: set FIREBASE_SERVICE_ACCOUNT_KEY to the full JSON of a service
 * account key (Firebase Console → Project settings → Service accounts →
 * Generate new private key). For the local emulators no key is needed: set
 * FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST instead.
 */
import { cert, getApp, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/**
 * Rebuilds a PEM private key from however it was pasted: with or without the
 * BEGIN/END lines, with real newlines, literal "\n" sequences, or none at all.
 */
export function normalizePrivateKey(raw: string): string {
  const body = raw
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]*PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PRIVATE KEY-----\n${lines.join('\n')}\n-----END PRIVATE KEY-----\n`;
}

function createApp(): App {
  if (getApps().length) return getApp();

  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const usingEmulators =
    !!process.env.FIRESTORE_EMULATOR_HOST && !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (usingEmulators) return initializeApp({ projectId });

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT_KEY is not set. Add a Firebase service account key to the server environment.'
    );
  }
  let key: { project_id?: string; client_email?: string; private_key?: string };
  try {
    key = JSON.parse(raw);
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_KEY is not valid JSON (paste the whole key file).');
  }
  return initializeApp({
    credential: cert({
      projectId: key.project_id,
      clientEmail: key.client_email,
      privateKey: key.private_key ? normalizePrivateKey(key.private_key) : undefined,
    }),
    projectId: key.project_id ?? projectId,
  });
}

let db: Firestore | null = null;
export function adminDb(): Firestore {
  if (!db) {
    db = getFirestore(createApp());
    // REST avoids loading gRPC, which noticeably shortens serverless cold starts.
    // (Not with the emulator: its REST path doesn't support unauthenticated use.)
    if (!process.env.FIRESTORE_EMULATOR_HOST) db.settings({ preferRest: true });
  }
  return db;
}

export function adminAuth() {
  return getAuth(createApp());
}
