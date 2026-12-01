# System Architecture

Checkers Arena is organized as a modular monolith running Express, Socket.IO, and Vite/React on a single HTTP server (port 3000) backed by PostgreSQL (Cloud SQL) via Drizzle ORM and Firebase Authentication.

## Architecture Layers
1. **Presentation Layer (`src/components/`, `src/context/`, `src/i18n/`)**
   - Amharic (`am`) default localization with instant `am`/`en` switching.
   - Dual Light/Dark mode via Tailwind v4 `@custom-variant dark`.
   - In-memory Firebase ID tokens (never stored in `localStorage` or `sessionStorage`).
   - Socket.IO client for real-time moves, presence, challenges, matchmaking, and notifications.

2. **Domain Game Engine (`src/engine/`)**
   - Zero dependencies on React, Express, Socket.IO, or PostgreSQL.
   - `CheckersRules` interface implemented by `RussianCheckersRules` (`RUSSIAN_V1`) and `EthiopianCheckersRules` (`ETHIOPIAN_V1` specification).
   - Active games store an immutable `rulesetSnapshotJson` and `rulesetVersion` at match creation so publishing new rulesets never mutates ongoing matches.

3. **Application & Authoritative Services (`src/server/`)**
   - `middleware/auth.ts`: Independent Firebase Admin ID token verification, user/profile/wallet provisioning, account suspension checks, and RBAC (`PLAYER`, `MODERATOR`, `SUPPORT`, `TOURNAMENT_MANAGER`, `ADMIN`, `SUPER_ADMIN`).
   - `services/wallet.ts`: Atomic SQL balance deductions, idempotency keys against retry duplicates, virtual credit request review, and immutable `wallet_adjustment_audit_logs`.
   - `services/game.ts`: Server-authoritative move validation, clock management, Elo calculation, and tournament match synchronization.
   - `socket.ts`: Authenticated WebSocket rooms with participant authorization and reconnection state sync.
