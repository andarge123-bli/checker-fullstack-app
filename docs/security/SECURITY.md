# Security Architecture

- **Authentication**: Firebase Authentication ID tokens verified on every protected REST request and Socket.IO handshake via `firebase-admin`. Tokens are held strictly in memory on the client.
- **Role-Based Access Control (RBAC)**: Enforced server-side via `requireRoles` across `PLAYER`, `MODERATOR`, `SUPPORT`, `TOURNAMENT_MANAGER`, `ADMIN`, and `SUPER_ADMIN`.
- **Authoritative Game Validation**: All board mutations, captures, clock deductions, and Elo updates happen exclusively server-side; client-submitted outcomes are never accepted.
- **Parameterized Queries**: Drizzle ORM executes parameterized SQL queries across all endpoints.
- **Virtual Credit Integrity**: Non-cash virtual credits only; atomic SQL checks, unique idempotency keys, and immutable `wallet_adjustment_audit_logs` protect against double-spending and tampering.
