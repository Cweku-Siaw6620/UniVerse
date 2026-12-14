/* Shared public-marketplace header. Keep route/icon changes in this module. */
(function () {
    'use strict';
    const mount = document.getElementById('uv-public-header');
    if (!mount || mount.dataset.mounted) return;

    // Match the existing Phase 6.3 bottom navigation's outline icons.
    const icons = {
        home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
        store: '<path d="M3 9l2-5h14l2 5M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 15v6h14v-6M9 9h6M9 21v-5h6v5"/>',
        spotlight: '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="m10 8 6 4-6 4z"/>',
        bag: '<rect x="4" y="7" width="16" height="14" rx="2"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
        dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.3"/><rect x="14" y="3" width="7" height="7" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/><rect x="14" y="14" width="7" height="7" rx="1.3"/>',
        create: '<path d="M3 9l2-5h14l2 5M3 9v3a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0V9M5 15v6h14v-6M10 18h4m-2-2v4"/>',
        login: '<path d="M13 4h7a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-7M3 12h12m-5-5 5 5-5 5"/>',
        user: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
        blog: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
        guide: '<path d="M12 6a7 7 0 0 0-9-2v15a7 7 0 0 1 9 2 7 7 0 0 1 9-2V4a7 7 0 0 0-9 2zm0 0v15"/>',
        admin: '<path d="M12 3 3 7v5c0 5 4 8 9 10 5-2 9-5 9-10V7z"/><path d="m8 12 3 3 5-6"/>',
        menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
        close: '<path d="m6 6 12 12M6 18 18 6"/>'
    };

    function icon(name) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
            (icons[name] || '') + '</svg>';
    }

    const destinations = [
        { key: 'home', text: 'Home', path: '/index.html', icon: 'home' },
        { key: 'stores', text: 'Stores', path: '/stores.html', icon: 'store' },
        { key: 'spotlight', text: 'Spotlight', path: '/spotlight.html', icon: 'spotlight' },
        { key: 'products', text: 'Products', path: '/homeScreens/allProducts.html', icon: 'bag' },
        { key: 'blog', text: 'Blog', path: '/blog.html', icon: 'blog' },
        { key: 'guide', text: 'Guide', path: '/userManual.html', icon: 'guide' }
    ];
    const page = mount.dataset.section || '';
    const loginUrl = () => {
        const path = location.pathname + location.search + location.hash;
        return '/components/login.html?returnTo=' + encodeURIComponent(path);
    };
    const item = ({key, text, path, icon: symbol}) =>
        '<a class="uv-public-link" href="' + path + '"' + (key === page ? ' aria-current="page"' : '') +
        '><span class="uv-public-symbol">' + icon(symbol) + '</span><span>' + text + '</span></a>';
    const links = destinations.map(item).join('');
    const login = '<a class="uv-public-signin" href="' + loginUrl() + '">' + icon('login') + '<span>Sign In</span></a>';
    const brand = '<a class="uv-public-brand" href="/index.html" aria-label="UniVerse home"><img src="/images/logo.webp" alt="UniVerse" width="56" height="56"></a>';

    // Preserve the selectors used by nav.js and mobileView.js, including the
    // homepage-only Admin link. All template content is static except an
    // encoded same-site return path.
    mount.innerHTML = '<div class="uv-public-bar">' + brand +
        '<nav class="uv-public-desktop" aria-label="Main navigation">' + links +
        (page === 'home' ? '<a id="adminDesktopLink" class="uv-public-link hidden" href="/Admin.html">' + icon('admin') + '<span>Admin</span></a>' : '') +
        login + '</nav>' +
        '<button id="mobileMenuButton" class="uv-public-menu-button" type="button" aria-label="Open menu" aria-controls="mobileMenu" aria-expanded="false">' + icon('menu') + '</button></div>' +
        '<div id="mobileMenuOverlay" class="uv-public-overlay hidden" aria-hidden="true"></div>' +
        '<div id="mobileMenu" class="uv-public-drawer -translate-x-full" inert aria-hidden="true" role="dialog" aria-label="Navigation">' +
        '<div class="uv-public-drawer-head">' + brand +
        '<button type="button" id="closeMobileMenu" class="uv-public-close" aria-label="Close menu">' + icon('close') + '</button></div>' +
        '<nav class="uv-public-drawer-nav" aria-label="Mobile menu">' +
        '<div class="uv-public-auth">' + login + '</div>' + links +
        '<div class="uv-public-drawer-footer"><a id="mobileDashboardLink" class="uv-public-selling" href="' + loginUrl() + '">' +
        '<span id="mobileDashboardIcon" class="uv-public-symbol">' + icon('create') + '</span><span id="mobileDashboardText">Start Selling</span></a></div></nav></div>';
    mount.dataset.mounted = 'true';

    // nav.js keeps responsibility for existing authentication and ownership.
    // This method only changes visual icons in the shared drawer.
    window.uvPublicNavigation = Object.freeze({
        icon,
        setDashboardIcon(node, name) {
            if (!node || !mount.contains(node)) return false;
            node.className = 'uv-public-symbol';
            node.innerHTML = icon(name);
            return true;
        }
    });
})();
