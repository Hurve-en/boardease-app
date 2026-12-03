import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function baseUrl(url, dev) {
  const exports = {};
  const source = readFileSync(new URL('../src/lib/baseUrl.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    { exports, __DEV__: dev, process: { env: { EXPO_PUBLIC_API_URL: url } } });
  return exports.apiBaseUrl();
}
test('release builds only use https', () => {
  assert.equal(baseUrl(' https://api.test// ', false), 'https://api.test');
  assert.equal(baseUrl('http://api.test', false), undefined);
});
test('development allows a local http server', () => {
  assert.equal(baseUrl('http://192.168.1.2:3000/', true), 'http://192.168.1.2:3000');
  assert.equal(baseUrl(undefined, true), undefined);
});
