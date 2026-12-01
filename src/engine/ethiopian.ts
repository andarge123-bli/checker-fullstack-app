import { RussianCheckersRules } from './russian.ts';
import type {
  BoardState,
  CheckersRules,
  EngineOutcome,
  GameVariant,
  Move,
  PlayerColor,
  Position,
  RulesetConfig,
  ValidationResult,
} from './types.ts';

/**
 * ETHIOPIAN CHECKERS (ETHIOPIAN_V1) — SPECIFICATION STUB
 *
 * IMPORTANT: Ethiopian checkers (Dama) has regional variations (e.g., board size,
 * flying vs single-step kings, backward capture rules, mandatory capture priority).
 * Per project governance, this engine does NOT assert unapproved rules as finalized.
 * It provides the full CheckersRules interface and a configurable ruleset template
 * marked `AWAITING_RULES_APPROVAL` until the project owner supplies and approves
 * the exact official ruleset via the Admin Rules Management console.
 */
export const ETHIOPIAN_V1_DRAFT_CONFIG: RulesetConfig = {
  versionCode: 'ETHIOPIAN_V1',
  boardSize: 8,
  mandatoryCapture: true,
  backwardManCapture: false,
  flyingKings: true,
  midCapturePromotion: false,
  maxHalfMovesWithoutProgress: 30,
  defaultTimeControlSeconds: 300,
  defaultIncrementSeconds: 3,
  entryFeeCredits: 10,
};

export class EthiopianCheckersRules implements CheckersRules {
  private readonly delegate: RussianCheckersRules;
  private readonly approved: boolean;

  constructor(config: Partial<RulesetConfig> = {}, approved = false) {
    this.approved = approved;
    this.delegate = new RussianCheckersRules({
      ...ETHIOPIAN_V1_DRAFT_CONFIG,
      ...config,
    });
  }

  getVariant(): GameVariant {
    return 'ETHIOPIAN';
  }

  getVersion(): string {
    return this.delegate.getVersion();
  }

  isRulesetApproved(): boolean {
    return this.approved;
  }

  getConfig(): RulesetConfig {
    return this.delegate.getConfig();
  }

  createInitialBoard(): BoardState {
    return this.delegate.createInitialBoard();
  }

  getLegalMoves(board: BoardState, player: PlayerColor): Move[] {
    return this.delegate.getLegalMoves(board, player);
  }

  validateMove(
    board: BoardState,
    move: { from: Position; to: Position; path?: Position[] },
    player: PlayerColor
  ): ValidationResult {
    return this.delegate.validateMove(board, move, player);
  }

  applyMove(board: BoardState, move: Move): BoardState {
    return this.delegate.applyMove(board, move);
  }

  checkGameResult(board: BoardState, nextPlayerToMove: PlayerColor): EngineOutcome {
    return this.delegate.checkGameResult(board, nextPlayerToMove);
  }
}
