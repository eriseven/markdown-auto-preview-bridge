import { Protection, Reason } from '../domain/types';

export class SessionState {
  private readonly records = new Map<string, Protection>();
  paused: Reason | undefined;
  private capacityReached = false;
  constructor(private readonly capacity = 10_000) {}
  get(key: string): Readonly<Protection> { return this.records.get(key) ?? {}; }
  mark(key: string, update: Protection): boolean {
    if (!this.records.has(key) && this.records.size >= this.capacity) {
      this.capacityReached = true;
      this.paused = 'STATE_CAPACITY';
      return false;
    }
    this.records.set(key, { ...this.records.get(key), ...update });
    return true;
  }
  clear(key: string): void { this.records.delete(key); }
  resume(): boolean {
    if (this.capacityReached) { this.paused = 'STATE_CAPACITY'; return false; }
    this.paused = undefined;
    return true;
  }
  summary(): object {
    const values = [...this.records.values()];
    return { total: values.length, capacity: this.capacity,
      baseline: values.filter(r => r.baseline).length,
      manualExempt: values.filter(r => r.manualExempt).length,
      attempted: values.filter(r => r.attempted !== undefined).length,
      previewed: values.filter(r => r.previewed).length,
      failures: values.filter(r => r.failure).length };
  }
}
