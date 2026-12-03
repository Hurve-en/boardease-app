import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function load(api) {
  const exports = {};
  const source = readFileSync(new URL('../src/features/admin-payments/api.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText, {
    exports, require: () => ({api}), Error, AbortController, clearTimeout,
    setTimeout: fn => setTimeout(fn, 10),
  });
  return exports;
}
// A server that never answers, until the request is aborted.
const hang = (_path, options) => new Promise((_, reject) =>
  options.signal?.addEventListener('abort', () => reject(new Error('Aborted'))));

test('money requests give up and say the outcome is unknown', {timeout: 2000}, async () => {
  const payments = load(hang);
  await assert.rejects(payments.recordManualPayment('bill', 100, '2026-12-02'), /may or may not/);
  await assert.rejects(payments.approvePaymentSubmission({billId:'bill', amount:'100', submissionId:'s'}, '2026-12-02'), /may or may not/);
});

test('a server rejection keeps its own message', async () => {
  const payments = load(async () => { throw new Error('Amount exceeds the balance'); });
  await assert.rejects(payments.recordManualPayment('bill', 100, '2026-12-02'), /exceeds the balance/);
});

test('a receipt status update also gives up', {timeout: 2000}, async () => {
  await assert.rejects(load(hang).updatePaymentSubmission('s', 'pending'), /didn.t respond/);
});
