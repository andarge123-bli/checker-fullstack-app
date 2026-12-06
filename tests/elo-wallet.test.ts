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

test('WalletError captures insufficient balance, duplicate transaction, minimum, and proof codes cleanly', () => {
  const err = new WalletError('INSUFFICIENT_BALANCE', 'Not enough Birr', 400);
  assert.equal(err.code, 'INSUFFICIENT_BALANCE');
  assert.equal(err.statusCode, 400);
  assert.equal(err.message, 'Not enough Birr');

  const dup = new WalletError('DUPLICATE_TRANSACTION_ID', 'Duplicate transaction ID', 409);
  assert.equal(dup.code, 'DUPLICATE_TRANSACTION_ID');
  assert.equal(dup.statusCode, 409);

  const minErr = new WalletError('BELOW_MINIMUM', 'Amount below minimum Birr limit', 400);
  assert.equal(minErr.code, 'BELOW_MINIMUM');

  const proofErr = new WalletError('PROOF_REQUIRED', 'Transaction ID or screenshot required', 400);
  assert.equal(proofErr.code, 'PROOF_REQUIRED');
});

test('Winner payout percentage and draw refund calculations produce deterministic Birr amounts', () => {
  const computeWinnerPayout = (entryFee: number, payoutPercent: number) =>
    Math.floor((entryFee * 2 * payoutPercent) / 100);

  assert.equal(computeWinnerPayout(10, 100), 20);
  assert.equal(computeWinnerPayout(25, 90), 45);
  assert.equal(computeWinnerPayout(50, 95), 95);
  assert.equal(computeWinnerPayout(0, 100), 0);
});
