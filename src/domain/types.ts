export const MPE_EXTENSION = 'shd101wyy.markdown-preview-enhanced';
export const MPE_VIEW = 'markdown-preview-enhanced';

export type Phase = 'idle' | 'scheduled' | 'activating' | 'opening' | 'verifying' | 'cleaning' | 'settled' | 'failed' | 'uncertain';
export type Reason = 'DISABLED' | 'PAUSED' | 'UNTRUSTED' | 'UNSUPPORTED_HOST' | 'NOT_TEXT_TAB'
  | 'UNSUPPORTED_SCHEME' | 'UNSUPPORTED_EXTENSION' | 'OUT_OF_SCOPE' | 'INVALID_CONFIG'
  | 'DIRTY' | 'DOCUMENT_UNAVAILABLE' | 'DIFF_RESOURCE' | 'POSITIONED_SELECTION'
  | 'MANUAL_EXEMPT' | 'ALREADY_ATTEMPTED' | 'STARTUP_BASELINE' | 'PREVIOUS_FAILURE'
  | 'STALE_ATTEMPT' | 'BUSY' | 'MPE_MISSING' | 'MPE_ACTIVATE_FAILED' | 'MPE_VIEWTYPE_MISMATCH'
  | 'TARGET_NOT_OBSERVED' | 'OPEN_FAILED' | 'TIMEOUT_UNCERTAIN' | 'CLEANUP_SKIPPED'
  | 'CLOSE_FAILED' | 'STATE_CAPACITY' | 'INVALID_ARGUMENT' | 'DISPOSED';

export interface Resource {
  key: string;
  scheme: string;
  authority: string;
  path: string;
  query: string;
}
export interface TabSnapshot {
  id: number;
  group: number;
  column: number;
  kind: 'text' | 'mpe' | 'diff' | 'other';
  resource?: Resource;
  dirty: boolean;
  preview: boolean;
}
export interface Snapshot {
  trusted: boolean;
  supportedHost: boolean;
  active?: TabSnapshot;
  editorKey?: string;
  editorColumn?: number;
  positioned: boolean;
  tabs: readonly TabSnapshot[];
  groups: readonly number[];
  documents: ReadonlyMap<string, { dirty: boolean; version: number }>;
  diffKeys: ReadonlySet<string>;
}
export interface Config {
  enabled: boolean;
  include: string[];
  exclude: string[];
  additionalRoots: string[];
  skipNonDefaultSelection: boolean;
  previewOnReopen: boolean;
  logLevel: 'off' | 'info' | 'debug';
  valid: boolean;
  errors: string[];
}
export const DEFAULT_CONFIG: Config = {
  enabled: true,
  include: ['**/*.md', '**/*.markdown'],
  exclude: ['**/node_modules/**', '**/.git/**'],
  additionalRoots: [], skipNonDefaultSelection: false, previewOnReopen: true, logLevel: 'info', valid: true, errors: []
};
export interface Protection {
  baseline?: boolean;
  manualExempt?: boolean;
  attempted?: number;
  previewed?: boolean;
  // Only a fully successful conversion permits opt-in retries from a new text tab.
  reopenBlockedTabs?: number[];
  failure?: Reason;
}
export type Decision = { allowed: true } | { allowed: false; reason: Reason };
export interface Attempt {
  id: number;
  source: TabSnapshot & { resource: Resource };
  explicit: boolean;
  generation: number;
  revision: number;
  epoch: number;
  phase: Phase;
  startedAt: number;
  stale: boolean;
  timedOut: boolean;
}
export interface LogEvent {
  attemptId: number | null;
  event: string;
  phase: Phase;
  result?: string;
  reason?: Reason;
  elapsedMs: number;
  resourceKey?: string;
}
export interface Clock {
  now(): number;
  after(ms: number, callback: () => void): { dispose(): void };
}
export const realClock: Clock = {
  now: () => Date.now(),
  after: (ms, callback) => {
    const timer = setTimeout(callback, ms);
    return { dispose: () => clearTimeout(timer) };
  }
};
export interface Host {
  read(): Snapshot;
  activateMpe(): Promise<void>;
  open(tab: TabSnapshot & { resource: Resource }, view: 'mpe' | 'source'): Promise<void>;
  close(tab: TabSnapshot): Promise<boolean>;
  observeTarget(attempt: Attempt): { promise: Promise<boolean>; dispose(): void };
}
export class BridgeError extends Error {
  constructor(readonly reason: Reason) { super(reason); }
}
