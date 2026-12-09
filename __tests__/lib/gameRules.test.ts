/**
 * Server-side game rules (lib/gameRules.ts). These are the authoritative
 * checks the API routes apply; clients can't write game state directly.
 */
import { describe, it, expect } from 'vitest';
import {
  GameRuleError,
  applyForfeit,
  applyJoin,
  applyPlacement,
  applyShot,
  newGame,
} from '@/lib/gameRules';
import { toGameDocument } from '@/lib/gameDoc';
import type { GameDocument, PlacedCore, PrivateBoard, Shot } from '@/types/game';

const P1 = 'player-one';
const P2 = 'player-two';
const NOW = 1_000_000;

function core(id: PlacedCore['id'], cells: number[], orientation: PlacedCore['orientation'] = 'horizontal'): PlacedCore {
  return { id, cells, orientation, disabled: false };
}

const FULL_CORES: PlacedCore[] = [
  core('pulse_core', [0, 1]),
  core('dark_core_a', [10, 11, 12]),
  core('dark_core_b', [20, 21, 22]),
  core('warp_core', [30, 31, 32, 33]),
  core('singularity_core', [40, 41, 42, 43, 44]),
];

const board = (playerId: string, cores = FULL_CORES): PrivateBoard => ({ playerId, cores });

function game(overrides: Partial<GameDocument> = {}): GameDocument {
  return toGameDocument('g1', { ...newGame(P1, 0), ...overrides } as Record<string, unknown>);
}

const playing = (overrides: Partial<GameDocument> = {}) =>
  game({
    phase: 'playing',
    playerTwo: P2,
    players: [P1, P2],
    boardOnePlaced: true,
    boardTwoPlaced: true,
    currentTurn: P1,
    ...overrides,
  });

/** Applies updates to a game, as Firestore would. */
const after = (g: GameDocument, updates: Record<string, unknown>) =>
  toGameDocument(g.gameId, { ...g, ...updates });

function expectRuleError(fn: () => unknown, message: string, status?: number) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(GameRuleError);
    expect((e as GameRuleError).message).toBe(message);
    if (status) expect((e as GameRuleError).status).toBe(status);
    return;
  }
  throw new Error(`expected GameRuleError "${message}"`);
}

describe('newGame', () => {
  it('seats the creator and starts in waiting with a clean state', () => {
    expect(newGame(P1, NOW)).toMatchObject({
      phase: 'waiting',
      playerOne: P1,
      playerTwo: null,
      players: [P1],
      currentTurn: null,
      winner: null,
      forfeitedBy: null,
      shotsByOne: [],
      shotsByTwo: [],
      createdAt: NOW,
      updatedAt: NOW,
    });
  });
});

describe('applyJoin', () => {
  it('seats player two, records both players and moves to placement', () => {
    expect(applyJoin(game(), P2, NOW)).toEqual({
      playerTwo: P2,
      players: [P1, P2],
      phase: 'placement',
      updatedAt: NOW,
    });
  });
  it('rejects joining your own game', () => {
    expectRuleError(() => applyJoin(game(), P1, NOW), 'Cannot join your own game');
  });
  it('rejects a game past the waiting phase', () => {
    expectRuleError(() => applyJoin(game({ phase: 'placement' }), P2, NOW), 'Game is no longer accepting players');
  });
  it('rejects a full game', () => {
    expectRuleError(() => applyJoin(game({ playerTwo: P2 }), 'third', NOW), 'Game is already full');
  });
});

describe('applyPlacement', () => {
  const placement = (o: Partial<GameDocument> = {}) =>
    game({ phase: 'placement', playerTwo: P2, players: [P1, P2], ...o });

  it('stores the board privately and waits for the other player', () => {
    const { updates, board: b } = applyPlacement(placement(), P1, FULL_CORES, NOW);
    expect(updates).toEqual({ boardOnePlaced: true, updatedAt: NOW });
    expect(b).toEqual({ playerId: P1, cores: FULL_CORES });
    expect(JSON.stringify(updates)).not.toContain('cells');
  });
  it("starts play with player one's turn once both have placed", () => {
    const { updates } = applyPlacement(placement({ boardOnePlaced: true }), P2, FULL_CORES, NOW);
    expect(updates).toMatchObject({ boardTwoPlaced: true, phase: 'playing', currentTurn: P1 });
  });
  it('strips unexpected client fields from cores', () => {
    const dirty = FULL_CORES.map((c) => ({ ...c, disabled: true, extra: 'x' })) as PlacedCore[];
    const { board: b } = applyPlacement(placement(), P1, dirty, NOW);
    expect(b.cores.every((c) => c.disabled === false && !('extra' in c))).toBe(true);
  });
  it('rejects a second placement by the same player', () => {
    expectRuleError(() => applyPlacement(placement({ boardOnePlaced: true }), P1, FULL_CORES, NOW), 'Cores already deployed');
  });
  it('rejects non-participants', () => {
    expectRuleError(() => applyPlacement(placement(), 'intruder', FULL_CORES, NOW), 'Not a participant', 403);
  });
  it('rejects placement outside the placement phase', () => {
    expectRuleError(() => applyPlacement(playing(), P1, FULL_CORES, NOW), 'Not in placement phase');
  });
  it.each([
    ['missing cores', FULL_CORES.slice(0, 4)],
    ['scattered cells', [...FULL_CORES.slice(0, 4), core('singularity_core', [40, 42, 44, 46, 48])]],
    ['wrapping a row', [...FULL_CORES.slice(0, 4), core('singularity_core', [47, 48, 49, 50, 51])]],
    ['wrong orientation', [...FULL_CORES.slice(0, 4), core('singularity_core', [40, 41, 42, 43, 44], 'vertical')]],
    ['duplicate core', [...FULL_CORES, core('pulse_core', [90, 91])]],
    ['not an array', 'nope' as unknown as PlacedCore[]],
  ])('rejects an invalid board: %s', (_name, cores) => {
    expectRuleError(() => applyPlacement(placement(), P1, cores, NOW), 'Invalid board placement', 400);
  });
});

describe('applyShot', () => {
  it('resolves a miss and passes the turn — no defender involvement', () => {
    const { updates, shot } = applyShot(playing(), P1, 99, board(P2), NOW);
    expect(shot).toEqual({ index: 99, hit: false, coreHit: null, timestamp: NOW });
    expect(updates).toEqual({ shotsByOne: [shot], currentTurn: P2, updatedAt: NOW });
  });

  it('resolves a hit against the defender board', () => {
    const { shot, updates } = applyShot(playing({ currentTurn: P2 }), P2, 41, board(P1), NOW);
    expect(shot).toMatchObject({ hit: true, coreHit: 'singularity_core' });
    expect(updates.shotsByTwo).toEqual([shot]);
    expect(updates.currentTurn).toBe(P1);
  });

  it('alternates turns correctly across a sequence', () => {
    let g = playing();
    for (let i = 0; i < 6; i++) {
      const shooter = g.currentTurn!;
      const defender = shooter === P1 ? P2 : P1;
      g = after(g, applyShot(g, shooter, 90 + Math.floor(i / 2), board(defender), NOW).updates);
      expect(g.currentTurn).toBe(defender);
    }
    expect(g.shotsByOne).toHaveLength(3);
    expect(g.shotsByTwo).toHaveLength(3);
  });

  it('finishes the game when the last core falls', () => {
    const prior: Shot[] = [{ index: 0, hit: true, coreHit: 'pulse_core', timestamp: 0 }];
    const { updates } = applyShot(
      playing({ shotsByOne: prior }),
      P1,
      1,
      board(P2, [core('pulse_core', [0, 1])]),
      NOW
    );
    expect(updates).toMatchObject({ phase: 'finished', winner: P1, currentTurn: null });
  });

  it('does not finish on a partial hit', () => {
    const { updates } = applyShot(playing(), P1, 0, board(P2), NOW);
    expect(updates.phase).toBeUndefined();
    expect(updates.currentTurn).toBe(P2);
  });

  it('rejects firing out of turn', () => {
    expectRuleError(() => applyShot(playing(), P2, 0, board(P1), NOW), 'Not your turn');
  });
  it('rejects a repeated cell', () => {
    const prior: Shot[] = [{ index: 5, hit: false, coreHit: null, timestamp: 0 }];
    expectRuleError(() => applyShot(playing({ shotsByOne: prior }), P1, 5, board(P2), NOW), 'Already shot at this cell');
  });
  it('rejects firing outside the playing phase', () => {
    expectRuleError(() => applyShot(playing({ phase: 'finished' }), P1, 0, board(P2), NOW), 'Game is not in playing phase');
  });
  it('rejects non-participants', () => {
    expectRuleError(() => applyShot(playing(), 'intruder', 0, board(P2), NOW), 'Not a participant', 403);
  });
  it.each([-1, 100, 1.5, NaN])('rejects invalid index %s', (index) => {
    expectRuleError(() => applyShot(playing(), P1, index, board(P2), NOW), 'Invalid shot index', 400);
  });
});

describe('applyForfeit', () => {
  it('gives the win to the opponent during play', () => {
    expect(applyForfeit(playing(), P1, NOW)).toEqual({
      phase: 'finished',
      winner: P2,
      forfeitedBy: P1,
      currentTurn: null,
      updatedAt: NOW,
    });
  });
  it('abandons with no winner while still waiting', () => {
    expect(applyForfeit(game(), P1, NOW)).toMatchObject({ phase: 'finished', winner: null, forfeitedBy: P1 });
  });
  it('rejects non-participants and finished games', () => {
    expectRuleError(() => applyForfeit(playing(), 'intruder', NOW), 'Not a participant', 403);
    expectRuleError(() => applyForfeit(playing({ phase: 'finished' }), P1, NOW), 'Game is already over');
  });
});

describe('toGameDocument', () => {
  it('derives players for legacy docs that lack the field', () => {
    const g = toGameDocument('x', { playerOne: P1, playerTwo: P2, phase: 'playing' });
    expect(g.players).toEqual([P1, P2]);
    expect(g.forfeitedBy).toBeNull();
  });
});
