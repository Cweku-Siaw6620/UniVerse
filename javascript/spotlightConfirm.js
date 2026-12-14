(function () {
    'use strict';

    // Shared by public-post deletion and local-library removal.
    let active = false;

    function ask({ title, message, confirmLabel }) {
        if (active) return Promise.resolve(false);
        const dialog = document.createElement('dialog');
        if (typeof dialog.showModal !== 'function') return Promise.resolve(false);

        active = true;
        dialog.className = 'sp-confirm';
        dialog.setAttribute('aria-labelledby', 'sp-confirm-title');
        dialog.setAttribute('aria-describedby', 'sp-confirm-message');
        dialog.innerHTML = `
            <div class="sp-confirm-icon" aria-hidden="true"><i class="ri-delete-bin-6-line"></i></div>
            <span class="eyebrow">UNIVERSE SPOTLIGHT</span>
            <h2 id="sp-confirm-title"></h2>
            <p id="sp-confirm-message"></p>
            <form method="dialog">
                <button class="button secondary" value="cancel" autofocus>Cancel</button>
                <button class="button danger" value="confirm"></button>
            </form>`;
        dialog.querySelector('h2').textContent = title;
        dialog.querySelector('p').textContent = message;
        dialog.querySelector('[value=confirm]').textContent = confirmLabel;
        document.body.append(dialog);

        return new Promise(resolve => {
            const finish = answer => {
                active = false;
                dialog.remove();
                document.body.classList.remove('sp-modal-open');
                resolve(answer);
            };
            dialog.addEventListener('close', () => finish(dialog.returnValue === 'confirm'), { once: true });
            try {
                dialog.showModal();
                document.body.classList.add('sp-modal-open');
            } catch { finish(false); }
        });
    }

    window.spotlightConfirm = Object.freeze({ ask });
})();
