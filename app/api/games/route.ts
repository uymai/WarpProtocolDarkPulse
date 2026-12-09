import { createGameAction } from '@/lib/server/gameActions';
import { handle, requireUid } from '@/lib/server/http';

export const dynamic = 'force-dynamic';

/** Create a new game with the caller as player one. */
export async function POST(req: Request) {
  return handle(async () => {
    const uid = await requireUid(req);
    return { game: await createGameAction(uid) };
  });
}
