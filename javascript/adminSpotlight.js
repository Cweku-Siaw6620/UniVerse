/* UniVerse Command Center — Spotlight moderation (Phase 7.4). */
(function () {
    'use strict';

    const STATUSES = [
        ['all', 'All statuses'], ['active', 'Active'], ['expired', 'Expired'],
        ['removed', 'Admin removed'], ['deleted', 'Seller deleted'],
        ['uploading', 'Uploading'], ['failed', 'Failed']
    ];
    const ACTIONS = [['all', 'All actions'], ['remove', 'Removal'], ['suspend', 'Suspension'], ['reinstate', 'Reinstatement']];
    const DURATIONS = [['24h', '24 hours'], ['3d', '3 days'], ['7d', '7 days'], ['30d', '30 days']];
    const ID = /^[0-9a-f]{24}$/i;
    const date = value => {
        if (!value) return '—';
        const time = new Date(value);
        return Number.isFinite(time.getTime()) ? time.toLocaleString('en-GH', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        }) : '—';
    };
    const count = value => Number.isFinite(Number(value)) ? Number(value).toLocaleString('en-GH') : '0';
    const label = value => String(value || 'Unknown').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
    let current = null;

    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function btn(text, cls = 'sp-admin-btn', click) {
        const node = el('button', cls, text);
        node.type = 'button';
        if (click) node.addEventListener('click', click);
        return node;
    }

    function options(select, list, value) {
        select.replaceChildren(...list.map(([key, title]) => {
            const option = el('option', '', title);
            option.value = key;
            return option;
        }));
        select.value = value;
    }

    function field(title, control, cls = '') {
        const wrapper = el('label', 'sp-admin-field ' + cls);
        wrapper.append(el('span', '', title), control);
        return wrapper;
    }

    function validMedia(value) {
        if (typeof value !== 'string' || !value) return null;
        try {
            const url = new URL(value);
            return (url.protocol === 'https:' ||
                (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))) &&
                !url.username && !url.password ? url.href : null;
        } catch { return null; }
    }

    function statusBadge(status) {
        const kinds = { active: 'green', removed: 'red', failed: 'red', uploading: 'gold', expired: 'ash', deleted: 'ash', remove: 'red', suspend: 'gold', reinstate: 'green' };
        return el('span', 'pill ' + (kinds[status] || 'ash'), label(status));
    }

    function subText(main, secondary) {
        const cell = el('div', 'sp-admin-cell');
        cell.append(el('strong', '', main || '—'));
        if (secondary) cell.append(el('small', '', secondary));
        return cell;
    }

    function table(headers, rows, emptyMessage) {
        const wrap = el('div', 'table-wrap sp-admin-table-wrap');
        wrap.tabIndex = 0;
        wrap.setAttribute('aria-label', 'Spotlight records');
        const grid = el('table', 'data-table sp-admin-table');
        const head = el('thead');
        const header = el('tr');
        for (const title of headers) {
            const th = el('th', '', title);
            th.scope = 'col';
            header.append(th);
        }
        head.append(header);
        const body = el('tbody');
        for (const cells of rows) {
            const row = el('tr');
            for (const cell of cells) {
                const td = el('td');
                td.append(cell);
                row.append(td);
            }
            body.append(row);
        }
        if (!rows.length) {
            const tr = el('tr');
            const td = el('td');
            td.colSpan = headers.length;
            td.append(el('div', 'empty', emptyMessage));
            tr.append(td);
            body.append(tr);
        }
        grid.append(head, body);
        wrap.append(grid);
        return wrap;
    }

    async function request(ctx, path, controller, body) {
        const writing = body !== undefined;
        const timeout = setTimeout(() => controller.abort(), writing ? 30000 : 12000);
        try {
            const res = await fetch(ctx.apiBase + '/admin/spotlight' + path, {
                credentials: 'include', cache: 'no-store',
                headers: { Accept: 'application/json', ...(writing ? { 'Content-Type': 'application/json' } : {}) },
                ...(writing ? { method: 'POST', body: JSON.stringify(body) } : {}),
                signal: controller.signal
            });
            const data = await res.json().catch(() => null);
            if (res.status === 401 || res.status === 403) {
                throw Object.assign(new Error('Administrator access required. Sign in again with an authorised account.'), { status: res.status });
            }
            if (!res.ok || data?.success !== true) {
                throw Object.assign(new Error(data?.message || (writing ? 'Unable to confirm Spotlight removal.' : 'Unable to retrieve Spotlight records.')), { status: res.status });
            }
            return data;
        } finally { clearTimeout(timeout); }
    }

    function isCurrent(ctx) { return current === ctx && ctx.root.isConnected; }

    function build(ctx) {
        const root = ctx.root;
        const header = el('div', 'sp-admin-intro');
        const intro = el('div');
        intro.append(el('span', 'sp-admin-kicker', 'CONTENT OPERATIONS'), el('h2', '', 'Spotlight oversight'),
            el('p', '', 'Review 24-hour advertisements, publication status and their retained moderation records.'));
        const feedLink = el('a', 'sp-admin-btn', 'Open public feed ↗');
        feedLink.href = '/spotlight.html'; feedLink.target = '_blank'; feedLink.rel = 'noopener noreferrer';
        header.append(intro, feedLink);

        const panel = el('article', 'panel sp-admin-panel');
        const nav = el('div', 'sp-admin-tabs');
        nav.setAttribute('aria-label', 'Spotlight views');
        ctx.postsTab = btn('Advertisements', 'sp-admin-tab', () => switchMode(ctx, 'posts'));
        ctx.historyTab = btn('Moderation history', 'sp-admin-tab', () => switchMode(ctx, 'history'));
        ctx.storesTab = btn('Store restrictions', 'sp-admin-tab', () => switchMode(ctx, 'stores'));
        nav.append(ctx.postsTab, ctx.storesTab, ctx.historyTab);

        ctx.form = el('form', 'table-tools sp-admin-filters');
        ctx.filter = el('select', 'filter');
        ctx.size = el('select', 'filter');
        options(ctx.size, [['12', '12 records'], ['25', '25 records'], ['50', '50 records'], ['100', '100 records']], '12');
        ctx.storeInput = el('input', 'search');
        ctx.storeInput.placeholder = 'Optional 24-character store ID';
        ctx.storeInput.maxLength = 24;
        ctx.storeInput.autocomplete = 'off';
        ctx.postInput = el('input', 'search');
        ctx.postInput.placeholder = 'Optional 24-character post ID';
        ctx.postInput.maxLength = 24;
        ctx.postInput.autocomplete = 'off';
        ctx.searchInput = el('input', 'search');
        ctx.searchInput.placeholder = 'Store name, seller or store ID';
        ctx.searchInput.maxLength = 100; ctx.searchInput.autocomplete = 'off';
        ctx.searchField = field('Find a store', ctx.searchInput);
        ctx.storeField = field('Store ID', ctx.storeInput);
        ctx.filterField = field('Status', ctx.filter);
        ctx.postField = field('Post ID', ctx.postInput);
        const apply = btn('Apply filters', 'primary-btn'); apply.type = 'submit';
        const clear = btn('Clear', 'sp-admin-btn', () => {
            ctx.filter.value = 'all'; ctx.storeInput.value = ''; ctx.postInput.value = ''; ctx.searchInput.value = '';
            applyFilters(ctx);
        });
        ctx.form.append(ctx.filterField, ctx.storeField, ctx.postField, ctx.searchField,
            field('Page size', ctx.size), apply, clear);
        ctx.form.addEventListener('submit', event => { event.preventDefault(); applyFilters(ctx); });
        ctx.filter.addEventListener('change', () => applyFilters(ctx));
        ctx.size.addEventListener('change', () => applyFilters(ctx));
        ctx.message = el('div', 'sp-admin-message');
        ctx.message.setAttribute('role', 'status');
        ctx.feedback = el('div', 'sp-admin-feedback');
        ctx.feedback.hidden = true;
        ctx.feedback.setAttribute('role', 'status');
        ctx.records = el('div', 'sp-admin-records');
        const footer = el('div', 'table-foot');
        ctx.meta = el('span', '', 'Loading…');
        const pager = el('div', 'pager');
        ctx.prev = btn('←', '', () => { if (ctx.page > 1) { ctx.page--; void load(ctx); } });
        ctx.prev.setAttribute('aria-label', 'Previous page');
        ctx.pageLabel = el('span', '', '1 / 1');
        ctx.next = btn('→', '', () => { if (ctx.hasMore) { ctx.page++; void load(ctx); } });
        ctx.next.setAttribute('aria-label', 'Next page');
        pager.append(ctx.prev, ctx.pageLabel, ctx.next);
        footer.append(ctx.meta, pager);
        panel.append(nav, ctx.form, ctx.feedback, ctx.message, ctx.records, footer);

        ctx.dialog = el('dialog', 'sp-admin-dialog');
        ctx.dialog.setAttribute('aria-labelledby', 'sp-admin-detail-title');
        const dialogHead = el('header', 'sp-admin-dialog-head');
        const dialogTitle = el('h2', '', 'Advertisement details'); dialogTitle.id = 'sp-admin-detail-title';
        ctx.dialogTitle = dialogTitle;
        const close = btn('×', 'icon-btn', () => { if (!ctx.removing) ctx.dialog.close(); });
        ctx.closeDetail = close;
        close.setAttribute('aria-label', 'Close advertisement preview');
        dialogHead.append(dialogTitle, close);
        ctx.detail = el('div', 'sp-admin-dialog-body');
        ctx.dialog.append(dialogHead, ctx.detail);
        ctx.dialog.addEventListener('cancel', event => { if (ctx.removing) event.preventDefault(); });
        ctx.dialog.addEventListener('close', () => {
            if (ctx.dialog.open) return;
            ctx.detailRequest?.abort();
            ctx.detailRequest = null;
            ctx.detail.querySelectorAll('video').forEach(video => video.pause());
            ctx.detail.replaceChildren();
            const uncertain = ctx.confirmation?.uncertain;
            ctx.confirmation = null;
            if (uncertain && isCurrent(ctx)) void load(ctx);
        });
        root.append(header, panel, ctx.dialog);
    }

    function switchMode(ctx, mode, postId = '', storeId = '') {
        ctx.mode = mode; ctx.page = 1; ctx.filterValue = 'all';
        ctx.storeId = storeId; ctx.postId = postId; ctx.search = '';
        ctx.storeInput.value = storeId; ctx.postInput.value = postId; ctx.searchInput.value = '';
        ctx.postField.hidden = mode !== 'history';
        ctx.filterField.hidden = ctx.storeField.hidden = mode === 'stores';
        ctx.searchField.hidden = mode !== 'stores';
        ctx.storesTab.setAttribute('aria-pressed', String(mode === 'stores'));
        ctx.postsTab.setAttribute('aria-pressed', String(mode === 'posts'));
        ctx.historyTab.setAttribute('aria-pressed', String(mode === 'history'));
        ctx.filterField.firstElementChild.textContent = mode === 'posts' ? 'Status' : 'Action';
        options(ctx.filter, mode === 'posts' ? STATUSES : ACTIONS, 'all');
        return load(ctx);
    }

    function message(ctx, text, error = false) {
        ctx.message.textContent = text || '';
        ctx.message.hidden = !text;
        ctx.message.classList.toggle('error', error);
    }

    function applyFilters(ctx) {
        const storeId = ctx.mode === 'stores' ? '' : ctx.storeInput.value.trim();
        const postId = ctx.mode === 'history' ? ctx.postInput.value.trim() : '';
        if ((storeId && !ID.test(storeId)) || (postId && !ID.test(postId))) {
            message(ctx, 'Enter a valid 24-character hexadecimal store or post ID.', true);
            return;
        }
        ctx.storeId = storeId; ctx.postId = postId;
        ctx.search = ctx.mode === 'stores' ? ctx.searchInput.value.trim() : '';
        if (ctx.search.length > 100) { message(ctx, 'Store search must be 100 characters or fewer.', true); return; }
        ctx.filterValue = ctx.filter.value; ctx.limit = Number(ctx.size.value); ctx.page = 1;
        void load(ctx);
    }

    function pagePath(ctx) {
        if (ctx.mode === 'stores') {
            const query = new URLSearchParams({ page: String(ctx.page), limit: String(ctx.limit) });
            if (ctx.search) query.set('search', ctx.search);
            return '/stores?' + query;
        }
        const query = new URLSearchParams({
            page: String(ctx.page), limit: String(ctx.limit),
            [ctx.mode === 'posts' ? 'status' : 'action']: ctx.filterValue
        });
        if (ctx.storeId) query.set('storeId', ctx.storeId);
        if (ctx.mode === 'history' && ctx.postId) query.set('postId', ctx.postId);
        return (ctx.mode === 'posts' ? '/posts?' : '/moderation?') + query;
    }

    function previewCell(post) {
        const caption = el('div', 'sp-admin-preview-cell');
        const mini = el('div', 'sp-admin-thumb', post.mediaType === 'video' ? '▷' : '▧');
        const url = validMedia(post.thumbnailUrl || (post.mediaType === 'image' ? post.mediaUrl : null));
        if (url && !post.mediaDeletedAt) {
            const img = el('img');
            img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => img.remove(), { once: true });
            img.src = url; mini.append(img);
        }
        const info = subText(post.caption || 'No caption', label(post.mediaType) + ' · ' + (post.id || ''));
        info.classList.add('sp-admin-caption');
        caption.append(mini, info);
        return caption;
    }

    function postsTable(ctx, posts) {
        return table(['Advertisement', 'Store and seller', 'Status', 'Engagement', 'Published / expires', 'Cleanup', 'Action'], posts.map(post => [
            previewCell(post),
            subText(post.store?.storeName || 'Store unavailable', post.owner?.name || post.store?.sellerName || post.ownerId),
            statusBadge(post.status),
            subText(count(post.stats?.views) + ' views', count(post.stats?.likes) + ' likes'),
            subText(date(post.publishedAt), 'Expires: ' + date(post.expiresAt)),
            statusBadge(post.cleanup?.status),
            btn('View details', 'sp-admin-btn', () => void openDetail(ctx, post.id))
        ]), 'No advertisements match these filters.');
    }

    function historyTable(ctx, records) {
        return table(['Action', 'Reason', 'Store ID', 'Administrator ID', 'Recorded', 'Suspended until', 'Target'], records.map(record => [
            statusBadge(record.action), el('div', 'sp-admin-reason', record.reason || '—'),
            el('code', 'sp-admin-id', record.storeId || '—'), el('code', 'sp-admin-id', record.adminId || '—'),
            el('span', '', date(record.createdAt)),
            el('span', '', record.action === 'suspend' ? (record.suspendedUntil ? date(record.suspendedUntil) : 'Indefinite') : '—'),
            record.postId && ID.test(record.postId) ? btn('View post', 'sp-admin-btn', () => void openDetail(ctx, record.postId)) :
                record.storeId && ID.test(record.storeId) ? btn('Manage store', 'sp-admin-btn', () => void openStore(ctx, record.storeId)) : el('span', '', '—')
        ]), 'No moderation records match these filters.');
    }

    async function load(ctx) {
        if (!isCurrent(ctx)) return;
        ctx.listRequest?.abort();
        const controller = new AbortController();
        ctx.listRequest = controller;
        ctx.records.setAttribute('aria-busy', 'true');
        ctx.records.replaceChildren(el('div', 'empty', 'Loading Spotlight records…'));
        ctx.prev.disabled = true; ctx.next.disabled = true; ctx.hasMore = false;
        message(ctx, '');
        const stillCurrent = () => isCurrent(ctx) && ctx.listRequest === controller;
        try {
            const data = await request(ctx, pagePath(ctx), controller);
            if (!stillCurrent()) return;
            const items = ctx.mode === 'posts' ? data.posts : ctx.mode === 'stores' ? data.stores : data.records;
            const pagination = data.pagination;
            if (!Array.isArray(items) || !pagination || !Number.isInteger(pagination.total) ||
                !Number.isInteger(pagination.totalPages) || typeof pagination.hasMore !== 'boolean') {
                throw new Error('Unrecognised Spotlight response.');
            }
            if (ctx.page > Math.max(1, pagination.totalPages)) {
                ctx.page = Math.max(1, pagination.totalPages);
                return load(ctx);
            }
            ctx.records.replaceChildren(ctx.mode === 'posts' ? postsTable(ctx, items) : ctx.mode === 'stores' ? storesTable(ctx, items) : historyTable(ctx, items));
            ctx.hasMore = pagination.hasMore;
            ctx.meta.textContent = count(pagination.total) + ' matching records · ' + items.length + ' shown';
            ctx.pageLabel.textContent = ctx.page + ' / ' + Math.max(1, pagination.totalPages);
            ctx.prev.disabled = ctx.page <= 1;
            ctx.next.disabled = !ctx.hasMore;
            ctx.onConnection?.(true); ctx.onUpdated?.();
        } catch (error) {
            if (!stillCurrent()) return;
            const text = error.name === 'AbortError' ? 'The request timed out. Please try again.' : error.message;
            message(ctx, text, true);
            const box = el('div', 'empty');
            box.append(el('p', '', 'Unable to load Spotlight records.'), btn('Try again', 'sp-admin-btn', () => void load(ctx)));
            ctx.records.replaceChildren(box);
            ctx.meta.textContent = 'Records unavailable'; ctx.pageLabel.textContent = '—';
            ctx.onConnection?.(false);
        } finally {
            if (stillCurrent()) ctx.records.setAttribute('aria-busy', 'false');
        }
    }

    function detailsGrid(items) {
        const grid = el('dl', 'sp-admin-detail-grid');
        for (const [title, value] of items) {
            const group = el('div');
            group.append(el('dt', '', title), el('dd', '', value ?? '—'));
            grid.append(group);
        }
        return grid;
    }

    function mediaPanel(post) {
        const panel = el('div', 'sp-admin-media');
        const url = validMedia(post.mediaUrl);
        if (post.mediaDeletedAt || !url || !['image', 'video'].includes(post.mediaType)) {
            panel.append(el('div', 'sp-admin-media-empty', post.mediaDeletedAt ? 'Media deleted from cloud storage. The record and analytics are retained.' : 'Media is not available for preview.'));
            return panel;
        }
        const isVideo = post.mediaType === 'video';
        const media = el(isVideo ? 'video' : 'img');
        if (isVideo) {
            media.controls = true; media.playsInline = true; media.preload = 'metadata';
        } else {
            media.alt = post.caption || 'Spotlight advertisement'; media.referrerPolicy = 'no-referrer';
        }
        media.addEventListener('error', () => {
            panel.replaceChildren(el('div', 'sp-admin-media-empty', 'Media could not be loaded. It may have already been deleted.'));
        }, { once: true });
        media.src = url; panel.append(media);
        return panel;
    }

    function renderDetail(ctx, data) {
        ctx.dialogTitle.textContent = 'Advertisement details';
        const post = data.post;
        const header = el('div', 'sp-admin-detail-title');
        header.append(statusBadge(post.status), el('span', '', label(post.mediaType) + ' advertisement'));
        if (post.store && ID.test(post.storeId)) {
            header.append(btn('Manage store', 'sp-admin-btn', () => void openStore(ctx, post.storeId)));
        }
        if (post.status === 'active' && ID.test(post.id)) {
            const remove = btn('Remove advertisement', 'sp-admin-danger-outline', () => showRemoval(ctx, data));
            header.append(remove);
        }
        const facts = detailsGrid([
            ['Store', post.store?.storeName || 'Unavailable'], ['Seller', post.owner?.name || post.store?.sellerName || 'Unavailable'],
            ['Seller email', post.owner?.email], ['Store ID', post.storeId], ['Owner ID', post.ownerId], ['Post ID', post.id],
            ['Published', date(post.publishedAt)], ['Expires', date(post.expiresAt)],
            ['Cloud cleanup', label(post.cleanup?.status)], ['Cleanup attempts', count(post.cleanup?.attempts)],
            ['Media deleted', date(post.mediaDeletedAt)], ['Next cleanup retry', date(post.cleanup?.nextRetryAt)]
        ]);
        const metrics = el('div', 'sp-admin-metrics');
        const entries = [['Impressions','impressions'], ['Views','views'], ['Likes','likes'], ['Shares','shares'], ['WhatsApp clicks','whatsappClicks'], ['Store visits','storeVisits'], ['Product visits','productVisits']];
        for (const [title, key] of entries) {
            const metric = el('div'); metric.append(el('span', '', title), el('strong', '', count(post.stats?.[key]))); metrics.append(metric);
        }
        const history = el('section', 'sp-admin-detail-history');
        history.append(el('h3', '', 'Moderation history'));
        const records = Array.isArray(data.moderation) ? data.moderation : [];
        if (!records.length) history.append(el('p', 'sp-admin-muted', 'No moderation actions recorded for this advertisement.'));
        for (const record of records) {
            const entry = el('article', 'sp-admin-audit');
            entry.append(statusBadge(record.action), el('p', '', record.reason || '—'),
                el('small', '', date(record.createdAt) + ' · Admin: ' + (record.adminId || '—')));
            history.append(entry);
        }
        if (data.moderationPagination?.hasMore && ID.test(post.id)) {
            history.append(btn('View all moderation records', 'sp-admin-btn', () => {
                ctx.dialog.close(); void switchMode(ctx, 'history', post.id);
            }));
        }
        ctx.detail.replaceChildren(header, mediaPanel(post), el('h3', '', 'Caption'), el('p', 'sp-admin-full-caption', post.caption || 'No caption'), facts, el('h3', '', 'Engagement'), metrics, history);
    }

    function showFeedback(ctx, text) {
        ctx.feedback.replaceChildren(el('span', '', text), btn('Dismiss', 'sp-admin-btn', () => {
            ctx.feedback.hidden = true;
        }));
        ctx.feedback.hidden = false;
    }

    function showRemoval(ctx, data) {
        const post = data.post;
        if (!isCurrent(ctx) || !ctx.dialog.open || ctx.removing ||
            post.status !== 'active' || !ID.test(post.id)) return;
        ctx.detail.querySelectorAll('video').forEach(video => video.pause());
        const box = el('section', 'sp-admin-removal');
        const eyebrow = el('span', 'sp-admin-kicker', 'MODERATION ACTION');
        const title = el('h3', 'sp-admin-removal-title', 'Remove this advertisement?');
        title.tabIndex = -1;
        const intro = el('p', 'sp-admin-removal-intro',
            'This advertisement will no longer be visible to buyers. This action cannot be undone here.');
        const target = el('div', 'sp-admin-removal-target');
        target.append(el('strong', '', post.store?.storeName || 'Store unavailable'),
            el('p', '', post.caption || 'No caption'), el('small', '', 'Post ID: ' + post.id));

        const effects = el('ul', 'sp-admin-removal-effects');
        for (const effect of [
            'Cloud media will be queued for automatic deletion.',
            'The removal reason, administrator and time will be recorded; engagement statistics will be retained.',
            'The seller’s publication quota will not be refunded. Re-uploading the exact same removed file will be blocked.'
        ]) effects.append(el('li', '', effect));

        const form = el('form', 'sp-admin-removal-form');
        const reason = el('textarea', 'sp-admin-removal-reason');
        reason.rows = 4; reason.required = true; reason.maxLength = 1000;
        reason.placeholder = 'Explain why this advertisement violates the platform rules…';
        reason.setAttribute('aria-describedby', 'sp-admin-reason-help sp-admin-removal-error');
        const help = el('div', 'sp-admin-removal-help');
        const hint = el('span', '', 'Required · 1–1000 characters'); hint.id = 'sp-admin-reason-help';
        const counter = el('span', '', '0 / 1000'); help.append(hint, counter);
        const error = el('p', 'sp-admin-removal-error'); error.id = 'sp-admin-removal-error';
        error.setAttribute('role', 'alert'); error.hidden = true;
        const actions = el('div', 'sp-admin-removal-actions');
        const refreshStatus = () => { void load(ctx); void openDetail(ctx, post.id); };
        const check = btn('Check current status', 'sp-admin-btn', refreshStatus);
        check.hidden = true;
        const cancel = btn('Cancel', 'sp-admin-btn', () => {
            if (ctx.removing) return;
            if (ctx.confirmation?.uncertain) { refreshStatus(); return; }
            ctx.confirmation = null;
            renderDetail(ctx, data);
            Array.from(ctx.detail.querySelectorAll('button')).find(button => button.textContent === 'Remove advertisement')?.focus();
        });
        const submit = btn('Confirm removal', 'sp-admin-danger');
        submit.type = 'submit'; submit.disabled = true;
        actions.append(check, cancel, submit);
        form.append(field('Reason for removal', reason), help, error, actions);
        box.append(eyebrow, title, intro, target, effects, form);
        const confirmation = { post, form, reason, counter, error, check, cancel, submit, uncertain: false };
        ctx.confirmation = confirmation;
        reason.addEventListener('input', () => {
            const length = reason.value.trim().length;
            counter.textContent = reason.value.length + ' / 1000';
            submit.disabled = ctx.removing || confirmation.uncertain || length < 1 || length > 1000 || reason.value.length > 1000;
            if (!confirmation.uncertain) error.hidden = true;
        });
        form.addEventListener('submit', event => {
            event.preventDefault();
            void confirmRemoval(ctx, confirmation);
        });
        ctx.dialogTitle.textContent = 'Confirm moderation action';
        ctx.detail.replaceChildren(box);
        ctx.detail.scrollTop = 0;
        title.focus({ preventScroll: true });
    }

    async function confirmRemoval(ctx, confirmation) {
        if (!isCurrent(ctx) || !ctx.dialog.open || ctx.confirmation !== confirmation ||
            ctx.removing || confirmation.uncertain) return;
        const { post, reason, form, error, submit, cancel, check } = confirmation;
        const value = reason.value.trim();
        if (!value || value.length > 1000 || reason.value.length > 1000) {
            error.textContent = 'Enter a removal reason of 1–1000 characters.';
            error.hidden = false;
            return;
        }
        ctx.removing = true;
        ctx.closeDetail.disabled = true;
        form.setAttribute('aria-busy', 'true');
        reason.disabled = cancel.disabled = submit.disabled = true;
        submit.textContent = 'Removing…';
        error.hidden = true;
        const controller = new AbortController();
        let result;
        try {
            result = await request(ctx, '/posts/' + encodeURIComponent(post.id) + '/remove', controller, { reason: value });
            if (result.postId !== post.id || result.status !== 'removed' || typeof result.alreadyRemoved !== 'boolean') {
                throw new Error('Unrecognised removal response.');
            }
        } catch (failure) {
            if (!isCurrent(ctx) || ctx.confirmation !== confirmation) return;
            // A timeout, network error or malformed/5xx response may follow a committed write.
            // Never automatically retry a destructive request. Refresh the post before retrying.
            const editable = failure.status === 400 || failure.status === 415;
            confirmation.uncertain = !editable;
            check.hidden = editable;
            error.textContent = editable ? failure.message :
                ([401, 403, 404, 409].includes(failure.status)
                    ? failure.message + ' Check the current status before trying again.'
                    : 'Removal could not be confirmed. It may already have completed. Check the current status before trying again.');
            error.hidden = false;
            return;
        } finally {
            ctx.removing = false;
            if (isCurrent(ctx) && ctx.confirmation === confirmation) {
                ctx.closeDetail.disabled = false;
                form.setAttribute('aria-busy', 'false');
                reason.disabled = confirmation.uncertain;
                cancel.disabled = false;
                submit.disabled = confirmation.uncertain;
                submit.textContent = 'Confirm removal';
            }
        }
        if (!isCurrent(ctx) || ctx.confirmation !== confirmation) return;
        const message = result.alreadyRemoved
            ? 'This advertisement was already removed. The existing moderation record has been retained.'
            : 'Advertisement removed from Spotlight. Cloud media cleanup has been queued.';
        ctx.confirmation = null;
        showFeedback(ctx, message);
        // Keep the confirmed result independent of subsequent read requests.
        const box = el('section', 'sp-admin-removal-result');
        box.append(statusBadge('removed'), el('h3', '', 'Advertisement removed'), el('p', '', message));
        if (result.moderation?.reason) {
            box.append(el('p', 'sp-admin-recorded-reason', 'Recorded reason: ' + result.moderation.reason));
        }
        const actions = el('div', 'sp-admin-removal-actions');
        actions.append(
            btn('View updated details', 'sp-admin-btn', () => void openDetail(ctx, post.id)),
            btn('Moderation history', 'sp-admin-btn', () => {
                ctx.dialog.close(); void switchMode(ctx, 'history', post.id);
            }),
            btn('Done', 'primary-btn', () => ctx.dialog.close())
        );
        box.append(actions);
        ctx.dialogTitle.textContent = 'Removal confirmed';
        ctx.detail.replaceChildren(box);
        ctx.detail.scrollTop = 0;
        actions.querySelectorAll('button')[0]?.focus();
        void load(ctx);
    }

    function restrictionBadge(restriction) {
        return el('span', 'pill ' + (restriction.suspended ? 'red' : 'green'),
            restriction.suspended ? 'Suspended' : 'Not suspended');
    }

    function untilText(restriction) {
        return restriction.suspended ? (restriction.suspendedUntil ? date(restriction.suspendedUntil) : 'Indefinite') : '—';
    }

    function validStore(store, id) {
        return store && ID.test(store.id) && (!id || store.id === id) &&
            typeof store.restriction?.suspended === 'boolean' &&
            (!store.restriction.lastAction || ID.test(store.restriction.lastAction.id));
    }

    function storesTable(ctx, stores) {
        if (!stores.every(store => validStore(store))) throw new Error('Unrecognised store restriction response.');
        return table(['Store', 'Plan', 'Spotlight access', 'Suspended until', 'Last action', 'Action'], stores.map(store => [
            subText(store.name, (store.sellerName || 'Seller unavailable') + ' · ' + store.id),
            el('span', '', label(store.plan)), restrictionBadge(store.restriction),
            el('span', '', untilText(store.restriction)),
            subText(store.restriction.lastAction ? label(store.restriction.lastAction.action) : 'No restrictions recorded',
                store.restriction.lastAction ? date(store.restriction.lastAction.createdAt) : ''),
            btn('Manage store', 'sp-admin-btn', () => void openStore(ctx, store.id))
        ]), 'No stores match your search.');
    }

    async function openStore(ctx, id) {
        if (!isCurrent(ctx) || ctx.removing || !ID.test(id)) return;
        ctx.confirmation = null;
        ctx.dialogTitle.textContent = 'Store Spotlight access';
        ctx.detailRequest?.abort();
        ctx.detail.querySelectorAll('video').forEach(video => video.pause());
        const controller = new AbortController();
        ctx.detailRequest = controller;
        ctx.detail.replaceChildren(el('div', 'empty', 'Loading store restrictions…'));
        ctx.detail.scrollTop = 0;
        if (!ctx.dialog.open) ctx.dialog.showModal();
        const stillCurrent = () => isCurrent(ctx) && ctx.dialog.open && ctx.detailRequest === controller;
        try {
            const data = await request(ctx, '/stores/' + encodeURIComponent(id), controller);
            if (!stillCurrent()) return;
            if (!validStore(data.store, id)) throw new Error('Store restriction response unavailable.');
            renderStore(ctx, data.store);
        } catch (error) {
            if (!stillCurrent()) return;
            const box = el('div', 'empty');
            box.append(el('p', '', error.name === 'AbortError' ? 'Store request timed out.' : error.message),
                btn('Try again', 'sp-admin-btn', () => void openStore(ctx, id)));
            ctx.detail.replaceChildren(box);
        }
    }

    function renderStore(ctx, store, confirmationMessage = '') {
        ctx.dialogTitle.textContent = 'Store Spotlight access';
        const r = store.restriction;
        const identity = el('div', 'sp-admin-store-identity');
        const heading = el('h3', '', store.name);
        heading.tabIndex = -1;
        identity.append(el('span', 'sp-admin-kicker', 'PUBLISHING ACCESS'), heading, restrictionBadge(r));
        const copy = el('p', 'sp-admin-muted', r.suspended
            ? 'New Spotlight publications are blocked for this store. Its products, store page and existing advertisements are unaffected.'
            : 'No moderation restriction is currently active. Normal posting quotas still apply.');
        identity.append(copy);
        const facts = detailsGrid([
            ['Store ID', store.id], ['Seller', store.sellerName], ['Plan', label(store.plan)],
            ['Suspended until', untilText(r)]
        ]);
        const recent = el('section', 'sp-admin-store-last');
        recent.append(el('h3', '', 'Latest restriction action'));
        const last = r.lastAction;
        if (last) {
            recent.append(statusBadge(last.action), el('p', 'sp-admin-full-caption', last.reason || '—'),
                el('small', 'sp-admin-muted', date(last.createdAt) + ' · Admin: ' + (last.adminId || '—')));
        } else recent.append(el('p', 'sp-admin-muted', 'No restriction actions recorded.'));
        const buttons = el('div', 'sp-admin-removal-actions');
        buttons.append(
            btn('View store moderation history', 'sp-admin-btn', () => {
                ctx.dialog.close(); void switchMode(ctx, 'history', '', store.id);
            }),
            btn(r.suspended ? 'Reinstate publishing' : 'Suspend publishing',
                r.suspended ? 'primary-btn' : 'sp-admin-danger-outline',
                () => showRestriction(ctx, store))
        );
        ctx.detail.replaceChildren(identity, facts, recent, buttons);
        if (confirmationMessage) {
            const confirmation = el('div', 'sp-admin-store-result', confirmationMessage);
            confirmation.setAttribute('role', 'status');
            ctx.detail.prepend(confirmation);
        }
        ctx.detail.scrollTop = 0;
        heading.focus({ preventScroll: true });
    }

    function showRestriction(ctx, store) {
        if (!isCurrent(ctx) || !ctx.dialog.open || ctx.removing) return;
        const action = store.restriction.suspended ? 'reinstate' : 'suspend';
        const suspending = action === 'suspend';
        const box = el('section', 'sp-admin-removal');
        const title = el('h3', 'sp-admin-removal-title', suspending ? 'Suspend Spotlight publishing?' : 'Restore Spotlight publishing?');
        title.tabIndex = -1;
        const target = el('div', 'sp-admin-removal-target');
        target.append(el('strong', '', store.name), el('p', '', store.sellerName || 'Seller unavailable'),
            el('small', '', 'Store ID: ' + store.id));
        const effects = el('ul', 'sp-admin-removal-effects');
        for (const effect of suspending ? [
            'This store cannot publish or repost Spotlight media until the suspension ends or is lifted.',
            'Its existing ads expire normally. Remove an individual inappropriate ad separately.',
            'The store, products, buyer access and posting quota remain unchanged.'
        ] : [
            'The store can publish again if it meets the normal posting limits.',
            'Removed advertisements will not be restored and prohibited media stays prohibited.',
            'The reason and administrator will be recorded in moderation history.'
        ]) effects.append(el('li', '', effect));
        const form = el('form', 'sp-admin-removal-form');
        const duration = el('select', 'filter');
        options(duration, [['', 'Choose duration'], ...DURATIONS], '');
        duration.required = suspending;
        const reason = el('textarea', 'sp-admin-removal-reason');
        reason.rows = 4; reason.required = true; reason.maxLength = 1000;
        reason.placeholder = suspending ? 'Explain why publishing should be suspended…' : 'Explain why publishing should be restored…';
        reason.setAttribute('aria-describedby', 'sp-admin-store-error');
        const counter = el('span', 'sp-admin-muted', '0 / 1000');
        const error = el('p', 'sp-admin-removal-error');
        error.id = 'sp-admin-store-error'; error.setAttribute('role', 'alert'); error.hidden = true;
        const refresh = () => { void load(ctx); void openStore(ctx, store.id); };
        const check = btn('Check current status', 'sp-admin-btn', refresh); check.hidden = true;
        const cancel = btn('Cancel', 'sp-admin-btn', () => {
            if (ctx.removing) return;
            if (ctx.confirmation?.uncertain) { refresh(); return; }
            ctx.confirmation = null;
            renderStore(ctx, store);
        });
        const submit = btn(suspending ? 'Confirm suspension' : 'Confirm reinstatement', suspending ? 'sp-admin-danger' : 'primary-btn');
        submit.type = 'submit'; submit.disabled = true;
        const buttons = el('div', 'sp-admin-removal-actions');
        buttons.append(check, cancel, submit);
        if (suspending) form.append(field('Suspension duration', duration));
        form.append(field('Reason (required)', reason), counter, error, buttons);
        box.append(el('span', 'sp-admin-kicker', 'MODERATION ACTION'), title, target, effects, form);
        const c = { store, action, uncertain: false };
        ctx.confirmation = c;
        const valid = () => reason.value.trim().length > 0 && reason.value.length <= 1000 &&
            (!suspending || DURATIONS.some(([key]) => key === duration.value));
        const update = () => {
            counter.textContent = reason.value.length + ' / 1000';
            submit.disabled = ctx.removing || c.uncertain || !valid();
            if (!c.uncertain) error.hidden = true;
        };
        reason.addEventListener('input', update);
        duration.addEventListener('change', update);
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (!isCurrent(ctx) || !ctx.dialog.open || ctx.confirmation !== c || ctx.removing || c.uncertain || !valid()) return;
            ctx.removing = true;
            ctx.closeDetail.disabled = duration.disabled = reason.disabled = cancel.disabled = submit.disabled = true;
            form.setAttribute('aria-busy', 'true');
            submit.textContent = 'Saving…'; error.hidden = true;
            let result;
            try {
                result = await request(ctx, '/stores/' + encodeURIComponent(store.id) + '/' + action, new AbortController(), {
                    reason: reason.value.trim(),
                    expectedActionId: store.restriction.lastAction?.id || null,
                    ...(suspending ? { duration: duration.value } : {})
                });
                if (!validStore(result.store, store.id) || result.store.restriction.suspended !== suspending ||
                    result.moderation?.action !== action || result.moderation?.id !== result.store.restriction.lastAction?.id) {
                    throw new Error('Unrecognised moderation response.');
                }
            } catch (failure) {
                if (!isCurrent(ctx) || ctx.confirmation !== c) return;
                const editable = failure.status === 400 || failure.status === 415;
                c.uncertain = !editable; check.hidden = editable;
                error.textContent = editable ? failure.message :
                    ([401, 403, 404, 409].includes(failure.status) ? failure.message + ' Check current status.' :
                        'The result could not be confirmed. Check current status before submitting another action.');
                error.hidden = false;
                return;
            } finally {
                ctx.removing = false;
                if (isCurrent(ctx) && ctx.confirmation === c) {
                    ctx.closeDetail.disabled = cancel.disabled = false;
                    reason.disabled = duration.disabled = c.uncertain;
                    submit.disabled = c.uncertain || !valid();
                    submit.textContent = suspending ? 'Confirm suspension' : 'Confirm reinstatement';
                    form.setAttribute('aria-busy', 'false');
                }
            }
            if (!isCurrent(ctx) || ctx.confirmation !== c) return;
            ctx.confirmation = null;
            const success = suspending ? 'Spotlight publishing suspended for ' + store.name + ' until ' + untilText(result.store.restriction) + '.' :
                'Spotlight publishing reinstated for ' + store.name + '. Normal quotas apply.';
            showFeedback(ctx, success);
            renderStore(ctx, result.store, success);
            void load(ctx);
        });
        ctx.dialogTitle.textContent = 'Confirm store restriction';
        ctx.detail.replaceChildren(box); ctx.detail.scrollTop = 0;
        title.focus({ preventScroll: true });
    }

    async function openDetail(ctx, id) {
        if (!isCurrent(ctx) || ctx.removing || !ID.test(id)) return;
        ctx.confirmation = null;
        ctx.dialogTitle.textContent = 'Advertisement details';
        ctx.detailRequest?.abort();
        ctx.detail.querySelectorAll('video').forEach(video => video.pause());
        const controller = new AbortController();
        ctx.detailRequest = controller;
        ctx.detail.replaceChildren(el('div', 'empty', 'Loading advertisement…'));
        ctx.detail.scrollTop = 0;
        if (!ctx.dialog.open) ctx.dialog.showModal();
        const stillCurrent = () => isCurrent(ctx) && ctx.dialog.open && ctx.detailRequest === controller;
        try {
            const data = await request(ctx, '/posts/' + encodeURIComponent(id), controller);
            if (!stillCurrent()) return;
            if (!data.post || data.post.id !== id) throw new Error('Advertisement response unavailable.');
            renderDetail(ctx, data);
        } catch (error) {
            if (!stillCurrent()) return;
            const box = el('div', 'empty');
            box.append(el('p', '', error.name === 'AbortError' ? 'Preview request timed out.' : error.message),
                btn('Try again', 'sp-admin-btn', () => void openDetail(ctx, id)));
            ctx.detail.replaceChildren(box);
        }
    }

    function unmount() {
        const ctx = current;
        if (!ctx) return;
        current = null;
        ctx.listRequest?.abort(); ctx.detailRequest?.abort();
        if (ctx.dialog.open) ctx.dialog.close();
        ctx.detail.querySelectorAll('video').forEach(video => video.pause());
        ctx.root.remove();
    }

    async function mount(host, config) {
        unmount();
        const root = el('section', 'sp-admin');
        host.replaceChildren(root);
        const ctx = {
            root, apiBase: config.apiBase.replace(/\/+$/, ''),
            onConnection: config.onConnection, onUpdated: config.onUpdated,
            mode: 'posts', filterValue: 'all', storeId: '', postId: '', search: '', page: 1, limit: 12, hasMore: false
        };
        current = ctx;
        build(ctx);
        return switchMode(ctx, 'posts');
    }

    window.adminSpotlight = { mount, unmount, refresh: () => current && load(current) };
})();
