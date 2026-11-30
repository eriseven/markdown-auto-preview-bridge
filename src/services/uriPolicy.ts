import picomatch from 'picomatch';
import { Config, Resource } from '../domain/types';

export function isMarkdown(resource: Resource): boolean {
  return /\.(md|markdown)$/i.test(resource.path);
}

export function isAbsoluteLocalRoot(resource: Resource, platform: NodeJS.Platform): boolean {
  if (resource.scheme !== 'file' || resource.query || resource.path.split('/').some(p => p === '.' || p === '..')) return false;
  // Windows accepts drive roots and UNC shares; macOS uses absolute POSIX paths.
  if (platform === 'win32') return resource.authority ? /^\/[^/]+/.test(resource.path) : /^\/[a-zA-Z]:\//.test(resource.path);
  return resource.authority === '' && resource.path.startsWith('/');
}

// Uri.toString normalizes Windows drive letters, but Uri.path may retain their input case.
// Normalize just that platform component, never case-fold directory/file names.
function matchPath(path: string): string {
  return path.replace(/^\/[A-Z]:/, drive => drive.toLowerCase());
}

// Resource paths come decoded from Uri.path, never from string concatenation or fsPath.
export class UriPolicy {
  readonly errors: string[] = [];
  private include: (path: string) => boolean = () => false;
  private exclude: (path: string) => boolean = () => true;
  private roots: Resource[];
  constructor(readonly config: Config, roots: Resource[]) {
    this.roots = roots.filter(r => r.scheme === 'file' && !r.query)
      .map(r => ({ ...r, path: matchPath(r.path).replace(/\/+$/, '') || '/' }))
      .sort((a, b) => b.path.length - a.path.length);
    try {
      const options = { dot: true, windows: false, strictBrackets: true, nonegate: true };
      this.include = config.include.length ? picomatch(config.include, options) : () => false;
      this.exclude = config.exclude.length ? picomatch(config.exclude, options) : () => false;
    } catch {
      this.errors.push('include/exclude contains an invalid glob pattern.');
    }
  }
  matches(resource: Resource): boolean {
    if (!this.config.valid || this.errors.length || resource.scheme !== 'file' || resource.query) return false;
    const path = matchPath(resource.path);
    const root = this.roots.find(r => r.authority === resource.authority &&
      path.startsWith(r.path === '/' ? '/' : `${r.path}/`));
    if (!root) return false;
    const relative = path.slice(root.path === '/' ? 1 : root.path.length + 1);
    return !this.exclude(relative) && this.include(relative);
  }
  summary(debug: boolean): object {
    return { rootCount: this.roots.length, roots: debug ? this.roots.map(r => r.key) : undefined,
      errors: this.errors, caseSensitiveGlobs: true };
  }
}
