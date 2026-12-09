import test from 'node:test';
import assert from 'node:assert/strict';
import { libIndexUrl, libBaseUrl } from '../js/libpath.js';

test('library entries resolve on the site or at their remote url', () => {
  const local = { id: 'srp-btn-bb-100', path: 'srp-btn-bb-100/index.json' };
  assert.equal(libIndexUrl(local), 'library/srp-btn-bb-100/index.json');
  assert.equal(libBaseUrl(local), 'library/srp-btn-bb-100/');
  const remote = { ...local, url: 'https://example.org/data/srp-btn-bb-100/index.json' };
  assert.equal(libIndexUrl(remote), remote.url);
  assert.equal(libBaseUrl(remote), 'https://example.org/data/srp-btn-bb-100/');
});
