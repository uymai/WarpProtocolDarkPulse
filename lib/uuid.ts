import { signInAnonymously, onAuthStateChanged, User } from 'firebase/auth';
import { getClientAuth } from '@/lib/firebase';

/** Turns a Firebase Auth error into a message a player (or the developer) can act on. */
export function describeAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/configuration-not-found':
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return (
        'Anonymous sign-in is not enabled for this Firebase project. ' +
        'Enable it in Firebase Console → Authentication → Sign-in method → Anonymous.'
      );
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
      return 'Firebase API key is missing or invalid. Check the NEXT_PUBLIC_FIREBASE_* environment variables.';
    case 'auth/network-request-failed':
      return 'Could not reach Firebase. Check your connection and try again.';
    default:
      return error instanceof Error ? error.message : 'Failed to sign in.';
  }
}

/**
 * Subscribes to Firebase Auth state and signs in anonymously if needed.
 * The UID is issued by Firebase Auth (not localStorage), so it cannot be spoofed.
 * Calls `onError` with a readable message if sign-in fails, instead of hanging.
 */
export function subscribeToPlayerId(
  callback: (uid: string) => void,
  onError?: (message: string) => void
): () => void {
  let auth;
  try {
    auth = getClientAuth();
  } catch (error) {
    onError?.(describeAuthError(error));
    return () => {};
  }

  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      callback(user.uid);
      return;
    }
    try {
      await signInAnonymously(auth);
      // onAuthStateChanged fires again with the new user.
    } catch (error) {
      onError?.(describeAuthError(error));
    }
  });
}
