import { desc, eq } from 'drizzle-orm';
import { Router } from 'express';
import { db } from '../../db/index.ts';
import { gameVariants, playerProfiles, rulesetVersions } from '../../db/schema.ts';
import { ensurePlatformBootstrapped, getPlatformSettingsMap } from '../services/bootstrap.ts';

export const publicRouter = Router();

publicRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'checkers-arena', timestamp: new Date().toISOString() });
});

publicRouter.get('/bootstrap', async (_req, res) => {
  try {
    await ensurePlatformBootstrapped();
    const variants = await db.select().from(gameVariants).where(eq(gameVariants.code, 'RUSSIAN'));
    const rulesets = await db
      .select()
      .from(rulesetVersions)
      .where(eq(rulesetVersions.status, 'PUBLISHED'));
    const settings = await getPlatformSettingsMap();

    res.json({ variants, rulesets, settings });
  } catch (error) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load platform configuration' });
  }
});

publicRouter.get('/leaderboard', async (_req, res) => {
  try {
    await ensurePlatformBootstrapped();

    const rows = await db
      .select({
        userId: playerProfiles.userId,
        username: playerProfiles.username,
        displayName: playerProfiles.displayName,
        avatarUrl: playerProfiles.avatarUrl,
        russianRating: playerProfiles.russianRating,
        totalGames: playerProfiles.totalGames,
        wins: playerProfiles.wins,
        losses: playerProfiles.losses,
        draws: playerProfiles.draws,
        isOnline: playerProfiles.isOnline,
      })
      .from(playerProfiles)
      .orderBy(desc(playerProfiles.russianRating))
      .limit(50);

    res.json({ variant: 'RUSSIAN', players: rows });
  } catch (error) {
    console.error('Leaderboard error:', error);
    res.status(500).json({ error: 'Failed to load leaderboard' });
  }
});
