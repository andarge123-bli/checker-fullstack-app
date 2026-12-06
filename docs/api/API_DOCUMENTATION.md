# REST API v1 & Security Documentation

All endpoints are prefixed with `/api/v1` and validate inputs with Zod. Protected routes require `Authorization: Bearer <Firebase ID Token>`.

## Public Endpoints
- `GET /api/v1/health` — Health check.
- `GET /api/v1/bootstrap` — Active Dama variant, published rulesets, Birr stake options, payment instructions, and platform settings.
- `GET /api/v1/leaderboard` — Dama Elo leaderboard.

## Player Endpoints
- `GET /api/v1/me`, `PATCH /api/v1/profile`, `PATCH /api/v1/preferences`
- `GET /api/v1/players`, `GET /api/v1/friends`, `POST /api/v1/friends/request`, `POST /api/v1/friends/requests/:id/respond`, `DELETE /api/v1/friends/:targetUserId`
- `POST /api/v1/blocks`, `DELETE /api/v1/blocks/:blockedId`
- `GET /api/v1/notifications`, `POST /api/v1/notifications/read-all`
- `POST /api/v1/reports`, `GET /api/v1/support`, `POST /api/v1/support`

## Birr Wallet Endpoints
- `GET /api/v1/wallet` — Available Birr balance, locked Birr balance, transaction ledger, deposit requests, and withdrawal requests.
- `POST /api/v1/wallet/requests` — Submit manual CBE or Telebirr deposit request (`>= minDepositBirr`, requires Transaction ID or Screenshot; blocks duplicate Transaction IDs).
- `POST /api/v1/wallet/requests/:id/cancel` — Cancel pending deposit request.
- `POST /api/v1/wallet/withdrawals` — Submit CBE or Telebirr withdrawal request (`>= minWithdrawalBirr`, immediately locks funds in `locked_balance`).
- `POST /api/v1/wallet/withdrawals/:id/cancel` — Cancel pending withdrawal request and unlock Birr back to available balance.

## Games, Matchmaking & Tournaments
- `POST /api/v1/games/practice` — Free Dama Practice vs Bot (0 Birr, ~850ms natural bot turn pacing).
- `GET /api/v1/games/:id`, `POST /api/v1/games/:id/move`, `POST /api/v1/games/:id/bot-move`, `POST /api/v1/games/:id/resign`, `POST /api/v1/games/:id/draw-offer`, `POST /api/v1/games/:id/draw-respond`
- `GET /api/v1/matchmaking/status`, `POST /api/v1/matchmaking/join`, `POST /api/v1/matchmaking/leave`
- `GET /api/v1/challenges`, `POST /api/v1/challenges`, `POST /api/v1/challenges/:id/respond`, `POST /api/v1/challenges/:id/cancel`
- `GET /api/v1/tournaments`, `GET /api/v1/tournaments/:id`, `POST /api/v1/tournaments/:id/join`, `POST /api/v1/tournaments`, `POST /api/v1/tournaments/:id/start`

## RBAC Admin Endpoints
- `GET /api/v1/admin/overview` (Staff)
- `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:id/status`, `PATCH /api/v1/admin/users/:id/role` (`SUPER_ADMIN` for roles)
- `GET /api/v1/admin/wallets/overview`, `POST /api/v1/admin/wallets/requests/:id/review`, `POST /api/v1/admin/wallets/withdrawals/:id/review`, `POST /api/v1/admin/wallets/adjust`, `GET /api/v1/admin/wallets/transactions/export`
- `GET /api/v1/admin/rules`, `PATCH /api/v1/admin/variants/:code`, `POST /api/v1/admin/rulesets`, `POST /api/v1/admin/rulesets/:id/publish`
- `GET /api/v1/admin/games`, `GET /api/v1/admin/reports`, `PATCH /api/v1/admin/reports/:id`, `GET /api/v1/admin/support`, `PATCH /api/v1/admin/support/:id`, `PUT /api/v1/admin/settings`
