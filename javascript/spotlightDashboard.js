(function () {
    'use strict';

    const api = window.spotlightApi;
    const $ = id => document.getElementById(id);
    const number = value => Number.isFinite(value) ? value.toLocaleString('en-GH') : '—';
    let storeId = null;
    let cursor = null;
    let busy = false;

    function setText(id, value) { $(id).textContent = value; }

    function safeMedia(value) {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
        } catch { return null; }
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
        setText('plan', `${q.plan} PLAN`);
        setText('remaining', `${number(q.remainingPublications)} of ${number(q.maxPostsPer24Hours)}`);
        setText('active', `${number(q.activePosts)} / ${number(q.maxActivePosts)}`);
        const used = q.maxPostsPer24Hours > 0 ? Math.max(0, Math.min(100, 100 * (1 - q.remainingPublications / q.maxPostsPer24Hours))) : 0;
        $('bar').style.width = `${used}%`;
        $('progress').setAttribute('aria-valuenow', String(Math.round(used)));
        let note = 'You have room to publish another advertisement.';
        if (q.uploadInProgress) note = 'An upload is currently in progress.';
        else if (!q.canPublish) note = 'Publication is currently unavailable.';
        if (!q.canPublish && q.nextPublicationSlotAt) note += ` Next publication slot: ${new Date(q.nextPublicationSlotAt).toLocaleString('en-GH')}.`;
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
        if (!append) root.replaceChildren();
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
            const title = document.createElement('h3');
            title.textContent = post.caption || 'Store advertisement';
            const meta = document.createElement('p');
            meta.textContent = `${post.mediaType === 'video' ? 'Video' : 'Image'} · ${number(post.stats?.views)} views · ${number(post.stats?.likes)} likes`;
            const expiry = document.createElement('small');
            expiry.textContent = `Expires ${new Date(post.expiresAt).toLocaleString('en-GH')}`;
            info.append(title, meta, expiry);
            card.append(media, info);
            root.append(card);
        }
        cursor = data.hasMore ? data.nextCursor : null;
        $('more').hidden = !cursor;
        if (!root.children.length) root.textContent = 'No active advertisements yet.';
    }

    function resetData() {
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
        if (busy) return;
        busy = true;
        $('refresh').disabled = true;
        resetData();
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
            setText('store-name', store.storeName || 'Your store');
            setText('seller-name', store.sellerName || 'Seller dashboard');
            const logo = safeMedia(store.storeLogo);
            $('store-logo').hidden = !logo;
            if (logo) $('store-logo').src = logo;
            renderQuota(quota);
            renderAnalytics(analytics);
            renderPosts(posts);
            setText('status', `Updated ${new Date().toLocaleTimeString('en-GH')}`);
        } catch (error) {
            storeId = null;
            resetData();
            setText('posts', 'Unable to load advertisements.');
            setText('status', error.status === 401 || error.status === 403 ? 'Session unavailable. Please sign in again.' : error.message);
            setText('store-name', 'Store unavailable');
            setText('seller-name', 'Seller dashboard');
            $('store-logo').hidden = true;
        } finally {
            busy = false;
            $('refresh').disabled = false;
        }
    }

    $('refresh').addEventListener('click', refresh);
    $('more').addEventListener('click', async () => {
        if (busy || !cursor || !storeId) return;
        busy = true;
        $('more').disabled = true;
        $('refresh').disabled = true;
        try { renderPosts(await api.getPosts(storeId, cursor), true); }
        catch (error) { setText('status', error.message); }
        finally { busy = false; $('more').disabled = false; $('refresh').disabled = false; }
    });
    // Refresh on returning to the page and when a displayed post expires.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    setInterval(() => {
        if (!document.hidden && [...document.querySelectorAll('.post[data-expires]')].some(el => Date.parse(el.dataset.expires) <= Date.now())) refresh();
    }, 15000);
    refresh();
})();
