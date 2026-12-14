/* Homepage only. Read-only preview; all engagement stays in the full feed. */
(function () {
    'use strict';

    const section = document.getElementById('uv-spotlight-preview');
    if (!section || section.dataset.ready) return;
    section.dataset.ready = 'true';

    const rail = document.getElementById('uv-preview-rail');
    const state = document.getElementById('uv-preview-state');
    const tools = document.getElementById('uv-preview-tools');
    const previous = document.getElementById('uv-preview-prev');
    const next = document.getElementById('uv-preview-next');
    const explore = section.querySelector('.uv-preview-explore');
    if (!rail || !state || !tools || !previous || !next) return;

    const localHosts = ['localhost', '127.0.0.1', '[::1]'];
    const configuredApi = document.querySelector('meta[name="uv-api-base"]')?.content;
    const API = (configuredApi || (localHosts.includes(location.hostname)
        ? 'https://api.universeweb.co'
        : 'https://api.universeweb.co')).replace(/\/+$/, '');

    const LIMIT = 6;
    const REFRESH_MS = 60_000;
    let posts = [];
    let loading = false;
    let started = false;
    let lastLoad = 0;
    let loadFailed = false;

    const shapes = {
        video: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m10 8 6 4-6 4z"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-5 5 6"/>'
    };

    function icon(type) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shapes[type] + '</svg>';
    }

    function make(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value !== undefined) node.textContent = value;
        return node;
    }

    function safeMediaUrl(value) {
        if (typeof value !== 'string' || !value.trim()) return null;
        try {
            const url = new URL(value);
            const allowed = url.protocol === 'https:' ||
                (url.protocol === 'http:' && localHosts.includes(url.hostname));
            return allowed && !url.username && !url.password ? url : null;
        } catch {
            return null;
        }
    }

    // Only transform known, unsigned Spotlight delivery paths. Video previews
    // request a single JPEG frame, never the original MP4/MOV.
    function cloudinaryPoster(url, type) {
        if (!url || url.hostname !== 'res.cloudinary.com' || url.search || url.hash) return null;
        const match = /^\/([^/]+)\/(image|video)\/upload\/(v\d+\/spotlight\/[^/]+)\.(jpg|jpeg|png|webp|mp4|mov)$/i.exec(url.pathname);
        if (!match || match[2] !== type) return null;
        const [, cloud, resource, asset, extension] = match;
        if (type === 'video' && !/^(mp4|mov)$/i.test(extension)) return null;
        if (type === 'image' && !/^(jpg|jpeg|png|webp)$/i.test(extension)) return null;
        const transform = type === 'video'
            ? 'so_0,c_fill,w_440,h_550,q_auto'
            : 'c_fill,w_440,h_550,q_auto,f_auto';
        const format = type === 'video' ? 'jpg' : extension;
        return url.origin + '/' + cloud + '/' + resource + '/upload/' + transform + '/' + asset + '.' + format;
    }

    function activePosts(list) {
        const ids = new Set();
        return list.filter(post => {
            if (!post || typeof post.id !== 'string' || !/^[0-9a-f]{24}$/i.test(post.id) ||
                ids.has(post.id) || !['image', 'video'].includes(post.mediaType) ||
                !post.store || !Number.isFinite(Date.parse(post.expiresAt)) ||
                Date.parse(post.expiresAt) <= Date.now()) return false;
            ids.add(post.id);
            return true;
        }).slice(0, LIMIT);
    }

    function createCard(post) {
        const card = make('a', 'uv-preview-card');
        card.href = '/spotlight.html?post=' + encodeURIComponent(post.id);
        card.dataset.postId = post.id;
        const media = make('div', 'uv-preview-media');
        const placeholder = make('div', 'uv-preview-placeholder');
        placeholder.innerHTML = icon(post.mediaType);
        placeholder.append(make('span', '', post.mediaType === 'video' ? 'Watch in Spotlight' : 'Open in Spotlight'));
        media.append(placeholder);

        const source = safeMediaUrl(post.mediaUrl);
        const thumbnail = safeMediaUrl(post.thumbnailUrl);
        const rawImage = post.mediaType === 'image' ? source?.href : null;
        // Even a bad video thumbnail field must not cause an MP4/MOV download.
        const suppliedPoster = thumbnail && /\.(jpe?g|png|webp|avif)$/i.test(thumbnail.pathname) ? thumbnail.href : null;
        const poster = post.mediaType === 'video'
            ? suppliedPoster || cloudinaryPoster(source, 'video')
            : cloudinaryPoster(source, 'image') || rawImage;

        if (poster) {
            const img = make('img');
            img.alt = '';
            img.loading = 'lazy';
            img.decoding = 'async';
            img.width = 440;
            img.height = 550;
            let triedFallback = false;
            img.addEventListener('error', () => {
                if (!triedFallback && rawImage && rawImage !== poster) {
                    triedFallback = true;
                    img.src = rawImage;
                } else {
                    img.remove();
                }
            });
            img.src = poster;
            media.append(img);
        }
        if (post.mediaType === 'video') {
            const badge = make('span', 'uv-preview-type');
            badge.innerHTML = icon('video');
            badge.append(make('span', '', 'Video'));
            media.append(badge);
        }
        const info = make('div', 'uv-preview-info');
        const name = typeof post.store.storeName === 'string' && post.store.storeName.trim()
            ? post.store.storeName : 'UniVerse store';
        const caption = typeof post.caption === 'string' && post.caption.trim()
            ? post.caption : 'View post';
        info.append(make('span', 'uv-preview-store', name), make('span', 'uv-preview-caption', caption));
        card.append(media, info);
        return card;
    }

    function showState(message, retry = false) {
        rail.hidden = true;
        tools.hidden = true;
        state.hidden = false;
        state.replaceChildren(make('span', '', message));
        if (retry) {
            const button = make('button', 'uv-preview-retry', 'Try again');
            button.type = 'button';
            button.addEventListener('click', load);
            state.append(button);
        }
    }

    function updateControls() {
        if (rail.hidden) return;
        const end = Math.max(0, rail.scrollWidth - rail.clientWidth);
        tools.hidden = end <= 2;
        previous.disabled = rail.scrollLeft <= 2;
        next.disabled = rail.scrollLeft >= end - 2;
    }

    function render() {
        const focused = document.activeElement;
        const focusedId = focused?.dataset?.postId;
        const scroll = rail.scrollLeft;
        // Reuse existing cards on periodic refresh to avoid downloading their
        // thumbnails again or stealing keyboard focus.
        const existing = new Map([...rail.children].map(card => [card.dataset.postId, card]));
        const required = new Set(posts.map(post => post.id));
        for (const [id, card] of existing) {
            if (!required.has(id)) card.remove();
        }
        let index = 0;
        for (const post of posts) {
            const card = existing.get(post.id) || createCard(post);
            if (rail.children[index] !== card) rail.insertBefore(card, rail.children[index] || null);
            index++;
        }
        if (!posts.length) {
            showState(loadFailed ? 'Spotlight could not load. Please try again.' :
                'No live Spotlight posts right now. Check back soon.', loadFailed);
        } else {
            state.hidden = true;
            rail.hidden = false;
            rail.scrollLeft = scroll;
            updateControls();
            // Layout can settle after images/font loading.
            requestAnimationFrame(updateControls);
        }
        if (focusedId && !required.has(focusedId)) explore?.focus({ preventScroll: true });
    }

    async function load() {
        if (loading) return;
        started = true;
        loading = true;
        lastLoad = Date.now();
        if (!posts.length) showState('Loading Spotlight…');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        try {
            const response = await fetch(API + '/api/spotlight/feed?limit=' + LIMIT, {
                method: 'GET',
                credentials: 'include',
                cache: 'no-store',
                signal: controller.signal
            });
            if (!response.ok) throw new Error('Spotlight request failed: ' + response.status);
            const data = await response.json();
            if (!data || data.success !== true || !Array.isArray(data.posts)) throw new Error('Invalid feed');
            posts = activePosts(data.posts);
            loadFailed = false;
        } catch (error) {
            // Keep any still-active cards when a background refresh fails.
            posts = activePosts(posts);
            loadFailed = true;
            console.warn('Spotlight preview:', error);
        } finally {
            clearTimeout(timeout);
            loading = false;
            render();
        }
    }

    function step(direction) {
        const card = rail.firstElementChild;
        if (!card) return;
        const gap = parseFloat(getComputedStyle(rail).columnGap) || 0;
        const distance = card.getBoundingClientRect().width + gap;
        rail.scrollBy({
            left: distance * direction * (rail.clientWidth >= 680 ? 2 : 1),
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
        });
    }

    previous.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    rail.addEventListener('scroll', updateControls, { passive: true });
    window.addEventListener('resize', updateControls, { passive: true });

    // Do not request the feed until the section is near the viewport.
    let nearby = true;
    if ('IntersectionObserver' in window) {
        nearby = false;
        const observer = new IntersectionObserver(entries => {
            nearby = entries.some(entry => entry.isIntersecting);
            if (nearby && (!started || Date.now() - lastLoad >= REFRESH_MS)) load();
        }, { rootMargin: '320px 0px' });
        observer.observe(section);
    } else {
        load();
    }

    function refreshIfNeeded() {
        if (!started) return;
        const current = activePosts(posts);
        if (current.length !== posts.length) {
            posts = current;
            render();
        }
        if (!document.hidden && nearby && Date.now() - lastLoad >= REFRESH_MS) load();
    }

    setInterval(refreshIfNeeded, 15_000);
    document.addEventListener('visibilitychange', refreshIfNeeded);
    window.addEventListener('pageshow', refreshIfNeeded);
})();
