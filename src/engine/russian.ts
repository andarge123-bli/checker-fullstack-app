import type {
  BoardState,
  CheckersRules,
  EngineOutcome,
  GameVariant,
  Move,
  Piece,
  PlayerColor,
  Position,
  RulesetConfig,
  SquareValue,
  ValidationResult,
} from './types.ts';

export const RUSSIAN_V1_CONFIG: RulesetConfig = {
  versionCode: 'RUSSIAN_V1',
  boardSize: 8,
  mandatoryCapture: true,
  backwardManCapture: true,
  flyingKings: true,
  midCapturePromotion: true,
  maxHalfMovesWithoutProgress: 30,
  defaultTimeControlSeconds: 300,
  defaultIncrementSeconds: 3,
  entryFeeCredits: 10,
};

const DIAGONAL_DIRS: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

export function posToAlgebraic(pos: Position, size = 8): string {
  const file = String.fromCharCode('a'.charCodeAt(0) + pos.col);
  const rank = String(size - pos.row);
  return `${file}${rank}`;
}

export function cloneGrid(grid: SquareValue[][]): SquareValue[][] {
  return grid.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function posKey(pos: Position): string {
  return `${pos.row},${pos.col}`;
}

function isInside(row: number, col: number, size: number): boolean {
  return row >= 0 && row < size && col >= 0 && col < size;
}

function isPromotionRow(row: number, color: PlayerColor, size: number): boolean {
  return color === 'WHITE' ? row === 0 : row === size - 1;
}

export class RussianCheckersRules implements CheckersRules {
  private readonly config: RulesetConfig;

  constructor(config: Partial<RulesetConfig> = {}) {
    this.config = { ...RUSSIAN_V1_CONFIG, ...config };
  }

  getVariant(): GameVariant {
    return 'RUSSIAN';
  }

  getVersion(): string {
    return this.config.versionCode;
  }

  isRulesetApproved(): boolean {
    return true;
  }

  getConfig(): RulesetConfig {
    return { ...this.config };
  }

  createInitialBoard(): BoardState {
    const size = this.config.boardSize;
    const grid: SquareValue[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => null)
    );

    const rowsPerSide = size === 10 ? 4 : 3;
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if ((row + col) % 2 !== 1) continue;
        if (row < rowsPerSide) {
          grid[row][col] = { color: 'BLACK', type: 'MAN' };
        } else if (row >= size - rowsPerSide) {
          grid[row][col] = { color: 'WHITE', type: 'MAN' };
        }
      }
    }

    return {
      size,
      grid,
      movesWithoutProgress: 0,
    };
  }

  getLegalMoves(board: BoardState, player: PlayerColor): Move[] {
    const captures: Move[] = [];
    const simpleMoves: Move[] = [];
    const size = board.size;

    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        const piece = board.grid[row][col];
        if (!piece || piece.color !== player) continue;
        const from: Position = { row, col };

        const pieceCaptures = this.findCapturesFrom(board, from, piece);
        captures.push(...pieceCaptures);

        if (!this.config.mandatoryCapture || captures.length === 0) {
          const pieceQuiet = this.findQuietMovesFrom(board, from, piece);
          simpleMoves.push(...pieceQuiet);
        }
      }
    }

    if (this.config.mandatoryCapture && captures.length > 0) {
      return captures;
    }
    return captures.length > 0 ? [...captures, ...simpleMoves] : simpleMoves;
  }

  private findQuietMovesFrom(board: BoardState, from: Position, piece: Piece): Move[] {
    const moves: Move[] = [];
    const size = board.size;

    if (piece.type === 'MAN') {
      const forwardRowDelta = piece.color === 'WHITE' ? -1 : 1;
      for (const dCol of [-1, 1]) {
        const nr = from.row + forwardRowDelta;
        const nc = from.col + dCol;
        if (isInside(nr, nc, size) && board.grid[nr][nc] === null) {
          const to = { row: nr, col: nc };
          const promoted = isPromotionRow(nr, piece.color, size);
          moves.push({
            from,
            to,
            path: [from, to],
            captured: [],
            promoted,
            player: piece.color,
            notation: `${posToAlgebraic(from, size)}-${posToAlgebraic(to, size)}`,
          });
        }
      }
    } else {
      const maxSteps = this.config.flyingKings ? size - 1 : 1;
      for (const [dr, dc] of DIAGONAL_DIRS) {
        for (let step = 1; step <= maxSteps; step++) {
          const nr = from.row + dr * step;
          const nc = from.col + dc * step;
          if (!isInside(nr, nc, size)) break;
          if (board.grid[nr][nc] !== null) break;
          const to = { row: nr, col: nc };
          moves.push({
            from,
            to,
            path: [from, to],
            captured: [],
            promoted: false,
            player: piece.color,
            notation: `${posToAlgebraic(from, size)}-${posToAlgebraic(to, size)}`,
          });
        }
      }
    }

    return moves;
  }

  private findCapturesFrom(board: BoardState, origin: Position, originPiece: Piece): Move[] {
    const results: Move[] = [];
    const grid = cloneGrid(board.grid);
    grid[origin.row][origin.col] = null;

    const dfs = (
      currentPos: Position,
      currentPiece: Piece,
      capturedSet: Set<string>,
      capturedList: Position[],
      path: Position[],
      hasPromoted: boolean
    ) => {
      const nextSequences = this.getSingleCaptureContinuations(
        grid,
        board.size,
        currentPos,
        currentPiece,
        capturedSet
      );

      if (nextSequences.length === 0) {
        if (capturedList.length > 0) {
          const notation = path.map((p) => posToAlgebraic(p, board.size)).join('x');
          results.push({
            from: origin,
            to: currentPos,
            path: [...path],
            captured: [...capturedList],
            promoted: hasPromoted,
            player: originPiece.color,
            notation,
          });
        }
        return;
      }

      // If flying king can land on multiple squares after a jump, Russian rules state:
      // if any landing square allows further capture, you must pick one that continues.
      // Only stop on squares where no further capture is available if NO square on that jump allows continuation.
      const byCapturedKey = new Map<string, typeof nextSequences>();
      for (const seq of nextSequences) {
        const key = posKey(seq.captured);
        const list = byCapturedKey.get(key) ?? [];
        list.push(seq);
        byCapturedKey.set(key, list);
      }

      for (const [, landingOptions] of byCapturedKey) {
        const evaluated = landingOptions.map((opt) => {
          const nextCaptured = new Set(capturedSet);
          nextCaptured.add(posKey(opt.captured));
          const becomesKing =
            currentPiece.type === 'MAN' && isPromotionRow(opt.landing.row, currentPiece.color, board.size);
          const nextPiece: Piece =
            becomesKing && this.config.midCapturePromotion
              ? { color: currentPiece.color, type: 'KING' }
              : currentPiece;
          const canContinue =
            this.getSingleCaptureContinuations(
              grid,
              board.size,
              opt.landing,
              nextPiece,
              nextCaptured
            ).length > 0;
          return { opt, nextCaptured, becomesKing, nextPiece, canContinue };
        });

        const anyCanContinue = evaluated.some((e) => e.canContinue);
        const filtered = anyCanContinue ? evaluated.filter((e) => e.canContinue) : evaluated;

        for (const item of filtered) {
          dfs(
            item.opt.landing,
            item.nextPiece,
            item.nextCaptured,
            [...capturedList, item.opt.captured],
            [...path, item.opt.landing],
            hasPromoted || item.becomesKing
          );
        }
      }
    };

    dfs(origin, originPiece, new Set<string>(), [], [origin], false);
    return results;
  }

  private getSingleCaptureContinuations(
    grid: SquareValue[][],
    size: number,
    pos: Position,
    piece: Piece,
    alreadyCaptured: Set<string>
  ): Array<{ captured: Position; landing: Position }> {
    const options: Array<{ captured: Position; landing: Position }> = [];

    if (piece.type === 'MAN') {
      const allowedDirs = this.config.backwardManCapture
        ? DIAGONAL_DIRS
        : DIAGONAL_DIRS.filter(([dr]) => (piece.color === 'WHITE' ? dr < 0 : dr > 0));

      for (const [dr, dc] of allowedDirs) {
        const midR = pos.row + dr;
        const midC = pos.col + dc;
        const landR = pos.row + dr * 2;
        const landC = pos.col + dc * 2;
        if (!isInside(landR, landC, size)) continue;

        const midPiece = grid[midR][midC];
        const midKey = `${midR},${midC}`;
        if (
          midPiece &&
          midPiece.color !== piece.color &&
          !alreadyCaptured.has(midKey) &&
          grid[landR][landC] === null
        ) {
          options.push({
            captured: { row: midR, col: midC },
            landing: { row: landR, col: landC },
          });
        }
      }
    } else {
      for (const [dr, dc] of DIAGONAL_DIRS) {
        let enemyPos: Position | null = null;
        for (let step = 1; step < size; step++) {
          const r = pos.row + dr * step;
          const c = pos.col + dc * step;
          if (!isInside(r, c, size)) break;
          const cell = grid[r][c];
          const key = `${r},${c}`;

          if (!enemyPos) {
            if (cell === null) {
              if (!this.config.flyingKings && step >= 1) break;
              continue;
            }
            if (cell.color === piece.color || alreadyCaptured.has(key)) {
              break;
            }
            enemyPos = { row: r, col: c };
          } else {
            if (cell !== null) break;
            options.push({
              captured: enemyPos,
              landing: { row: r, col: c },
            });
            if (!this.config.flyingKings) break;
          }
        }
      }
    }

    return options;
  }

  validateMove(
    board: BoardState,
    moveInput: { from: Position; to: Position; path?: Position[] },
    player: PlayerColor
  ): ValidationResult {
    const legalMoves = this.getLegalMoves(board, player);
    if (legalMoves.length === 0) {
      return { valid: false, reason: 'No legal moves available.' };
    }

    const matching = legalMoves.filter(
      (m) =>
        m.from.row === moveInput.from.row &&
        m.from.col === moveInput.from.col &&
        m.to.row === moveInput.to.row &&
        m.to.col === moveInput.to.col
    );

    if (matching.length === 0) {
      const piece = board.grid[moveInput.from.row]?.[moveInput.from.col];
      if (!piece || piece.color !== player) {
        return { valid: false, reason: 'Selected square does not contain your piece.' };
      }
      if (this.config.mandatoryCapture && legalMoves.some((m) => m.captured.length > 0)) {
        return { valid: false, reason: 'A capture is mandatory on this turn.' };
      }
      return { valid: false, reason: 'Illegal move for this piece.' };
    }

    if (moveInput.path && moveInput.path.length > 1) {
      const exactPathMatch = matching.find(
        (m) =>
          m.path.length === moveInput.path!.length &&
          m.path.every((p, idx) => p.row === moveInput.path![idx].row && p.col === moveInput.path![idx].col)
      );
      if (exactPathMatch) {
        return { valid: true, matchedMove: exactPathMatch };
      }
    }

    return { valid: true, matchedMove: matching[0] };
  }

  applyMove(board: BoardState, move: Move): BoardState {
    const nextGrid = cloneGrid(board.grid);
    const movingPiece = nextGrid[move.from.row][move.from.col];
    if (!movingPiece) {
      throw new Error('Cannot apply move: origin square is empty.');
    }

    nextGrid[move.from.row][move.from.col] = null;
    for (const cap of move.captured) {
      nextGrid[cap.row][cap.col] = null;
    }

    const finalType =
      movingPiece.type === 'KING' || move.promoted || isPromotionRow(move.to.row, movingPiece.color, board.size)
        ? 'KING'
        : 'MAN';

    nextGrid[move.to.row][move.to.col] = {
      color: movingPiece.color,
      type: finalType,
    };

    const madeProgress = movingPiece.type === 'MAN' || move.captured.length > 0;

    return {
      size: board.size,
      grid: nextGrid,
      movesWithoutProgress: madeProgress ? 0 : board.movesWithoutProgress + 1,
    };
  }

  checkGameResult(board: BoardState, nextPlayerToMove: PlayerColor): EngineOutcome {
    let whiteCount = 0;
    let blackCount = 0;

    for (const row of board.grid) {
      for (const cell of row) {
        if (cell?.color === 'WHITE') whiteCount++;
        if (cell?.color === 'BLACK') blackCount++;
      }
    }

    if (whiteCount === 0) {
      return { status: 'FINISHED', winner: 'BLACK', reason: 'NO_PIECES' };
    }
    if (blackCount === 0) {
      return { status: 'FINISHED', winner: 'WHITE', reason: 'NO_PIECES' };
    }

    if (board.movesWithoutProgress >= this.config.maxHalfMovesWithoutProgress) {
      return { status: 'FINISHED', winner: null, reason: 'DRAW_RULE' };
    }

    const nextMoves = this.getLegalMoves(board, nextPlayerToMove);
    if (nextMoves.length === 0) {
      return {
        status: 'FINISHED',
        winner: nextPlayerToMove === 'WHITE' ? 'BLACK' : 'WHITE',
        reason: 'NO_MOVES',
      };
    }

    return { status: 'ONGOING' };
  }
}

export function pickBestBotMove(rules: CheckersRules, board: BoardState, botColor: PlayerColor): Move | null {
  const legal = rules.getLegalMoves(board, botColor);
  if (legal.length === 0) return null;

  const opponent: PlayerColor = botColor === 'WHITE' ? 'BLACK' : 'WHITE';

  let bestScore = -Infinity;
  let bestMoves: Move[] = [];

  for (const move of legal) {
    const after = rules.applyMove(board, move);
    const outcome = rules.checkGameResult(after, opponent);
    if (outcome.status === 'FINISHED') {
      if (outcome.winner === botColor) return move;
    }

    // 2-ply lookahead heuristic
    const oppMoves = rules.getLegalMoves(after, opponent);
    let worstReplyScore = Infinity;

    if (oppMoves.length === 0) {
      worstReplyScore = 10000;
    } else {
      for (const reply of oppMoves.slice(0, 12)) {
        const afterReply = rules.applyMove(after, reply);
        const s = evaluateBoard(afterReply, botColor);
        if (s < worstReplyScore) worstReplyScore = s;
      }
    }

    const tacticalBonus =
      move.captured.length * 18 +
      (move.promoted ? 25 : 0) +
      (move.to.col === 0 || move.to.col === board.size - 1 ? 4 : 0);

    const score = worstReplyScore + tacticalBonus * 0.25;
    if (score > bestScore) {
      bestScore = score;
      bestMoves = [move];
    } else if (Math.abs(score - bestScore) < 0.01) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)] ?? legal[0];
}

function evaluateBoard(board: BoardState, perspective: PlayerColor): number {
  let score = 0;
  for (let r = 0; r < board.size; r++) {
    for (let c = 0; c < board.size; c++) {
      const piece = board.grid[r][c];
      if (!piece) continue;
      const base = piece.type === 'KING' ? 320 : 100;
      const centerBonus = c >= 2 && c <= 5 && r >= 2 && r <= 5 ? 12 : 0;
      const advanceBonus =
        piece.type === 'MAN'
          ? piece.color === 'WHITE'
            ? (board.size - 1 - r) * 4
            : r * 4
          : 0;
      const val = base + centerBonus + advanceBonus;
      score += piece.color === perspective ? val : -val;
    }
  }
  return score;
}
