import { eligibility } from '../domain/eligibility';
import { expectedTransition, targetObserved } from '../domain/reducer';
import { Attempt, BridgeError, Clock, Config, Decision, Host, LogEvent, Reason, Resource, Snapshot, TabSnapshot, realClock } from '../domain/types';
import { SessionState } from './sessionState';
import { UriPolicy, isMarkdown } from './uriPolicy';

type Source = TabSnapshot & { resource: Resource };
interface Pending { source: Source; generation: number; revision: number; epoch: number }

export class Scheduler {
  private generation = 0;
  private revision = 0;
  private epoch = 0;
  private serial = 0;
  private disposed = false;
  private pending?: Pending;
  private debounce?: { dispose(): void };
  private watchdog?: { dispose(): void };
  private observation?: { dispose(): void };
  private inFlight?: Attempt;
  constructor(
    private readonly host: Host,
    readonly session: SessionState,
    private readonly settings: () => { config: Config; policy: UriPolicy },
    private readonly log: (event: LogEvent) => void,
    private readonly clock: Clock = realClock
  ) {}

  get busy(): boolean { return this.inFlight !== undefined; }
  get current(): Readonly<Attempt> | undefined { return this.inFlight; }

  baseline(): void {
    for (const tab of this.host.read().tabs) {
      if (tab.kind === 'text' && tab.resource && !this.session.mark(tab.resource.key, { baseline: true })) {
        this.emit('capacity', 'STATE_CAPACITY'); break;
      }
    }
  }

  private emit(event: string, reason?: Reason, a = this.inFlight, result?: string): void {
    if (this.disposed) return;
    this.log({ attemptId: a?.id ?? null, event, phase: a?.phase ?? (this.pending ? 'scheduled' : 'idle'),
      reason, result, elapsedMs: a ? this.clock.now() - a.startedAt : 0,
      resourceKey: a?.source.resource.key ?? this.host.read().active?.resource?.key });
  }

  private decision(snapshot: Snapshot, explicit = false, owner?: number): Decision {
    const { config, policy } = this.settings();
    const resource = snapshot.active?.resource;
    return eligibility({ config, snapshot, explicit, owner, paused: this.session.paused,
      protection: resource ? this.session.get(resource.key) : {}, inScope: !!resource && policy.matches(resource) });
  }

  private cancelPending(): void {
    this.debounce?.dispose(); this.debounce = undefined; this.pending = undefined;
  }
  invalidate(): void {
    ++this.generation; ++this.epoch;
    this.cancelPending();
    if (this.inFlight) this.inFlight.stale = true;
    this.observation?.dispose();
  }
  configurationChanged(): void { ++this.revision; this.invalidate(); }

  reconcile(): void {
    if (this.disposed) return;
    const s = this.host.read();
    const a = this.inFlight;
    if (a && !a.stale && !expectedTransition(a, s)) this.invalidate();
    const tab = s.active;
    const resource = tab?.resource;
    if (tab?.kind === 'text' && resource?.scheme === 'file' && isMarkdown(resource)) {
      const protection = this.session.get(resource.key);
      if (tab.dirty || s.documents.get(resource.key)?.dirty) {
        this.session.mark(resource.key, { manualExempt: true });
      } else if (protection.previewed && a?.source.resource.key !== resource.key) {
        if (this.settings().config.previewOnReopen && !a && !protection.manualExempt &&
            !protection.baseline && !protection.failure && protection.reopenBlockedTabs &&
            !protection.reopenBlockedTabs.includes(tab.id)) {
          this.session.mark(resource.key, { attempted: undefined, previewed: false, reopenBlockedTabs: undefined });
          this.emit('reopen-eligible');
        } else {
          this.session.mark(resource.key, { manualExempt: true });
        }
      }
    }
    // Our own text -> custom/undefined-editor events are part of the current operation.
    if (a && !a.stale) return;
    const decision = this.decision(s);
    if (!decision.allowed || !tab || !resource) {
      this.cancelPending();
      if (!decision.allowed) this.emit('skip', decision.reason);
      return;
    }
    if (this.pending?.source.id === tab.id && this.pending.source.group === tab.group &&
        this.pending.source.column === tab.column) return;
    this.cancelPending();
    ++this.generation;
    this.pending = { source: { ...tab, resource }, generation: this.generation, revision: this.revision, epoch: this.epoch };
    this.debounce = this.clock.after(150, () => {
      this.debounce = undefined;
      this.drain();
    });
  }

  documentChanged(key: string): void {
    if (this.disposed) return;
    this.session.mark(key, { manualExempt: true });
    if (this.pending?.source.resource.key === key || this.inFlight?.source.resource.key === key) this.invalidate();
    this.emit('document-change', 'MANUAL_EXEMPT');
  }
  selectionChanged(key: string, userInitiated = true): void {
    if (this.disposed) return;
    if (this.pending?.source.resource.key === key || this.inFlight?.source.resource.key === key) {
      const reschedule = !userInitiated && this.pending?.source.resource.key === key && !this.inFlight;
      this.invalidate();
      this.emit('selection-change', 'STALE_ATTEMPT');
      // Link openers can set the cursor after tab/active-editor events. Recheck all
      // guards before issuing a request; never revive issued or user-cancelled work.
      if (reschedule) this.reconcile();
    }
  }
  pause(): void { this.session.paused = 'PAUSED'; this.invalidate(); this.emit('pause', 'PAUSED'); }
  resume(): Reason | undefined {
    this.invalidate();
    if (this.busy) { this.emit('resume-blocked', 'BUSY'); return 'BUSY'; }
    if (!this.session.resume()) return 'STATE_CAPACITY';
    this.emit('resume');
    return undefined;
  }
  clear(key: string): Reason | undefined {
    if (this.inFlight?.source.resource.key === key) return 'BUSY';
    this.invalidate(); this.session.clear(key); this.emit('clear-protection');
    return undefined;
  }

  async previewNow(): Promise<string> {
    if (this.disposed) return 'DISPOSED';
    if (this.busy) return 'BUSY';
    const snapshot = this.host.read();
    const decision = this.decision(snapshot, true);
    if (!decision.allowed) { this.emit('explicit-skip', decision.reason); return decision.reason; }
    const tab = snapshot.active as Source;
    this.invalidate();
    // Only a validated explicit request clears manual protection; failures keep it intact.
    this.session.mark(tab.resource.key, { manualExempt: false });
    return this.start(tab, true);
  }

  async editSource(): Promise<string> {
    if (this.disposed) return 'DISPOSED';
    const tab = this.host.read().active;
    if (!tab?.resource || !['text', 'mpe'].includes(tab.kind)) return 'NOT_TEXT_TAB';
    if (tab.resource.scheme !== 'file' || tab.resource.query || !isMarkdown(tab.resource)) return 'UNSUPPORTED_SCHEME';
    this.session.mark(tab.resource.key, { manualExempt: true });
    this.invalidate();
    this.emit('edit-exemption', 'MANUAL_EXEMPT');
    // Even explicit opens cannot queue behind an unfinishable operation.
    if (this.busy) return 'BUSY';
    const a = this.makeAttempt({ ...tab, resource: tab.resource }, true);
    this.inFlight = a;
    try {
      await this.guarded(a, 'opening', () => this.host.open(a.source, 'source'));
      return a.timedOut ? 'TIMEOUT_UNCERTAIN' : 'sourceOpened';
    } catch { this.emit('edit-failed', 'OPEN_FAILED', a); return 'OPEN_FAILED'; }
    finally { this.finish(a); }
  }

  private drain(): void {
    if (this.disposed || this.busy || !this.pending) return;
    const p = this.pending; this.pending = undefined;
    const s = this.host.read();
    if (p.generation !== this.generation || p.epoch !== this.epoch || p.revision !== this.revision ||
        s.active?.id !== p.source.id || s.active.group !== p.source.group || s.active.column !== p.source.column) return;
    const decision = this.decision(s);
    if (!decision.allowed) { this.emit('skip', decision.reason); return; }
    void this.start(p.source, false);
  }
  private makeAttempt(source: Source, explicit: boolean): Attempt {
    return { id: ++this.serial, source, explicit, generation: this.generation, revision: this.revision,
      epoch: this.epoch, phase: 'activating', startedAt: this.clock.now(), stale: false, timedOut: false };
  }
  private valid(a: Attempt): boolean {
    return !this.disposed && !a.stale && !a.timedOut && a.revision === this.revision &&
      a.epoch === this.epoch && a.generation === this.generation;
  }
  private preOpen(a: Attempt): boolean {
    const s = this.host.read();
    return this.valid(a) && s.active?.id === a.source.id && s.active.group === a.source.group &&
      s.active.column === a.source.column && s.active.resource?.key === a.source.resource.key &&
      this.decision(s, a.explicit, a.id).allowed;
  }
  private async guarded<T>(a: Attempt, phase: Attempt['phase'], operation: () => Promise<T>): Promise<T> {
    a.phase = phase;
    this.emit('begin', undefined, a);
    this.watchdog = this.clock.after(5000, () => {
      a.timedOut = true; a.stale = true; a.phase = 'uncertain';
      this.session.paused = 'TIMEOUT_UNCERTAIN';
      this.session.mark(a.source.resource.key, { failure: 'TIMEOUT_UNCERTAIN' });
      this.cancelPending();
      this.emit('timeout', 'TIMEOUT_UNCERTAIN', a);
    });
    try { return await operation(); }
    finally { this.watchdog?.dispose(); this.watchdog = undefined; }
  }

  private async start(source: Source, explicit: boolean): Promise<string> {
    const a = this.makeAttempt(source, explicit);
    if (!this.session.mark(source.resource.key, { attempted: a.id })) {
      this.emit('skip', 'STATE_CAPACITY'); return 'STATE_CAPACITY';
    }
    this.inFlight = a;
    let result = 'previewOpenedSourceKept';
    try {
      if (!this.preOpen(a)) { this.emit('cancel', 'STALE_ATTEMPT', a); return 'STALE_ATTEMPT'; }
      await this.guarded(a, 'activating', () => this.host.activateMpe());
      if (!this.preOpen(a)) { this.emit('cancel', 'STALE_ATTEMPT', a); return 'STALE_ATTEMPT'; }
      await this.guarded(a, 'opening', () => this.host.open(source, 'mpe'));
      this.emit('command-fulfilled', undefined, a);
      if (!this.valid(a)) { this.emit('retain-source', 'STALE_ATTEMPT', a, result); return result; }
      a.phase = 'verifying';
      const observation = this.host.observeTarget(a);
      this.observation = observation;
      let observed: boolean;
      try { observed = await observation.promise; }
      finally { observation.dispose(); this.observation = undefined; }
      if (!this.valid(a)) { this.emit('retain-source', 'STALE_ATTEMPT', a, result); return result; }
      if (!observed || !targetObserved(a, this.host.read())) throw new BridgeError('TARGET_NOT_OBSERVED');
      this.session.mark(source.resource.key, { previewed: true });
      this.emit('custom-tab-observed', undefined, a);
      // Snapshot + token + policy check, synchronous right up to the exact Tab close call.
      const s = this.host.read();
      const captured = s.tabs.find(t => t.id === source.id);
      if (!captured && this.canClean(a, s)) result = 'converted';
      else if (captured && this.canClean(a, s)) {
        const closed = await this.guarded(a, 'cleaning', () => this.host.close(source));
        if (closed && this.valid(a)) result = 'converted';
        else this.emit('retain-source', closed ? 'STALE_ATTEMPT' : 'CLOSE_FAILED', a, result);
      } else this.emit('retain-source', 'CLEANUP_SKIPPED', a, result);
      if (result === 'converted' && this.valid(a)) {
        this.session.mark(source.resource.key, { reopenBlockedTabs: [source.id,
          ...s.tabs.filter(t => t.kind === 'text' && t.resource?.key === source.resource.key).map(t => t.id)] });
      }
      a.phase = 'settled';
      this.emit('complete', undefined, a, result);
      return result;
    } catch (error) {
      const reason = error instanceof BridgeError ? error.reason : a.phase === 'activating' ? 'MPE_ACTIVATE_FAILED' : 'OPEN_FAILED';
      if (!this.disposed) this.session.mark(source.resource.key, { failure: a.timedOut ? 'TIMEOUT_UNCERTAIN' : reason });
      a.phase = a.timedOut ? 'uncertain' : 'failed';
      this.emit('failed', reason, a, 'failed');
      return reason;
    } finally { this.finish(a); }
  }

  private canClean(a: Attempt, s: Snapshot): boolean {
    const { config, policy } = this.settings();
    const key = a.source.resource.key;
    const active = s.active;
    const source = s.tabs.find(t => t.id === a.source.id);
    if (!this.valid(a) || !s.trusted || !s.supportedHost || !s.groups.includes(a.source.group) ||
        active?.kind !== 'mpe' || active.resource?.key !== key || active.group !== a.source.group ||
        active.column !== a.source.column || active.dirty || s.diffKeys.has(key) ||
        !s.documents.has(key) || s.documents.get(key)?.dirty || this.session.get(key).manualExempt) return false;
    if (!a.explicit && (!config.enabled || this.session.paused || !policy.matches(a.source.resource))) return false;
    if (!source) return true;
    // An explicit preview on an already-active MPE tab has no source to close.
    return source.kind === 'text' && source.resource?.key === key && source.group === a.source.group &&
      source.column === a.source.column && !source.dirty;
  }
  private finish(a: Attempt): void {
    this.watchdog?.dispose(); this.watchdog = undefined;
    if (this.inFlight === a) this.inFlight = undefined;
    // Only a candidate already observed while busy may run after the slot is released.
    if (!this.disposed && this.pending && !this.debounce) this.drain();
  }
  dispose(): void {
    this.disposed = true; this.invalidate();
    this.watchdog?.dispose(); this.watchdog = undefined;
  }
}
