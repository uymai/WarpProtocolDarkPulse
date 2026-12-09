/**
 * Transactional game actions run by the API routes with the Admin SDK.
 * Rules live in lib/gameRules.ts; this file only does the Firestore I/O.
 */
import { adminDb } from '@/lib/server/firebaseAdmin';
import { toGameDocument } from '@/lib/gameDoc';
import {
  GameRuleError,
  applyForfeit,
  applyJoin,
  applyPlacement,
  applyShot,
  newGame,
} from '@/lib/gameRules';
import { GameDocument, PlacedCore, PrivateBoard, Shot } from '@/types/game';

const GAMES = 'games';
const BOARDS = 'boards';

function gameRef(gameId: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(gameId)) throw new GameRuleError('Game not found', 404);
  return adminDb().collection(GAMES).doc(gameId);
}

async function readGame(
  tx: FirebaseFirestore.Transaction,
  ref: FirebaseFirestore.DocumentReference
): Promise<GameDocument> {
  const snap = await tx.get(ref);
  if (!snap.exists) throw new GameRuleError('Game not found', 404);
  return toGameDocument(snap.id, snap.data() as Record<string, unknown>);
}

/** Backfills `players` on games created before it existed, so they show in "Your games". */
function withPlayers(game: GameDocument, updates: Record<string, unknown>) {
  return { players: [game.playerOne, game.playerTwo].filter(Boolean), ...updates };
}

function merged(game: GameDocument, updates: Record<string, unknown>): GameDocument {
  return toGameDocument(game.gameId, { ...game, ...updates });
}

export async function createGameAction(uid: string): Promise<GameDocument> {
  const ref = adminDb().collection(GAMES).doc();
  const data = newGame(uid, Date.now());
  await ref.set(data);
  return toGameDocument(ref.id, data);
}

export async function joinGameAction(gameId: string, uid: string): Promise<GameDocument> {
  const ref = gameRef(gameId);
  return adminDb().runTransaction(async (tx) => {
    const game = await readGame(tx, ref);
    // Opening a game you're already in is a no-op (reopened invite link, own code).
    if (game.playerOne === uid || game.playerTwo === uid) return game;
    const updates = applyJoin(game, uid, Date.now());
    tx.update(ref, updates);
    return merged(game, updates);
  });
}

export async function placeBoardAction(
  gameId: string,
  uid: string,
  cores: PlacedCore[]
): Promise<GameDocument> {
  const ref = gameRef(gameId);
  return adminDb().runTransaction(async (tx) => {
    const game = await readGame(tx, ref);
    const { updates: ruleUpdates, board } = applyPlacement(game, uid, cores, Date.now());
    const updates = withPlayers(game, ruleUpdates);
    tx.set(ref.collection(BOARDS).doc(uid), board);
    tx.update(ref, updates);
    return merged(game, updates);
  });
}

export async function fireShotAction(
  gameId: string,
  uid: string,
  index: number
): Promise<{ game: GameDocument; shot: Shot }> {
  const ref = gameRef(gameId);
  return adminDb().runTransaction(async (tx) => {
    const game = await readGame(tx, ref);
    const defender = game.playerOne === uid ? game.playerTwo : game.playerOne;
    let defenderBoard: PrivateBoard | null = null;
    if (defender) {
      const boardSnap = await tx.get(ref.collection(BOARDS).doc(defender));
      defenderBoard = boardSnap.exists ? (boardSnap.data() as PrivateBoard) : null;
    }
    const { updates: ruleUpdates, shot } = applyShot(game, uid, index, defenderBoard, Date.now());
    const updates = withPlayers(game, ruleUpdates);
    // Clear any pendingShot left by the old client-resolved flow.
    tx.update(ref, { ...updates, pendingShot: null });
    return { game: merged(game, updates), shot };
  });
}

export async function forfeitGameAction(gameId: string, uid: string): Promise<GameDocument> {
  const ref = gameRef(gameId);
  return adminDb().runTransaction(async (tx) => {
    const game = await readGame(tx, ref);
    const updates = withPlayers(game, applyForfeit(game, uid, Date.now()));
    tx.update(ref, updates);
    return merged(game, updates);
  });
}
