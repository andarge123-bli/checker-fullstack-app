# Checkers Arena (ዳማ አሬና)

A full-stack multiplayer checkers platform built with React, TypeScript, Tailwind CSS, Express, Socket.IO, Drizzle ORM, PostgreSQL (Cloud SQL), and Firebase Authentication, featuring **Amharic (`am`) as the default language** alongside English (`en`), an authoritative Russian Checkers (`RUSSIAN_V1`) engine, an owner-approval-gated Ethiopian Checkers (`ETHIOPIAN_V1`) specification, a transactional virtual-credit wallet system, tournaments, Elo leaderboards, and a role-based administrative console.

## Key Modules
- `src/engine/` — Pure, framework-independent Checkers rules engine (`RUSSIAN_V1` verified, `ETHIOPIAN_V1` awaiting owner approval).
- `src/db/` — Normalized PostgreSQL schema (23 tables) managed with Drizzle ORM.
- `src/server/` — Authoritative REST API (`/api/v1/*`), Socket.IO real-time multiplayer & presence, transactional wallet service, matchmaking, tournaments, and RBAC admin endpoints.
- `src/i18n/` — Complete Amharic (`am`) and English (`en`) translation dictionaries and locale-aware formatters.
- `src/components/` — Responsive UI for Landing, Onboarding, Interactive 5-Step Tutorial, Player Dashboard, Multiplayer Lobby, Live Checkers Board, Wallet & Credit Requests, Tournaments, Leaderboards, Friends, Support, and Admin Console.

## Local Execution
1. Copy `.env.example` to `.env` and populate `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`.
2. Install dependencies: `npm install`
3. Apply database schema: `npx drizzle-kit push --config=src/db/drizzle.config.ts`
4. Run automated tests: `npm test`
5. Start development server on port 3000: `npm run dev`
6. Build for production: `npm run build && npm start`

## Documentation Index
- [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)
- [Database Design](docs/database/DATABASE_DESIGN.md)
- [API Documentation](docs/api/API_DOCUMENTATION.md)
- [Russian Checkers Rules](docs/game-rules/RUSSIAN_RULES.md)
- [Ethiopian Checkers Specification](docs/game-rules/ETHIOPIAN_RULES.md)
- [Security Architecture](docs/security/SECURITY.md)
- [Local Setup Guide](docs/deployment/LOCAL_SETUP.md)
- [Production Deployment Guide](docs/deployment/DEPLOYMENT_GUIDE.md)
