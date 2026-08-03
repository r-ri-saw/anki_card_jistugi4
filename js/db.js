// db.js — IndexedDB操作（questions / sr_data / meta の3ストア）
const DB_NAME = 'jitsugi_cards';
const DB_VERSION = 1;

let _db = null;

function openDB() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('questions')) {
        const qs = db.createObjectStore('questions', { keyPath: 'id' });
        qs.createIndex('subject', 'subject', { unique: false });
        qs.createIndex('unit', 'unit', { unique: false });
      }
      if (!db.objectStoreNames.contains('sr_data')) {
        db.createObjectStore('sr_data', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
    };
    req.onsuccess = e => { _db = e.target.result; resolve(_db); };
    req.onerror = e => reject(e.target.error);
  });
}

async function tx(storeName, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(storeName, mode);
    const store = t.objectStore(storeName);
    const req = fn(store);
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = e => reject(e.target.error);
    t.onabort = e => reject(e.target.error);
  });
}

// --- questions ストア ---
export async function saveQuestions(questions) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('questions', 'readwrite');
    const store = t.objectStore('questions');
    store.clear();
    for (const q of questions) store.put(q);
    t.oncomplete = resolve;
    t.onerror = e => reject(e.target.error);
  });
}

export async function getAllQuestions() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('questions', 'readonly');
    const req = t.objectStore('questions').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = e => reject(e.target.error);
  });
}

export async function getQuestionsBySubject(subject) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('questions', 'readonly');
    const idx = t.objectStore('questions').index('subject');
    const req = idx.getAll(subject);
    req.onsuccess = () => resolve(req.result);
    req.onerror = e => reject(e.target.error);
  });
}

// --- sr_data ストア ---
export async function getSR(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('sr_data', 'readonly');
    const req = t.objectStore('sr_data').get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = e => reject(e.target.error);
  });
}

export async function saveSR(srObj) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('sr_data', 'readwrite');
    t.objectStore('sr_data').put(srObj);
    t.oncomplete = resolve;
    t.onerror = e => reject(e.target.error);
  });
}

export async function getAllSR() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('sr_data', 'readonly');
    const req = t.objectStore('sr_data').getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = e => reject(e.target.error);
  });
}

// --- meta ストア ---
export async function getMeta(key) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('meta', 'readonly');
    const req = t.objectStore('meta').get(key);
    req.onsuccess = () => resolve(req.result ? req.result.value : null);
    req.onerror = e => reject(e.target.error);
  });
}

export async function setMeta(key, value) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction('meta', 'readwrite');
    t.objectStore('meta').put({ key, value });
    t.oncomplete = resolve;
    t.onerror = e => reject(e.target.error);
  });
}
