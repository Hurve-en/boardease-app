import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

test('sign-out removes the push token even if registration had not finished', async () => {
  const requests = [];
  let cleanup;
  const exports = {};
  const dependencies = {
    'expo-constants': {default:{}},
    'expo-device': {isDevice:true},
    'expo-notifications': {setNotificationHandler(){}, dismissAllNotificationsAsync:async()=>{}, getExpoPushTokenAsync:async()=>({data:'ExponentPushToken[abc]'})},
    'react-native': {Platform:{OS:'android'}},
    './auth': {getAccessToken:async()=> 'token', onBeforeSignOut: task => { cleanup = task; }},
    './firstPageCache': {firstPageCache:()=>({})},
    './api': {api:async(path, options)=>{requests.push([path, options.method, JSON.parse(options.body).token]);}},
  };
  const source = readFileSync(new URL('../src/lib/notifications.ts', import.meta.url), 'utf8');
  vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS, esModuleInterop:true}}).outputText,
    {exports, require: name => dependencies[name], Error});
  await cleanup();
  assert.equal(requests.join(), '/api/push-token,DELETE,ExponentPushToken[abc]');
});
