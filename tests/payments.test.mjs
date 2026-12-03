import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Loads the real module with storage and the API replaced. `replies` are used
// in order: a number rejects with that status, 'lost' rejects without one.
function setup(replies) {
  const log = {uploads: [], removed: [], posted: []};
  const exports = {};
  const source = readFileSync(new URL('../src/lib/payments.ts', import.meta.url), 'utf8');
  const bucket = {
    upload: async path => { log.uploads.push(path); return {data:{path},error:null}; },
    remove: async paths => { log.removed.push(...paths); return {error:null}; },
  };
  const dependencies = {
    'base64-arraybuffer': {decode: () => new ArrayBuffer(0)},
    'expo-image-picker': {},
    './supabase': {supabase: {auth:{getSession:async()=>({data:{session:{user:{id:'tenant'}}},error:null})}, storage:{from:()=>bucket}}},
    './api': {api: async (_path, options) => {
      log.posted.push(JSON.parse(options.body).receiptPath);
      const reply = replies.shift();
      if (reply === 'lost') throw new Error('Network request failed');
      if (typeof reply === 'number') throw Object.assign(new Error('Rejected'), {status: reply});
      return {submissionId:'s', status:'pending'};
    }},
  };
  vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,
    {exports, require: name => dependencies[name], Error, Date});
  return {...exports, log};
}
const input = {billId:'bill', amount:100, referenceNumber:'ref', paymentDate:'2026-12-02'};
const receipt = {uri:'file://receipt.jpg', base64:'AA=='};

test('retrying the same receipt does not upload it twice', async () => {
  const payments = setup(['lost', 'ok']);
  await assert.rejects(payments.submitPayment(input, receipt));
  await payments.submitPayment(input, receipt);
  assert.equal(payments.log.uploads.length, 1);
  assert.equal(payments.log.posted[0], payments.log.posted[1]);
});

test('a rejected submission removes its receipt', async () => {
  const payments = setup([400]);
  await assert.rejects(payments.submitPayment(input, receipt), /Rejected/);
  assert.deepEqual(payments.log.removed.join(), payments.log.uploads.join());
});

test('a receipt that may already be submitted is never removed', async () => {
  const payments = setup(['lost', 409]);
  await assert.rejects(payments.submitPayment(input, receipt));
  await assert.rejects(payments.submitPayment(input, receipt), /Rejected/);
  assert.equal(payments.log.removed.length, 0);
});
