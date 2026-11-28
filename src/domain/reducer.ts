import { Attempt, Snapshot } from './types';

// Self-generated focus changes are accepted only inside the captured group/URI.
export function expectedTransition(a: Attempt, s: Snapshot): boolean {
  if (!s.groups.includes(a.source.group)) return false;
  const tab = s.active;
  if (!tab || tab.group !== a.source.group || tab.column !== a.source.column) return false;
  if (tab.id === a.source.id && tab.resource?.key === a.source.resource.key) {
    return a.phase !== 'activating' || (s.editorKey === tab.resource.key && s.editorColumn === tab.column);
  }
  return ['opening', 'verifying', 'cleaning'].includes(a.phase) && tab.kind === 'mpe' &&
    tab.resource?.key === a.source.resource.key;
}

export function targetObserved(a: Attempt, s: Snapshot): boolean {
  return s.groups.includes(a.source.group) && s.tabs.some(t => t.group === a.source.group &&
    t.column === a.source.column && t.kind === 'mpe' && t.resource?.key === a.source.resource.key);
}
