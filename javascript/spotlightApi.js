(function () {
    'use strict';

    // Change this single value to the hosted API URL before deployment.
    const API = 'https://api.universeweb.co';

    async function request(path, method = 'GET') {
        const response = await fetch(`${API}${path}`, {
            method,
            credentials: 'include',
            cache: 'no-store',
            headers: { Accept: 'application/json' }
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || data.success === false) {
            const error = new Error(data?.message || `Request failed (${response.status}).`);
            error.status = response.status;
            throw error;
        }
        return data;
    }

    const id = encodeURIComponent;
    window.spotlightApi = Object.freeze({
        getProducts: storeId => request(`/api/products/${id(storeId)}`),
        publish: (storeId, form, onProgress) => new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${API}/api/spotlight/posts/${id(storeId)}`);
            xhr.withCredentials = true;
            xhr.timeout = 240000;
            xhr.setRequestHeader('Accept', 'application/json');
            xhr.upload.onprogress = event => onProgress(event.lengthComputable ? Math.round(event.loaded / event.total * 100) : null);
            xhr.onload = () => {
                let data;
                try { data = JSON.parse(xhr.responseText); } catch { /* invalid response */ }
                if (xhr.status === 201 && data?.success && data.post) return resolve(data.post);
                const error = new Error(data?.message || `Publication response unavailable (${xhr.status}). Check your active posts before retrying.`);
                error.status = xhr.status;
                reject(error);
            };
            xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error('Publication result is unknown. Check your active posts before retrying.'));
            xhr.send(form);
        }),
        getStore: userId => request(`/api/stores/${id(userId)}`),
        getQuota: async storeId => (await request(`/api/spotlight/quota/${id(storeId)}`)).quota,
        getAnalytics: async storeId => (await request(`/api/spotlight/manage/${id(storeId)}/analytics`)).analytics,
        deletePost: (storeId, postId) => request(`/api/spotlight/manage/${id(storeId)}/posts/${id(postId)}`, 'DELETE'),
        getPosts: (storeId, cursor) => {
            const query = new URLSearchParams({ status: 'active', limit: '20' });
            if (cursor) query.set('cursor', cursor);
            return request(`/api/spotlight/manage/${id(storeId)}/posts?${query}`);
        }
    });
})();
