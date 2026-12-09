/**
 * Client → server game actions. Every state change goes through the API so the
 * server can enforce the rules and resolve shots without the opponent online.
 */
import { getClientAuth } from '@/lib/firebase';
import { GameDocument, PlacedCore, Shot } from '@/types/game';

async function call<T>(path: string, body: unknown = {}): Promise<T> {
  const user = getClientAuth().currentUser;
  if (!user) throw new Error('Not signed in yet — try again in a moment');
  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server — check your connection');
  }
  const json = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json;
}

export async function createGame(): Promise<GameDocument> {
  return (await call<{ game: GameDocument }>('/api/games')).game;
}

export async function joinGame(gameId: string): Promise<GameDocument> {
  return (await call<{ game: GameDocument }>(`/api/games/${encodeURIComponent(gameId)}/join`)).game;
}

export async function placeBoard(gameId: string, cores: PlacedCore[]): Promise<GameDocument> {
  return (
    await call<{ game: GameDocument }>(`/api/games/${encodeURIComponent(gameId)}/place`, { cores })
  ).game;
}

export async function fireShot(
  gameId: string,
  index: number
): Promise<{ game: GameDocument; shot: Shot }> {
  return call(`/api/games/${encodeURIComponent(gameId)}/fire`, { index });
}

export async function forfeitGame(gameId: string): Promise<GameDocument> {
  return (await call<{ game: GameDocument }>(`/api/games/${encodeURIComponent(gameId)}/forfeit`)).game;
}
