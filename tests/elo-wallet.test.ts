import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateEloDelta } from '../src/server/services/elo.ts';
import { WalletError } from '../src/server/services/wallet.ts';

test('Elo rating delta awards positive points to winner and symmetric penalty to equal opponent', () => {
  const winDelta = calculateEloDelta(1200, 1200, 1, 10);
  const lossDelta = calculateEloDelta(1200, 1200, 0, 10);
  assert.equal(winDelta, 16);
  assert.equal(lossDelta, -16);
  assert.equal(calculateEloDelta(1200, 1200, 0.5, 10), 0);
});

test('WalletError captures insufficient balance and status codes cleanly', () => {
  const err = new WalletError('INSUFFICIENT_BALANCE', 'Not enough credits', 400);
  assert.equal(err.code, 'INSUFFICIENT_BALANCE');
  assert.equal(err.statusCode, 400);
  assert.equal(err.message, 'Not enough credits');
});
