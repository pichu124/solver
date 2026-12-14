// Where the pre-solved libraries live: the Hugging Face dataset below (layout in
// scripts/hf-library.mjs). Manifest entries give each scenario's index.json path
// relative to it; an entry may also carry an absolute `url`.
// For a library on the same site (e.g. one built locally with build-library-ts.mjs),
// open the app with ?lib=library/ — only same-site relative paths are accepted.

export const HF_LIBRARY = 'https://huggingface.co/datasets/pichu124/solver-library/resolve/main/';

/** Root of the library tree for a page whose query string is `search`. */
export function libRoot(search = typeof location !== 'undefined' ? location.search : '') {
  const v = new URLSearchParams(search).get('lib');
  if (v && /^[\w./-]+$/.test(v) && !v.includes('..') && !v.startsWith('/')) return v.endsWith('/') ? v : `${v}/`;
  return HF_LIBRARY;
}

/** URL of the manifest. */
export const manifestUrl = (root = libRoot()) => `${root}index.json`;

/** URL of a scenario's index.json. */
export const libIndexUrl = (entry, root = libRoot()) => entry.url || `${root}${entry.path}`;

/** Base URL that the index's flop file names are relative to. */
export const libBaseUrl = (entry, root = libRoot()) => libIndexUrl(entry, root).replace(/[^/]*$/, '');

/**
 * Fetch the manifest with `fetchJSON`. If the library root has none (e.g. before the
 * libraries moved to Hugging Face), fall back to library/index.json on this site, its
 * entries then pointing at library/.
 */
export async function fetchManifest(fetchJSON, root = libRoot()) {
  try {
    return await fetchJSON(manifestUrl(root));
  } catch (err) {
    if (root === 'library/') throw err;
    const m = await fetchJSON('library/index.json');
    for (const e of [...(m.scenarios || []), ...(m.multiway || [])]) e.url = e.url || `library/${e.path}`;
    return m;
  }
}
