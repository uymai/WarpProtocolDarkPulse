# Warp Protocol: Dark Pulse

A real-time multiplayer grid warfare game inspired by Battleship, built with Next.js and Firebase. Players place defensive cores on a 10x10 grid and take turns firing at each other's grids. First to destroy all opponent cores wins.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19
- **Language**: TypeScript
- **Styling**: Tailwind CSS with a custom cyberpunk/dark theme
- **Database**: Firebase Firestore (real-time sync)
- **Deployment**: Vercel

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy `.env.local.example` to `.env.local` and fill in your Firebase project credentials:

```
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
FIREBASE_SERVICE_ACCOUNT_KEY=   # server only: full service-account JSON (never commit)
```

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Commands

| Command         | Description                        |
|-----------------|------------------------------------|
| `npm run dev`   | Start dev server at localhost:3000 |
| `npm run build` | Production build                   |
| `npm start`     | Start production server            |
| `npm run lint`  | Run ESLint                         |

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

## Game Rules

### Cores

Each player places all 5 cores on their 10x10 grid before the battle begins:

| Core             | Size | Flavor                                              |
|------------------|------|-----------------------------------------------------|
| Pulse Core       | 2    | Short-range signal emitter. Fragile but agile.      |
| Dark Core I      | 3    | Stealth power module. Hard to locate, easy to lose. |
| Dark Core II     | 3    | Redundant power relay. One breach, and entropy begins. |
| Warp Core        | 4    | Primary drive matrix. Destruction is non-recoverable. |
| Singularity Core | 5    | The nexus of all system operations. Protect at all costs. |

### Phases

1. **Waiting** — A second player joins via game ID.
2. **Placement** — Both players place their 5 cores (horizontal or vertical).
3. **Playing** — Players alternate firing at each other's grids.
4. **Finished** — The first player to destroy all opponent cores wins.

### How to play

- Create a game in the lobby and share the game ID with your opponent.
- Drag or click to place each core on your grid, toggling orientation as needed.
- Once both players confirm placement, the battle begins.
- On your turn, click a cell on the enemy grid to fire. Hits are highlighted; misses are marked.
- A core is destroyed when every one of its cells has been hit.

## Architecture Notes

- **Player identity** comes from Firebase Anonymous Auth — **Anonymous sign-in must be enabled** in Firebase Console → Authentication → Sign-in method. Two tabs in the same browser share one identity; use a second browser or incognito window for local testing.
- **All game state** lives in Firestore. Components subscribe to real-time updates via Firestore listeners.
- **Firestore security rules** (`firestore.rules`) make clients read-only: anyone signed in can open a game by ID, players can list only their own games, and boards are readable only by their owner. All writes come from the server (Admin SDK bypasses rules). Deploy them with `npx firebase-tools deploy --only firestore:rules --project <your-project-id>` after any change.
- **Local testing** without a Firebase project: run `npx firebase-tools emulators:start --only auth,firestore --project demo-warp`, then start the app with `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-warp NEXT_PUBLIC_FIREBASE_API_KEY=fake npm run dev`.
- **Path alias** `@/*` maps to the project root (configured in `tsconfig.json`).
- **Fonts**: Orbitron for display text, Share Tech Mono for monospace.
