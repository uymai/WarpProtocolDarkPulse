export type CoreType =
  | 'pulse_core'
  | 'dark_core_a'
  | 'dark_core_b'
  | 'warp_core'
  | 'singularity_core';

export interface CoreDefinition {
  id: CoreType;
  displayName: string;
  flavorText: string;
  size: number;
}

export type Orientation = 'horizontal' | 'vertical';

export interface PlacedCore {
  id: CoreType;
  cells: number[];
  orientation: Orientation;
  disabled: boolean;
}

export interface Shot {
  index: number;
  hit: boolean;
  coreHit: CoreType | null;
  timestamp: number;
}

export interface PlayerBoard {
  playerId: string;
  cores: PlacedCore[];
  placementComplete: boolean;
}

/**
 * Stored in the private sub-collection /games/{gameId}/boards/{playerId}.
 * Only the owning player can read this document — the opponent never sees cores.
 */
export interface PrivateBoard {
  playerId: string;
  cores: PlacedCore[];
}

export type GamePhase = 'waiting' | 'placement' | 'playing' | 'finished';

export interface GameDocument {
  gameId: string;
  phase: GamePhase;
  createdAt: number;
  /** Last time any player acted (ms since epoch). */
  updatedAt: number;
  playerOne: string | null;
  playerTwo: string | null;
  /** UIDs of the seated players — lets a player query "my games". */
  players: string[];
  /** True once playerOne has submitted their board placement. */
  boardOnePlaced: boolean;
  /** True once playerTwo has submitted their board placement. */
  boardTwoPlaced: boolean;
  shotsByOne: Shot[];
  shotsByTwo: Shot[];
  currentTurn: string | null;
  /** Winner's UID; null while playing, or if the game was abandoned before it started. */
  winner: string | null;
  /** UID of a player who forfeited or abandoned the game, if any. */
  forfeitedBy: string | null;
}

export interface CellState {
  index: number;
  hasCore: boolean;
  isHit: boolean;
  isMiss: boolean;
  coreId: CoreType | null;
  isDisabled: boolean;
}
