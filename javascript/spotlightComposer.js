(function () {
    'use strict';
    const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const videoTypes = ['video/mp4', 'video/quicktime'];
    function create({ api, onPublished }) {
        const dialog = document.createElement('dialog');
        dialog.className = 'sp-composer';
        dialog.setAttribute('aria-labelledby', 'sp-composer-title');
        dialog.innerHTML = `
            <form novalidate>
                <header><div><small>UNIVERSE SPOTLIGHT</small><h2 id="sp-composer-title">Create Spotlight post</h2></div><button type="button" data-close aria-label="Close">×</button></header>
                <div class="sp-body">
                    <label class="sp-drop"><i class="ri-upload-cloud-line" aria-hidden="true"></i><strong>Choose an image or video</strong><span>Browse or drag and drop one file</span><span>JPEG, PNG, WebP · MP4, MOV</span><input type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.mov,.mp4"></label>
                    <div class="sp-preview" hidden></div><p class="sp-file" aria-live="polite"></p>
                    <p>Images up to 5 MB. Videos up to 10 MB, 30 seconds and 720p.</p>
                    <label class="sp-field">Caption (optional)<textarea maxlength="250" rows="3" placeholder="What would you like to promote?"></textarea></label><div class="sp-count">0 / 250</div>
                    <label class="sp-field">Link a product (optional)<select><option value="">General store advertisement</option></select></label><p class="sp-products" role="status"></p>
                    <label class="sp-save-local"><input type="checkbox" data-save-local checked><span><strong>Save media on this device</strong><small>Keep a private browser copy for manual reposting. This is separate from the 24-hour public advertisement.</small></span></label>
                    <div class="sp-notice"><i class="ri-time-line"></i><div><strong>24-hour visibility</strong><p>Your advertisement automatically expires 24 hours after publication.</p></div></div>
                    <p class="sp-error" role="alert"></p><div class="sp-progress" hidden><progress max="100"></progress><p role="status"></p></div>
                </div>
                <footer><button type="button" class="button secondary" data-close>Cancel</button><button type="submit" class="button primary" disabled>Publish advertisement</button></footer>
            </form>`;
        document.body.append(dialog);
        const $ = selector => dialog.querySelector(selector);
        const form = $('form'), input = $('input[type=file]'), saveLocal = $('[data-save-local]'), caption = $('textarea'), products = $('select');
        const preview = $('.sp-preview'), submit = $('[type=submit]'), progress = $('.sp-progress');
        let storeId, localScope, file, url, generation = 0, session = 0, uploading = false, checking = false, uncertain = false, loadingProducts = false;
        function controls() {
            submit.disabled = uploading || checking || loadingProducts || !file || uncertain;
            for (const el of [input, saveLocal, caption, products, ...dialog.querySelectorAll('[data-close]')]) el.disabled = uploading;
        }
        function clearMedia() {
            generation++;
            file = null; checking = false;
            preview.replaceChildren(); preview.hidden = true;
            if (url) URL.revokeObjectURL(url);
            url = null;
            $('.sp-file').textContent = '';
        }
        function close() { if (!uploading) dialog.close(); }
        dialog.querySelectorAll('[data-close]').forEach(el => el.addEventListener('click', close));
        dialog.addEventListener('cancel', e => { if (uploading) e.preventDefault(); });
        dialog.addEventListener('close', () => { session++; clearMedia(); document.body.classList.remove('sp-modal-open'); });
        caption.addEventListener('input', () => { $('.sp-count').textContent = `${caption.value.length} / 250`; });
        async function select(files) {
            if (uploading || uncertain) return;
            clearMedia(); $('.sp-error').textContent = ''; input.value = '';
            if (files.length !== 1) { $('.sp-error').textContent = 'Choose exactly one file.'; controls(); return; }
            const candidate = files[0];
            const ext = candidate.name.split('.').pop().toLowerCase();
            const image = imageTypes.includes(candidate.type) || (!candidate.type && ['jpg','jpeg','png','webp'].includes(ext));
            const video = videoTypes.includes(candidate.type) || (!candidate.type && ['mp4','mov'].includes(ext));
            if ((!image && !video) || !candidate.size || candidate.size > (image ? 5 : 10) * 1024 * 1024) {
                $('.sp-error').textContent = 'Unsupported format or file size exceeds the limit.'; controls(); return;
            }
            checking = true; controls();
            const token = generation;
            url = URL.createObjectURL(candidate);
            const media = document.createElement(image ? 'img' : 'video');
            if (video) { media.preload = 'metadata'; media.controls = true; media.playsInline = true; }
            else media.alt = 'Selected advertisement preview';
            try {
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(() => reject(new Error('Media preview timed out. Try another file.')), 15000);
                    media.addEventListener(image ? 'load' : 'loadedmetadata', () => { clearTimeout(timer); resolve(); }, { once: true });
                    media.addEventListener('error', () => { clearTimeout(timer); reject(new Error('This browser cannot preview the selected media. Try a compatible JPEG, PNG, WebP or MP4 file.')); }, { once: true });
                    media.src = url;
                });
                if (token !== generation) return;
                if (video && (!Number.isFinite(media.duration) || media.duration <= 0 || media.duration > 30 || Math.min(media.videoWidth, media.videoHeight) > 720 || Math.max(media.videoWidth, media.videoHeight) > 1280 || !media.videoWidth || !media.videoHeight)) throw new Error('Video must be at most 30 seconds and fit within 1280 × 720 or 720 × 1280.');
                file = candidate; preview.append(media); preview.hidden = false;
                $('.sp-file').textContent = `${candidate.name} · ${(candidate.size / 1048576).toFixed(2)} MB`;
            } catch (error) {
                if (token !== generation) return;
                clearMedia(); $('.sp-error').textContent = error.message;
            } finally { if (token === generation) { checking = false; controls(); } else if (!checking) controls(); }
        }
        input.addEventListener('change', () => select(Array.from(input.files)));
        const drop = $('.sp-drop');
        drop.addEventListener('dragover', e => { e.preventDefault(); if (!uploading) drop.classList.add('dragging'); });
        drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
        drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('dragging'); select(Array.from(e.dataTransfer.files)); });
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (uploading || checking || loadingProducts || !file || uncertain) return;
            uploading = true; controls(); $('.sp-error').textContent = '';
            progress.hidden = false; $('progress').removeAttribute('value'); $('.sp-progress p').textContent = 'Checking publication allowance…';
            let post, localMessage = '';
            try {
                const quota = await api.getQuota(storeId);
                if (quota.suspended) {
                    const until = quota.suspendedUntil ? ' until ' + new Date(quota.suspendedUntil).toLocaleString('en-GH') : '';
                    throw new Error('Spotlight publishing is suspended' + until + '.');
                }
                if (!quota.canPublish) throw new Error('Publication allowance unavailable. Try again when a slot opens.');
                const data = new FormData(); data.append('media', file); data.append('caption', caption.value.trim());
                if (products.value) data.append('productId', products.value);
                $('.sp-progress p').textContent = 'Uploading media…';
                try {
                    post = await api.publish(storeId, data, percent => {
                        if (percent === null || percent === 100) $('progress').removeAttribute('value'); else $('progress').value = percent;
                        $('.sp-progress p').textContent = percent === 100 ? 'Upload sent. Server is validating and publishing…' : percent === null ? 'Uploading media…' : `Uploading media… ${percent}%`;
                    });
                } catch (error) {
                    if (!error.status || error.status >= 500 || error.status === 201) uncertain = true;
                    throw error;
                }

                // Publication has already succeeded. A local failure must not
                // turn a successful upload into a failed publication.
                if (saveLocal.checked) {
                    $('.sp-progress p').textContent = 'Published. Saving a copy on this device…';
                    try {
                        await window.spotlightMediaLibrary.save(localScope, file, caption.value.trim(), products.value);
                        localMessage = 'Media saved on this device.';
                    } catch (error) {
                        localMessage = 'Published successfully, but local copy could not be saved: ' + error.message;
                    }
                }
            } catch (error) {
                $('.sp-error').textContent = error.message + (uncertain ? ' Close this window and refresh the dashboard before attempting another publication.' : '');
            } finally { uploading = false; progress.hidden = true; controls(); }
            if (post) { dialog.close(); await onPublished?.(post, localMessage); }
        });
        async function open(id, scope, saved = null) {
            if (dialog.open) return;
            storeId = id; localScope = scope; const token = ++session;
            clearMedia(); form.reset(); uncertain = false; loadingProducts = true;
            $('.sp-count').textContent = '0 / 250'; $('.sp-error').textContent = '';
            products.replaceChildren(new Option('General store advertisement', ''));
            $('.sp-products').textContent = 'Loading products…'; controls();
            dialog.querySelector('h2').textContent = saved ? 'Repost saved media' : 'Create Spotlight post';
            submit.textContent = saved ? 'Publish again' : 'Publish advertisement';
            if (saved) {
                caption.value = saved.caption || '';
                $('.sp-count').textContent = `${caption.value.length} / 250`;
            }
            dialog.showModal(); document.body.classList.add('sp-modal-open');
            if (saved) select([window.spotlightMediaLibrary.toFile(saved)]);
            try {
                const list = await api.getProducts(id);
                if (token !== session || !dialog.open) return;
                if (!Array.isArray(list)) throw new Error('Invalid product response');
                for (const product of list) if (product._id) products.add(new Option(product.productName || 'Unnamed product', product._id));
                if (saved?.productId && Array.from(products.options).some(option => option.value === saved.productId)) {
                    products.value = saved.productId;
                } 
                $('.sp-products').textContent = saved?.productId && products.value !== saved.productId
                    ? 'Previously linked product is unavailable. Choose another product or publish a general advertisement.'
                    : list.length ? '' : 'No products available. You can still promote your store.';
            } catch { if (token === session && dialog.open) $('.sp-products').textContent = 'Products unavailable. You can still publish a general store advertisement.'; }
            finally { if (token === session && dialog.open) { loadingProducts = false; controls(); } }
        }
        return { open, isOpen: () => dialog.open };
    }
    window.spotlightComposer = Object.freeze({ create });
})();
