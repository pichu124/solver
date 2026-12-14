import test from 'node:test';
import assert from 'node:assert/strict';
import { libIndexUrl, libBaseUrl, libRoot, manifestUrl, fetchManifest, HF_LIBRARY } from '../js/libpath.js';

test('library entries resolve under the Hugging Face dataset or their own url', () => {
  const e = { id: 'srp-btn-bb-100', path: 'srp-btn-bb-100/index.json' };
  assert.equal(manifestUrl(), `${HF_LIBRARY}index.json`);
  assert.equal(libIndexUrl(e), `${HF_LIBRARY}srp-btn-bb-100/index.json`);
  assert.equal(libBaseUrl(e), `${HF_LIBRARY}srp-btn-bb-100/`);
  const remote = { ...e, url: 'https://example.org/data/srp-btn-bb-100/index.json' };
  assert.equal(libIndexUrl(remote), remote.url);
  assert.equal(libBaseUrl(remote), 'https://example.org/data/srp-btn-bb-100/');
});

test('?lib= picks a library on the same site only', () => {
  assert.equal(libRoot('?lib=library/'), 'library/');
  assert.equal(libRoot('?lib=library'), 'library/');
  assert.equal(libIndexUrl({ path: 'a/index.json' }, libRoot('?lib=library')), 'library/a/index.json');
  for (const bad of ['?lib=https://evil.example/', '?lib=//evil.example/', '?lib=../x', '?lib=/abs', '']) {
    assert.equal(libRoot(bad), HF_LIBRARY, bad);
  }
});

test('manifest falls back to library/ on the site', async () => {
  const hf = { scenarios: [{ id: 'a', path: 'a/index.json' }] };
  const site = { scenarios: [{ id: 'a', path: 'a/index.json' }], multiway: [{ id: 'm', path: 'm/index.json' }] };
  const ok = await fetchManifest(async (u) => { assert.equal(u, manifestUrl()); return hf; });
  assert.equal(libIndexUrl(ok.scenarios[0]), `${HF_LIBRARY}a/index.json`);
  const fb = await fetchManifest(async (u) => { if (u === 'library/index.json') return site; throw new Error('404'); });
  assert.equal(libIndexUrl(fb.scenarios[0]), 'library/a/index.json');
  assert.equal(libBaseUrl(fb.multiway[0]), 'library/m/');
});
