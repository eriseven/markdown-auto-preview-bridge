import { Config, Decision, Protection, Reason, Snapshot } from './types';
import { isMarkdown } from '../services/uriPolicy';

export interface EligibilityContext {
  config: Config;
  snapshot: Snapshot;
  paused?: Reason;
  protection: Readonly<Protection>;
  inScope: boolean;
  explicit?: boolean;
  owner?: number;
}
export function eligibility(c: EligibilityContext): Decision {
  const no = (reason: Reason): Decision => ({ allowed: false, reason });
  const { snapshot: s, config, protection: p, explicit } = c;
  if (!explicit && !config.enabled) return no('DISABLED');
  if (!explicit && c.paused) return no('PAUSED');
  if (!s.trusted) return no('UNTRUSTED');
  if (!s.supportedHost) return no('UNSUPPORTED_HOST');
  const tab = s.active;
  if (!tab || (!explicit && tab.kind !== 'text') || (explicit && tab.kind !== 'text' && tab.kind !== 'mpe')) return no('NOT_TEXT_TAB');
  if (tab.kind === 'text' && (s.editorKey !== tab.resource?.key || s.editorColumn !== tab.column)) return no('NOT_TEXT_TAB');
  const resource = tab.resource;
  if (!resource || resource.scheme !== 'file' || resource.query) return no('UNSUPPORTED_SCHEME');
  if (!isMarkdown(resource)) return no('UNSUPPORTED_EXTENSION');
  if (!explicit && !config.valid) return no('INVALID_CONFIG');
  if (!explicit && !c.inScope) return no('OUT_OF_SCOPE');
  const document = s.documents.get(resource.key);
  if (!document) return no('DOCUMENT_UNAVAILABLE');
  if (tab.dirty || document.dirty) return no('DIRTY');
  if (s.diffKeys.has(resource.key)) return no('DIFF_RESOURCE');
  if (!explicit && config.skipNonDefaultSelection && s.positioned) return no('POSITIONED_SELECTION');
  if (!explicit) {
    if (p.manualExempt) return no('MANUAL_EXEMPT');
    if (p.failure) return no('PREVIOUS_FAILURE');
    if (p.attempted !== undefined && p.attempted !== c.owner) return no('ALREADY_ATTEMPTED');
    if (p.baseline) return no('STARTUP_BASELINE');
  }
  return { allowed: true };
}
