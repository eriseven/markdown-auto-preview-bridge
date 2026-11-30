export function isSupportedHost(platform: NodeJS.Platform, desktop: boolean, remoteName?: string): boolean {
  return (platform === 'win32' || platform === 'darwin') && desktop && !remoteName;
}
