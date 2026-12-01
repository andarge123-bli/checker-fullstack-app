import { EthiopianCheckersRules, ETHIOPIAN_V1_DRAFT_CONFIG } from './ethiopian.ts';
import { RussianCheckersRules, RUSSIAN_V1_CONFIG, pickBestBotMove, posToAlgebraic } from './russian.ts';
import type { CheckersRules, GameVariant, RulesetConfig } from './types.ts';

export * from './types.ts';
export { RUSSIAN_V1_CONFIG, ETHIOPIAN_V1_DRAFT_CONFIG, pickBestBotMove, posToAlgebraic };

export function createRulesEngine(
  variant: GameVariant,
  config?: Partial<RulesetConfig>,
  ethiopianApproved = false
): CheckersRules {
  if (variant === 'ETHIOPIAN') {
    return new EthiopianCheckersRules(config, ethiopianApproved);
  }
  return new RussianCheckersRules(config);
}
