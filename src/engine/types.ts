export type GameVariant = 'RUSSIAN' | 'ETHIOPIAN';
export type PlayerColor = 'WHITE' | 'BLACK';
export type PieceType = 'MAN' | 'KING';

export interface Piece {
  color: PlayerColor;
  type: PieceType;
}

export type SquareValue = Piece | null;

export interface Position {
  row: number;
  col: number;
}

export interface BoardState {
  size: number;
  grid: SquareValue[][];
  movesWithoutProgress: number;
}

export interface MoveStep {
  from: Position;
  to: Position;
  captured?: Position;
  promotedToKing?: boolean;
}

export interface Move {
  from: Position;
  to: Position;
  path: Position[];
  captured: Position[];
  promoted: boolean;
  player: PlayerColor;
  notation: string;
}

export interface RulesetConfig {
  versionCode: string;
  boardSize: number;
  mandatoryCapture: boolean;
  backwardManCapture: boolean;
  flyingKings: boolean;
  midCapturePromotion: boolean;
  maxHalfMovesWithoutProgress: number;
  defaultTimeControlSeconds: number;
  defaultIncrementSeconds: number;
  entryFeeCredits: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  matchedMove?: Move;
}

export type EngineOutcome =
  | { status: 'ONGOING' }
  | { status: 'FINISHED'; winner: PlayerColor | null; reason: 'NO_MOVES' | 'NO_PIECES' | 'DRAW_RULE' };

export interface CheckersRules {
  getVariant(): GameVariant;
  getVersion(): string;
  isRulesetApproved(): boolean;
  getConfig(): RulesetConfig;
  createInitialBoard(): BoardState;
  getLegalMoves(board: BoardState, player: PlayerColor): Move[];
  validateMove(board: BoardState, move: { from: Position; to: Position; path?: Position[] }, player: PlayerColor): ValidationResult;
  applyMove(board: BoardState, move: Move): BoardState;
  checkGameResult(board: BoardState, nextPlayerToMove: PlayerColor): EngineOutcome;
}
