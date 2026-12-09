import { GameDocument, Shot } from '@/types/game';

/** Normalizes raw Firestore data into a GameDocument (shared by client and server). */
export function toGameDocument(id: string, data: Record<string, unknown>): GameDocument {
  const playerOne = (data.playerOne as string | null) ?? null;
  const playerTwo = (data.playerTwo as string | null) ?? null;
  const createdAt = (data.createdAt as number) ?? 0;
  return {
    gameId: id,
    phase: (data.phase as GameDocument['phase']) ?? 'waiting',
    createdAt,
    updatedAt: (data.updatedAt as number) ?? createdAt,
    playerOne,
    playerTwo,
    players: Array.isArray(data.players)
      ? (data.players as string[])
      : [playerOne, playerTwo].filter((p): p is string => !!p),
    boardOnePlaced: (data.boardOnePlaced as boolean) ?? false,
    boardTwoPlaced: (data.boardTwoPlaced as boolean) ?? false,
    shotsByOne: Array.isArray(data.shotsByOne) ? (data.shotsByOne as Shot[]) : [],
    shotsByTwo: Array.isArray(data.shotsByTwo) ? (data.shotsByTwo as Shot[]) : [],
    currentTurn: (data.currentTurn as string | null) ?? null,
    winner: (data.winner as string | null) ?? null,
    forfeitedBy: (data.forfeitedBy as string | null) ?? null,
  };
}
