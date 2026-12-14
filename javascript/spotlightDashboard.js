(function () {
    'use strict';

    const api = window.spotlightApi;
    const $ = id => document.getElementById(id);
    const number = value => Number.isFinite(value) ? value.toLocaleString('en-GH') : '—';
    let storeId = null;
    let cursor = null;
    let busy = false;
    let quotaAllowed = false;
    let spotlightSuspended = false;
    let deleting = false;
    let confirming = false;
    let libraryBusy = false;
    let localScope = null;
    let localUrls = [];
    const library = window.spotlightMediaLibrary;
    const composer = window.spotlightComposer.create({
        api,
        onPublished: async (post, localMessage) => {
            await refresh();
            setText('status', 'Advertisement published. ' + (localMessage ? localMessage + ' ' : '') + $('status').textContent);
        }
    });
    function updateCreate() {
        $('create-post').disabled = busy || deleting || confirming || libraryBusy || !storeId || !quotaAllowed;
        for (const button of document.querySelectorAll('[data-local-repost]')) button.disabled = $('create-post').disabled;
        for (const button of document.querySelectorAll('[data-local-remove]')) button.disabled = busy || deleting || confirming || libraryBusy || !localScope;
        setText('create-note', spotlightSuspended ? 'Spotlight publishing suspended' : quotaAllowed ? 'Publish an image or video' : 'Publication currently unavailable');
    }
    $('create-post').addEventListener('click', () => {
        if (!$('create-post').disabled) composer.open(storeId, localScope);
    });

    function setText(id, value) { $(id).textContent = value; }

    function safeMedia(value) {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
        } catch { return null; }
    }

    function clearLibrary() {
        for (const url of localUrls) URL.revokeObjectURL(url);
        localUrls = [];
        $('library-items').replaceChildren();
        setText('library-usage', 'Checking saved media…');
    }

    async function renderLibrary() {
        clearLibrary();
        if (!localScope) {
            setText('library-usage', 'Sign in to your store to view saved media.');
            return;
        }
        try {
            const scope = localScope;
            const records = await library.list(scope);
            if (scope !== localScope) return;
            const bytes = records.reduce((sum, record) => sum + record.size, 0);
            setText('library-usage', `${records.length} / ${library.MAX_ITEMS} saved · ${(bytes / 1048576).toFixed(1)} / ${library.MAX_BYTES / 1048576} MB`);
            if (!records.length) {
                $('library-items').textContent = 'No saved media yet. Your next advertisement can be saved here.';
            }
            for (const record of records) {
                const card = document.createElement('article');
                card.className = 'local-card';
                const media = document.createElement('div');
                media.className = 'local-thumb';
                const video = record.type.startsWith('video/') || /\.(mp4|mov)$/i.test(record.name);
                if (video) {
                    const icon = document.createElement('i');
                    icon.className = 'ri-video-line';
                    icon.setAttribute('aria-hidden', 'true');
                    media.append(icon);
                } else {
                    const url = URL.createObjectURL(record.blob);
                    localUrls.push(url);
                    const image = document.createElement('img');
                    image.src = url;
                    image.loading = 'lazy';
                    image.alt = 'Saved advertisement preview';
                    media.append(image);
                }
                const info = document.createElement('div');
                info.className = 'local-info';
                const title = document.createElement('h3');
                title.textContent = record.caption || record.name;
                const meta = document.createElement('p');
                meta.textContent = `${video ? 'Video' : 'Image'} · ${(record.size / 1048576).toFixed(2)} MB · Saved ${new Date(record.savedAt).toLocaleDateString('en-GH')}`;
                const actions = document.createElement('div');
                actions.className = 'post-actions';
                const repost = document.createElement('button');
                repost.className = 'button primary';
                repost.dataset.localRepost = '';
                repost.textContent = 'Repost';
                repost.addEventListener('click', () => {
                    if (repost.disabled || !localScope || scope !== localScope || composer.isOpen()) return;
                    composer.open(storeId, scope, record);
                });
                const remove = document.createElement('button');
                remove.className = 'button secondary post-delete';
                remove.dataset.localRemove = '';
                remove.textContent = 'Remove copy';
                remove.addEventListener('click', () => removeLocal(record, scope));
                actions.append(repost, remove);
                info.append(title, meta, actions);
                card.append(media, info);
                $('library-items').append(card);
            }
        } catch (error) {
            setText('library-usage', 'Local media library unavailable: ' + error.message);
        }
        updateCreate();
    }

    async function confirmAction(options) {
        if (confirming || composer.isOpen()) return false;
        confirming = true;
        updateCreate();
        try { return await window.spotlightConfirm.ask(options); }
        finally { confirming = false; updateCreate(); }
    }

    async function removeLocal(record, scope) {
        if (busy || deleting || confirming || libraryBusy || !localScope || scope !== localScope || composer.isOpen()) return;
        const confirmed = await confirmAction({
            title: 'Remove saved media?',
            message: 'This removes the browser copy only. Any live advertisement and its statistics stay unchanged. To reuse the media, you will need the original file again.',
            confirmLabel: 'Remove copy'
        });
        if (!confirmed || scope !== localScope) return;
        libraryBusy = true;
        updateCreate();
        try {
            await library.remove(scope, record.id);
            setText('library-status', 'Saved copy removed from this device.');
            await renderLibrary();
        } catch (error) { setText('library-status', 'Unable to remove saved copy: ' + error.message); }
        finally { libraryBusy = false; updateCreate(); }
    }

    function menu(open) {
        $('sidebar').classList.toggle('open', open);
        $('overlay').hidden = !open;
        $('menu').setAttribute('aria-expanded', String(open));
    }
    $('menu').addEventListener('click', () => menu(!$('sidebar').classList.contains('open')));
    $('overlay').addEventListener('click', () => menu(false));
    document.addEventListener('keydown', event => { if (event.key === 'Escape') menu(false); });
    window.matchMedia('(min-width: 900px)').addEventListener('change', event => { if (event.matches) menu(false); });

    function renderQuota(q) {
        spotlightSuspended = q.suspended === true;
        quotaAllowed = q.canPublish === true && !spotlightSuspended;
        setText('plan', `${q.plan} PLAN`);
        setText('remaining', `${number(q.remainingPublications)} of ${number(q.maxPostsPer24Hours)}`);
        setText('active', `${number(q.activePosts)} / ${number(q.maxActivePosts)}`);
        const used = q.maxPostsPer24Hours > 0 ? Math.max(0, Math.min(100, 100 * (1 - q.remainingPublications / q.maxPostsPer24Hours))) : 0;
        $('bar').style.width = `${used}%`;
        $('progress').setAttribute('aria-valuenow', String(Math.round(used)));
        let note = 'You have room to publish another advertisement.';
        if (spotlightSuspended) {
            const until = q.suspendedUntil ? new Date(q.suspendedUntil).toLocaleString('en-GH') : null;
            note = until ? 'Spotlight publishing is suspended until ' + until + '. Your store and existing advertisements are unaffected.' :
                'Spotlight publishing is suspended. Your store and existing advertisements are unaffected. Contact UniVerse support.';
        } else if (q.uploadInProgress) note = 'An upload is currently in progress.';
        else if (!q.canPublish) note = 'Publication is currently unavailable.';
        if (!spotlightSuspended && !q.canPublish && q.nextPublicationSlotAt) note += ` Next publication slot: ${new Date(q.nextPublicationSlotAt).toLocaleString('en-GH')}.`;
        setText('quota-note', note);
    }

    function renderAnalytics(a) {
        setText('totalPosts', number(a.totalPosts));
        for (const key of ['views', 'likes', 'whatsappClicks', 'storeVisits', 'impressions', 'shares', 'productVisits']) {
            setText(key, number(a.stats?.[key]));
        }
    }

    function renderPosts(data, append = false) {
        const root = $('posts');
        if (!append || !root.children.length) root.replaceChildren();
        for (const post of data.posts) {
            if (post.status !== 'active' || Date.parse(post.expiresAt) <= Date.now()) continue;
            const card = document.createElement('article');
            card.className = 'post';
            card.dataset.expires = post.expiresAt;
            const media = document.createElement('div');
            media.className = 'media';
            const url = safeMedia(post.mediaType === 'video' ? post.thumbnailUrl : post.mediaUrl);
            if (url) {
                const img = document.createElement('img');
                img.src = url;
                img.alt = 'Advertisement preview';
                img.loading = 'lazy';
                media.append(img);
            } else {
                const icon = document.createElement('i');
                icon.className = post.mediaType === 'video' ? 'ri-video-line' : 'ri-image-line';
                media.append(icon);
            }
            const info = document.createElement('div');
            info.className = 'post-info';
            const title = document.createElement('h3');
            title.textContent = post.caption || 'Store advertisement';
            const meta = document.createElement('p');
            meta.textContent = `${post.mediaType === 'video' ? 'Video' : 'Image'} · ${post.productId ? 'Product-linked advertisement' : 'General store advertisement'}`;
            const expiry = document.createElement('small');
            expiry.className = 'post-countdown';
            const track = document.createElement('div');
            track.className = 'post-track';
            const fill = document.createElement('div');
            track.append(fill);
            card.dataset.published = post.publishedAt;
            const stats = document.createElement('p');
            stats.textContent = `${number(post.stats?.views)} views · ${number(post.stats?.likes)} likes · ${number(post.stats?.whatsappClicks)} WhatsApp clicks`;
            const actions = document.createElement('div');
            actions.className = 'post-actions';
            const details = document.createElement('details');
            const summary = document.createElement('summary');
            summary.textContent = 'Details';
            const dl = document.createElement('dl');
            for (const [key, label] of Object.entries({impressions:'Impressions', views:'Qualified views', likes:'Likes', shares:'Shares', whatsappClicks:'WhatsApp clicks', storeVisits:'Store visits', productVisits:'Product visits'})) {
                const dt = document.createElement('dt'); dt.textContent = label;
                const dd = document.createElement('dd'); dd.textContent = number(post.stats?.[key]);
                dl.append(dt, dd);
            }
            details.append(summary, dl);
            const remove = document.createElement('button');
            remove.className = 'button secondary post-delete';
            remove.textContent = 'Delete';
            remove.addEventListener('click', () => deletePost(post, remove));
            actions.append(remove);
            const mediaUrl = safeMedia(post.mediaUrl);
            if (mediaUrl) {
                const preview = document.createElement('a');
                preview.className = 'button secondary';
                preview.textContent = 'Preview media';
                preview.href = mediaUrl;
                preview.target = '_blank'; preview.rel = 'noopener noreferrer';
                actions.prepend(preview);
            }
            info.append(title, meta, expiry, track, stats, actions, details);
            card.append(media, info);
            root.append(card);
        }
        updateCountdowns();
        cursor = data.hasMore ? data.nextCursor : null;
        $('more').hidden = !cursor;
        if (!root.children.length) root.textContent = 'No active advertisements yet.';
    }

    function resetData() {
        spotlightSuspended = false;
        quotaAllowed = false;
        updateCreate();
        for (const key of ['remaining','active','totalPosts','views','likes','whatsappClicks','storeVisits','impressions','shares','productVisits']) setText(key, '—');
        setText('plan', 'CURRENT PLAN');
        setText('quota-note', 'Checking availability…');
        $('bar').style.width = '0%';
        $('progress').removeAttribute('aria-valuenow');
        setText('posts', 'Loading advertisements…');
        $('more').hidden = true;
        cursor = null;
    }

    async function refresh() {
        if (busy || deleting || confirming || libraryBusy || composer.isOpen()) return;
        busy = true;
        $('refresh').disabled = true;
        resetData();
        localScope = null;
        clearLibrary();
        setText('library-status', '');
        setText('status', 'Loading Spotlight data…');
        try {
            let user;
            try { user = JSON.parse(localStorage.getItem('user')); } catch { /* invalid session cache */ }
            if (!user?.id) { window.location.href = '/components/login.html'; return; }
            const store = await api.getStore(user.id);
            if (!store?._id) throw new Error('No store found for this account.');
            const [quota, analytics, posts] = await Promise.all([
                api.getQuota(store._id), api.getAnalytics(store._id), api.getPosts(store._id)
            ]);
            // Display store details only after protected requests succeed.
            storeId = store._id;
            localScope = library.scopeFor(user.id, storeId);
            setText('store-name', store.storeName || 'Your store');
            setText('seller-name', store.sellerName || 'Seller dashboard');
            const logo = safeMedia(store.storeLogo);
            $('store-logo').hidden = !logo;
            if (logo) $('store-logo').src = logo;
            renderQuota(quota);
            renderAnalytics(analytics);
            renderPosts(posts);
            await renderLibrary();
            setText('status', `Updated ${new Date().toLocaleTimeString('en-GH')}`);
        } catch (error) {
            storeId = null;
            localScope = null;
            clearLibrary();
            setText('library-usage', 'Store session unavailable.');
            resetData();
            setText('posts', 'Unable to load advertisements.');
            setText('status', error.status === 401 || error.status === 403 ? 'Session unavailable. Please sign in again.' : error.message);
            setText('store-name', 'Store unavailable');
            setText('seller-name', 'Seller dashboard');
            $('store-logo').hidden = true;
        } finally {
            busy = false;
            $('refresh').disabled = false;
            updateCreate();
        }
    }

    // Spotlight feed's Post button can request the existing composer once.
    const composeRequested = new URLSearchParams(location.search).get('compose') === '1';
    if (composeRequested) {
        const url = new URL(location.href);
        url.searchParams.delete('compose');
        history.replaceState(history.state, '', url);
    }

    $('refresh').addEventListener('click', refresh);
    $('more').addEventListener('click', async () => {
        if (busy || deleting || confirming || libraryBusy || composer.isOpen() || !cursor || !storeId) return;
        busy = true;
        updateCreate();
        $('more').disabled = true;
        $('refresh').disabled = true;
        try { renderPosts(await api.getPosts(storeId, cursor), true); }
        catch (error) { setText('status', error.message); }
        finally { busy = false; $('more').disabled = false; $('refresh').disabled = false; updateCreate(); }
    });
    async function deletePost(post, button) {
        if (busy || deleting || confirming || libraryBusy || !storeId || composer.isOpen()) return;
        if (Date.parse(post.expiresAt) <= Date.now()) { await refresh(); return; }
        const confirmed = await confirmAction({
            title: 'Delete this advertisement?',
            message: 'It will disappear from Spotlight. Your publication allowance will not be restored. Statistics and any saved local copy will be retained.',
            confirmLabel: 'Delete advertisement'
        });
        if (!confirmed) return;
        if (Date.parse(post.expiresAt) <= Date.now()) { await refresh(); return; }
        deleting = true;
        button.disabled = true;
        $('refresh').disabled = true;
        updateCreate();
        let message;
        try {
            const result = await api.deletePost(storeId, post.id);
            message = result.post?.cleanupStatus === 'deleted'
                ? 'Advertisement deleted and media cleanup confirmed.'
                : 'Advertisement removed. Media cleanup may still be pending.';
        } catch (error) {
            message = `Deletion not confirmed: ${error.message}. Check the refreshed list before retrying.`;
        } finally {
            deleting = false;
            button.disabled = false;
            $('refresh').disabled = false;
            await refresh();
            setText('status', message + ' ' + $('status').textContent);
        }
    }

    function updateCountdowns() {
        let expired = false;
        for (const card of document.querySelectorAll('.post[data-expires]')) {
            const end = Date.parse(card.dataset.expires);
            const start = Date.parse(card.dataset.published);
            const remaining = Math.max(0, end - Date.now());
            if (!Number.isFinite(remaining)) continue;
            if (!remaining) { card.hidden = true; expired = true; continue; }
            const seconds = Math.ceil(remaining / 1000);
            card.querySelector('.post-countdown').textContent = `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m ${seconds % 60}s remaining`;
            const fraction = end > start ? Math.min(1, remaining / (end - start)) : 0;
            card.querySelector('.post-track > div').style.width = `${fraction * 100}%`;
        }
        return expired;
    }
    window.addEventListener('pagehide', event => {
        if (event.persisted) return;
        // Blob URLs are temporary; IndexedDB records are not.
        for (const url of localUrls) URL.revokeObjectURL(url);
        localUrls = [];
    });
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !composer.isOpen()) refresh(); });
    setInterval(() => {
        if (document.hidden) return;
        if (updateCountdowns() && !busy && !deleting && !composer.isOpen()) refresh();
    }, 1000);
    refresh().then(() => {
        if (!composeRequested || !storeId) return;
        if (!$('create-post').disabled) {
            composer.open(storeId, localScope);
        } else {
            setText('status', 'Publishing is currently unavailable. Check your Spotlight allowance.');
        }
    });
})();
