# Checkers Arena (ዳማ አሬና)

A full-stack multiplayer checkers platform built with React, TypeScript, Tailwind CSS, Express, Socket.IO, Drizzle ORM, PostgreSQL (Cloud SQL), and Firebase Authentication, featuring **Amharic (`am`) as the default language** alongside English (`en`), the authoritative **Dama (`RUSSIAN_V1`)** engine, a 0-Birr starting wallet with admin-verified **CBE & Telebirr** deposits and withdrawals, configurable match stakes (`10 / 25 / 50 / 100 Birr` or custom), tournaments, Elo leaderboards, and an administrative console.

## Key Modules
- `src/engine/` — Pure, framework-independent Checkers rules engine (`RUSSIAN_V1` for official Dama matches).
- `src/db/` — Normalized PostgreSQL schema (24 tables including `withdrawal_requests`) managed with Drizzle ORM.
- `src/server/` — Authoritative REST API (`/api/v1/*`), Socket.IO real-time multiplayer & presence, transactional Birr wallet service (deposits, locked withdrawals, winner payouts, draw refunds), matchmaking, tournaments, and RBAC admin endpoints.
- `src/i18n/` — Complete Amharic (`am`) and English (`en`) translation dictionaries and locale-aware Birr/number/date formatters.
- `src/components/` — Responsive UI for Landing, Onboarding, Interactive 5-Step Tutorial, Player Dashboard, Dama Lobby, Live Board (with paced Practice Bot), Birr Wallet (CBE & Telebirr), Tournaments, Leaderboards, Friends, Support, and Admin Console.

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
