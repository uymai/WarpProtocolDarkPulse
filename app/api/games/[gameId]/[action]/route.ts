import {
  fireShotAction,
  forfeitGameAction,
  joinGameAction,
  placeBoardAction,
} from '@/lib/server/gameActions';
import { handle, requireUid } from '@/lib/server/http';
import { GameRuleError } from '@/lib/gameRules';
import type { PlacedCore } from '@/types/game';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ gameId: string; action: string }> };

/** POST /api/games/:gameId/(join|place|fire|forfeit) */
export async function POST(req: Request, { params }: Params) {
  return handle(async () => {
    const { gameId, action } = await params;
    const uid = await requireUid(req);
    const parsed: unknown = await req.json().catch(() => ({}));
    const body = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;

    switch (action) {
      case 'join':
        return { game: await joinGameAction(gameId, uid) };
      case 'place':
        return { game: await placeBoardAction(gameId, uid, body.cores as PlacedCore[]) };
      case 'fire':
        if (typeof body.index !== 'number') throw new GameRuleError('Invalid shot index', 400);
        return fireShotAction(gameId, uid, body.index);
      case 'forfeit':
        return { game: await forfeitGameAction(gameId, uid) };
      default:
        throw new GameRuleError('Unknown action', 404);
    }
  });
}
