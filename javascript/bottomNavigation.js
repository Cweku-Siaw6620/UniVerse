/* UniVerse — shared public mobile navigation. Does not replace existing menus. */
(function () {
    'use strict';

    const root = document.documentElement;
    const mobile = window.matchMedia('(max-width: 767px)');
    const localHosts = ['localhost', '127.0.0.1', '[::1]'];
    const configuredApi = document.querySelector('meta[name="uv-api-base"]')?.content;
    const API = (configuredApi || (localHosts.includes(location.hostname)
        ? 'https://api.universeweb.co'
        : 'https://api.universeweb.co')).replace(/\/+$/, '');

    const icons = {
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
        store: '<path d="M3 9l2-5h14l2 5M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 15v6h14v-6M9 9h6M9 21v-5h6v5"/>',
        spotlight: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m10 8 6 4-6 4z"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        bag: '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
        dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
        create: '<path d="M3 9l2-5h14l2 5M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 15v6h14v-6M10 18h4m-2-2v4"/>',
        login: '<path d="M13 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7M3 12h12m-5-5 5 5-5 5"/>',
        loading: '<circle cx="12" cy="12" r="9" stroke-dasharray="36 21"/>',
        retry: '<path d="M20 7v5h-5M4 17v-5h5M5.5 8a7 7 0 0 1 12-3L20 12M4 12l2.5 7a7 7 0 0 0 12-3"/>'
    };

    const destinations = [
        { key: 'home', label: 'Home', href: '/index.html', icon: 'home' },
        { key: 'stores', label: 'Stores', href: '/stores.html', icon: 'store' },
        { key: 'spotlight', label: 'Spotlight', href: '/spotlight.html', icon: 'spotlight' },
        { key: 'products', label: 'Products', href: '/homeScreens/allProducts.html', icon: 'bag' }
    ];

    const accountStates = {
        guest: { label: 'Login', href: '/components/login.html', icon: 'login' },
        buyer: { label: 'Create Store', href: '/components/createStore.html', icon: 'create' },
        seller: { label: 'Dashboard', href: '/components/dashboard.html', icon: 'dashboard' },
        loading: { label: 'Checking', icon: 'loading' },
        error: { label: 'Retry', icon: 'retry' }
    };

    let nav;
    let accountSlot;
    let inFlight = false;
    let lastChecked = 0;
    let refreshQueued = false;
    let restoreAccountFocus = false;

    function pageSection() {
        const override = document.body.dataset.uvSection;
        if (override) return override;
        const path = location.pathname.toLowerCase().replace(/\/+$/, '');
        if (!path || path === '/index.html' || path === '/index') return 'home';
        if (path === '/spotlight.html' || path === '/spotlight') return 'spotlight';
        if (path === '/stores' || path.endsWith('/stores.html') || path.endsWith('/displaystore.html') || /^\/stores\/[^/]+$/.test(path)) return 'stores';
        if (path === '/products' || /\/(allproducts|productdetail|featured)\.html$/.test(path)) return 'products';
        return '';
    }

    function svg(name) {
        const symbol = document.createElement('span');
        symbol.className = 'uv-bottom-nav__symbol';
        symbol.setAttribute('aria-hidden', 'true');
        // Only static, locally defined SVG paths are inserted into the DOM.
        symbol.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + icons[name] + '</svg>';
        return symbol;
    }

    function makeItem(item, active = false) {
        const el = document.createElement(item.href ? 'a' : 'button');
        el.className = 'uv-bottom-nav__item';
        if (item.href) el.href = item.href;
        else el.type = 'button';

        if (item.key === 'spotlight') el.classList.add('uv-bottom-nav__spotlight');
        if (active) el.setAttribute('aria-current', 'page');
        const label = document.createElement('span');
        label.className = 'uv-bottom-nav__label';
        label.textContent = item.label;
        el.append(svg(item.icon), label);
        return el;
    }

    function renderAccount(state) {
        const item = makeItem(accountStates[state]);
        if (state === 'loading') {
            item.disabled = true;
            item.setAttribute('aria-label', 'Checking your account');
            item.setAttribute('aria-busy', 'true');
        }
        if (state === 'error') {
            item.title = 'Unable to check your account. Tap to retry.';
            item.setAttribute('aria-label', 'Unable to check your account. Retry.');
            item.addEventListener('click', () => refreshAccount(true));
        }
        // Preserve focus when an explicit retry replaces the old control.
        if (accountSlot.contains(document.activeElement)) restoreAccountFocus = true;
        accountSlot.replaceChildren(item);
        if (restoreAccountFocus && state !== 'loading') {
            item.focus({ preventScroll: true });
            restoreAccountFocus = false;
        }
        accountSlot.dataset.state = state;
    }

    async function getJson(path) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetch(API + path, {
                credentials: 'include',
                cache: 'no-store',
                headers: { Accept: 'application/json' },
                signal: controller.signal
            });
            if (response.status === 401) return { unauthorized: true };
            if (!response.ok) throw new Error('Request failed: ' + response.status);
            return { data: await response.json() };
        } finally {
            clearTimeout(timeout);
        }
    }

    async function resolveAccount() {
        const session = await getJson('/api/auth/me');
        if (session.unauthorized) return 'guest';
        const userId = session.data?.user?.id || session.data?.user?._id;
        if (typeof userId !== 'string' || !userId) throw new Error('Unrecognised session response');

        // Existing UniVerse store-ownership endpoint: { hasStore: boolean }.
        const store = await getJson('/api/stores/' + encodeURIComponent(userId) + '/exists');
        if (store.unauthorized) {
            // A store endpoint 401 could mean the session expired. Re-check it
            // instead of treating an unconfirmed store as a missing store.
            const check = await getJson('/api/auth/me');
            if (check.unauthorized) return 'guest';
            throw new Error('Unable to confirm store ownership');
        }
        if (typeof store.data?.hasStore !== 'boolean') throw new Error('Unrecognised store response');
        return store.data.hasStore ? 'seller' : 'buyer';
    }

    async function refreshAccount(force = false) {
        if (!nav || !mobile.matches) return;
        if (inFlight) {
            if (force) refreshQueued = true;
            return;
        }
        if (!force && Date.now() - lastChecked < 30000) return;
        inFlight = true;
        renderAccount('loading');
        try {
            renderAccount(await resolveAccount());
        } catch (error) {
            renderAccount('error');
            console.warn('UniVerse navigation account check:', error.message);
        } finally {
            lastChecked = Date.now();
            inFlight = false;
            if (refreshQueued) {
                refreshQueued = false;
                refreshAccount(true);
            }
        }
    }

    function init() {
        if (document.getElementById('uv-bottom-nav')) return;
        nav = document.createElement('div');
        nav.id = 'uv-bottom-nav';
        nav.className = 'uv-bottom-nav';
        nav.setAttribute('role', 'navigation');
        nav.setAttribute('aria-label', 'Mobile quick navigation');

        const current = pageSection();
        const dark = document.body.dataset.uvTheme === 'dark' || current === 'spotlight';
        if (dark) nav.classList.add('uv-bottom-nav--dark');
        if (current === 'spotlight') root.classList.add('uv-spotlight-layout');

        for (const item of destinations) {
            if (item.key === 'spotlight' && current === 'spotlight') {
                const post = makeItem({ key: 'spotlight', label: 'Post', icon: 'plus' });
                post.dataset.create = '';
                post.setAttribute('aria-label', 'Create Spotlight post');
                nav.append(post);
            } else {
                nav.append(makeItem(item, item.key === current));
            }
        }
        accountSlot = document.createElement('div');
        accountSlot.className = 'uv-bottom-nav__account';
        nav.append(accountSlot);
        renderAccount('loading');
        document.body.append(nav);

        // The layout is activated only after the navigation has been mounted.
        root.classList.add('uv-has-bottom-nav');
        refreshAccount(true);
        mobile.addEventListener('change', event => {
            if (event.matches) refreshAccount(true);
        });
        window.addEventListener('pageshow', event => {
            if (event.persisted) refreshAccount(true);
        });
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) refreshAccount();
        });
        window.addEventListener('storage', event => {
            if (event.key === 'user' || event.key === null) refreshAccount(true);
        });
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
})();
