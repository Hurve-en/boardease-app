import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const aesjs = createRequire(import.meta.url)('aes-js');
function setup() {
  const disk = new Map(), keychain = new Map(), exports = {};
  const dependencies = {
    'aes-js': aesjs,
    'expo-crypto': { getRandomBytes: n => new Uint8Array(randomBytes(n)) },
    'expo-secure-store': {
      getItemAsync: async k => keychain.get(k) ?? null,
      setItemAsync: async (k, v) => void keychain.set(k, v),
      deleteItemAsync: async k => void keychain.delete(k),
    },
    '@react-native-async-storage/async-storage': { __esModule: true, default: {
      getItem: async k => disk.get(k) ?? null,
      setItem: async (k, v) => void disk.set(k, v),
      removeItem: async k => void disk.delete(k),
    } },
  };
  const source = readFileSync(new URL('../src/lib/secureStorage.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText,
    { exports, require: name => dependencies[name], Uint8Array });
  return { storage: exports.secureStorage, disk, keychain };
}
const session = '{"access_token":"secret-token","name":"Niño"}';

test('a stored session reads back and is not readable on disk', async () => {
  const { storage, disk } = setup();
  await storage.setItem('sb-x-auth-token', session);
  assert.equal(await storage.getItem('sb-x-auth-token'), session);
  assert.ok(!disk.get('sb-x-auth-token').includes('secret-token'));
  const first = disk.get('sb-x-auth-token');
  await storage.setItem('sb-x-auth-token', session);
  assert.notEqual(disk.get('sb-x-auth-token'), first);
});
test('an existing plain session is read and rewritten encrypted', async () => {
  const { storage, disk } = setup();
  disk.set('sb-x-auth-token', session);
  assert.equal(await storage.getItem('sb-x-auth-token'), session);
  assert.ok(!disk.get('sb-x-auth-token').includes('secret-token'));
  assert.equal(await storage.getItem('sb-x-auth-token'), session);
});
test('a missing key reads as signed out, and remove clears both stores', async () => {
  const { storage, disk, keychain } = setup();
  await storage.setItem('sb-x-auth-token', session);
  keychain.clear();
  assert.equal(await storage.getItem('sb-x-auth-token'), null);
  await storage.setItem('sb-x-auth-token', session);
  await storage.removeItem('sb-x-auth-token');
  assert.equal(disk.size + keychain.size, 0);
});
