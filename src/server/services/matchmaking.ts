import { and, eq, gt } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { blocks, challenges, notifications, playerProfiles } from '../../db/schema.ts';
import type { GameVariant } from '../../engine/index.ts';
import { createMatchSession } from './game.ts';
import { getWalletForUser, WalletError } from './wallet.ts';

export interface QueueEntry {
  userId: number;
  variantCode: GameVariant;
  timeControlSeconds: number;
  entryFeeCredits: number;
  rating: number;
  joinedAt: number;
}

const matchmakingQueue: QueueEntry[] = [];

export function getQueueStatusForUser(userId: number): QueueEntry | null {
  return matchmakingQueue.find((q) => q.userId === userId) ?? null;
}

export function leaveQueue(userId: number): boolean {
  const idx = matchmakingQueue.findIndex((q) => q.userId === userId);
  if (idx >= 0) {
    matchmakingQueue.splice(idx, 1);
    return true;
  }
  return false;
}

export async function joinQueueAndTryMatch(params: {
  userId: number;
  variantCode: GameVariant;
  timeControlSeconds: number;
  entryFeeCredits: number;
}) {
  const { userId, variantCode, timeControlSeconds, entryFeeCredits } = params;

  // Check wallet balance upfront before entering queue
  const wallet = await getWalletForUser(userId);
  if (wallet.balance < entryFeeCredits) {
    throw new WalletError(
      'INSUFFICIENT_BALANCE',
      'Insufficient virtual credits to enter matchmaking.',
      400
    );
  }

  // Prevent duplicate entries
  leaveQueue(userId);

  const [profile] = await db
    .select()
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, userId))
    .limit(1);

  const rating =
    variantCode === 'RUSSIAN'
      ? profile?.russianRating ?? 1200
      : profile?.ethiopianRating ?? 1200;

  // Look for compatible opponent
  const candidateIdx = matchmakingQueue.findIndex(
    (entry) =>
      entry.userId !== userId &&
      entry.variantCode === variantCode &&
      entry.timeControlSeconds === timeControlSeconds &&
      entry.entryFeeCredits === entryFeeCredits &&
      Math.abs(entry.rating - rating) <= 500
  );

  if (candidateIdx >= 0) {
    const opponent = matchmakingQueue.splice(candidateIdx, 1)[0];

    const blocked = await db
      .select()
      .from(blocks)
      .where(
        and(eq(blocks.blockerId, userId), eq(blocks.blockedId, opponent.userId))
      )
      .limit(1);

    if (blocked.length === 0) {
      const game = await createMatchSession({
        variantCode,
        playerOneId: opponent.userId,
        playerTwoId: userId,
        isVsPracticeBot: false,
        timeControlSeconds,
        entryFeeCredits,
      });

      await db.insert(notifications).values([
        {
          userId: opponent.userId,
          type: 'OPPONENT_FOUND',
          titleEn: 'Opponent Found',
          titleAm: 'ተጋጣሚ ተገኝቷል',
          bodyEn: 'Your Quick Match game is ready!',
          bodyAm: 'ፈጣን ግጥሚያዎ ተጀምሯል!',
          linkPath: `/game/${game.id}`,
        },
        {
          userId,
          type: 'OPPONENT_FOUND',
          titleEn: 'Opponent Found',
          titleAm: 'ተጋጣሚ ተገኝቷል',
          bodyEn: 'Your Quick Match game is ready!',
          bodyAm: 'ፈጣን ግጥሚያዎ ተጀምሯል!',
          linkPath: `/game/${game.id}`,
        },
      ]);

      return { matched: true as const, game, opponentUserId: opponent.userId };
    }
  }

  const newEntry: QueueEntry = {
    userId,
    variantCode,
    timeControlSeconds,
    entryFeeCredits,
    rating,
    joinedAt: Date.now(),
  };
  matchmakingQueue.push(newEntry);
  return { matched: false as const, queueEntry: newEntry };
}

export async function createDirectChallenge(params: {
  challengerId: number;
  challengedId: number;
  variantCode: GameVariant;
  timeControlSeconds: number;
  entryFeeCredits: number;
}) {
  const { challengerId, challengedId, variantCode, timeControlSeconds, entryFeeCredits } = params;
  if (challengerId === challengedId) {
    throw new Error('Cannot challenge yourself.');
  }

  const wallet = await getWalletForUser(challengerId);
  if (wallet.balance < entryFeeCredits) {
    throw new WalletError(
      'INSUFFICIENT_BALANCE',
      'Insufficient virtual credits to send this challenge.',
      400
    );
  }

  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  const [challenge] = await db
    .insert(challenges)
    .values({
      challengerId,
      challengedId,
      variantCode,
      timeControlSeconds,
      entryFeeCredits,
      status: 'PENDING',
      expiresAt,
    })
    .returning();

  await db.insert(notifications).values({
    userId: challengedId,
    type: 'GAME_INVITE',
    titleEn: 'New Match Challenge',
    titleAm: 'አዲስ የጨዋታ ግብዣ',
    bodyEn: `You received a ${variantCode} checkers challenge.`,
    bodyAm: `የ${variantCode === 'RUSSIAN' ? 'ሩሲያ' : 'ኢትዮጵያ'} ዳማ ግብዣ ደርሶዎታል።`,
    linkPath: '/play',
  });

  return challenge;
}

export async function respondToDirectChallenge(params: {
  challengeId: number;
  userId: number;
  accept: boolean;
}) {
  const { challengeId, userId, accept } = params;

  const [challenge] = await db
    .select()
    .from(challenges)
    .where(and(eq(challenges.id, challengeId), eq(challenges.challengedId, userId)))
    .limit(1);

  if (!challenge) {
    throw new Error('Challenge not found.');
  }
  if (challenge.status !== 'PENDING') {
    throw new Error('Challenge is no longer pending.');
  }
  if (new Date(challenge.expiresAt).getTime() < Date.now()) {
    await db
      .update(challenges)
      .set({ status: 'EXPIRED', updatedAt: new Date() })
      .where(eq(challenges.id, challengeId));
    throw new Error('Challenge has expired.');
  }

  if (!accept) {
    const [rejected] = await db
      .update(challenges)
      .set({ status: 'REJECTED', updatedAt: new Date() })
      .where(eq(challenges.id, challengeId))
      .returning();

    await db.insert(notifications).values({
      userId: challenge.challengerId,
      type: 'CHALLENGE_REJECTED',
      titleEn: 'Challenge Declined',
      titleAm: 'ግብዣው ውድቅ ተደርጓል',
      bodyEn: 'Your opponent declined the match challenge.',
      bodyAm: 'ተጋጣሚው የጨዋታ ግብዣውን አልተቀበለም።',
      linkPath: '/play',
    });

    return { challenge: rejected, game: null };
  }

  // Verify challenged player wallet balance before accepting
  const wallet = await getWalletForUser(userId);
  if (wallet.balance < challenge.entryFeeCredits) {
    throw new WalletError(
      'INSUFFICIENT_BALANCE',
      'Insufficient virtual credits to accept this challenge.',
      400
    );
  }

  const game = await createMatchSession({
    variantCode: challenge.variantCode as GameVariant,
    playerOneId: challenge.challengerId,
    playerTwoId: challenge.challengedId,
    isVsPracticeBot: false,
    timeControlSeconds: challenge.timeControlSeconds,
    entryFeeCredits: challenge.entryFeeCredits,
  });

  const [accepted] = await db
    .update(challenges)
    .set({ status: 'ACCEPTED', gameId: game.id, updatedAt: new Date() })
    .where(and(eq(challenges.id, challengeId), eq(challenges.status, 'PENDING')))
    .returning();

  await db.insert(notifications).values({
    userId: challenge.challengerId,
    type: 'CHALLENGE_ACCEPTED',
    titleEn: 'Challenge Accepted',
    titleAm: 'ግብዣዎ ተቀባይነት አግኝቷል',
    bodyEn: 'Your challenge was accepted! Match starting now.',
    bodyAm: 'ግብዣዎ ተቀባይነት አግኝቷል! ጨዋታው አሁን ይጀምራል።',
    linkPath: `/game/${game.id}`,
  });

  return { challenge: accepted, game };
}

export async function getActiveChallengesForUser(userId: number) {
  const now = new Date();
  const incoming = await db
    .select()
    .from(challenges)
    .where(
      and(
        eq(challenges.challengedId, userId),
        eq(challenges.status, 'PENDING'),
        gt(challenges.expiresAt, now)
      )
    );
  const outgoing = await db
    .select()
    .from(challenges)
    .where(
      and(
        eq(challenges.challengerId, userId),
        eq(challenges.status, 'PENDING'),
        gt(challenges.expiresAt, now)
      )
    );
  return { incoming, outgoing };
}
