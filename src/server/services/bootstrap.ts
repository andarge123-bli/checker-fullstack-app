import { count, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  gameVariants,
  platformSettings,
  rulesetVersions,
  tournaments,
} from '../../db/schema.ts';
import { ETHIOPIAN_V1_DRAFT_CONFIG, RUSSIAN_V1_CONFIG } from '../../engine/index.ts';

let bootstrapped = false;
let bootstrapPromise: Promise<void> | null = null;

export async function ensurePlatformBootstrapped(): Promise<void> {
  if (bootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      await db
        .insert(gameVariants)
        .values([
          {
            code: 'RUSSIAN',
            nameEn: 'Russian Checkers',
            nameAm: 'የሩሲያ ዳማ',
            descriptionEn:
              'Official 8×8 Shashki rules: mandatory captures, backward man captures, flying kings, and mid-capture promotion.',
            descriptionAm:
              'ይፋዊ 8×8 የሩሲያ ዳማ ህግ፦ የግዴታ መብላት፣ ወደ ኋላ መብላት፣ ተንቀሳቃሽ ንጉሥ እና በመብላት መሃል ንግሥና።',
            isEnabled: true,
            implementationStatus: 'VERIFIED',
            activeRulesetVersion: 'RUSSIAN_V1',
          },
          {
            code: 'ETHIOPIAN',
            nameEn: 'Ethiopian Checkers',
            nameAm: 'የኢትዮጵያ ዳማ',
            descriptionEn:
              'Ethiopian Dama specification interface. Currently awaiting project owner approval of exact regional rules before ranked activation.',
            descriptionAm:
              'የኢትዮጵያ ዳማ የህግ መዋቅር። ለደረጃ ውድድር ከመከፈቱ በፊት የባለቤቱን የህግ ማጽደቅ ይጠብቃል።',
            isEnabled: true,
            implementationStatus: 'AWAITING_RULES_APPROVAL',
            activeRulesetVersion: 'ETHIOPIAN_V1',
          },
        ])
        .onConflictDoNothing();

      await db
        .insert(rulesetVersions)
        .values([
          {
            variantCode: 'RUSSIAN',
            versionCode: 'RUSSIAN_V1',
            status: 'PUBLISHED',
            approvalStatus: 'APPROVED',
            configJson: RUSSIAN_V1_CONFIG,
            changeNotes: 'Initial verified Russian Checkers V1 official ruleset.',
            publishedAt: new Date(),
          },
          {
            variantCode: 'ETHIOPIAN',
            versionCode: 'ETHIOPIAN_V1',
            status: 'DRAFT',
            approvalStatus: 'PENDING_OWNER_APPROVAL',
            configJson: ETHIOPIAN_V1_DRAFT_CONFIG,
            changeNotes: 'Draft Ethiopian Checkers V1 specification awaiting project owner rule approval.',
          },
        ])
        .onConflictDoNothing();

      const defaultSettings: Array<{ key: string; valueJson: unknown }> = [
        {
          key: 'credit_display',
          valueJson: { nameEn: 'Arena Credits', nameAm: 'አሬና ክሬዲት', symbol: 'CR' },
        },
        {
          key: 'matchmaking',
          valueJson: {
            defaultEntryFeeCredits: 10,
            allowedTimeControls: [180, 300, 600, 900],
            maxRatingGap: 400,
          },
        },
        {
          key: 'announcement',
          valueJson: {
            en: 'Welcome to Checkers Arena! Practice vs Bot is free, and competitive matches use Arena Credits.',
            am: 'እንኳን ወደ ዳማ አሬና በደህና መጡ! ከቦት ጋር ልምምድ ነፃ ነው፤ የውድድር ጨዋታዎች አሬና ክሬዲት ይጠቀማሉ።',
          },
        },
      ];

      for (const setting of defaultSettings) {
        await db.insert(platformSettings).values(setting).onConflictDoNothing();
      }

      const existingTournaments = await db.select({ total: count() }).from(tournaments);
      if ((existingTournaments[0]?.total ?? 0) === 0) {
        const now = Date.now();
        await db.insert(tournaments).values({
          name: 'Addis Weekend Russian Open',
          description: 'Weekly 8-player Single Elimination Russian Checkers open tournament.',
          variantCode: 'RUSSIAN',
          rulesetVersion: 'RUSSIAN_V1',
          format: 'SINGLE_ELIMINATION',
          maxPlayers: 8,
          entryFeeCredits: 25,
          status: 'REGISTRATION_OPEN',
          registrationDeadline: new Date(now + 7 * 24 * 3600 * 1000),
          startDate: new Date(now + 8 * 24 * 3600 * 1000),
        });
      }

      bootstrapped = true;
    } catch (error) {
      bootstrapPromise = null;
      throw error;
    }
  })();

  return bootstrapPromise;
}

export async function getPlatformSettingsMap(): Promise<Record<string, any>> {
  const rows = await db.select().from(platformSettings);
  const map: Record<string, any> = {};
  for (const r of rows) {
    map[r.key] = r.valueJson;
  }
  return map;
}

export async function getVariantAndRuleset(variantCode: string) {
  const [variant] = await db
    .select()
    .from(gameVariants)
    .where(eq(gameVariants.code, variantCode))
    .limit(1);
  if (!variant) return null;

  const [ruleset] = await db
    .select()
    .from(rulesetVersions)
    .where(eq(rulesetVersions.versionCode, variant.activeRulesetVersion))
    .limit(1);

  return { variant, ruleset };
}
