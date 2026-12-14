(function () {
    'use strict';

    const MAX_ITEMS = 20;
    const MAX_BYTES = 100 * 1024 * 1024;
    const DB_NAME = 'universe-spotlight-media';
    const STORE = 'media';
    let connection;

    function openDatabase() {
        if (connection) return connection;

        connection = new Promise((resolve, reject) => {
            if (!window.indexedDB) {
                reject(new Error('Local media storage is unavailable in this browser.'));
                return;
            }

            const request = indexedDB.open(DB_NAME, 1);
            request.onupgradeneeded = () => {
                const db = request.result;
                const store = db.createObjectStore(STORE, { keyPath: 'id' });
                store.createIndex('scope', 'scope');
            };
            request.onerror = () => reject(request.error);
            request.onblocked = () => reject(new Error('Close other Spotlight tabs and try again.'));
            request.onsuccess = () => {
                const db = request.result;
                db.onversionchange = () => { db.close(); connection = null; };
                resolve(db);
            };
        }).catch(error => {
            connection = null;
            throw error;
        });

        return connection;
    }

    function scopeFor(userId, storeId) {
        if (!userId || !storeId) throw new Error('A verified store session is required.');
        return JSON.stringify([String(userId), String(storeId)]);
    }

    async function list(scope) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readonly');
            const request = tx.objectStore(STORE).index('scope').getAll(scope);
            tx.oncomplete = () => resolve(request.result.sort((a, b) => b.savedAt - a.savedAt));
            tx.onabort = () => reject(tx.error || new Error('Unable to read local media.'));
        });
    }

    async function save(scope, file, caption, productId) {
        if (!(file instanceof Blob) || !file.size || file.size > 10 * 1024 * 1024) {
            throw new Error('Invalid local media file.');
        }

        // Identical media uses one entry per account/store, including manual reposts.
        if (!crypto.subtle) throw new Error('Local saving requires HTTPS or localhost.');
        const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        const id = JSON.stringify([scope, hash]);
        const record = {
            id, scope,
            blob: file.slice(0, file.size, file.type),
            name: file.name || 'advertisement',
            type: file.type || '',
            size: file.size,
            caption: String(caption || '').slice(0, 250),
            productId: productId ? String(productId) : '',
            savedAt: Date.now()
        };

        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            const request = store.index('scope').getAll(scope);
            let failure;
            request.onsuccess = () => {
                const others = request.result.filter(item => item.id !== id);
                const bytes = others.reduce((sum, item) => sum + item.size, 0);
                if (others.length + 1 > MAX_ITEMS || bytes + record.size > MAX_BYTES) {
                    failure = new Error('Local library is full. Remove saved media to free space.');
                    tx.abort();
                    return;
                }
                store.put(record);
            };
            tx.oncomplete = () => resolve(record);
            tx.onabort = () => reject(failure || tx.error || new Error('Unable to save media on this device.'));
        });
    }

    async function remove(scope, id) {
        const db = await openDatabase();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(STORE, 'readwrite');
            const store = tx.objectStore(STORE);
            const request = store.get(id);
            request.onsuccess = () => {
                if (request.result?.scope === scope) store.delete(id);
            };
            tx.oncomplete = () => resolve();
            tx.onabort = () => reject(tx.error || new Error('Unable to remove local media.'));
        });
    }

    function toFile(record) {
        return new File([record.blob], record.name, { type: record.type });
    }

    window.spotlightMediaLibrary = Object.freeze({ scopeFor, list, save, remove, toFile, MAX_ITEMS, MAX_BYTES });
})();
