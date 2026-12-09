'use client';

import { GamePhase } from '@/types/game';

interface GameStatusBarProps {
  phase: GamePhase;
  currentTurn: string | null;
  playerId: string;
  winner: string | null;
  playerOneId: string | null;
  /** True while my shot is on its way to the server. */
  firing?: boolean;
  /** UID of the player who forfeited/abandoned, if any. */
  forfeitedBy?: string | null;
  /** e.g. "C5 — HIT": the opponent's latest shot at me. */
  lastEnemyShot?: string | null;
}

const ORBITRON = { fontFamily: 'Orbitron, sans-serif' } as const;

export default function GameStatusBar({
  phase,
  currentTurn,
  playerId,
  winner,
  firing = false,
  forfeitedBy = null,
  lastEnemyShot = null,
}: GameStatusBarProps) {
  if (phase === 'finished') {
    const isWinner = winner === playerId;
    let message: string;
    if (!winner) {
      message = '⬡ PROTOCOL ABORTED ⬡';
    } else if (forfeitedBy) {
      message = isWinner
        ? '⬡ ENEMY WITHDREW — VICTORY ⬡'
        : '⬡ YOU WITHDREW — PROTOCOL FORFEITED ⬡';
    } else {
      message = isWinner
        ? '⬡ SYSTEM BREACH COMPLETE — VICTORY ⬡'
        : '⬡ ALL CORES DISABLED — SYSTEM FAILURE ⬡';
    }
    const good = isWinner;
    return (
      <div
        className={`w-full py-3 px-6 text-center font-orbitron tracking-widest uppercase animate-flicker ${
          good
            ? 'bg-dp-accent/10 border border-dp-accent text-dp-accent'
            : 'bg-dp-hit/10 border border-dp-hit text-dp-hit'
        }`}
        style={{
          ...ORBITRON,
          fontSize: '0.85rem',
          boxShadow: good ? '0 0 20px rgba(0,240,255,0.3)' : '0 0 20px rgba(255,0,60,0.3)',
        }}
      >
        {message}
      </div>
    );
  }

  if (phase === 'playing') {
    const isMyTurn = currentTurn === playerId;
    const headline = firing
      ? 'SHOT FIRED — AWAITING IMPACT REPORT'
      : isMyTurn
      ? 'YOUR TURN — FIRE AT WILL'
      : 'STANDBY — ENEMY TARGETING';
    return (
      <div
        className={`w-full py-2 px-6 flex flex-col items-center gap-0.5 border-b ${
          isMyTurn ? 'border-dp-accent/30' : 'border-dp-border'
        }`}
      >
        <div className="flex items-center justify-center gap-3">
          <div
            className={`w-2 h-2 rounded-full ${isMyTurn ? 'bg-dp-accent animate-pulse' : 'bg-dp-text/20'}`}
          />
          <span
            className={`font-orbitron tracking-widest uppercase text-sm ${
              isMyTurn ? 'text-dp-accent' : 'text-dp-text/40'
            }`}
            style={{ ...ORBITRON, fontSize: '0.75rem' }}
          >
            {headline}
          </span>
          <div
            className={`w-2 h-2 rounded-full ${isMyTurn ? 'bg-dp-accent animate-pulse' : 'bg-dp-text/20'}`}
          />
        </div>
        <span className="text-dp-text/35 font-mono" style={{ fontSize: '0.6rem' }}>
          {isMyTurn
            ? lastEnemyShot
              ? `ENEMY LAST FIRED AT ${lastEnemyShot}`
              : 'FIRST STRIKE IS YOURS'
            : 'NO RUSH — CLOSE THIS TAB, THE GAME WAITS FOR YOU'}
        </span>
      </div>
    );
  }

  if (phase === 'placement') {
    return (
      <div className="w-full py-2 px-6 text-center border-b border-dp-border">
        <span
          className="font-orbitron tracking-widest uppercase text-dp-text/50"
          style={{ ...ORBITRON, fontSize: '0.7rem' }}
        >
          PHASE: CORE DEPLOYMENT
        </span>
      </div>
    );
  }

  return null;
}
