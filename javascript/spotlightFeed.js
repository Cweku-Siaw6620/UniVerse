(function () {
    'use strict';

    // Local testing. Change to https://api.universeweb.co before deployment.
    const API = 'https://api.universeweb.co';
    const PAGE_SIZE = 8;
    const VIEW_MS = 3000;
    const MIN_RATIO = 0.5;
    const $ = id => document.getElementById(id);
    const feed = $('feed');
    const cards = new Map();
    let cursor = null;
    let hasMore = true;
    let loading = false;
    let generation = 0;
    let active = null;
    let viewTimer = null;
    let toastTimer = null;
    let scrollFrame = 0;
    let soundEnabled = false;
    let pageError = false;
    let navigationBusy = false;

    const paths = {
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
        store: '<path d="M3 9l2-5h14l2 5M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 15v6h14v-6M9 9h6M9 21v-5h6v5"/>',
        bag: '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
        user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        spotlight: '<path d="m8 4 12 8-12 8z"/><path d="M3 8v8"/>',
        heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
        whatsapp: '<path d="M20.5 11.8a8.5 8.5 0 0 1-12.6 7.5L3 21l1.6-4.8A8.5 8.5 0 1 1 20.5 11.8Z"/><path d="M9 7.7c-.3-.7-.6-.7-1-.7-.8 0-1.4.8-1.4 1.9 0 2.5 4 6.4 6.8 6.7 1.1.1 2.1-.5 2.2-1.3l.1-.7-2.7-1.2-.9 1.1c-1.5-.6-2.4-1.5-3-2.9l1-1z" stroke-width="1" fill="currentColor"/>',
        share: '<path d="M13 4v5C6 9 3 13 3 20c3-4 6-6 10-6v6l9-8z"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 8a7 7 0 0 1 12-3L20 12M4 12l2.5 7a7 7 0 0 0 12-3"/>',
        up: '<path d="m6 15 6-6 6 6"/>',
        down: '<path d="m6 9 6 6 6-6"/>',
        close: '<path d="m6 6 12 12M6 18 18 6"/>',
        play: '<path d="m8 5 12 7-12 7z"/>',
        pause: '<path d="M9 5v14M15 5v14"/>',
        mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>',
        sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
        alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 4h.01"/>'
    };

    function icon(name) {
        const span = document.createElement('span');
        span.setAttribute('aria-hidden', 'true');
        span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (paths[name] || '') + '</svg>';
        return span;
    }
    document.querySelectorAll('[data-icon]').forEach(el => el.append(icon(el.dataset.icon)));

    function node(tag, className, content) {
        const element = document.createElement(tag);
        if (className) element.className = className;
        if (content !== undefined) element.textContent = content;
        return element;
    }

    function mediaUrl(value) {
        try {
            const url = new URL(value);
            return url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost') ? url.href : null;
        } catch { return null; }
    }

    function storeLink(store) {
        return store?.slug ? '/components/displayStore.html?slug=' + encodeURIComponent(store.slug) : '/stores.html';
    }

    function productLink(post) {
        return '/components/productDetail.html?id=' + encodeURIComponent(post.productId);
    }

    function shareLink(post) {
        // Keep the existing API configuration. Local tests continue through
        // localhost; a clean public domain is enabled only after its rewrite.
        const local = ['localhost', '127.0.0.1', '[::1]']
            .includes(location.hostname);
        const preferred = document.querySelector(
            'meta[name="uv-spotlight-share-base"]'
        )?.content;
        const base = !local && preferred ? preferred : API;

        return new URL(
            '/spotlight/' + encodeURIComponent(post.id),
            base
        ).href;
    }


    function getVisitor() {
        try {
            const existing = localStorage.getItem('spotlightVisitorId');
            if (/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(existing || '')) return existing;
        } catch { /* blocked browser storage */ }
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
        const id = hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
        try { localStorage.setItem('spotlightVisitorId', id); } catch { /* retain for this page only */ }
        return id;
    }
    const visitorId = getVisitor();

    async function request(path, options = {}) {
        const response = await fetch(API + path, {
            credentials: 'include',
            cache: 'no-store',
            ...options,
            headers: { Accept: 'application/json', ...(options.headers || {}) }
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data || data.success === false) {
            const error = new Error(data?.message || 'Unable to connect. Please try again.');
            error.status = response.status;
            error.data = data;
            throw error;
        }
        return data;
    }

    const postPath = id => '/api/spotlight/posts/' + encodeURIComponent(id);
    function engage(post, type, extra = {}) {
        return request(postPath(post.id) + '/engagement', {
            method: 'POST',
            keepalive: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type, visitorId, ...extra })
        });
    }

    function track(post, type) {
        // Analytics must never prevent a customer from following a link.
        engage(post, type).catch(() => {});
    }

    function toast(message) {
        clearTimeout(toastTimer);
        $('toast').textContent = message;
        $('toast').hidden = false;
        toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3400);
    }

    function showNotice(title, message, actions = [], extra) {
        $('notice-title').textContent = title;
        $('notice-message').textContent = message;
        $('notice-extra').replaceChildren();
        if (extra) $('notice-extra').append(extra);
        const buttons = $('notice-actions');
        buttons.replaceChildren();
        for (const item of actions) {
            const button = node(item.href ? 'a' : 'button', item.primary ? 'primary' : 'secondary', item.label);
            if (item.href) button.href = item.href;
            else button.addEventListener('click', item.run || (() => $('notice').close()));
            buttons.append(button);
        }
        if (!$('notice').open) $('notice').showModal();
        clearViewTimer();
        pauseInactive();
    }
    $('notice-close').addEventListener('click', () => $('notice').close());
    $('notice').addEventListener('close', () => scheduleUpdate());

    function signIn() {
        showNotice('Sign in to continue', 'A UniVerse account is required for this action. You can still browse Spotlight without signing in.', [
            { label: 'Not now' }, { label: 'Sign in', href: '/components/login.html', primary: true }
        ]);
    }

    function getWhatsAppNumber(value) {
        const phone = String(value || '').replace(/\D/g, '');
        if (/^0\d{9}$/.test(phone)) return '233' + phone.slice(1);
        if (/^233\d{9}$/.test(phone)) return phone;
        if (/^\d{9}$/.test(phone)) return '233' + phone;
        return null;
    }

    function makeAction(name, label, href) {
        const button = node(href ? 'a' : 'button', 'action');
        if (href) button.href = href;
        button.setAttribute('aria-label', label);
        button.append(icon(name), node('span', 'action-label', label));
        return button;
    }

    function remaining(post) {
        const mins = Math.max(0, Math.ceil((Date.parse(post.expiresAt) - Date.now()) / 60000));
        return mins >= 60 ? Math.ceil(mins / 60) + 'h left' : mins + 'm left';
    }

    function updateLike(card) {
        card.like.classList.toggle('liked', !!card.post.likedByMe);
        card.like.setAttribute('aria-pressed', String(!!card.post.likedByMe));
        card.like.setAttribute('aria-label', card.post.likedByMe ? 'Unlike advertisement' : 'Like advertisement');
        card.like.querySelector('.action-label').textContent = Number(card.post.stats?.likes || 0).toLocaleString('en-GH');
    }

    async function toggleLike(card) {
        if (card.like.disabled) return;
        card.like.disabled = true;
        try {
            const result = card.post.likedByMe
                ? await request(postPath(card.post.id) + '/like', { method: 'DELETE' })
                : await engage(card.post, 'like');
            card.post.likedByMe = result.likedByMe;
            card.post.stats.likes = result.stats.likes;
            updateLike(card);
        } catch (error) {
            if (error.status === 401) signIn();
            else toast(error.message);
        } finally { card.like.disabled = false; }
    }

    async function copyLink(card) {
        const link = shareLink(card.post);
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(link);
            track(card.post, 'share');
            toast('Spotlight link copied');
        } catch {
            const input = node('input');
            input.value = link;
            input.readOnly = true;
            input.setAttribute('aria-label', 'Spotlight post link');
            showNotice('Share this advertisement', 'Select and copy this direct link. It will open this post while it is active.', [
                { label: 'Done' },
                { label: 'Copy link', primary: true, run: () => {
                    input.focus();
                    input.select();
                    if (document.execCommand('copy')) {
                        track(card.post, 'share');
                        $('notice').close();
                        toast('Spotlight link copied');
                    } else { toast('Select the link and copy it manually.'); }
                } }
            ], input);
            input.focus();
            input.select();
        }
    }

    function makeCard(post) {
        post.stats = post.stats || { views: 0, likes: 0 };
        const el = node('article', 'slide');
        el.dataset.id = post.id;
        el.setAttribute('aria-label', 'Advertisement by ' + (post.store?.storeName || 'UniVerse store'));
        const frame = node('div', 'media-frame');
        const isVideo = post.mediaType === 'video';
        const media = node(isVideo ? 'video' : 'img');
        const card = { post, el, media, isVideo, ready: false, loaded: false, seen: !!post.viewedByMe, impression: false, pendingView: false, userPaused: false, expired: false };
        if (isVideo) {
            media.playsInline = true;
            media.muted = true;
            media.loop = true;
            media.preload = 'none';
            media.setAttribute('aria-label', post.caption || 'Video advertisement');
            const poster = mediaUrl(post.thumbnailUrl);
            if (poster) media.poster = poster;
            const tools = node('div', 'media-tools');
            const play = node('button');
            const mute = node('button');
            const renderControls = () => {
                play.replaceChildren(icon(media.paused ? 'play' : 'pause'));
                play.setAttribute('aria-label', media.paused ? 'Play video' : 'Pause video');
                mute.replaceChildren(icon(media.muted ? 'mute' : 'sound'));
                mute.setAttribute('aria-label', media.muted ? 'Unmute video' : 'Mute video');
            };
            play.addEventListener('click', () => {
                card.userPaused = !media.paused;
                if (card.userPaused) media.pause();
                else media.play().catch(() => toast('Video cannot play right now.'));
            });
            mute.addEventListener('click', () => {
                soundEnabled = media.muted;
                media.muted = !soundEnabled;
                renderControls();
            });
            ['play', 'pause', 'volumechange'].forEach(event => media.addEventListener(event, renderControls));
            renderControls();
            tools.append(play, mute);
            const progress = node('div', 'video-progress');
            const bar = node('span');
            progress.append(bar);
            media.addEventListener('timeupdate', () => {
                bar.style.width = Number.isFinite(media.duration) && media.duration > 0 ? (media.currentTime / media.duration * 100) + '%' : '0%';
            });
            frame.append(media, tools, progress);
        } else {
            media.alt = post.caption || 'Advertisement by ' + (post.store?.storeName || 'UniVerse store');
            media.decoding = 'async';
            frame.append(media);
        }
        const ready = () => { card.ready = true; scheduleUpdate(); };
        media.addEventListener(isVideo ? 'loadeddata' : 'load', ready);
        media.addEventListener('error', () => {
            card.ready = false;
            frame.querySelector('.media-fallback')?.remove();
            frame.append(node('p', 'media-fallback', 'Media is unavailable. Swipe to continue.'));
            scheduleUpdate();
        });

        const caption = node('div', 'caption');
        const inner = node('div', 'caption-inner');
        const line = node('div', 'caption-header');
        const title = node('h2', '', post.store?.storeName || 'UniVerse store');
        card.expiry = node('span', 'expiry', remaining(post));
        line.append(title, card.expiry);
        inner.append(line);
        if (post.caption) inner.append(node('p', '', post.caption));
        if (post.productId && post.product) {
            const product = node('a', 'product-link');
            product.href = productLink(post);
            product.append(icon('bag'), node('span', '', post.product.productName || 'View product'));
            product.addEventListener('click', () => track(post, 'productVisit'));
            inner.append(product);
        }
        caption.append(inner);
        frame.append(caption);

        const actions = node('div', 'actions');
        const store = node('a', 'action');
        store.href = storeLink(post.store);
        store.setAttribute('aria-label', 'Visit ' + (post.store?.storeName || 'store'));
        const logo = node('span', 'store-logo', (post.store?.storeName || 'U').trim().charAt(0).toUpperCase());
        const logoUrl = mediaUrl(post.store?.storeLogo);
        if (logoUrl) {
            const img = node('img');
            img.alt = '';
            img.src = logoUrl;
            img.loading = 'lazy';
            img.addEventListener('error', () => img.remove());
            img.addEventListener('load', () => logo.replaceChildren(img));
            logo.append(img);
        }
        store.append(logo, node('span', 'store-label', 'Store'));
        store.addEventListener('click', () => track(post, 'storeVisit'));
        card.like = makeAction('heart', 'Like');
        card.like.addEventListener('click', () => toggleLike(card));
        updateLike(card);
        const phone = getWhatsAppNumber(post.store?.sellerNumber);

        const message = [
            `Hello ${post.store?.storeName || 'there'},`,
            '',
            'I saw your advertisement on UniVerse Spotlight and would like to know more about it.',
            '',
            shareLink(post)
        ].join('\n');

        const whatsapp = makeAction(
            'whatsapp',
            'Chat',
            phone
                ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}`
                : null
        );
        
        if (phone) {
            whatsapp.target = '_blank';
            whatsapp.rel = 'noopener noreferrer';
            whatsapp.addEventListener('click', () => track(post, 'whatsappClick'));
        } else whatsapp.addEventListener('click', () => toast('This store has no WhatsApp number available.'));
        const share = makeAction('share', 'Share');
        share.addEventListener('click', () => copyLink(card));
        actions.append(store, card.like, whatsapp, share);
        el.append(frame, actions);
        return card;
    }

    function appendPost(post) {
        if (!post?.id || cards.has(post.id) || !(Date.parse(post.expiresAt) > Date.now())) return;
        const card = makeCard(post);
        cards.set(post.id, card);
        feed.append(card.el);
    }

    function loadMedia(card) {
        if (card.loaded || card.expired) return;
        card.loaded = true;
        const url = mediaUrl(card.post.mediaUrl);
        if (!url) { card.media.dispatchEvent(new Event('error')); return; }
        card.media.src = url;
        if (card.isVideo) { card.media.preload = 'auto'; card.media.load(); }
        else if (card.media.complete && card.media.naturalWidth) card.ready = true;
    }

    function clearViewTimer() {
        clearTimeout(viewTimer);
        viewTimer = null;
    }

    function visibleRatio(card) {
        const box = card.el.getBoundingClientRect();
        const bounds = feed.getBoundingClientRect();
        return Math.min(1, Math.max(0, Math.min(box.bottom, bounds.bottom) - Math.max(box.top, bounds.top)) / Math.max(1, box.height));
    }

    function pauseInactive() {
        for (const card of cards.values()) {
            if (card.isVideo && (card !== active || document.hidden || $('notice').open || card.expired)) card.media.pause();
        }
    }

    function qualify(card, ratio) {
        if (document.hidden || $('notice').open || ratio < MIN_RATIO || !card.ready || card.expired) {
            clearViewTimer();
            return;
        }
        if (!card.impression) {
            card.impression = true;
            engage(card.post, 'impression').catch(() => {});
        }
        if (card.seen || card.pendingView || viewTimer !== null) return;
        const started = performance.now();
        viewTimer = setTimeout(async () => {
            viewTimer = null;
            if (active !== card || document.hidden || $('notice').open || !card.ready || visibleRatio(card) < MIN_RATIO || card.expired) return;
            card.pendingView = true;
            try {
                await engage(card.post, 'view', { visibleMs: Math.max(VIEW_MS, Math.round(performance.now() - started)), visibleRatio: visibleRatio(card) });
                card.seen = true; // includes duplicates and owner activity rejected by backend
            } catch { /* retry on next visit, not in an infinite loop */ }
            finally { card.pendingView = false; }
        }, VIEW_MS);
    }

    function update() {
        scrollFrame = 0;
        const entries = [...cards.values()];
        let current = null;
        let ratio = 0;
        for (const card of entries) {
            const value = visibleRatio(card);
            if (value > ratio) { current = card; ratio = value; }
        }
        if (current !== active) {
            clearViewTimer();
            active = current;
        }
        pauseInactive();
        if (active) {
            const index = entries.indexOf(active);
            entries.slice(Math.max(0, index - 1), index + 2).forEach(loadMedia);
            if (active.isVideo && active.loaded && ratio >= MIN_RATIO && !document.hidden && !$('notice').open && !active.userPaused && !active.expired) {
                active.media.muted = !soundEnabled;
                if (active.media.paused) active.media.play().catch(() => {});
            } else if (active.isVideo) active.media.pause();
            qualify(active, ratio);
            $('previous').disabled = index === 0;
            $('next').disabled = index === entries.length - 1 && (!hasMore || pageError);
            if (index >= entries.length - 2 && hasMore && !loading && !pageError) loadPage();
        } else {
            clearViewTimer();
            $('previous').disabled = true;
            $('next').disabled = true;
        }
    }

    function scheduleUpdate() {
        if (!scrollFrame) scrollFrame = requestAnimationFrame(update);
    }

    feed.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    document.addEventListener('visibilitychange', () => { clearViewTimer(); pauseInactive(); scheduleUpdate(); });
    window.addEventListener('pageshow', event => { if (event.persisted) scheduleUpdate(); });
    window.addEventListener('pagehide', () => { clearViewTimer(); for (const card of cards.values()) if (card.isVideo) card.media.pause(); });
    function step(direction) {
        const entries = [...cards.values()];
        const index = entries.indexOf(active);
        const next = entries[index + direction];
        if (next) feed.scrollTo({ top: next.el.offsetTop, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        else if (direction > 0 && hasMore && !loading) loadPage();
    }
    $('previous').addEventListener('click', () => step(-1));
    $('next').addEventListener('click', () => step(1));
    feed.addEventListener('keydown', event => {
        if (event.target !== feed && !event.target.classList.contains('slide')) return;
        if (['ArrowDown', 'PageDown', 'ArrowUp', 'PageUp'].includes(event.key)) {
            event.preventDefault();
            step(['ArrowDown', 'PageDown'].includes(event.key) ? 1 : -1);
        }
    });

    function state(title, message, actions = [], symbol = 'spotlight') {
        const el = node('div', 'state');
        const mark = node('span', 'state-icon');
        mark.append(icon(symbol));
        el.append(mark, node('h2', '', title), node('p', '', message));
        for (const item of actions) {
            const action = node(item.href ? 'a' : 'button', item.primary ? 'primary' : 'secondary', item.label);
            if (item.href) action.href = item.href;
            else action.addEventListener('click', item.run);
            el.append(action);
        }
        return el;
    }

    async function loadPage() {
        if (loading || !hasMore) return;
        const token = generation;
        loading = true;
        pageError = false;
        if (!cards.size) feed.replaceChildren(state('Loading Spotlight', 'Finding the latest advertisements…'));
        feed.setAttribute('aria-busy', 'true');
        try {
            const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
            if (cursor) params.set('cursor', cursor);
            const data = await request('/api/spotlight/feed?' + params);
            if (token !== generation) return;
            feed.querySelectorAll('.state').forEach(el => el.remove());
            (data.posts || []).forEach(appendPost);
            const next = data.nextCursor;
            hasMore = !!data.hasMore && !!next && next !== cursor;
            cursor = next;
            if (!cards.size && !hasMore) feed.append(state('Nothing in the Spotlight yet', 'New advertisements will appear here when sellers publish.', [
                { label: 'Browse stores', href: '/stores.html', primary: true },
                { label: 'Refresh', run: reset }
            ]));
        } catch (error) {
            if (token !== generation) return;
            pageError = true;
            if (!cards.size) feed.replaceChildren(state('Unable to load Spotlight', error.message, [{ label: 'Try again', run: loadPage, primary: true }], 'alert'));
            else toast('Could not load more advertisements. Use Refresh to try again.');
        } finally {
            if (token === generation) {
                loading = false;
                feed.setAttribute('aria-busy', 'false');
                if (!cards.size && hasMore && !pageError) loadPage();
                else scheduleUpdate();
            }
        }
    }

    async function reset() {
        const token = ++generation;
        clearViewTimer();
        for (const card of cards.values()) if (card.isVideo) { card.media.pause(); card.media.removeAttribute('src'); card.media.load(); }
        active = null;
        cards.clear();
        feed.replaceChildren(state('Loading Spotlight', 'Finding the latest advertisements…'));
        feed.scrollTop = 0;
        feed.setAttribute('aria-busy', 'true');
        cursor = null;
        hasMore = true;
        loading = false;
        pageError = false;
        const id = new URLSearchParams(location.search).get('post');
        if (id) {
            loading = true;
            try {
                const data = await request(postPath(id));
                if (token !== generation) return;
                feed.replaceChildren();
                appendPost(data.post);
                if (!cards.size) throw Object.assign(new Error('This advertisement is no longer available.'), { status: 410, data: { store: data.post?.store } });
            } catch (error) {
                if (token !== generation) return;
                const unavailable = [400, 404, 410].includes(error.status);
                const actions = [{ label: 'Browse Spotlight', href: '/spotlight.html', primary: true }];
                if (error.data?.store?.slug) actions.push({ label: 'Visit store', href: storeLink(error.data.store) });
                if (!unavailable) actions.push({ label: 'Try again', run: reset });
                feed.replaceChildren(state(error.status === 410 ? 'This advertisement has expired' : unavailable ? 'Advertisement unavailable' : 'Unable to load advertisement', unavailable ? 'Spotlight advertisements are available for 24 hours. You can still explore other stores and listings.' : error.message, actions, 'alert'));
                hasMore = false;
                loading = false;
                feed.setAttribute('aria-busy', 'false');
                scheduleUpdate();
                return;
            }
            loading = false;
        }
        await loadPage();
    }
    $('refresh').addEventListener('click', reset);

    // Both the dynamically mounted mobile Post button and desktop Create
    // shortcut use the same fresh, server-verified account checks.
    async function navigateAccount(event, control) {
        event.preventDefault();
        if (navigationBusy) return;
        navigationBusy = true;
        const create = control.hasAttribute('data-create');
        const isButton = control.tagName === 'BUTTON';
        control.setAttribute('aria-busy', 'true');
        if (isButton) control.disabled = true;

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        try {
            const data = await request('/api/auth/me', { signal: controller.signal });
            const userId = data.user?.id || data.user?._id;
            if (typeof userId !== 'string' || !userId) {
                throw new Error('Unable to verify your account.');
            }
            if (!create) { location.href = '/components/profile.html'; return; }

            const store = await request('/api/stores/' + encodeURIComponent(userId) + '/exists', {
                signal: controller.signal
            });
            if (typeof store.hasStore !== 'boolean') throw new Error('Unable to verify your store.');
            if (store.hasStore) {
                location.href = '/components/spotlight-dashboard.html?compose=1';
            } else {
                showNotice('Create a store first', 'Spotlight is for UniVerse store owners. Open a store to start advertising.', [
                    { label: 'Not now' }, { label: 'Create store', href: '/components/createStore.html', primary: true }
                ]);
            }
        } catch (error) {
            if (error.status === 401) signIn();
            else showNotice('Unable to check your account', 'Please check your connection and try again. You can still browse Spotlight.', [
                { label: 'Close' }
            ]);
        } finally {
            clearTimeout(timeout);
            navigationBusy = false;
            control.removeAttribute('aria-busy');
            if (isButton) control.disabled = false;
        }
    }

    // Delegation is necessary because bottomNavigation.js mounts after this
    // script executes. It also handles the existing desktop and profile links.
    document.addEventListener('click', event => {
        const control = event.target.closest('[data-create], [data-account]');
        if (control) navigateAccount(event, control);
    });

    function expireCards() {
        for (const card of cards.values()) {
            if (Date.parse(card.post.expiresAt) > Date.now()) {
                card.expiry.textContent = remaining(card.post);
                continue;
            }
            if (card.expired) continue;
            card.expired = true;
            card.media.pause?.();
            card.el.replaceChildren(state('Advertisement expired', 'This post is no longer available. You can still visit the store.', [
                { label: 'Visit store', href: storeLink(card.post.store), primary: true },
                { label: 'Refresh Spotlight', href: '/spotlight.html' }
            ], 'clock'));
        }
        scheduleUpdate();
    }
    setInterval(expireCards, 1000 * 15);
    reset();
})();
