import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function authModule(auth, globals = {}, clearStoredSession = async () => {}) {
  const exports = {};
  const source = readFileSync(new URL('../src/lib/auth.ts', import.meta.url), 'utf8');
  const {outputText, diagnostics} = ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS}, reportDiagnostics:true});
  assert.equal(diagnostics.length, 0, 'Auth source must be valid TypeScript');
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      if (name === './supabase') return {supabase:auth ? {auth} : null, clearStoredSession};
      throw new Error(`Unexpected auth dependency ${name}`);
    },
    Error,
    Set,
    setTimeout,
    clearTimeout,
    atob,
    ...globals,
  });
  return exports;
}

test('History reads the current Supabase token each time instead of legacy storage', async () => {
  let token = 'first-token';
  const auth = authModule({getSession:async()=>({data:{session:{access_token:token}},error:null})});
  assert.equal(await auth.getAccessToken(), 'first-token');
  token = 'refreshed-token';
  assert.equal(await auth.getAccessToken(), 'refreshed-token');
});

test('missing Supabase sessions return no token and storage failures remain errors', async () => {
  assert.equal(await authModule(null).getAccessToken(), null);
  const auth = authModule({getSession:async()=>({data:{session:null},error:null})});
  assert.equal(await auth.getAccessToken(), null);
  const failure = new Error('Session storage unavailable');
  await assert.rejects(authModule({getSession:async()=>({data:{session:null},error:failure})}).getAccessToken(), failure);
});

test('sign-out clears only the current Supabase session and updates the route guard', async () => {
  const calls = [];
  const events = [];
  const auth = authModule({signOut:async options=>{calls.push(options);return {error:null};}});
  const unsubscribe = auth.onAuthChange(value=>events.push(value));
  await auth.signOut();
  assert.equal(calls[0].scope, 'local');
  assert.equal(events.length, 1);
  assert.equal(events[0].signedIn, false);
  assert.equal(events[0].role, null);
  unsubscribe();
});

test('failed sign-out does not claim that the session has been cleared', async () => {
  const failure = new Error('Could not clear session');
  const auth = authModule({signOut:async()=>({error:failure})});
  const events = [];
  auth.onAuthChange(value=>events.push(value));
  await assert.rejects(auth.signOut(), failure);
  assert.deepEqual(events, []);
});

test('sign-in preserves main’s Supabase flow and notifies the protected route guard', async () => {
  const events = [];
  let submitted;
  const auth = authModule({signInWithPassword:async input=>{submitted=input;return {error:null};}, getClaims:async()=>({data:{claims:{}},error:null})});
  auth.onAuthChange(value=>events.push(value));
  assert.equal(await auth.signIn(' tenant@example.test ', 'test-password'), null);
  assert.equal(submitted.email, 'tenant@example.test');
  assert.equal(submitted.password, 'test-password');
  assert.equal(events.length, 1);
  assert.equal(events[0].signedIn, true);
  assert.equal(events[0].role, 'tenant');
});

// A token whose payload is {"user_role":"admin"}.
const adminToken = 'x.' + Buffer.from('{"user_role":"admin"}').toString('base64url') + '.y';

test('restoration uses the stored session without a network call', async () => {
  const offline = async () => { throw new Error('Network request failed'); };
  const state = await authModule({getSession:async()=>({data:{session:{access_token:adminToken}},error:null}), getUser:offline, getClaims:offline}).getAuthState();
  assert.equal(state.signedIn, true);
  assert.equal(state.role, 'admin');
  assert.equal((await authModule({getSession:async()=>({data:{session:null},error:null})}).getAuthState()).signedIn, false);
  const failure = new Error('Invalid session');
  await assert.rejects(authModule({getSession:async()=>({data:{session:null},error:failure})}).getAuthState(), failure);
});

test('ended and recovered sessions update the route guard', () => {
  let emit;
  let unsubscribed = false;
  const auth = authModule({onAuthStateChange: callback => { emit = callback; return {data:{subscription:{unsubscribe:()=>{unsubscribed=true;}}}}; }});
  const events = [];
  auth.onAuthChange(value=>events.push(value));
  const stop = auth.watchSession();
  emit('INITIAL_SESSION', null);
  emit('SIGNED_OUT', null);
  emit('TOKEN_REFRESHED', {access_token:adminToken});
  assert.equal(events.length, 2);
  assert.equal(events[0].signedIn, false);
  assert.equal(events[1].signedIn, true);
  assert.equal(events[1].role, 'admin');
  stop();
  assert.equal(unsubscribed, true);
});

test('sign-out runs cleanup before ending the session', async () => {
  const order = [];
  const auth = authModule({signOut:async()=>{order.push('signOut');return {error:null};}});
  auth.onBeforeSignOut(async()=>{await null; order.push('cleanup');});
  await auth.signOut();
  assert.equal(order.join(), 'cleanup,signOut');
});

test('a failing or hanging cleanup does not block sign-out', async () => {
  let signedOut = 0;
  const auth = authModule({signOut:async()=>{signedOut++;return {error:null};}}, {setTimeout: fn => setTimeout(fn, 10)});
  auth.onBeforeSignOut(async()=>{throw new Error('offline');});
  auth.onBeforeSignOut(()=>new Promise(()=>{}));
  await auth.signOut();
  assert.equal(signedOut, 1);
});

test('sign-out still completes when Supabase cannot be reached', async () => {
  const offline = Object.assign(new Error('Network request failed'), {name:'AuthRetryableFetchError'});
  for (const signOut of [async()=>({error:offline}), ()=>new Promise(()=>{})]) {
    let cleared = 0;
    const auth = authModule({signOut}, {setTimeout: fn => setTimeout(fn, 10)}, async()=>{cleared++;});
    const events = [];
    auth.onAuthChange(value=>events.push(value));
    await auth.signOut();
    assert.equal(cleared, 1);
    assert.equal(events[0].signedIn, false);
  }
});
