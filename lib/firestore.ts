/**
 * Client-side Firestore reads. Clients never write game state directly — all
 * changes go through the API (lib/api.ts), and the security rules forbid
 * client writes.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  where,
  Unsubscribe,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { toGameDocument } from '@/lib/gameDoc';
import { GameDocument, PrivateBoard } from '@/types/game';

const GAMES = 'games';
const BOARDS = 'boards';

/** Subscribes to the player's own private board (readable only by them). */
export function subscribeToPrivateBoard(
  gameId: string,
  playerId: string,
  callback: (board: PrivateBoard | null) => void
): Unsubscribe {
  const ref = doc(db, GAMES, gameId, BOARDS, playerId);
  return onSnapshot(
    ref,
    (snap) => callback(snap.exists() ? (snap.data() as PrivateBoard) : null),
    () => callback(null)
  );
}

export function subscribeToGame(
  gameId: string,
  callback: (game: GameDocument | null) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const ref = doc(db, GAMES, gameId);
  return onSnapshot(
    ref,
    (snap) => {
      callback(
        snap.exists() ? toGameDocument(snap.id, snap.data() as Record<string, unknown>) : null
      );
    },
    onError
  );
}

/** Live list of games the player is seated in, newest activity first. */
export function subscribeToMyGames(
  playerId: string,
  callback: (games: GameDocument[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(collection(db, GAMES), where('players', 'array-contains', playerId));
  return onSnapshot(
    q,
    (snap) => {
      const games = snap.docs.map((d) => toGameDocument(d.id, d.data() as Record<string, unknown>));
      games.sort((a, b) => b.updatedAt - a.updatedAt);
      callback(games);
    },
    onError
  );
}

/**
 * Reads the game straight from the server, bypassing the local cache and the
 * real-time listener. Used as a watchdog when the listener may have gone quiet.
 * A read-only transaction is used on purpose: getDocFromServer() rides the same
 * watch stream as onSnapshot, so it stalls exactly when the listener does.
 */
export async function fetchGameFromServer(gameId: string): Promise<GameDocument | null> {
  const ref = doc(db, GAMES, gameId);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;
    return toGameDocument(snap.id, snap.data() as Record<string, unknown>);
  });
}
