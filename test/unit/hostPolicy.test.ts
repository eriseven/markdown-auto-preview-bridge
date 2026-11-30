import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSupportedHost } from '../../src/services/hostPolicy';

for (const platform of ['win32', 'darwin'] as const) {
  void test(`${platform}: local desktop is supported, web and remote hosts are not`, () => {
    assert.equal(isSupportedHost(platform, true), true);
    assert.equal(isSupportedHost(platform, false), false);
    for (const remote of ['ssh-remote', 'dev-container', 'wsl']) {
      assert.equal(isSupportedHost(platform, true, remote), false);
    }
  });
}
void test('other operating systems remain unsupported', () => {
  assert.equal(isSupportedHost('linux', true), false);
});
