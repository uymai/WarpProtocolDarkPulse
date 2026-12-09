import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/server/firebaseAdmin';
import { GameRuleError } from '@/lib/gameRules';

/** Verifies the Firebase ID token in the Authorization header; returns the UID. */
export async function requireUid(req: Request): Promise<string> {
  const header = req.headers.get('authorization') ?? '';
  const match = header.match(/^Bearer (.+)$/);
  if (!match) throw new GameRuleError('Not signed in', 401);
  try {
    const decoded = await adminAuth().verifyIdToken(match[1]);
    return decoded.uid;
  } catch {
    throw new GameRuleError('Sign-in expired — reload the page', 401);
  }
}

/** Runs a handler and maps errors to JSON responses. */
export async function handle(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    return NextResponse.json(await fn());
  } catch (e) {
    if (e instanceof GameRuleError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error('[api] unexpected error', e);
    return NextResponse.json({ error: 'Server error — try again' }, { status: 500 });
  }
}
