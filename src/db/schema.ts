import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    role: text('role').notNull().default('PLAYER'),
    accountStatus: text('account_status').notNull().default('ACTIVE'),
    suspensionReason: text('suspension_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email), index('users_role_idx').on(table.role)]
);

export const playerProfiles = pgTable(
  'player_profiles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    username: text('username').notNull().unique(),
    displayName: text('display_name').notNull(),
    avatarUrl: text('avatar_url'),
    bio: text('bio').notNull().default(''),
    preferredVariant: text('preferred_variant').notNull().default('RUSSIAN'),
    russianRating: integer('russian_rating').notNull().default(1200),
    ethiopianRating: integer('ethiopian_rating').notNull().default(1200),
    totalGames: integer('total_games').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    isOnline: boolean('is_online').notNull().default(false),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
    onboardingCompleted: boolean('onboarding_completed').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('profiles_russian_rating_idx').on(table.russianRating),
    index('profiles_ethiopian_rating_idx').on(table.ethiopianRating),
    index('profiles_online_idx').on(table.isOnline),
  ]
);

export const localizationPreferences = pgTable('localization_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  language: text('language').notNull().default('am'),
  theme: text('theme').notNull().default('dark'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerWallets = pgTable('player_wallets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  balance: integer('balance').notNull().default(0),
  lockedBalance: integer('locked_balance').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const walletTransactions = pgTable(
  'wallet_transactions',
  {
    id: serial('id').primaryKey(),
    walletId: integer('wallet_id')
      .references(() => playerWallets.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    amount: integer('amount').notNull(),
    previousBalance: integer('previous_balance').notNull(),
    newBalance: integer('new_balance').notNull(),
    status: text('status').notNull().default('COMPLETED'),
    idempotencyKey: text('idempotency_key').unique(),
    referenceType: text('reference_type'),
    referenceId: text('reference_id'),
    description: text('description').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('wallet_tx_user_idx').on(table.userId),
    index('wallet_tx_type_idx').on(table.type),
    index('wallet_tx_created_idx').on(table.createdAt),
  ]
);

export const virtualCreditRequests = pgTable(
  'virtual_credit_requests',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    requestedAmount: integer('requested_amount').notNull(),
    paymentMethod: text('payment_method').notNull().default('TELEBIRR'),
    transactionId: text('transaction_id'),
    screenshotDataUrl: text('screenshot_data_url'),
    note: text('note').notNull().default(''),
    status: text('status').notNull().default('PENDING'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
    reviewReason: text('review_reason'),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('credit_req_user_idx').on(table.userId),
    index('credit_req_status_idx').on(table.status),
    index('credit_req_txid_idx').on(table.transactionId),
  ]
);

export const withdrawalRequests = pgTable(
  'withdrawal_requests',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    amount: integer('amount').notNull(),
    paymentMethod: text('payment_method').notNull(),
    accountNumber: text('account_number').notNull(),
    accountHolderName: text('account_holder_name').notNull(),
    status: text('status').notNull().default('PENDING'),
    reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
    reviewReason: text('review_reason'),
    payoutReference: text('payout_reference'),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('withdraw_req_user_idx').on(table.userId),
    index('withdraw_req_status_idx').on(table.status),
  ]
);

export const walletAdjustmentAuditLogs = pgTable(
  'wallet_adjustment_audit_logs',
  {
    id: serial('id').primaryKey(),
    targetUserId: integer('target_user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    adminUserId: integer('admin_user_id')
      .references(() => users.id)
      .notNull(),
    action: text('action').notNull(),
    previousBalance: integer('previous_balance').notNull(),
    adjustmentAmount: integer('adjustment_amount').notNull(),
    newBalance: integer('new_balance').notNull(),
    reason: text('reason').notNull(),
    requestId: integer('request_id').references(() => virtualCreditRequests.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('wallet_audit_target_idx').on(table.targetUserId)]
);

export const friendRequests = pgTable(
  'friend_requests',
  {
    id: serial('id').primaryKey(),
    senderId: integer('sender_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    receiverId: integer('receiver_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('PENDING'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('friend_req_receiver_idx').on(table.receiverId)]
);

export const friendships = pgTable(
  'friendships',
  {
    id: serial('id').primaryKey(),
    userAId: integer('user_a_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    userBId: integer('user_b_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('friendships_pair_idx').on(table.userAId, table.userBId)]
);

export const blocks = pgTable(
  'blocks',
  {
    id: serial('id').primaryKey(),
    blockerId: integer('blocker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    blockedId: integer('blocked_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('blocks_pair_idx').on(table.blockerId, table.blockedId)]
);

export const gameVariants = pgTable('game_variants', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nameEn: text('name_en').notNull(),
  nameAm: text('name_am').notNull(),
  descriptionEn: text('description_en').notNull(),
  descriptionAm: text('description_am').notNull(),
  isEnabled: boolean('is_enabled').notNull().default(true),
  implementationStatus: text('implementation_status').notNull().default('VERIFIED'),
  activeRulesetVersion: text('active_ruleset_version').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rulesetVersions = pgTable(
  'ruleset_versions',
  {
    id: serial('id').primaryKey(),
    variantCode: text('variant_code').notNull(),
    versionCode: text('version_code').notNull().unique(),
    status: text('status').notNull().default('PUBLISHED'),
    approvalStatus: text('approval_status').notNull().default('APPROVED'),
    authorUserId: integer('author_user_id').references(() => users.id),
    configJson: jsonb('config_json').notNull(),
    changeNotes: text('change_notes').notNull().default(''),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('ruleset_variant_idx').on(table.variantCode)]
);

export const games = pgTable(
  'games',
  {
    id: text('id').primaryKey(),
    variantCode: text('variant_code').notNull(),
    rulesetVersion: text('ruleset_version').notNull(),
    rulesetSnapshotJson: jsonb('ruleset_snapshot_json').notNull(),
    status: text('status').notNull().default('ACTIVE'),
    resultType: text('result_type'),
    winnerUserId: integer('winner_user_id').references(() => users.id),
    playerOneId: integer('player_one_id')
      .references(() => users.id)
      .notNull(),
    playerTwoId: integer('player_two_id').references(() => users.id),
    isVsPracticeBot: boolean('is_vs_practice_bot').notNull().default(false),
    currentTurn: text('current_turn').notNull().default('WHITE'),
    boardStateJson: jsonb('board_state_json').notNull(),
    moveCount: integer('move_count').notNull().default(0),
    timeControlSeconds: integer('time_control_seconds').notNull().default(300),
    incrementSeconds: integer('increment_seconds').notNull().default(3),
    whiteTimeLeftMs: integer('white_time_left_ms').notNull().default(300000),
    blackTimeLeftMs: integer('black_time_left_ms').notNull().default(300000),
    entryFeeCredits: integer('entry_fee_credits').notNull().default(0),
    drawOfferedByUserId: integer('draw_offered_by_user_id').references(() => users.id),
    tournamentMatchId: integer('tournament_match_id'),
    startedAt: timestamp('started_at').defaultNow(),
    endedAt: timestamp('ended_at'),
    lastMoveAt: timestamp('last_move_at').defaultNow(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('games_status_idx').on(table.status),
    index('games_p1_idx').on(table.playerOneId),
    index('games_p2_idx').on(table.playerTwoId),
  ]
);

export const gameMoves = pgTable(
  'game_moves',
  {
    id: serial('id').primaryKey(),
    gameId: text('game_id')
      .references(() => games.id, { onDelete: 'cascade' })
      .notNull(),
    moveNumber: integer('move_number').notNull(),
    playerUserId: integer('player_user_id').references(() => users.id),
    playerColor: text('player_color').notNull(),
    fromRow: integer('from_row').notNull(),
    fromCol: integer('from_col').notNull(),
    toRow: integer('to_row').notNull(),
    toCol: integer('to_col').notNull(),
    capturedPositionsJson: jsonb('captured_positions_json').notNull(),
    promoted: boolean('promoted').notNull().default(false),
    notation: text('notation').notNull(),
    boardAfterJson: jsonb('board_after_json').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('game_moves_game_idx').on(table.gameId)]
);

export const challenges = pgTable(
  'challenges',
  {
    id: serial('id').primaryKey(),
    challengerId: integer('challenger_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    challengedId: integer('challenged_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    variantCode: text('variant_code').notNull().default('RUSSIAN'),
    timeControlSeconds: integer('time_control_seconds').notNull().default(300),
    entryFeeCredits: integer('entry_fee_credits').notNull().default(10),
    status: text('status').notNull().default('PENDING'),
    gameId: text('game_id').references(() => games.id),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('challenges_challenged_idx').on(table.challengedId),
    index('challenges_status_idx').on(table.status),
  ]
);

export const tournaments = pgTable('tournaments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  variantCode: text('variant_code').notNull().default('RUSSIAN'),
  rulesetVersion: text('ruleset_version').notNull().default('RUSSIAN_V1'),
  format: text('format').notNull().default('SINGLE_ELIMINATION'),
  maxPlayers: integer('max_players').notNull().default(8),
  entryFeeCredits: integer('entry_fee_credits').notNull().default(25),
  status: text('status').notNull().default('REGISTRATION_OPEN'),
  registrationDeadline: timestamp('registration_deadline').notNull(),
  startDate: timestamp('start_date').notNull(),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tournamentPlayers = pgTable(
  'tournament_players',
  {
    id: serial('id').primaryKey(),
    tournamentId: integer('tournament_id')
      .references(() => tournaments.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    seed: integer('seed').notNull().default(0),
    points: integer('points').notNull().default(0),
    wins: integer('wins').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    eliminated: boolean('eliminated').notNull().default(false),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('tournament_player_uniq').on(table.tournamentId, table.userId)]
);

export const tournamentMatches = pgTable(
  'tournament_matches',
  {
    id: serial('id').primaryKey(),
    tournamentId: integer('tournament_id')
      .references(() => tournaments.id, { onDelete: 'cascade' })
      .notNull(),
    roundNumber: integer('round_number').notNull(),
    matchOrder: integer('match_order').notNull(),
    playerOneId: integer('player_one_id').references(() => users.id),
    playerTwoId: integer('player_two_id').references(() => users.id),
    winnerId: integer('winner_id').references(() => users.id),
    gameId: text('game_id').references(() => games.id),
    status: text('status').notNull().default('PENDING'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('tournament_matches_idx').on(table.tournamentId)]
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    type: text('type').notNull(),
    titleEn: text('title_en').notNull(),
    titleAm: text('title_am').notNull(),
    bodyEn: text('body_en').notNull(),
    bodyAm: text('body_am').notNull(),
    linkPath: text('link_path'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_idx').on(table.userId)]
);

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  assignedAdminId: integer('assigned_admin_id').references(() => users.id),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('OPEN'),
  adminResponse: text('admin_response'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const playerReports = pgTable('player_reports', {
  id: serial('id').primaryKey(),
  reporterId: integer('reporter_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reportedUserId: integer('reported_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  gameId: text('game_id').references(() => games.id),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('OPEN'),
  resolutionNotes: text('resolution_notes'),
  reviewedByUserId: integer('reviewed_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const adminAuditLogs = pgTable(
  'admin_audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id')
      .references(() => users.id)
      .notNull(),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    detailsJson: jsonb('details_json').notNull().default({}),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('admin_audit_actor_idx').on(table.actorUserId)]
);

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  valueJson: jsonb('value_json').notNull(),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
