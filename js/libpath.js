// Where a library scenario lives. A manifest entry normally points at a path under
// library/ on the same site; an entry with `url` (written by web-export.mjs for
// scenarios hosted elsewhere, see library/remote.json) points at its index.json there.

/** URL of a scenario's index.json. */
export const libIndexUrl = (entry) => entry.url || `library/${entry.path}`;

/** Base URL that the index's flop file names are relative to. */
export const libBaseUrl = (entry) => libIndexUrl(entry).replace(/[^/]*$/, '');
