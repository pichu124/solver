// Solution library stored in this browser (IndexedDB).
// Two object stores: "meta" (small records for listing) and "data" (zip bytes).

const DB_NAME = 'gto-solver';
const DB_VERSION = 1;
let dbPromise = null;

function req(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('Trình duyệt không hỗ trợ IndexedDB')); return; }
      const r = indexedDB.open(DB_NAME, DB_VERSION);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('data')) db.createObjectStore('data', { keyPath: 'id' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('Không mở được bộ nhớ trình duyệt'));
      r.onblocked = () => reject(new Error('Bộ nhớ trình duyệt đang bị khoá bởi tab khác'));
    });
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

export async function isAvailable() {
  try { await open(); return true; } catch { return false; }
}

/** All saved entries' metadata, newest first. */
export async function list() {
  const db = await open();
  const items = await req(db.transaction('meta').objectStore('meta').getAll());
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getMeta(id) {
  const db = await open();
  return req(db.transaction('meta').objectStore('meta').get(id));
}

export async function getBytes(id) {
  const db = await open();
  const rec = await req(db.transaction('data').objectStore('data').get(id));
  return rec ? rec.bytes : null;
}

export async function put(meta, bytes) {
  const db = await open();
  const tx = db.transaction(['meta', 'data'], 'readwrite');
  tx.objectStore('meta').put(meta);
  tx.objectStore('data').put({ id: meta.id, bytes });
  await new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Không lưu được (có thể hết dung lượng)'));
  });
}

export async function remove(id) {
  const db = await open();
  const tx = db.transaction(['meta', 'data'], 'readwrite');
  tx.objectStore('meta').delete(id);
  tx.objectStore('data').delete(id);
  await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
}
