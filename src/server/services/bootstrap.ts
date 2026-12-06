import { count, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  gameVariants,
  platformSettings,
  rulesetVersions,
  tournaments,
} from '../../db/schema.ts';
import { RUSSIAN_V1_CONFIG } from '../../engine/index.ts';

let bootstrapped = false;
let bootstrapPromise: Promise<void> | null = null;

export async function ensurePlatformBootstrapped(): Promise<void> {
  if (bootstrapped) return;
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    try {
      // Single official game mode: Dama (Russian Checkers rules)
      await db
        .insert(gameVariants)
        .values({
          code: 'RUSSIAN',
          nameEn: 'Dama (Checkers)',
          nameAm: 'ዳማ',
          descriptionEn:
            'Official 8×8 Dama rules: mandatory captures, backward captures, flying kings, and mid-capture promotion.',
          descriptionAm:
            'ይፋዊ 8×8 የዳማ ህግ፦ የግዴታ መብላት፣ ወደ ኋላ መብላት፣ ተንቀሳቃሽ ንጉሥ እና በመብላት መሃል ንግሥና።',
          isEnabled: true,
          implementationStatus: 'VERIFIED',
          activeRulesetVersion: 'RUSSIAN_V1',
        })
        .onConflictDoUpdate({
          target: gameVariants.code,
          set: {
            nameEn: 'Dama (Checkers)',
            nameAm: 'ዳማ',
            descriptionEn:
              'Official 8×8 Dama rules: mandatory captures, backward captures, flying kings, and mid-capture promotion.',
            descriptionAm:
              'ይፋዊ 8×8 የዳማ ህግ፦ የግዴታ መብላት፣ ወደ ኋላ መብላት፣ ተንቀሳቃሽ ንጉሥ እና በመብላት መሃል ንግሥና።',
            isEnabled: true,
            implementationStatus: 'VERIFIED',
          },
        });

      // Disable any legacy ETHIOPIAN variant row if present in DB
      await db
        .update(gameVariants)
        .set({ isEnabled: false, updatedAt: new Date() })
        .where(eq(gameVariants.code, 'ETHIOPIAN'));

      await db
        .insert(rulesetVersions)
        .values({
          variantCode: 'RUSSIAN',
          versionCode: 'RUSSIAN_V1',
          status: 'PUBLISHED',
          approvalStatus: 'APPROVED',
          configJson: RUSSIAN_V1_CONFIG,
          changeNotes: 'Official Dama (Russian Checkers V1) ruleset.',
          publishedAt: new Date(),
        })
        .onConflictDoNothing();

      const defaultSettings: Array<{ key: string; valueJson: unknown }> = [
        {
          key: 'credit_display',
          valueJson: { nameEn: 'Birr', nameAm: 'ብር', symbol: 'ETB' },
        },
        {
          key: 'matchmaking',
          valueJson: {
            defaultEntryFeeCredits: 10,
            stakeOptions: [10, 25, 50, 100],
            winnerPayoutPercent: 100,
            allowedTimeControls: [180, 300, 600, 900],
            maxRatingGap: 400,
          },
        },
        {
          key: 'payment_settings',
          valueJson: {
            cbeEnabled: true,
            cbeAccountNumber: '1000123456789',
            cbeAccountName: 'Checkers Arena ET',
            telebirrEnabled: true,
            telebirrPhone: '0911000000',
            telebirrName: 'Checkers Arena ET',
            telegramSupportUrl: 'https://t.me/checkers_arena_support',
            minDepositBirr: 10,
            minWithdrawalBirr: 10,
          },
        },
        {
          key: 'announcement',
          valueJson: {
            en: 'Welcome to Checkers Arena! Practice vs Bot is free, and competitive Dama matches support 10–100 Birr stakes via CBE & Telebirr.',
            am: 'እንኳን ወደ ዳማ አሬና በደህና መጡ! ከቦት ጋር ልምምድ ነፃ ነው፤ በCBE እና በቴሌብር ብር አስገብተው መጫወት ይችላሉ።',
          },
        },
        {
          key: 'platform_controls',
          valueJson: {
            maintenanceMode: false,
            practiceBotEnabled: true,
            allowMatchmaking: true,
            allowChallenges: true,
            allowDeposits: true,
            allowWithdrawals: true,
          },
        },
      ];

      for (const setting of defaultSettings) {
        if (setting.key === 'credit_display') {
          await db
            .insert(platformSettings)
            .values(setting)
            .onConflictDoUpdate({
              target: platformSettings.key,
              set: { valueJson: setting.valueJson },
            });
        } else {
          await db.insert(platformSettings).values(setting).onConflictDoNothing();
        }
      }

      // Ensure existing matchmaking setting has stakeOptions & winnerPayoutPercent if migrated from v1
      const [mmRow] = await db
        .select()
        .from(platformSettings)
        .where(eq(platformSettings.key, 'matchmaking'))
        .limit(1);
      if (mmRow) {
        const val = (mmRow.valueJson as any) || {};
        if (!Array.isArray(val.stakeOptions) || val.winnerPayoutPercent === undefined) {
          await db
            .update(platformSettings)
            .set({
              valueJson: {
                defaultEntryFeeCredits: val.defaultEntryFeeCredits ?? 10,
                stakeOptions: val.stakeOptions ?? [10, 25, 50, 100],
                winnerPayoutPercent: val.winnerPayoutPercent ?? 100,
                allowedTimeControls: val.allowedTimeControls ?? [180, 300, 600, 900],
                maxRatingGap: val.maxRatingGap ?? 400,
              },
            })
            .where(eq(platformSettings.key, 'matchmaking'));
        }
      }

      const existingTournaments = await db.select({ total: count() }).from(tournaments);
      if ((existingTournaments[0]?.total ?? 0) === 0) {
        const now = Date.now();
        await db.insert(tournaments).values({
          name: 'Addis Weekend Dama Open',
          description: 'Weekly 8-player Single Elimination Dama tournament.',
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
