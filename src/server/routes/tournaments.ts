import { and, desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  notifications,
  playerProfiles,
  tournamentMatches,
  tournamentPlayers,
  tournaments,
} from '../../db/schema.ts';
import type { GameVariant } from '../../engine/index.ts';
import { optionalAuth, requireAuth, requireRoles, type AuthRequest } from '../middleware/auth.ts';
import { ensurePlatformBootstrapped, getVariantAndRuleset } from '../services/bootstrap.ts';
import { createMatchSession } from '../services/game.ts';
import { deductGameEntryCredits, WalletError } from '../services/wallet.ts';

export const tournamentsRouter = Router();

tournamentsRouter.get('/tournaments', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensurePlatformBootstrapped();
    const list = await db.select().from(tournaments).orderBy(desc(tournaments.startDate));
    const userId = req.currentUser?.id;

    const enriched = await Promise.all(
      list.map(async (t) => {
        const players = await db
          .select()
          .from(tournamentPlayers)
          .where(eq(tournamentPlayers.tournamentId, t.id));
        const isRegistered = userId ? players.some((p) => p.userId === userId) : false;
        return { ...t, playerCount: players.length, isRegistered };
      })
    );

    res.json({ tournaments: enriched });
  } catch (error) {
    console.error('GET /tournaments error:', error);
    res.status(500).json({ error: 'Failed to load tournaments' });
  }
});

tournamentsRouter.get('/tournaments/:id', optionalAuth, async (req: AuthRequest, res) => {
  const tournamentId = Number(req.params.id);
  try {
    const [tournament] = await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

    const roster = await db
      .select()
      .from(tournamentPlayers)
      .where(eq(tournamentPlayers.tournamentId, tournamentId))
      .orderBy(desc(tournamentPlayers.points), desc(tournamentPlayers.wins));

    const enrichedRoster = await Promise.all(
      roster.map(async (entry) => {
        const [profile] = await db
          .select({
            username: playerProfiles.username,
            displayName: playerProfiles.displayName,
            russianRating: playerProfiles.russianRating,
            ethiopianRating: playerProfiles.ethiopianRating,
          })
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, entry.userId))
          .limit(1);
        return { ...entry, profile };
      })
    );

    const matches = await db
      .select()
      .from(tournamentMatches)
      .where(eq(tournamentMatches.tournamentId, tournamentId))
      .orderBy(tournamentMatches.roundNumber, tournamentMatches.matchOrder);

    res.json({ tournament, standings: enrichedRoster, matches });
  } catch (error) {
    console.error('GET /tournaments/:id error:', error);
    res.status(500).json({ error: 'Failed to load tournament details' });
  }
});

const createTournamentSchema = z.object({
  name: z.string().min(3).max(100),
  description: z.string().max(500).optional().default(''),
  variantCode: z.enum(['RUSSIAN', 'ETHIOPIAN']).default('RUSSIAN'),
  format: z.enum(['SINGLE_ELIMINATION', 'ROUND_ROBIN', 'SWISS']).default('SINGLE_ELIMINATION'),
  maxPlayers: z.number().int().min(2).max(64).default(8),
  entryFeeCredits: z.number().int().min(0).max(10000).default(25),
  registrationDeadline: z.string(),
  startDate: z.string(),
});

tournamentsRouter.post(
  '/tournaments',
  requireAuth,
  requireRoles(['TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN']),
  async (req: AuthRequest, res) => {
    const parsed = createTournamentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid tournament data' });

    try {
      const variantInfo = await getVariantAndRuleset(parsed.data.variantCode);
      if (!variantInfo?.variant.isEnabled) {
        return res.status(400).json({ error: 'Selected variant is disabled' });
      }
      if (
        parsed.data.variantCode === 'ETHIOPIAN' &&
        variantInfo.variant.implementationStatus !== 'VERIFIED'
      ) {
        return res.status(400).json({
          error: 'Ethiopian Checkers rules must be approved by an administrator before creating tournaments.',
        });
      }

      const [created] = await db
        .insert(tournaments)
        .values({
          name: parsed.data.name.trim(),
          description: parsed.data.description.trim(),
          variantCode: parsed.data.variantCode,
          rulesetVersion: variantInfo.variant.activeRulesetVersion,
          format: parsed.data.format,
          maxPlayers: parsed.data.maxPlayers,
          entryFeeCredits: parsed.data.entryFeeCredits,
          status: 'REGISTRATION_OPEN',
          registrationDeadline: new Date(parsed.data.registrationDeadline),
          startDate: new Date(parsed.data.startDate),
          createdByUserId: req.currentUser!.id,
        })
        .returning();

      res.status(201).json(created);
    } catch (error) {
      console.error('Create tournament error:', error);
      res.status(500).json({ error: 'Failed to create tournament' });
    }
  }
);

tournamentsRouter.post('/tournaments/:id/join', requireAuth, async (req: AuthRequest, res) => {
  const tournamentId = Number(req.params.id);
  const userId = req.currentUser!.id;
  try {
    const [tournament] = await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);

    if (!tournament) return res.status(404).json({ error: 'Tournament not found' });
    if (tournament.status !== 'REGISTRATION_OPEN') {
      return res.status(400).json({ error: 'Tournament registration is closed' });
    }

    const existing = await db
      .select()
      .from(tournamentPlayers)
      .where(
        and(
          eq(tournamentPlayers.tournamentId, tournamentId),
          eq(tournamentPlayers.userId, userId)
        )
      )
      .limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'Already registered' });
    }

    const currentPlayers = await db
      .select()
      .from(tournamentPlayers)
      .where(eq(tournamentPlayers.tournamentId, tournamentId));
    if (currentPlayers.length >= tournament.maxPlayers) {
      return res.status(400).json({ error: 'Tournament is full' });
    }

    if (tournament.entryFeeCredits > 0) {
      await deductGameEntryCredits({
        userId,
        amount: tournament.entryFeeCredits,
        idempotencyKey: `tournament-entry:${tournamentId}:${userId}`,
        referenceType: 'TOURNAMENT',
        referenceId: String(tournamentId),
        description: `Tournament registration: ${tournament.name}`,
      });
    }

    const [joined] = await db
      .insert(tournamentPlayers)
      .values({
        tournamentId,
        userId,
        seed: currentPlayers.length + 1,
      })
      .returning();

    res.status(201).json(joined);
  } catch (error: any) {
    if (error instanceof WalletError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Tournament join error:', error);
    res.status(500).json({ error: 'Failed to join tournament' });
  }
});

tournamentsRouter.post(
  '/tournaments/:id/start',
  requireAuth,
  requireRoles(['TOURNAMENT_MANAGER', 'ADMIN', 'SUPER_ADMIN']),
  async (req: AuthRequest, res) => {
    const tournamentId = Number(req.params.id);
    try {
      const [tournament] = await db
        .select()
        .from(tournaments)
        .where(eq(tournaments.id, tournamentId))
        .limit(1);
      if (!tournament) return res.status(404).json({ error: 'Tournament not found' });

      const players = await db
        .select()
        .from(tournamentPlayers)
        .where(eq(tournamentPlayers.tournamentId, tournamentId));

      if (players.length < 2) {
        return res.status(400).json({ error: 'At least 2 registered players are required to start.' });
      }

      // Pair round 1 matches
      const createdMatches: any[] = [];
      for (let i = 0; i < players.length; i += 2) {
        const p1 = players[i];
        const p2 = players[i + 1];
        const matchOrder = Math.floor(i / 2) + 1;

        if (!p2) {
          const [byeMatch] = await db
            .insert(tournamentMatches)
            .values({
              tournamentId,
              roundNumber: 1,
              matchOrder,
              playerOneId: p1.userId,
              playerTwoId: null,
              winnerId: p1.userId,
              status: 'BYE',
            })
            .returning();
          createdMatches.push(byeMatch);
        } else {
          const [matchRow] = await db
            .insert(tournamentMatches)
            .values({
              tournamentId,
              roundNumber: 1,
              matchOrder,
              playerOneId: p1.userId,
              playerTwoId: p2.userId,
              status: 'ACTIVE',
            })
            .returning();

          const game = await createMatchSession({
            variantCode: tournament.variantCode as GameVariant,
            playerOneId: p1.userId,
            playerTwoId: p2.userId,
            isVsPracticeBot: false,
            entryFeeCredits: 0,
            tournamentMatchId: matchRow.id,
          });

          await db
            .update(tournamentMatches)
            .set({ gameId: game.id })
            .where(eq(tournamentMatches.id, matchRow.id));

          await db.insert(notifications).values([
            {
              userId: p1.userId,
              type: 'TOURNAMENT',
              titleEn: 'Tournament Match Ready',
              titleAm: 'የውድድር ግጥሚያ ተጀምሯል',
              bodyEn: `Your Round 1 match in ${tournament.name} has started.`,
              bodyAm: `በ${tournament.name} የመጀመሪያ ዙር ግጥሚያዎ ተጀምሯል።`,
              linkPath: `/game/${game.id}`,
            },
            {
              userId: p2.userId,
              type: 'TOURNAMENT',
              titleEn: 'Tournament Match Ready',
              titleAm: 'የውድድር ግጥሚያ ተጀምሯል',
              bodyEn: `Your Round 1 match in ${tournament.name} has started.`,
              bodyAm: `በ${tournament.name} የመጀመሪያ ዙር ግጥሚያዎ ተጀምሯል።`,
              linkPath: `/game/${game.id}`,
            },
          ]);

          createdMatches.push({ ...matchRow, gameId: game.id });
        }
      }

      await db
        .update(tournaments)
        .set({ status: 'ACTIVE' })
        .where(eq(tournaments.id, tournamentId));

      res.json({ started: true, matches: createdMatches });
    } catch (error) {
      console.error('Start tournament error:', error);
      res.status(500).json({ error: 'Failed to start tournament' });
    }
  }
);
