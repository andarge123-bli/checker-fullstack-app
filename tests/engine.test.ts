import assert from 'node:assert/strict';
import test from 'node:test';
import { createRulesEngine, type BoardState } from '../src/engine/index.ts';

function emptyBoard(size = 8): BoardState {
  return {
    size,
    grid: Array.from({ length: size }, () => Array.from({ length: size }, () => null)),
    movesWithoutProgress: 0,
  };
}

test('Russian Checkers initializes 12 WHITE and 12 BLACK men on dark squares', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = engine.createInitialBoard();
  let white = 0;
  let black = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board.grid[r][c];
      if (!piece) continue;
      assert.equal((r + c) % 2, 1, 'Pieces must only sit on dark squares');
      if (piece.color === 'WHITE') white++;
      if (piece.color === 'BLACK') black++;
    }
  }
  assert.equal(white, 12);
  assert.equal(black, 12);
  assert.equal(engine.isRulesetApproved(), true);
});

test('Russian Checkers enforces legal forward moves and rejects backward quiet moves for men', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = emptyBoard();
  board.grid[4][3] = { color: 'WHITE', type: 'MAN' };

  const forwardValid = engine.validateMove(board, { from: { row: 4, col: 3 }, to: { row: 3, col: 4 } }, 'WHITE');
  assert.equal(forwardValid.valid, true);

  const backwardInvalid = engine.validateMove(board, { from: { row: 4, col: 3 }, to: { row: 5, col: 2 } }, 'WHITE');
  assert.equal(backwardInvalid.valid, false);
});

test('Russian Checkers enforces mandatory capture and allows backward man capture', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = emptyBoard();
  board.grid[3][4] = { color: 'WHITE', type: 'MAN' };
  board.grid[4][5] = { color: 'BLACK', type: 'MAN' }; // behind WHITE

  const quietMove = engine.validateMove(board, { from: { row: 3, col: 4 }, to: { row: 2, col: 3 } }, 'WHITE');
  assert.equal(quietMove.valid, false, 'Quiet move must be rejected when capture exists');

  const backwardCapture = engine.validateMove(board, { from: { row: 3, col: 4 }, to: { row: 5, col: 6 } }, 'WHITE');
  assert.equal(backwardCapture.valid, true);
  assert.equal(backwardCapture.matchedMove?.captured.length, 1);
});

test('Russian Checkers executes multi-capture chains and mid-capture promotion to Flying King', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = emptyBoard();
  // WHITE man at row 2 col 1 jumps BLACK at (1,2) -> lands on promotion row (0,3),
  // immediately becomes KING and continues capturing BLACK at (2,5) -> lands at (3,6)!
  board.grid[2][1] = { color: 'WHITE', type: 'MAN' };
  board.grid[1][2] = { color: 'BLACK', type: 'MAN' };
  board.grid[2][5] = { color: 'BLACK', type: 'MAN' };

  const legal = engine.getLegalMoves(board, 'WHITE');
  const multiChain = legal.find((m) => m.captured.length === 2);
  assert.ok(multiChain, 'Mid-capture promoted King must continue capturing');
  assert.equal(multiChain.promoted, true);

  const after = engine.applyMove(board, multiChain);
  assert.equal(after.grid[multiChain.to.row][multiChain.to.col]?.type, 'KING');
  assert.equal(after.grid[1][2], null);
  assert.equal(after.grid[2][5], null);
});

test('Russian Checkers flying King moves and captures across long diagonals', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = emptyBoard();
  board.grid[6][1] = { color: 'WHITE', type: 'KING' };
  board.grid[3][4] = { color: 'BLACK', type: 'MAN' };

  const capture = engine.validateMove(board, { from: { row: 6, col: 1 }, to: { row: 1, col: 6 } }, 'WHITE');
  assert.equal(capture.valid, true);
  assert.equal(capture.matchedMove?.captured.length, 1);
});

test('Russian Checkers detects win when opponent has no pieces or no legal moves', () => {
  const engine = createRulesEngine('RUSSIAN');
  const board = emptyBoard();
  board.grid[5][2] = { color: 'WHITE', type: 'KING' };

  const outcome = engine.checkGameResult(board, 'BLACK');
  assert.equal(outcome.status, 'FINISHED');
  if (outcome.status === 'FINISHED') {
    assert.equal(outcome.winner, 'WHITE');
  }
});

test('Ethiopian Checkers marks ruleset as awaiting owner approval until verified', () => {
  const draftEngine = createRulesEngine('ETHIOPIAN');
  assert.equal(draftEngine.getVariant(), 'ETHIOPIAN');
  assert.equal(draftEngine.getVersion(), 'ETHIOPIAN_V1');
  assert.equal(draftEngine.isRulesetApproved(), false);
});
