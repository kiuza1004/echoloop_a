import type { SavedClip } from '../types';

const DB_NAME = 'cliphear_cam_db';
const DB_VERSION = 1;
const STORE_NAME = 'clips';

function openLibraryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('현재 브라우저에서는 오프라인 저장소(IndexedDB)를 지원하지 않습니다.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('학습 보관함 데이터베이스를 열지 못했습니다.'));
  });
}

export async function listSavedClips(): Promise<SavedClip[]> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      const items = (request.result as SavedClip[]) ?? [];
      items.sort((a, b) => b.createdAt - a.createdAt);
      resolve(items);
    };
    request.onerror = () =>
      reject(request.error ?? new Error('저장된 영상 목록을 불러오지 못했습니다.'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveClipToLibrary(clip: SavedClip): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(clip);

    request.onsuccess = () => resolve();
    request.onerror = () =>
      reject(request.error ?? new Error('영상을 보관함에 저장하지 못했습니다.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteSavedClip(id: string): Promise<void> {
  const db = await openLibraryDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () =>
      reject(request.error ?? new Error('저장된 영상을 삭제하지 못했습니다.'));
    tx.oncomplete = () => db.close();
  });
}
