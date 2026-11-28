import * as vscode from 'vscode';
import { Config, DEFAULT_CONFIG, Resource } from '../domain/types';
import { UriPolicy } from '../services/uriPolicy';

export function resourceOf(uri: vscode.Uri): Resource {
  return { key: uri.with({ fragment: '' }).toString(), scheme: uri.scheme,
    authority: uri.authority, path: uri.path, query: uri.query };
}

export function loadConfiguration(): { config: Config; policy: UriPolicy } {
  const settings = vscode.workspace.getConfiguration('mdPreviewBridge');
  const config: Config = { ...DEFAULT_CONFIG, errors: [] };
  for (const key of ['include', 'exclude', 'additionalRoots'] as const) {
    const value = settings.get<unknown>(key, DEFAULT_CONFIG[key]);
    if (Array.isArray(value) && value.every(v => typeof v === 'string' && v.length > 0)) config[key] = value;
    else { config[key] = []; config.errors.push(vscode.l10n.t('{0} must be an array of non-empty strings (an empty array is allowed).', key)); }
  }
  for (const key of ['enabled', 'skipNonDefaultSelection', 'previewOnReopen'] as const) {
    const value = settings.get<unknown>(key, DEFAULT_CONFIG[key]);
    if (typeof value === 'boolean') config[key] = value;
    else config.errors.push(vscode.l10n.t('{0} must be a boolean.', key));
  }
  const logLevel = settings.get<unknown>('logLevel', 'info');
  if (logLevel === 'off' || logLevel === 'info' || logLevel === 'debug') config.logLevel = logLevel;
  else config.errors.push(vscode.l10n.t('logLevel must be off, info or debug.'));
  const roots = (vscode.workspace.workspaceFolders ?? []).map(f => resourceOf(f.uri));
  for (const input of config.additionalRoots) {
    try {
      const uri = vscode.Uri.parse(input, true);
      // On Windows only absolute drive paths or absolute UNC share paths are local roots.
      if (!/^file:\/\//i.test(input) || uri.scheme !== 'file' || uri.query || uri.fragment ||
          (uri.authority ? !/^\/[^/]+/.test(uri.path) : !/^\/[a-zA-Z]:\//.test(uri.path)) ||
          uri.path.split('/').some(p => p === '.' || p === '..') || /%(?![\da-fA-F]{2})/.test(input)) throw new Error();
      roots.push(resourceOf(uri));
    } catch { config.errors.push(vscode.l10n.t('additionalRoots contains an invalid absolute local folder URI.')); }
  }
  config.valid = config.errors.length === 0;
  const policy = new UriPolicy(config, roots);
  config.errors.push(...policy.errors.map(error => vscode.l10n.t(error)));
  config.valid = config.errors.length === 0;
  return { config, policy };
}
