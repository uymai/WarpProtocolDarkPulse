/**
 * Turn-state and game-flow tests for lib/firestore.ts.
 *
 * Firebase is fully mocked so no real Firestore connection is needed.
 * The real application logic inside each transaction callback (checkHit,
 * isCoreDisabled, checkWinCondition, turn switching) still executes verbatim.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { runTransaction, setDoc } from 'firebase/firestore';

// ─── Mocks must be declared before any imports that use them ────────────────

const { GAME_ID_FOR_MOCK } = vi.hoisted(() => ({ GAME_ID_FOR_MOCK: 'game-abc' }));

vi.mock('@/lib/firebase', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({ id: GAME_ID_FOR_MOCK })),
  setDoc: vi.fn(),
  collection: vi.fn(() => 'mock-collection-ref'),
  onSnapshot: vi.fn(),
  getDoc: vi.fn(),
  runTransaction: vi.fn(),
}));

// ─── Now import the functions under test ────────────────────────────────────

import { createGame, joinGame, placeBoard, fireShot, resolveShot } from '@/lib/firestore';
import type { PlacedCore, PrivateBoard } from '@/types/game';

// ─── Test fixtures ───────────────────────────────────────────────────────────

const PLAYER_ONE = 'player-one-uuid';
const PLAYER_TWO = 'player-two-uuid';
const GAME_ID = 'game-abc';

function makeCore(
  id: PlacedCore['id'],
  cells: number[],
  orientation: PlacedCore['orientation'] = 'horizontal'
): PlacedCore {
  return { id, cells, orientation, disabled: false };
}

/**
 * Full board data with all 5 core types — needed where isValidPlacement is
 * called indirectly, but mainly used to give the shot-resolution code real
 * core data it can search through.
 */
function fullBoardData(playerId: string) {
  return {
    playerId,
    placementComplete: true,
    cores: [
      makeCore('pulse_core', [0, 1]),
      makeCore('dark_core_a', [10, 11, 12]),
      makeCore('dark_core_b', [20, 21, 22]),
      makeCore('warp_core', [30, 31, 32, 33]),
      makeCore('singularity_core', [40, 41, 42, 43, 44]),
    ],
  };
}

/** Base Firestore document shape used across playing-phase tests. */
function playingSnap(overrides: Record<string, unknown> = {}) {
  return {
    phase: 'playing',
    playerOne: PLAYER_ONE,
    playerTwo: PLAYER_TWO,
    currentTurn: PLAYER_ONE,
    boardOnePlaced: true,
    boardTwoPlaced: true,
    pendingShot: null,
    shotsByOne: [],
    shotsByTwo: [],
    winner: null,
    ...overrides,
  };
}

// ─── Mock helpers ────────────────────────────────────────────────────────────

const mockedRunTransaction = vi.mocked(runTransaction);

/**
 * Sets up runTransaction to execute the real callback with a fake Firestore
 * transaction object. tx.update and tx.set calls are captured for assertion.
 */
function setupTransaction(snapData: Record<string, unknown>) {
  const capturedUpdates: Record<string, unknown>[] = [];
  const capturedSets: Record<string, unknown>[] = [];
  const tx = {
    get: vi.fn().mockResolvedValue({
      exists: () => true,
      data: () => snapData,
    }),
    update: vi.fn((_ref: unknown, updates: Record<string, unknown>) => {
      capturedUpdates.push(updates);
    }),
    set: vi.fn((_ref: unknown, data: Record<string, unknown>) => {
      capturedSets.push(data);
    }),
  };
  mockedRunTransaction.mockImplementation((async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn(tx)) as unknown as typeof runTransaction);
  return Object.assign(capturedUpdates, { sets: capturedSets });
}

function setupMissingGame() {
  const tx = {
    get: vi.fn().mockResolvedValue({ exists: () => false }),
    update: vi.fn(),
    set: vi.fn(),
  };
  mockedRunTransaction.mockImplementation((async (_db: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn(tx)) as unknown as typeof runTransaction);
}

function privateBoard(playerId: string, cores = fullBoardData(playerId).cores): PrivateBoard {
  return { playerId, cores };
}

// ─── createGame ──────────────────────────────────────────────────────────────

describe('createGame', () => {
  beforeEach(() => vi.clearAllMocks());

  it('writes the correct initial shape and returns the new game id', async () => {
    vi.mocked(setDoc).mockResolvedValue(undefined);
    const id = await createGame(PLAYER_ONE);
    expect(id).toBe(GAME_ID);
    const [, docData] = vi.mocked(setDoc).mock.calls[0];
    expect(docData).toMatchObject({
      phase: 'waiting',
      playerOne: PLAYER_ONE,
      playerTwo: null,
      boardOnePlaced: false,
      boardTwoPlaced: false,
      currentTurn: null,
      winner: null,
      pendingShot: null,
      shotsByOne: [],
      shotsByTwo: [],
    });
  });
});

// ─── joinGame ────────────────────────────────────────────────────────────────

describe('joinGame', () => {
  beforeEach(() => vi.clearAllMocks());

  it('transitions phase to placement when a second player joins', async () => {
    const updates = setupTransaction({
      phase: 'waiting',
      playerOne: PLAYER_ONE,
      playerTwo: null,
    });
    await joinGame(GAME_ID, PLAYER_TWO);
    // Only these two keys may change — the Firestore join rule depends on it.
    expect(updates[0]).toEqual({ playerTwo: PLAYER_TWO, phase: 'placement' });
  });

  it('throws when game is not in waiting phase', async () => {
    setupTransaction({ phase: 'placement', playerOne: PLAYER_ONE, playerTwo: null });
    await expect(joinGame(GAME_ID, PLAYER_TWO)).rejects.toThrow(
      'Game is no longer accepting players'
    );
  });

  it('throws when a player tries to join their own game', async () => {
    setupTransaction({ phase: 'waiting', playerOne: PLAYER_ONE, playerTwo: null });
    await expect(joinGame(GAME_ID, PLAYER_ONE)).rejects.toThrow('Cannot join your own game');
  });

  it('throws when game is already full', async () => {
    setupTransaction({ phase: 'waiting', playerOne: PLAYER_ONE, playerTwo: PLAYER_TWO });
    await expect(joinGame(GAME_ID, 'third-player')).rejects.toThrow('Game is already full');
  });

  it('throws when the game does not exist', async () => {
    setupMissingGame();
    await expect(joinGame(GAME_ID, PLAYER_TWO)).rejects.toThrow('Game not found');
  });
});

// ─── placeBoard ──────────────────────────────────────────────────────────────

describe('placeBoard', () => {
  beforeEach(() => vi.clearAllMocks());

  const cores = fullBoardData(PLAYER_ONE).cores;
  const placementSnap = (overrides: Record<string, unknown> = {}) => ({
    phase: 'placement',
    playerOne: PLAYER_ONE,
    playerTwo: PLAYER_TWO,
    boardOnePlaced: false,
    boardTwoPlaced: false,
    ...overrides,
  });

  it('stores the board privately and does not start the game when the opponent has not placed', async () => {
    const updates = setupTransaction(placementSnap());
    await placeBoard(GAME_ID, PLAYER_ONE, cores);
    expect(updates[0]).toEqual({ boardOnePlaced: true });
    expect(updates.sets[0]).toEqual({ playerId: PLAYER_ONE, cores });
  });

  it('never writes core positions to the public game document', async () => {
    const updates = setupTransaction(placementSnap());
    await placeBoard(GAME_ID, PLAYER_ONE, cores);
    expect(JSON.stringify(updates[0])).not.toContain('cells');
  });

  it("starts the game with playerOne's turn when playerTwo places second", async () => {
    const updates = setupTransaction(placementSnap({ boardOnePlaced: true }));
    await placeBoard(GAME_ID, PLAYER_TWO, fullBoardData(PLAYER_TWO).cores);
    expect(updates[0]).toMatchObject({
      boardTwoPlaced: true,
      phase: 'playing',
      currentTurn: PLAYER_ONE,
    });
  });

  it("starts the game with playerOne's turn when playerOne places second", async () => {
    const updates = setupTransaction(placementSnap({ boardTwoPlaced: true }));
    await placeBoard(GAME_ID, PLAYER_ONE, cores);
    expect(updates[0]).toMatchObject({ phase: 'playing', currentTurn: PLAYER_ONE });
  });

  it('throws when a non-participant tries to place', async () => {
    setupTransaction(placementSnap());
    await expect(placeBoard(GAME_ID, 'intruder', cores)).rejects.toThrow('Not a participant');
  });

  it('rejects an invalid placement before touching Firestore', async () => {
    setupTransaction(placementSnap());
    await expect(
      placeBoard(GAME_ID, PLAYER_ONE, [makeCore('pulse_core', [0, 1])])
    ).rejects.toThrow('Invalid board placement');
    expect(mockedRunTransaction).not.toHaveBeenCalled();
  });
});

// ─── fireShot ────────────────────────────────────────────────────────────────

describe('fireShot', () => {
  beforeEach(() => vi.clearAllMocks());

  it('records only a pending shot — no hit/miss and no turn change', async () => {
    const updates = setupTransaction(playingSnap({ currentTurn: PLAYER_ONE }));
    await fireShot(GAME_ID, PLAYER_ONE, 42);
    expect(Object.keys(updates[0])).toEqual(['pendingShot']);
    expect(updates[0].pendingShot).toMatchObject({ index: 42, shooterId: PLAYER_ONE });
  });

  it('throws when the shooter is not the current turn player', async () => {
    setupTransaction(playingSnap({ currentTurn: PLAYER_ONE }));
    await expect(fireShot(GAME_ID, PLAYER_TWO, 0)).rejects.toThrow('Not your turn');
  });

  it('throws when the game is not in playing phase', async () => {
    setupTransaction(playingSnap({ phase: 'placement' }));
    await expect(fireShot(GAME_ID, PLAYER_ONE, 0)).rejects.toThrow(
      'Game is not in playing phase'
    );
  });

  it('throws when a shot is already pending', async () => {
    setupTransaction(
      playingSnap({ pendingShot: { index: 3, shooterId: PLAYER_ONE, timestamp: 1 } })
    );
    await expect(fireShot(GAME_ID, PLAYER_ONE, 5)).rejects.toThrow(
      'A shot is already pending resolution'
    );
  });

  it('throws when a player shoots at a cell they already targeted', async () => {
    setupTransaction(
      playingSnap({
        currentTurn: PLAYER_ONE,
        shotsByOne: [{ index: 5, hit: false, coreHit: null, timestamp: 0 }],
      })
    );
    await expect(fireShot(GAME_ID, PLAYER_ONE, 5)).rejects.toThrow('Already shot at this cell');
  });

  it.each([-1, 100, 1.5, NaN])('rejects out-of-range index %s', async (index) => {
    setupTransaction(playingSnap());
    await expect(fireShot(GAME_ID, PLAYER_ONE, index)).rejects.toThrow('Invalid shot index');
  });
});

// ─── resolveShot — turn switching ────────────────────────────────────────────

function pendingFrom(shooterId: string, index: number) {
  return { index, shooterId, timestamp: 123 };
}

describe('resolveShot — turn switching', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['miss', PLAYER_ONE, PLAYER_TWO, 99],
    ['miss', PLAYER_TWO, PLAYER_ONE, 99],
    ['hit', PLAYER_ONE, PLAYER_TWO, 0],
    ['hit', PLAYER_TWO, PLAYER_ONE, 0],
  ])('after a %s by %s, the turn passes to %s', async (_kind, shooter, defender, index) => {
    const updates = setupTransaction(
      playingSnap({ currentTurn: shooter, pendingShot: pendingFrom(shooter, index) })
    );
    await resolveShot(GAME_ID, defender, privateBoard(defender));
    expect(updates[0].currentTurn).toBe(defender);
    expect(updates[0].pendingShot).toBeNull();
  });

  it('records the true result in the shooter\'s shot list', async () => {
    const updates = setupTransaction(
      playingSnap({ currentTurn: PLAYER_ONE, pendingShot: pendingFrom(PLAYER_ONE, 40) })
    );
    await resolveShot(GAME_ID, PLAYER_TWO, privateBoard(PLAYER_TWO));
    expect(updates[0].shotsByOne).toEqual([
      { index: 40, hit: true, coreHit: 'singularity_core', timestamp: 123 },
    ]);
    expect(updates[0]).not.toHaveProperty('shotsByTwo');
  });

  it('currentTurn is always one of the two players across an alternating sequence', async () => {
    let state = playingSnap({ currentTurn: PLAYER_ONE });

    for (let shotIndex = 50; shotIndex < 54; shotIndex++) {
      const shooter = state.currentTurn as string;
      const defender = shooter === PLAYER_ONE ? PLAYER_TWO : PLAYER_ONE;

      const fired = setupTransaction(state);
      await fireShot(GAME_ID, shooter, shotIndex);
      state = { ...state, ...fired[0] };

      const resolved = setupTransaction(state);
      await resolveShot(GAME_ID, defender, privateBoard(defender));
      state = { ...state, ...resolved[0] };

      expect(state.currentTurn).toBe(defender);
      expect(state.pendingShot).toBeNull();
    }
    expect(state.shotsByOne).toHaveLength(2);
    expect(state.shotsByTwo).toHaveLength(2);
  });
});

// ─── resolveShot — validation ────────────────────────────────────────────────

describe('resolveShot — validation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('throws when there is no pending shot', async () => {
    setupTransaction(playingSnap());
    await expect(
      resolveShot(GAME_ID, PLAYER_TWO, privateBoard(PLAYER_TWO))
    ).rejects.toThrow('No pending shot to resolve');
  });

  it('refuses to let the shooter resolve their own shot', async () => {
    setupTransaction(playingSnap({ pendingShot: pendingFrom(PLAYER_ONE, 0) }));
    await expect(
      resolveShot(GAME_ID, PLAYER_ONE, privateBoard(PLAYER_ONE))
    ).rejects.toThrow('Cannot resolve your own shot');
  });

  it('refuses a non-participant', async () => {
    setupTransaction(playingSnap({ pendingShot: pendingFrom(PLAYER_ONE, 0) }));
    await expect(
      resolveShot(GAME_ID, 'intruder', privateBoard('intruder'))
    ).rejects.toThrow('Not a participant');
  });
});

// ─── resolveShot — win condition ─────────────────────────────────────────────

describe('resolveShot — win condition', () => {
  beforeEach(() => vi.clearAllMocks());

  it('sets phase=finished, winner=shooter, currentTurn=null when the last core falls', async () => {
    const updates = setupTransaction(
      playingSnap({
        currentTurn: PLAYER_ONE,
        shotsByOne: [{ index: 0, hit: true, coreHit: 'pulse_core', timestamp: 0 }],
        pendingShot: pendingFrom(PLAYER_ONE, 1),
      })
    );
    // Defender's board has only the pulse_core at [0,1]; cell 0 already hit.
    await resolveShot(
      GAME_ID,
      PLAYER_TWO,
      privateBoard(PLAYER_TWO, [makeCore('pulse_core', [0, 1])])
    );
    expect(updates[0]).toMatchObject({
      phase: 'finished',
      winner: PLAYER_ONE,
      currentTurn: null,
      pendingShot: null,
    });
  });

  it('does not end the game after a partial hit', async () => {
    const updates = setupTransaction(
      playingSnap({ currentTurn: PLAYER_ONE, pendingShot: pendingFrom(PLAYER_ONE, 0) })
    );
    await resolveShot(GAME_ID, PLAYER_TWO, privateBoard(PLAYER_TWO));
    expect(updates[0].phase).toBeUndefined();
    expect(updates[0].winner).toBeUndefined();
    expect(updates[0].currentTurn).toBe(PLAYER_TWO);
  });
});
