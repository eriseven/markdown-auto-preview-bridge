import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Attempt, Clock, DEFAULT_CONFIG, Host, LogEvent, Resource, Snapshot, TabSnapshot } from '../../src/domain/types';
import { Scheduler } from '../../src/services/scheduler';
import { SessionState } from '../../src/services/sessionState';
import { UriPolicy } from '../../src/services/uriPolicy';
import { targetObserved } from '../../src/domain/reducer';

class FakeClock implements Clock {
  time = 0; serial = 0;
  tasks = new Map<number, { at: number; fn: () => void }>();
  now(): number { return this.time; }
  after(ms: number, fn: () => void): { dispose(): void } {
    const id = ++this.serial; this.tasks.set(id, { at: this.time + ms, fn });
    return { dispose: () => { this.tasks.delete(id); } };
  }
  tick(ms: number): void {
    const end = this.time + ms;
    for (;;) {
      const next = [...this.tasks].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > end) break;
      this.time = next[1].at; this.tasks.delete(next[0]); next[1].fn();
    }
    this.time = end;
  }
}
function deferred<T>() {
  let resolve!: (v: T) => void; let reject!: (e: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await Promise.resolve(); }
function fixture() {
  const clock = new FakeClock(); const logs: LogEvent[] = []; const state = new SessionState();
  const config = { ...DEFAULT_CONFIG };
  const root: Resource = { key: 'file:///C:/test', path: '/C:/test', scheme: 'file', query: '', authority: '' };
  const make = (name: string, id: number): TabSnapshot & { resource: Resource } => ({ id, group: 1, column: 1,
    kind: 'text', preview: false, dirty: false, resource: { ...root, key: `${root.key}/outputs/${name}.md`, path: `${root.path}/outputs/${name}.md` } });
  const a = make('a', 1); const b = make('b', 2);
  let s: Snapshot = { trusted: true, supportedHost: true, active: a, editorKey: a.resource.key, editorColumn: 1,
    positioned: false, groups: [1], tabs: [a, b], documents: new Map([a, b].map(t => [t.resource.key, { dirty: false, version: 1 }])), diffKeys: new Set() };
  let activateCount = 0; let openCount = 0; const closes: number[] = [];
  let activate: () => Promise<void> = () => Promise.resolve();
  let open: (tab: TabSnapshot & { resource: Resource }) => Promise<void> = async tab => {
    const target = { ...tab, id: tab.id + 10, kind: 'mpe' as const };
    s = { ...s, active: target, editorKey: undefined, tabs: [...s.tabs, target] };
    scheduler.reconcile();
  };
  const host: Host = {
    read: () => s,
    activateMpe: () => { activateCount++; return activate(); },
    open: tab => { openCount++; return open(tab); },
    close: tab => { closes.push(tab.id); s = { ...s, tabs: s.tabs.filter(t => t.id !== tab.id) }; return Promise.resolve(true); },
    observeTarget: (attempt: Attempt) => ({ promise: Promise.resolve(targetObserved(attempt, s)), dispose() {} })
  };
  const scheduler = new Scheduler(host, state, () => ({ config, policy: new UriPolicy(config, [root]) }), e => logs.push(e), clock);
  return { scheduler, clock, state, logs, a, b, host, config, closes,
    get activations() { return activateCount; }, get opens() { return openCount; },
    get snapshot() { return s; },
    change: (patch: Partial<Snapshot>) => { s = { ...s, ...patch }; },
    focus: (tab: typeof a) => { s = { ...s, active: tab, editorKey: tab.resource.key, editorColumn: tab.column }; scheduler.reconcile(); },
    setActivate: (fn: typeof activate) => { activate = fn; }, setOpen: (fn: typeof open) => { open = fn; }
  };
}

void test('100 events + self events issue one request and close only captured source', async () => {
  const f = fixture(); for (let i = 0; i < 100; i++) f.scheduler.reconcile();
  f.clock.tick(150); await flush();
  assert.equal(f.opens, 1); assert.deepEqual(f.closes, [1]); assert.equal(f.scheduler.busy, false);
  f.focus(f.a); f.clock.tick(1000); await flush();
  assert.equal(f.opens, 1); assert.equal(f.state.get(f.a.resource.key).manualExempt, true);
  assert.equal(f.clock.tasks.size, 0);
});
void test('opt-in repeatedly converts new clean source tabs after an unrelated JSON tab', async () => {
  const f = fixture(); f.config.previewOnReopen = true;
  f.focus(f.a); f.clock.tick(150); await flush();
  const json = { ...f.b, resource: { ...f.b.resource, path: '/C:/test/config.json', key: 'file:///C:/test/config.json' } };
  f.focus(json); f.clock.tick(500); await flush(); assert.equal(f.opens, 1);
  for (const id of [101, 102, 103]) {
    const reopened = { ...f.a, id };
    f.change({ tabs: [...f.snapshot.tabs, reopened] }); f.focus(reopened);
    for (let i = 0; i < 20; i++) f.scheduler.reconcile();
    f.clock.tick(150); await flush();
  }
  assert.equal(f.opens, 4); assert.deepEqual(f.closes, [1, 101, 102, 103]);
});
for (const protection of ['manual', 'edited', 'baseline', 'failure', 'dirty', 'diff'] as const) {
  void test(`reopen opt-in retains ${protection} protection`, async () => {
    const f = fixture(); f.config.previewOnReopen = true;
    f.focus(f.a); f.clock.tick(150); await flush();
    if (protection === 'manual') f.state.mark(f.a.resource.key, { manualExempt: true });
    if (protection === 'edited') f.scheduler.documentChanged(f.a.resource.key);
    if (protection === 'baseline') f.state.mark(f.a.resource.key, { baseline: true });
    if (protection === 'failure') f.state.mark(f.a.resource.key, { failure: 'OPEN_FAILED' });
    const reopened = { ...f.a, id: 101, dirty: protection === 'dirty' };
    if (protection === 'diff') f.change({ diffKeys: new Set([f.a.resource.key]) });
    f.change({ tabs: [...f.snapshot.tabs, reopened] }); f.focus(reopened); f.clock.tick(500); await flush();
    assert.equal(f.opens, 1); assert.deepEqual(f.closes, [1]);
  });
}
void test('reopen opt-in does not retry a source kept by failed cleanup', async () => {
  const f = fixture(); f.config.previewOnReopen = true; f.host.close = () => Promise.resolve(false);
  f.focus(f.a); f.clock.tick(150); await flush();
  const reopened = { ...f.a, id: 101 };
  f.change({ tabs: [...f.snapshot.tabs, reopened] }); f.focus(reopened); f.clock.tick(500); await flush();
  assert.equal(f.opens, 1);
});
void test('reopen opt-in preserves pre-existing split source tabs', async () => {
  const f = fixture(); f.config.previewOnReopen = true;
  const split = { ...f.a, id: 101, group: 2, column: 2 };
  f.change({ groups: [1, 2], tabs: [...f.snapshot.tabs, split] });
  f.focus(f.a); f.clock.tick(150); await flush();
  f.focus(split); f.clock.tick(500); await flush();
  assert.equal(f.opens, 1); assert.deepEqual(f.closes, [1]);
});
void test('A -> B -> A during activation makes the old attempt permanently stale', async () => {
  const f = fixture(); const d = deferred<void>(); f.setActivate(() => d.promise);
  f.focus(f.a); f.clock.tick(150); f.focus(f.b); f.focus(f.a); d.resolve(); await flush();
  f.clock.tick(500); await flush(); assert.equal(f.opens, 0); assert.deepEqual(f.closes, []);
});
void test('latest eligible B waits for A slot, then executes once', async () => {
  const f = fixture(); const d = deferred<void>(); f.setActivate(() => d.promise);
  f.focus(f.a); f.clock.tick(150); f.focus(f.b); f.clock.tick(150);
  assert.equal(f.activations, 1); f.setActivate(() => Promise.resolve()); d.resolve(); await flush();
  assert.equal(f.opens, 1); assert.deepEqual(f.closes, [2]);
});
for (const stage of ['activate', 'open'] as const) for (const outcome of ['fulfill', 'reject'] as const) {
  void test(`${stage} timeout + late ${outcome}: slot retained, resume/explicit blocked, no cleanup`, async () => {
    const f = fixture(); const d = deferred<void>();
    if (stage === 'activate') f.setActivate(() => d.promise); else f.setOpen(() => d.promise);
    f.focus(f.a); f.clock.tick(150); await flush(); f.clock.tick(5000);
    assert.equal(f.scheduler.busy, true); assert.equal(f.state.paused, 'TIMEOUT_UNCERTAIN');
    f.focus(f.b); f.clock.tick(1000);
    assert.equal(await f.scheduler.previewNow(), 'BUSY'); assert.equal(f.scheduler.resume(), 'BUSY');
    assert.equal(f.scheduler.clear(f.a.resource.key), 'BUSY');
    if (outcome === 'fulfill') d.resolve(); else d.reject(new Error('late'));
    await flush(); assert.equal(f.scheduler.busy, false); assert.deepEqual(f.closes, []);
    assert.equal(f.state.paused, 'TIMEOUT_UNCERTAIN');
    f.scheduler.resume(); assert.equal(f.state.get(f.a.resource.key).attempted, 1);
    assert.equal(f.clock.tasks.size, 0);
  });
}
for (const action of ['pause', 'config', 'edit', 'selection', 'dispose'] as const) void test(`${action} during await prevents open and cleanup`, async () => {
  const f = fixture(); const d = deferred<void>(); f.setActivate(() => d.promise);
  f.focus(f.a); f.clock.tick(150);
  if (action === 'pause') f.scheduler.pause();
  if (action === 'config') f.scheduler.configurationChanged();
  if (action === 'edit') f.scheduler.documentChanged(f.a.resource.key);
  if (action === 'selection') f.scheduler.selectionChanged(f.a.resource.key);
  if (action === 'dispose') f.scheduler.dispose();
  d.resolve(); await flush(); assert.equal(f.opens, 0); assert.deepEqual(f.closes, []);
  assert.equal(f.clock.tasks.size, 0);
});
void test('dirty during debounce becomes permanent exemption after saving', async () => {
  const f = fixture(); f.focus(f.a); f.scheduler.documentChanged(f.a.resource.key);
  f.clock.tick(500); await flush(); f.focus(f.b); f.focus(f.a); f.clock.tick(500); await flush();
  assert.equal(f.opens, 0); assert.equal(f.state.get(f.a.resource.key).manualExempt, true);
});
void test('pause cancels pending; resume and clear never preview current tab', async () => {
  const f = fixture(); f.focus(f.a); f.scheduler.pause(); f.scheduler.resume(); f.scheduler.clear(f.a.resource.key);
  f.clock.tick(1000); await flush(); assert.equal(f.opens, 0);
});
void test('programmatic default cursor after link open restarts debounce and converts once', async () => {
  const f = fixture(); f.focus(f.a); f.clock.tick(100);
  f.scheduler.selectionChanged(f.a.resource.key, false);
  f.clock.tick(50); await flush(); assert.equal(f.activations, 0);
  f.clock.tick(100); await flush(); assert.equal(f.opens, 1); assert.deepEqual(f.closes, [1]);
});
for (const skip of [true, false]) void test(`programmatic positioned cursor honors skipNonDefaultSelection=${skip}`, async () => {
  const f = fixture(); f.config.skipNonDefaultSelection = skip; f.focus(f.a);
  f.change({ positioned: true }); f.scheduler.selectionChanged(f.a.resource.key, false);
  f.clock.tick(500); await flush(); assert.equal(f.opens, skip ? 0 : 1);
  if (skip) { assert.deepEqual(f.closes, []); assert.ok(f.logs.some(e => e.reason === 'POSITIONED_SELECTION')); }
});
void test('user cursor change during debounce cancels without restarting', async () => {
  const f = fixture(); f.focus(f.a); f.scheduler.selectionChanged(f.a.resource.key, true);
  f.clock.tick(500); await flush(); assert.equal(f.opens, 0); assert.deepEqual(f.closes, []);
});
void test('programmatic cursor change cannot revive an issued operation', async () => {
  const f = fixture(); const d = deferred<void>(); f.setActivate(() => d.promise);
  f.focus(f.a); f.clock.tick(150); f.scheduler.selectionChanged(f.a.resource.key, false);
  d.resolve(); await flush(); f.clock.tick(500); await flush();
  assert.equal(f.activations, 1); assert.equal(f.opens, 0); assert.deepEqual(f.closes, []);
});
void test('failed explicit dirty check preserves exemption; valid explicit bypasses baseline', async () => {
  const f = fixture(); f.state.mark(f.a.resource.key, { baseline: true, manualExempt: true });
  f.a.dirty = true; assert.equal(await f.scheduler.previewNow(), 'DIRTY');
  assert.equal(f.state.get(f.a.resource.key).manualExempt, true);
  f.a.dirty = false; assert.equal(await f.scheduler.previewNow(), 'converted'); assert.equal(f.opens, 1);
});
void test('edit command writes exemption before await and failure retains it', async () => {
  const f = fixture(); f.setOpen(() => Promise.reject(new Error('fail')));
  const task = f.scheduler.editSource(); assert.equal(f.state.get(f.a.resource.key).manualExempt, true);
  assert.equal(await task, 'OPEN_FAILED'); assert.equal(f.state.get(f.a.resource.key).manualExempt, true);
});
void test('no observed target means no close, failure is protected against focus retry', async () => {
  const f = fixture(); f.setOpen(() => Promise.resolve()); f.focus(f.a); f.clock.tick(150); await flush();
  assert.deepEqual(f.closes, []); assert.equal(f.state.get(f.a.resource.key).failure, 'TARGET_NOT_OBSERVED');
  f.focus(f.b); f.focus(f.a); f.clock.tick(500); await flush(); assert.equal(f.opens, 1);
});
for (const change of ['dirty', 'diff', 'move', 'wrong-target', 'other-focus'] as const) void test(`post-open ${change} cannot close source`, async () => {
  const f = fixture();
  f.setOpen(async tab => {
    const target = { ...tab, id: 10, kind: 'mpe' as const };
    f.change({ active: target, editorKey: undefined, tabs: [...f.snapshot.tabs, target] });
    if (change === 'dirty') f.a.dirty = true;
    if (change === 'diff') f.change({ diffKeys: new Set([tab.resource.key]) });
    if (change === 'move') f.a.group = 2;
    if (change === 'wrong-target') target.resource = f.b.resource;
    if (change === 'other-focus') f.focus(f.b);
  });
  f.focus(f.a); f.clock.tick(150); await flush(); assert.deepEqual(f.closes, []);
});
void test('source replaced by host is success without extra close', async () => {
  const f = fixture(); f.setOpen(async tab => {
    const target = { ...tab, id: 10, kind: 'mpe' as const };
    f.change({ active: target, editorKey: undefined, tabs: [f.b, target] }); f.scheduler.reconcile();
  });
  f.focus(f.a); f.clock.tick(150); await flush(); assert.deepEqual(f.closes, []);
  assert.equal(f.logs.find(l => l.event === 'complete')?.result, 'converted');
});
void test('never-settling activation holds one slot through 100 explicit requests and dispose', async () => {
  const f = fixture(); f.setActivate(() => new Promise(() => undefined));
  f.focus(f.a); f.clock.tick(150); f.clock.tick(5000);
  for (let i = 0; i < 100; i++) {
    f.focus(f.b); assert.equal(await f.scheduler.previewNow(), 'BUSY'); f.scheduler.resume();
  }
  assert.equal(f.activations, 1); assert.equal(f.opens, 0); assert.equal(f.clock.tasks.size, 0);
  f.scheduler.dispose(); assert.equal(f.clock.tasks.size, 0);
});
void test('startup baseline survives document/tab disappearance and resume', async () => {
  const f = fixture(); f.scheduler.baseline();
  f.change({ tabs: [], active: undefined, editorKey: undefined }); f.scheduler.reconcile();
  f.change({ tabs: [f.a] }); f.focus(f.a); f.scheduler.pause(); f.scheduler.resume();
  f.focus(f.a); f.clock.tick(500); await flush(); assert.equal(f.opens, 0);
  assert.equal(await f.scheduler.previewNow(), 'converted');
});
void test('close false and rejected close keep the source and never retry', async () => {
  for (const rejected of [false, true]) {
    const f = fixture(); let calls = 0;
    f.host.close = () => { calls++; return rejected ? Promise.reject(new Error('close failed')) : Promise.resolve(false); };
    f.focus(f.a); f.clock.tick(150); await flush();
    assert.equal(calls, 1); assert.ok(f.snapshot.tabs.some(t => t.id === f.a.id));
    if (!rejected) assert.equal(f.logs.find(e => e.event === 'complete')?.result, 'previewOpenedSourceKept');
    f.focus(f.a); f.clock.tick(500); await flush(); assert.equal(calls, 1);
  }
});
