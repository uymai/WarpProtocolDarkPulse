'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { subscribeToMyGames } from '@/lib/firestore';
import { GameDocument } from '@/types/game';

interface MyGamesProps {
  playerId: string;
}

type Status = { label: string; tone: 'act' | 'wait' | 'done' };

function statusFor(game: GameDocument, me: string): Status {
  const myBoardPlaced = game.playerOne === me ? game.boardOnePlaced : game.boardTwoPlaced;
  switch (game.phase) {
    case 'waiting':
      return { label: 'AWAITING OPPONENT', tone: 'wait' };
    case 'placement':
      return myBoardPlaced
        ? { label: 'OPPONENT DEPLOYING', tone: 'wait' }
        : { label: 'DEPLOY YOUR CORES', tone: 'act' };
    case 'playing':
      return game.currentTurn === me
        ? { label: 'YOUR MOVE', tone: 'act' }
        : { label: "OPPONENT'S MOVE", tone: 'wait' };
    case 'finished':
      if (!game.winner) return { label: 'ABORTED', tone: 'done' };
      return { label: game.winner === me ? 'VICTORY' : 'DEFEAT', tone: 'done' };
  }
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

const TONE_CLASS: Record<Status['tone'], string> = {
  act: 'text-dp-accent border-dp-accent/60 bg-dp-accent/5',
  wait: 'text-dp-text/50 border-dp-border',
  done: 'text-dp-text/30 border-dp-border/60',
};

/** "Your games": every game you're seated in, with the ones awaiting you first. */
export default function MyGames({ playerId }: MyGamesProps) {
  const [games, setGames] = useState<GameDocument[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showFinished, setShowFinished] = useState(false);

  useEffect(() => {
    return subscribeToMyGames(playerId, setGames, (e) => setError(e.message));
  }, [playerId]);

  // Reflect pending moves in the tab title so a background tab shows it.
  const actionable = (games ?? []).filter((g) => statusFor(g, playerId).tone === 'act').length;
  useEffect(() => {
    document.title = actionable
      ? `(${actionable}) Warp Protocol: Dark Pulse`
      : 'Warp Protocol: Dark Pulse';
  }, [actionable]);

  if (error) {
    return <div className="text-dp-hit/70 text-xs font-mono">⚠ Could not load your games: {error}</div>;
  }
  if (!games || games.length === 0) return null;

  const rank = (g: GameDocument) => ({ act: 0, wait: 1, done: 2 })[statusFor(g, playerId).tone];
  const active = games.filter((g) => g.phase !== 'finished').sort((a, b) => rank(a) - rank(b));
  const finished = games.filter((g) => g.phase === 'finished');
  const shown = showFinished ? [...active, ...finished] : active;

  return (
    <div className="flex flex-col gap-2 w-full max-w-sm">
      <div
        className="text-dp-text/50 font-orbitron tracking-widest uppercase border-b border-dp-border pb-2 flex justify-between"
        style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '0.65rem' }}
      >
        <span>Your Protocols</span>
        {finished.length > 0 && (
          <button
            onClick={() => setShowFinished((v) => !v)}
            className="text-dp-text/30 hover:text-dp-text/60 font-mono normal-case tracking-normal"
            style={{ fontSize: '0.6rem' }}
          >
            {showFinished ? 'hide finished' : `show finished (${finished.length})`}
          </button>
        )}
      </div>
      {shown.length === 0 && (
        <div className="text-dp-text/30 text-xs font-mono">No active games.</div>
      )}
      {shown.map((g) => {
        const status = statusFor(g, playerId);
        const shots = g.shotsByOne.length + g.shotsByTwo.length;
        return (
          <Link
            key={g.gameId}
            href={`/game/${g.gameId}`}
            className={`flex items-center justify-between border px-3 py-2 font-mono text-xs hover:bg-dp-accent/10 transition-colors ${TONE_CLASS[status.tone]}`}
          >
            <span
              className="font-orbitron tracking-widest"
              style={{ fontFamily: 'Orbitron, sans-serif', fontSize: '0.65rem' }}
            >
              {status.tone === 'act' ? '⚡ ' : ''}
              {status.label}
            </span>
            <span className="text-dp-text/30" style={{ fontSize: '0.6rem' }}>
              {g.phase === 'playing' || g.phase === 'finished' ? `${shots} shots · ` : ''}
              {ago(g.updatedAt)}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
