import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eligibility, EligibilityContext } from '../../src/domain/eligibility';
import { DEFAULT_CONFIG, Resource, Snapshot } from '../../src/domain/types';
import { UriPolicy, isAbsoluteLocalRoot, isMarkdown } from '../../src/services/uriPolicy';
import { SessionState } from '../../src/services/sessionState';

function resource(path: string, scheme = 'file'): Resource {
  return { key: `${scheme}://${path}`, path, scheme, authority: '', query: '' };
}
function context(): EligibilityContext {
  const a = resource('/C:/docs/outputs/a.md');
  const tab = { id: 1, group: 1, column: 1, resource: a, kind: 'text' as const, dirty: false, preview: false };
  const snapshot: Snapshot = { trusted: true, supportedHost: true, active: tab, editorKey: a.key, editorColumn: 1,
    positioned: false, tabs: [tab], groups: [1], documents: new Map([[a.key, { dirty: false, version: 1 }]]), diffKeys: new Set() };
  return { config: { ...DEFAULT_CONFIG }, snapshot, protection: {}, inScope: true };
}
void test('macOS POSIX paths support scope, Unicode and encoded-character filenames', () => {
  const root = resource('/Users/test/资料 # %');
  const p = new UriPolicy(DEFAULT_CONFIG, [root]);
  assert.equal(p.matches(resource(`${root.path}/中文 空格 # %.md`)), true);
  assert.equal(p.matches(resource(`${root.path}/nested/a.markdown`)), true);
  for (const path of [`${root.path}2/a.md`, `${root.path}/node_modules/a.md`, `${root.path}/.git/a.md`]) {
    assert.equal(p.matches(resource(path)), false, path);
  }
  assert.equal(new UriPolicy(DEFAULT_CONFIG, [resource('/')]).matches(resource('/a.md')), true);
});
void test('additional roots follow platform path rules and reject unsafe resources', () => {
  assert.equal(isAbsoluteLocalRoot(resource('/Users/test/资料 # %'), 'darwin'), true);
  assert.equal(isAbsoluteLocalRoot(resource('/'), 'darwin'), true);
  assert.equal(isAbsoluteLocalRoot(resource('relative/path'), 'darwin'), false);
  assert.equal(isAbsoluteLocalRoot({ ...resource('/share'), authority: 'server' }, 'darwin'), false);
  assert.equal(isAbsoluteLocalRoot(resource('/C:/docs'), 'win32'), true);
  assert.equal(isAbsoluteLocalRoot({ ...resource('/share/docs'), authority: 'server' }, 'win32'), true);
  assert.equal(isAbsoluteLocalRoot(resource('/Users/test'), 'win32'), false);
  assert.equal(isAbsoluteLocalRoot(resource('/C:relative'), 'win32'), false);
  for (const platform of ['win32', 'darwin'] as const) {
    assert.equal(isAbsoluteLocalRoot(resource('/C:/docs/../other'), platform), false);
    assert.equal(isAbsoluteLocalRoot(resource('/C:/docs/./other'), platform), false);
    assert.equal(isAbsoluteLocalRoot({ ...resource('/C:/docs'), query: 'q' }, platform), false);
    assert.equal(isAbsoluteLocalRoot(resource('/C:/docs', 'https'), platform), false);
  }
});
void test('default range, empty include, excludes, longest root and segment boundary', () => {
  const root = resource('/C:/docs');
  const p = new UriPolicy(DEFAULT_CONFIG, [root]);
  assert.equal(p.matches(resource('/C:/docs/outputs/a.md')), true);
  assert.equal(p.matches(resource('/C:/docs/a.md')), true);
  for (const path of ['/C:/docs2/outputs/a.md', '/C:/docs/config.json', '/C:/docs/outputs/node_modules/a.md', '/C:/docs/outputs/.git/a.md']) {
    assert.equal(p.matches(resource(path)), false, path);
  }
  assert.equal(new UriPolicy({ ...DEFAULT_CONFIG, include: [] }, [root]).matches(resource('/C:/docs/outputs/a.md')), false);
  assert.equal(new UriPolicy({ ...DEFAULT_CONFIG, include: ['outputs/**/*.md'] }, [root, resource('/C:/docs/outputs')]).matches(resource('/C:/docs/outputs/a.md')), false);
  assert.equal(new UriPolicy(DEFAULT_CONFIG, []).matches(resource('/C:/docs/outputs/a.md')), false);
});
void test('Chinese, spaces, #, %, root case and URI authority remain distinct', () => {
  const p = new UriPolicy(DEFAULT_CONFIG, [resource('/C:/资料 # %')]);
  assert.equal(p.matches(resource('/C:/资料 # %/outputs/中文 # %.md')), true);
  assert.equal(p.matches(resource('/c:/资料 # %/outputs/a.md')), true);
  assert.equal(new UriPolicy(DEFAULT_CONFIG, [resource('/C:/Docs')]).matches(resource('/C:/docs/outputs/a.md')), false);
  assert.equal(p.matches({ ...resource('/C:/资料 # %/outputs/a.md'), authority: 'server' }), false);
  assert.equal(isMarkdown(resource('/C:/a.MARKDOWN')), true);
});
void test('malformed glob and unsupported resource fail closed', () => {
  const root = resource('/C:/docs');
  const p = new UriPolicy({ ...DEFAULT_CONFIG, include: ['['] }, [root]);
  assert.ok(p.errors.length);
  assert.equal(p.matches(resource('/C:/docs/outputs/a.md')), false);
  const good = new UriPolicy(DEFAULT_CONFIG, [root]);
  assert.equal(good.matches({ ...resource('/C:/docs/outputs/a.md'), query: 'x' }), false);
  assert.equal(good.matches(resource('/C:/docs/outputs/a.md', 'git')), false);
});
const cases: [string, (c: EligibilityContext) => void, string][] = [
  ['disabled', c => { c.config.enabled = false; }, 'DISABLED'],
  ['paused', c => { c.paused = 'PAUSED'; }, 'PAUSED'],
  ['untrusted', c => { c.snapshot.trusted = false; }, 'UNTRUSTED'],
  ['host', c => { c.snapshot.supportedHost = false; }, 'UNSUPPORTED_HOST'],
  ['diff tab', c => { c.snapshot.active!.kind = 'diff'; }, 'NOT_TEXT_TAB'],
  ['editor mismatch', c => { c.snapshot.editorKey = 'another'; }, 'NOT_TEXT_TAB'],
  ['column mismatch', c => { c.snapshot.editorColumn = 2; }, 'NOT_TEXT_TAB'],
  ['remote', c => { c.snapshot.active!.resource!.scheme = 'vscode-remote'; }, 'UNSUPPORTED_SCHEME'],
  ['query', c => { c.snapshot.active!.resource!.query = 'x'; }, 'UNSUPPORTED_SCHEME'],
  ['extension', c => { c.snapshot.active!.resource!.path = '/a.txt'; }, 'UNSUPPORTED_EXTENSION'],
  ['scope', c => { c.inScope = false; }, 'OUT_OF_SCOPE'],
  ['dirty', c => { c.snapshot.active!.dirty = true; c.protection = { attempted: 8 }; }, 'DIRTY'],
  ['diff resource', c => { c.snapshot.diffKeys = new Set([c.snapshot.active!.resource!.key]); c.protection = { manualExempt: true }; }, 'DIFF_RESOURCE'],
  ['selection', c => { c.config.skipNonDefaultSelection = true; c.snapshot.positioned = true; }, 'POSITIONED_SELECTION'],
  ['manual', c => { c.protection = { manualExempt: true, baseline: true }; }, 'MANUAL_EXEMPT'],
  ['failed', c => { c.protection = { failure: 'OPEN_FAILED', attempted: 1 }; }, 'PREVIOUS_FAILURE'],
  ['attempted', c => { c.protection = { attempted: 1 }; }, 'ALREADY_ATTEMPTED'],
  ['baseline', c => { c.protection = { baseline: true }; }, 'STARTUP_BASELINE']
];
for (const [name, mutate, reason] of cases) void test(`ordered eligibility: ${name}`, () => {
  const c = context(); mutate(c); assert.deepEqual(eligibility(c), { allowed: false, reason });
});
void test('matching attempt owner can recheck but another cannot', () => {
  const c = context(); c.protection = { attempted: 7 }; c.owner = 7;
  assert.deepEqual(eligibility(c), { allowed: true });
  c.owner = 8; assert.deepEqual(eligibility(c), { allowed: false, reason: 'ALREADY_ATTEMPTED' });
});
void test('explicit bypasses automation preferences but never safety checks', () => {
  const c = context(); c.explicit = true; c.config.enabled = false; c.paused = 'PAUSED'; c.inScope = false;
  c.protection = { baseline: true, manualExempt: true, attempted: 5, failure: 'OPEN_FAILED' };
  assert.deepEqual(eligibility(c), { allowed: true });
  c.snapshot.active!.dirty = true;
  assert.deepEqual(eligibility(c), { allowed: false, reason: 'DIRTY' });
  c.snapshot.trusted = false;
  assert.deepEqual(eligibility(c), { allowed: false, reason: 'UNTRUSTED' });
});
void test('unsupported hosts block both automatic and explicit preview', () => {
  const c = context(); c.snapshot.supportedHost = false;
  assert.deepEqual(eligibility(c), { allowed: false, reason: 'UNSUPPORTED_HOST' });
  c.explicit = true;
  assert.deepEqual(eligibility(c), { allowed: false, reason: 'UNSUPPORTED_HOST' });
});
void test('session protections survive pause/resume and capacity never evicts', () => {
  const state = new SessionState(2);
  state.mark('a', { manualExempt: true }); state.mark('b', { baseline: true });
  state.paused = 'PAUSED'; state.resume(); assert.equal(state.get('a').manualExempt, true);
  assert.equal(state.mark('c', { attempted: 1 }), false);
  assert.equal(state.paused, 'STATE_CAPACITY'); assert.equal(state.resume(), false);
  assert.equal(state.get('a').manualExempt, true);
  assert.deepEqual(new SessionState().get('a'), {});
});
for (const scheme of ['untitled', 'git', 'vscode-remote', 'http', 'https', 'vscode-notebook-cell', 'vscode-userdata']) {
  void test(`hard scheme protection: ${scheme}`, () => {
    const c = context(); c.explicit = true; c.snapshot.active!.resource!.scheme = scheme;
    assert.deepEqual(eligibility(c), { allowed: false, reason: 'UNSUPPORTED_SCHEME' });
  });
}
