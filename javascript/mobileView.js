document.addEventListener('DOMContentLoaded', function () {
    'use strict';
    const button = document.getElementById('mobileMenuButton');
    const menu = document.getElementById('mobileMenu');
    const overlay = document.getElementById('mobileMenuOverlay');
    const close = document.getElementById('closeMobileMenu');
    if (!button || !menu || !overlay || !close || menu.dataset.menuReady) return;
    menu.dataset.menuReady = 'true';

    const mobile = window.matchMedia('(max-width: 767px)');
    let open = false;
    let previousOverflow = '';
    button.setAttribute('aria-controls', menu.id);
    button.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-hidden', 'true');
    menu.inert = true;

    function openMenu() {
        if (open || !mobile.matches) return;
        open = true;
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        menu.classList.remove('-translate-x-full');
        menu.classList.add('translate-x-0');
        overlay.classList.remove('hidden');
        button.classList.add('active');
        button.setAttribute('aria-expanded', 'true');
        button.setAttribute('aria-label', 'Close menu');
        menu.inert = false;
        menu.setAttribute('aria-hidden', 'false');
        menu.setAttribute('aria-modal', 'true');
        close.focus({ preventScroll: true });
    }

    function closeMenu(restoreFocus = true) {
        if (!open) return;
        open = false;
        menu.classList.remove('translate-x-0');
        menu.classList.add('-translate-x-full');
        overlay.classList.add('hidden');
        document.body.style.overflow = previousOverflow;
        button.classList.remove('active');
        button.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-label', 'Open menu');
        // Move focus out before making the drawer inert.
        if (restoreFocus && mobile.matches) button.focus({ preventScroll: true });
        else if (menu.contains(document.activeElement)) document.activeElement.blur();
        menu.inert = true;
        menu.setAttribute('aria-hidden', 'true');
        menu.removeAttribute('aria-modal');
    }

    button.addEventListener('click', event => {
        event.stopPropagation();
        open ? closeMenu() : openMenu();
    });
    close.addEventListener('click', () => closeMenu());
    overlay.addEventListener('click', () => closeMenu());

    menu.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (link && menu.contains(link)) closeMenu();
    });

    document.addEventListener('keydown', event => {
        if (!open) return;
        if (event.key === 'Escape') { event.preventDefault(); closeMenu(); return; }
        if (event.key !== 'Tab') return;
        const focusable = [...menu.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')]
            .filter(node => node.getClientRects().length > 0 && !node.closest('[hidden], .hidden'));
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !menu.contains(document.activeElement))) {
            event.preventDefault(); last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !menu.contains(document.activeElement))) {
            event.preventDefault(); first.focus();
        }
    });

    const onResize = event => { if (!event.matches) closeMenu(false); };
    if (mobile.addEventListener) mobile.addEventListener('change', onResize);
    else if (mobile.addListener) mobile.addListener(onResize);
});
