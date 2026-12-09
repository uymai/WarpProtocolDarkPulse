/**
 * Authoritative game rules, applied on the server (app/api) — never trusted from
 * a client. Each function takes the current game state and returns the field
 * updates to write, or throws a GameRuleError. No Firebase imports, so these
 * are unit-testable in isolation.
 */
import { GameDocument, PlacedCore, PrivateBoard, Shot } from '@/types/game';
import { checkHit, checkWinCondition, isValidPlacement } from '@/lib/gameLogic';

export class GameRuleError extends Error {
  constructor(message: string, public readonly status = 409) {
    super(message);
    this.name = 'GameRuleError';
  }
}

type Updates = Record<string, unknown>;

export function newGame(playerOne: string, now: number): Updates {
  return {
    phase: 'waiting',
    createdAt: now,
    updatedAt: now,
    playerOne,
    playerTwo: null,
    players: [playerOne],
    boardOnePlaced: false,
    boardTwoPlaced: false,
    shotsByOne: [],
    shotsByTwo: [],
    currentTurn: null,
    winner: null,
    forfeitedBy: null,
  };
}

function seatOf(game: GameDocument, uid: string): 'one' | 'two' | null {
  if (game.playerOne === uid) return 'one';
  if (game.playerTwo === uid) return 'two';
  return null;
}

export function applyJoin(game: GameDocument, uid: string, now: number): Updates {
  if (game.playerOne === uid) throw new GameRuleError('Cannot join your own game');
  if (game.phase !== 'waiting') throw new GameRuleError('Game is no longer accepting players');
  if (game.playerTwo !== null) throw new GameRuleError('Game is already full');
  return {
    playerTwo: uid,
    players: [game.playerOne, uid].filter(Boolean),
    phase: 'placement',
    updatedAt: now,
  };
}

/** Returns the game updates and the private board document to store. */
export function applyPlacement(
  game: GameDocument,
  uid: string,
  cores: PlacedCore[],
  now: number
): { updates: Updates; board: PrivateBoard } {
  if (!Array.isArray(cores) || !isValidPlacement(cores)) {
    throw new GameRuleError('Invalid board placement', 400);
  }
  if (game.phase !== 'placement') throw new GameRuleError('Not in placement phase');
  const seat = seatOf(game, uid);
  if (!seat) throw new GameRuleError('Not a participant', 403);
  const alreadyPlaced = seat === 'one' ? game.boardOnePlaced : game.boardTwoPlaced;
  if (alreadyPlaced) throw new GameRuleError('Cores already deployed');

  const otherPlaced = seat === 'one' ? game.boardTwoPlaced : game.boardOnePlaced;
  const updates: Updates = {
    [seat === 'one' ? 'boardOnePlaced' : 'boardTwoPlaced']: true,
    updatedAt: now,
  };
  if (otherPlaced) {
    updates.phase = 'playing';
    updates.currentTurn = game.playerOne;
  }
  // Store only what we need; never trust extra client fields.
  const cleanCores: PlacedCore[] = cores.map((c) => ({
    id: c.id,
    cells: [...c.cells],
    orientation: c.orientation,
    disabled: false,
  }));
  return { updates, board: { playerId: uid, cores: cleanCores } };
}

/**
 * Resolves a shot against the defender's private board in one step — the
 * defender does not need to be online.
 */
export function applyShot(
  game: GameDocument,
  shooter: string,
  index: number,
  defenderBoard: PrivateBoard | null,
  now: number
): { updates: Updates; shot: Shot } {
  if (!Number.isInteger(index) || index < 0 || index > 99) {
    throw new GameRuleError('Invalid shot index', 400);
  }
  if (game.phase !== 'playing') throw new GameRuleError('Game is not in playing phase');
  const seat = seatOf(game, shooter);
  if (!seat) throw new GameRuleError('Not a participant', 403);
  if (game.currentTurn !== shooter) throw new GameRuleError('Not your turn');
  if (!defenderBoard) throw new GameRuleError('Opponent board missing', 500);

  const shotsKey = seat === 'one' ? 'shotsByOne' : 'shotsByTwo';
  const existing = seat === 'one' ? game.shotsByOne : game.shotsByTwo;
  if (existing.some((s) => s.index === index)) {
    throw new GameRuleError('Already shot at this cell');
  }

  const board = { playerId: defenderBoard.playerId, cores: defenderBoard.cores, placementComplete: true };
  const { hit, coreHit } = checkHit(index, board);
  const shot: Shot = { index, hit, coreHit, timestamp: now };
  const shots = [...existing, shot];
  const defender = seat === 'one' ? game.playerTwo : game.playerOne;

  const updates: Updates = { [shotsKey]: shots, updatedAt: now };
  if (hit && checkWinCondition(board, shots)) {
    updates.phase = 'finished';
    updates.winner = shooter;
    updates.currentTurn = null;
  } else {
    updates.currentTurn = defender;
  }
  return { updates, shot };
}

/**
 * Forfeit (during placement/play: the opponent wins) or abandon (while still
 * waiting for an opponent: nobody wins).
 */
export function applyForfeit(game: GameDocument, uid: string, now: number): Updates {
  const seat = seatOf(game, uid);
  if (!seat) throw new GameRuleError('Not a participant', 403);
  if (game.phase === 'finished') throw new GameRuleError('Game is already over');
  const opponent = seat === 'one' ? game.playerTwo : game.playerOne;
  return {
    phase: 'finished',
    winner: game.phase === 'waiting' ? null : opponent,
    forfeitedBy: uid,
    currentTurn: null,
    updatedAt: now,
  };
}
