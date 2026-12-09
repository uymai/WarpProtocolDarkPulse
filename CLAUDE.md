# CLAUDE.md

## Project Overview

**Warp Protocol: Dark Pulse** is a real-time multiplayer grid warfare game (Battleship-style) built with Next.js and Firebase. Players place defensive "cores" on a 10x10 grid and take turns firing at each other's grids. First to destroy all opponent cores wins.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19
- **Language**: TypeScript
- **Styling**: Tailwind CSS with custom cyberpunk/dark theme
- **Database**: Firebase Firestore (real-time sync)
- **Deployment**: Vercel

## Common Commands

```bash
npm install          # Install dependencies
npm run dev          # Start dev server at http://localhost:3000
npm run build        # Production build
npm start            # Start production server
npm run lint         # Run ESLint
```

## Environment Setup

Copy `.env.local.example` to `.env.local` and fill in Firebase credentials:

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
FIREBASE_SERVICE_ACCOUNT_KEY=   # server only: full service-account JSON (never commit)
```

## Project Structure

```
app/                        # Next.js App Router pages
  page.tsx                  # Lobby/home page
  layout.tsx                # Root layout (fonts, global styles)
  game/[gameId]/page.tsx    # Dynamic game page
  api/games/...             # Server API: create / join / place / fire / forfeit
components/                 # React UI components
  CorePlacer.tsx            # Core placement UI during setup phase
  CoreStatusPanel.tsx       # Shows remaining cores for each player
  GameStatusBar.tsx         # Turn indicator and game status
  Grid.tsx                  # 10x10 interactive game grid
  LobbyForm.tsx             # Create/join game form
  MyGames.tsx               # "Your games" list on the home page
  ShotResult.tsx            # Hit/miss feedback display
lib/                        # Utilities and business logic
  firebase.ts               # Firebase app initialization
  api.ts                    # Client → server game actions (all writes)
  firestore.ts              # Client Firestore reads/subscriptions (read-only)
  gameDoc.ts                # Firestore data → GameDocument normalization
  gameRules.ts              # Authoritative move rules, applied server-side
  server/                   # Admin SDK init, auth check, transactional actions
  gameLogic.ts              # Game rules, win conditions, shot resolution
  uuid.ts                   # Player identity via Firebase Anonymous Auth
types/
  game.ts                   # TypeScript interfaces for game state
```

## Game Logic

**Core types** (defined in `types/game.ts`):
- Pulse Core: 2 cells
- Dark Core I & II: 3 cells each
- Warp Core: 4 cells
- Singularity Core: 5 cells

**Game phases**: `waiting` → `placement` → `playing` → `finished`

**State management**: All game state lives in Firestore. Components subscribe to real-time updates via Firestore listeners. Player identity is the Firebase Anonymous Auth UID. Play is asynchronous: every move is a POST to the Next.js API (`app/api/games`), which verifies the Firebase ID token, applies `lib/gameRules.ts` in an Admin SDK transaction, and resolves shots against the defender's private board (`games/{gameId}/boards/{playerId}`) — the opponent doesn't need to be online. Clients only read.

## Key Architectural Notes

- Player identity comes from Firebase Anonymous Auth — **Anonymous sign-in must be enabled** in Firebase Console → Authentication → Sign-in method. Two tabs in the same browser share one identity; use a second browser or incognito window for local testing.
- Firestore security rules (`firestore.rules`) make clients read-only: anyone signed in can open a game by ID, players can list only their own games, and boards are readable only by their owner. All writes come from the server (Admin SDK bypasses rules). Deploy them with `npx firebase-tools deploy --only firestore:rules --project <your-project-id>` after any change.
- Local testing without a Firebase project: run `npx firebase-tools emulators:start --only auth,firestore --project demo-warp`, then start the app with `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-warp NEXT_PUBLIC_FIREBASE_API_KEY=fake npm run dev`.
- Path alias `@/*` maps to the project root (configured in `tsconfig.json`).
- Fonts: Orbitron for display text, Share Tech Mono for monospace.
