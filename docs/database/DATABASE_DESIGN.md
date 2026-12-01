# Database Design (PostgreSQL + Drizzle ORM)

The relational schema in `src/db/schema.ts` consists of 23 normalized PostgreSQL tables:

- **Identity & Preferences**: `users`, `player_profiles`, `localization_preferences`
- **Virtual Credit Wallet**: `player_wallets`, `wallet_transactions` (with unique `idempotency_key`), `virtual_credit_requests`, `wallet_adjustment_audit_logs`
- **Social & Moderation**: `friend_requests`, `friendships`, `blocks`, `player_reports`, `support_tickets`, `notifications`
- **Game Engine & Rules**: `game_variants`, `ruleset_versions`, `games`, `game_moves`, `challenges`
- **Tournaments**: `tournaments`, `tournament_players`, `tournament_matches`
- **Administration**: `admin_audit_logs`, `platform_settings`

## Financial Integrity Guarantees
- All balance updates execute inside PostgreSQL transactions (`db.transaction`).
- Game entry deductions use conditional atomic updates (`WHERE user_id = ? AND balance >= ?`) and unique `idempotency_key` values to prevent negative balances and duplicate charges on network retries.
- Every manual admin adjustment and credit request approval/rejection writes an immutable record to `wallet_adjustment_audit_logs` and `admin_audit_logs`.
