'use strict';
// Change only if your API is hosted somewhere else. Relative paths work on universeweb.co.
const API_BASE = location.hostname === 'localhost' || location.hostname === '127.0.0.1' ? 'https://api.universeweb.co/api' : 'https://api.universeweb.co/api';
const state = { page: 'overview', overview: null, users: [], stores: [], products: [], events: [], daily: [], publicStores: [], loaded: {}, search: '', filter: 'all', pageNo: 1, size: 12, charts: [], busy: false };
const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const number = x => Number(x || 0).toLocaleString('en-GH');
const money = x => 'GH₵ ' + Number(x || 0).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = x => x && !Number.isNaN(new Date(x).getTime()) ? new Date(x).toLocaleDateString('en-GH', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const dateTime = x => x && !Number.isNaN(new Date(x).getTime()) ? new Date(x).toLocaleString('en-GH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const title = x => String(x || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
const safeImage = x => {
    try {
        const u = new URL(x, location.origin);
        return ['https:', 'http:'].includes(u.protocol) ? esc(u.href) : '/images/placeholder.webp';
    }
    catch {
        return '/images/placeholder.webp';
    }
};
const badge = (v, kind = 'ash') => `<span class="pill ${kind}">${esc(v)}</span>`;
const avatar = (url, name) => `<img class="mini-avatar" src="${safeImage(url || '/images/placeholder.webp')}" alt="" loading="lazy" onerror="this.onerror=null;this.src='/images/placeholder.webp'">`;
const person = (name, sub, img) => `<div class="cell-person">${avatar(img, name)}<div><strong>${esc(name || 'Unknown')}</strong><small>${esc(sub || '')}</small></div></div>`;
const stat = (label, value, note, icon, dark = false) => `<div class="stat ${dark ? 'dark' : ''}"><div class="stat-top"><span class="stat-label">${esc(label)}</span><span class="stat-icon">${icon}</span></div><div class="stat-value">${esc(value)}</div><div class="stat-note">${esc(note)}</div></div>`;
const panel = (heading, sub, body, extra = '') => `<article class="panel"><div class="panel-head"><div><h2>${esc(heading)}</h2><div class="panel-sub">${esc(sub)}</div></div>${extra}</div>${body}</article>`;
const empty = (msg = 'No records found') => `<div class="empty">${esc(msg)}</div>`;
const listOrEmpty = (arr, fn, msg) => arr.length ? arr.map(fn).join('') : empty(msg);
const columns = (headers, rows) => `<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.length ? rows.join('') : `<tr><td colspan="${headers.length}">${empty()}</td></tr>`}</tbody></table></div>`;
const row = cells => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
const navLabels = { overview: ['Overview', 'Overview dashboard', 'Your marketplace, at a glance. All metrics come from your UniVerse API.'], users: ['Users', 'User intelligence', 'Explore registered users, affiliation and marketplace participation.'], stores: ['Stores', 'Store directory', 'Understand sellers, subscriptions, listings and growth.'], products: ['Products', 'Product catalogue', 'Monitor marketplace listings, availability and visibility.'], plans: ['Subscriptions', 'Subscription analytics', 'Track free and paid stores and upcoming plan expirations.'], events: ['Activity & events', 'Engagement analytics', 'Explore product views, store views and WhatsApp interest.'], spotlight: ['Spotlight', 'Spotlight moderation', 'Inspect advertisements, seller activity and moderation history.'] };
async function api(path) {
    const r = await fetch(API_BASE + path, { credentials: 'include', headers: { Accept: 'application/json' } }); if (r.status === 401 || r.status === 403)
        throw Object.assign(new Error('Administrator access denied. Sign in with an authorised admin account.'), { auth: true }); if (!r.ok)
        throw new Error(`${path} returned HTTP ${r.status}`); return r.json();
}
async function guard() {
    const r = await api('/auth/me'); if (!r?.user)
        throw new Error('Authentication required'); /* Admin endpoints are the actual permission check. */ /* Admin endpoints are the actual permission check. */ await api('/admin/overview'); return r.user;
}
function showNotice(msg) { $('notice').hidden = !msg; $('notice').textContent = msg || ''; }
function setConnected(ok) { $('apiState').classList.toggle('error', !ok); $('apiState').innerHTML = `<i></i>${ok ? 'API connected' : 'Connection issue'}`; }
function closeMenu() { $('sidebar').classList.remove('open'); $('scrim').classList.remove('open'); }
async function load(page, force = false) {
    const endpoints = { overview: ['overview', 'stores', 'products', 'publicStores'], users: ['users'], stores: ['stores'], products: ['products'], plans: ['stores'], events: ['events'] }; const wanted = endpoints[page] || []; const paths = { overview: '/admin/overview', users: '/admin/users', stores: '/admin/stores', products: '/admin/products', events: '/admin/events', publicStores: '/stores' }; const tasks = wanted.filter(k => force || !state.loaded[k]); if (!tasks.length)
        return; const results = await Promise.allSettled(tasks.map(k => api(paths[k]))); let problems = []; results.forEach((r, i) => {
            const k = tasks[i]; if (r.status === 'fulfilled') {
                const d = r.value;
                state[k] = k === 'overview' ? d : k === 'publicStores' ? (Array.isArray(d) ? d : Array.isArray(d?.stores) ? d.stores : []) : Array.isArray(d) ? d : Array.isArray(d?.[k]) ? d[k] : [];
                if (k === 'events') {
                    state.daily = Array.isArray(d?.daily) ? d.daily : [];
                }
                state.loaded[k] = true;
            }
            else {
                problems.push(`${k}: ${r.reason.message}`);
                if (r.reason.auth)
                    problems.unshift('Admin permission required');
            }
        }); if (problems.length)
        showNotice(`Some data could not be loaded. ${problems.join(' · ')}`);
    else
        showNotice(''); setConnected(problems.length === 0); if (problems.some(x => x.includes('permission') || x.includes('access denied')))
        throw new Error('Access denied');
}
function disposeCharts() {
    state.charts.forEach(c => {
        try {
            c.dispose();
        }
        catch { }
    }); state.charts = [];
}
function makeChart(id, option) {
    const el = $(id); if (!el)
        return; if (typeof echarts === 'undefined') {
            el.innerHTML = empty('Chart library unavailable. Check your internet connection.');
            return;
        } const c = echarts.init(el); c.setOption(option); state.charts.push(c);
}
const chartBase = { grid: { left: 35, right: 16, top: 30, bottom: 38 }, tooltip: { trigger: 'axis', backgroundColor: '#26221d', borderWidth: 0, textStyle: { color: '#fff', fontFamily: 'Montserrat', fontSize: 11 } }, textStyle: { fontFamily: 'Montserrat', color: '#89837a' }, xAxis: { type: 'category', axisLine: { lineStyle: { color: '#ece8e0' } }, axisTick: { show: false }, axisLabel: { fontSize: 10, color: '#999188' } }, yAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#f2eee8' } }, axisLabel: { fontSize: 10, color: '#999188' } } };
function growthChart() {
    const data = state.overview?.growth || []; if (!data.length) {
        $('growthChart').innerHTML = empty('No historical growth data available.');
        return;
    } makeChart('growthChart', { ...chartBase, legend: { bottom: 0, icon: 'circle', textStyle: { fontSize: 10, color: '#938b80' } }, grid: { left: 35, right: 16, top: 25, bottom: 55 }, xAxis: { ...chartBase.xAxis, data: data.map(x => x.label) }, series: [{ name: 'Users', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 3, color: '#b9812e' }, itemStyle: { color: '#b9812e' }, areaStyle: { color: 'rgba(185,129,46,.09)' }, data: data.map(x => x.users || 0) }, { name: 'Stores', type: 'line', smooth: true, symbolSize: 7, lineStyle: { width: 3, color: '#38342e' }, itemStyle: { color: '#38342e' }, data: data.map(x => x.stores || 0) }] });
}
function eventChart() {
    const d = state.daily; if (!d.length) {
        $('eventsChart').innerHTML = empty('No daily engagement data available.');
        return;
    } makeChart('eventsChart', { ...chartBase, legend: { bottom: 0, icon: 'circle', textStyle: { fontSize: 10 } }, grid: { left: 40, right: 15, top: 25, bottom: 55 }, xAxis: { ...chartBase.xAxis, data: d.map(x => String(x._id || '').slice(5)) }, series: [{ name: 'Store views', type: 'line', smooth: true, data: d.map(x => x.storeViews || 0), itemStyle: { color: '#b9812e' } }, { name: 'Product views', type: 'line', smooth: true, data: d.map(x => x.productViews || 0), itemStyle: { color: '#34302b' } }, { name: 'WhatsApp clicks', type: 'line', smooth: true, data: d.map(x => x.clicks || 0), itemStyle: { color: '#2b9c76' } }] });
}
function planBar() { const s = state.overview?.stats || {}; const total = Number(s.totalStores || state.stores.length); const groups = [['Free', s.freeStores ?? state.stores.filter(x => !x.plan || x.plan === 'free').length, '#d9d3ca'], ['Premium', s.premiumStores ?? state.stores.filter(x => x.plan === 'premium').length, '#b9812e'], ['Organisational', s.orgStores ?? state.stores.filter(x => x.plan === 'organizational').length, '#26221d']]; return `<div class="distribution">${groups.map(([name, count, color]) => `<div class="dist-row"><div class="dist-meta"><span>${name}</span><strong>${number(count)} · ${total ? Math.round(count / total * 100) : 0}%</strong></div><div class="track"><div class="fill" style="width:${total ? Math.min(100, count / total * 100) : 0}%;background:${color}"></div></div></div>`).join('')}</div>`; }
function topStores() { const ranked = [...state.publicStores].sort((a, b) => Number(b.engagementScore || b.engagement?.score || 0) - Number(a.engagementScore || a.engagement?.score || 0)).slice(0, 5); return `<div class="rank-list">${listOrEmpty(ranked, (s, i) => `<div class="rank-item"><span class="rank-no">${String(i + 1).padStart(2, '0')}</span>${avatar(s.storeLogo, s.storeName)}<div class="rank-info"><strong>${esc(s.storeName || 'Unnamed store')}</strong><small>${esc(s.sellerName || s.storeCategory || 'Store')}</small></div>${badge(title(s.plan || 'free'), s.plan === 'premium' ? 'gold' : 'ash')}</div>`, 'No public stores returned.')}</div>`; }
function activity() { const records = [...state.stores.slice(0, 12).map(s => ({ name: s.storeName, action: 'Store created', time: s.createdAt })), ...state.products.slice(0, 12).map(p => ({ name: p.productName, action: 'Product listed', time: p.createdAt }))].filter(x => x.time).sort((a, b) => new Date(b.time) - new Date(a.time)).slice(0, 6); return `<div class="activity-list">${listOrEmpty(records, r => `<div class="activity-item"><div class="mini-avatar" style="display:grid;place-items:center;color:#a77632;background:#faf0de;font-size:18px">↗</div><div class="activity-info"><strong>${esc(r.name || 'Untitled')}</strong><small>${esc(r.action)} · ${esc(dateTime(r.time))}</small></div></div>`, 'No recent store or product additions.')}</div>`; }
function overview() { const s = state.overview?.stats || {}; const g = state.overview?.growth || []; const recent = g[g.length - 1] || {}; return `<div class="stats-grid">${stat('Registered users', number(s.totalUsers), `+${number(recent.users)} in latest period`, '♙', true)}${stat('Marketplace stores', number(s.totalStores), `+${number(recent.stores)} in latest period`, '▣')}${stat('Listed products', number(s.totalProducts), 'Across all stores', '◈')}${stat('Paid-plan stores', number(Number(s.premiumStores || 0) + Number(s.orgStores || 0)), 'Premium + organisational', '♛')}</div><div class="panel-grid">${panel('Marketplace growth', 'New users and stores across reporting periods', '<div id="growthChart" class="chart"></div>', badge('GROWTH', 'gold'))}${panel('Subscription mix', 'Distribution across available store plans', planBar())}</div><div class="panel-grid equal">${panel('Store spotlight', 'Publicly listed stores, ranked where engagement scores are available', topStores())}${panel('Recent additions', 'Latest store and product creations', activity())}</div>${panel('Latest stores', 'A quick view of recently created stores', columns(['Store', 'Owner', 'Plan', 'Products', 'Created'], [...state.stores].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8).map(s => row([person(s.storeName, s.storeCategory, s.storeLogo), esc(s.owner?.name || s.sellerName || '—'), badge(title(s.plan || 'free'), s.plan === 'premium' ? 'gold' : 'ash'), number(s.productCount), date(s.createdAt)]))))}`; }
const definitions = { users: { headers: ['User', 'Email', 'University', 'Affiliation', 'Store', 'Joined'], fields: u => [u.name, u.email, u.university, u.affiliation, u.store?.storeName], row: u => row([person(u.name, u.affiliation, u.picture), esc(u.email || '—'), esc(u.university || '—'), badge(title(u.affiliation || 'External'), u.affiliation === 'student_verified' ? 'green' : u.affiliation === 'student_pending' ? 'gold' : 'ash'), esc(u.store?.storeName || '—'), date(u.createdAt)]) }, stores: { headers: ['Store', 'Owner', 'Category', 'Listings', 'Plan', 'Created'], fields: s => [s.storeName, s.owner?.name, s.sellerName, s.storeCategory, s.plan], row: s => row([person(s.storeName, s.storeCategory, s.storeLogo), esc(s.owner?.name || s.sellerName || '—'), esc(s.storeCategory || '—'), number(s.productCount), badge(title(s.plan || 'free'), s.plan === 'premium' ? 'gold' : 'ash'), date(s.createdAt)]) }, products: { headers: ['Product', 'Store', 'Category', 'Price', 'Stock', 'Visibility'], fields: p => [p.productName, p.storeId?.storeName, p.productCategory], row: p => row([person(p.productName, p.productCategory, p.productImage), esc(p.storeId?.storeName || '—'), esc(p.productCategory || '—'), money(p.productPrice), number(p.productStock), p.hidden ? badge('Hidden', 'red') : p.featured ? badge('Featured', 'gold') : badge('Listed', 'green')]) }, plans: { headers: ['Store', 'Owner', 'Plan', 'Activated', 'Expires', 'Remaining'], fields: s => [s.storeName, s.owner?.name, s.plan], row: s => { const remaining = s.planExpiresAt ? Math.ceil((new Date(s.planExpiresAt) - Date.now()) / 86400000) : null; return row([person(s.storeName, s.owner?.name, s.storeLogo), esc(s.owner?.name || s.sellerName || '—'), badge(title(s.plan), 'gold'), date(s.planActivatedAt), date(s.planExpiresAt), remaining === null ? '—' : badge(remaining < 0 ? 'Expired' : `${remaining} days`, remaining <= 5 ? 'red' : 'green')]); } }, events: { headers: ['Event', 'Store', 'Product', 'Recorded'], fields: e => [e.type, e.storeId?.storeName, e.productId?.productName], row: e => row([badge(title(e.type), 'gold'), esc(e.storeId?.storeName || '—'), esc(e.productId?.productName || '—'), dateTime(e.createdAt)]) } };
function rowsFor(page) {
    if (page === 'plans')
        return state.stores.filter(s => ['premium', 'organizational'].includes(s.plan)); return state[page] || [];
}
function renderTable() {
    const key = state.page, def = definitions[key]; if (!def)
        return; let rows = rowsFor(key); const q = state.search.toLowerCase().trim(); if (q)
        rows = rows.filter(x => def.fields(x).some(v => String(v ?? '').toLowerCase().includes(q))); if (state.filter !== 'all') {
            rows = rows.filter(x => key === 'users' ? (state.filter === 'seller' ? !!x.store : !x.store) : key === 'stores' || key === 'plans' ? (x.plan || 'free') === state.filter : key === 'products' ? (state.filter === 'hidden' ? !!x.hidden : state.filter === 'featured' ? !!x.featured : !x.hidden) : x.type === state.filter);
        } const total = rows.length, pages = Math.max(1, Math.ceil(total / state.size)); state.pageNo = Math.min(state.pageNo, pages); const visible = rows.slice((state.pageNo - 1) * state.size, state.pageNo * state.size); $('tableHost').innerHTML = columns(def.headers, visible.map(def.row)); $('tableMeta').textContent = `${number(total)} records · Showing ${total ? (state.pageNo - 1) * state.size + 1 : 0}–${Math.min(total, state.pageNo * state.size)}`; $('pageMeta').textContent = `${state.pageNo} / ${pages}`; $('prev').disabled = state.pageNo <= 1; $('next').disabled = state.pageNo >= pages;
}
function tablePage(key) { const filters = { users: [['all', 'All users'], ['seller', 'Store owners'], ['other', 'Without stores']], stores: [['all', 'All plans'], ['free', 'Free'], ['premium', 'Premium'], ['organizational', 'Organisational']], products: [['all', 'All products'], ['featured', 'Featured'], ['hidden', 'Hidden'], ['visible', 'Visible']], plans: [['all', 'All paid plans'], ['premium', 'Premium'], ['organizational', 'Organisational']], events: [['all', 'All events'], ['store_view', 'Store views'], ['product_view', 'Product views'], ['whatsapp_click', 'WhatsApp clicks']] }; const extra = key === 'plans' ? `<div class="mini-metrics">${[['Premium stores', state.stores.filter(s => s.plan === 'premium').length], ['Organisational stores', state.stores.filter(s => s.plan === 'organizational').length], ['Paid-plan stores', rowsFor('plans').length]].map(([a, b]) => `<div class="mini-metric"><span>${esc(a)}</span><strong>${number(b)}</strong></div>`).join('')}</div>` : key === 'events' ? `<div class="mini-metrics">${[['Store views', state.events.filter(e => e.type === 'store_view').length], ['Product views', state.events.filter(e => e.type === 'product_view').length], ['WhatsApp clicks', state.events.filter(e => e.type === 'whatsapp_click').length]].map(([a, b]) => `<div class="mini-metric"><span>${esc(a)} · returned event records</span><strong>${number(b)}</strong></div>`).join('')}</div>${panel('Engagement over time', 'Daily activity returned by the events API', '<div id="eventsChart" class="chart"></div>')}` : ''; return `${extra}<article class="panel"><div class="panel-head"><div><h2>${esc(navLabels[key][0])} directory</h2><div class="panel-sub">Search, filter and explore records returned by the API</div></div>${badge('LIVE DATA', 'gold')}</div><div class="table-tools"><input class="search" id="search" type="search" placeholder="Search ${esc(key)}…" autocomplete="off" value="${esc(state.search)}"><select class="filter" id="filter">${filters[key].map(([v, l]) => `<option value="${v}" ${state.filter === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><select class="filter" id="pageSize"><option value="12" ${state.size === 12 ? 'selected' : ''}>12 rows</option><option value="25" ${state.size === 25 ? 'selected' : ''}>25 rows</option><option value="50" ${state.size === 50 ? 'selected' : ''}>50 rows</option></select></div><div id="tableHost"></div><div class="table-foot"><span id="tableMeta"></span><div class="pager"><button id="prev" aria-label="Previous page">←</button><span id="pageMeta"></span><button id="next" aria-label="Next page">→</button></div></div></article>`; }
function render() {
    disposeCharts(); $('content').innerHTML = state.page === 'overview' ? overview() : tablePage(state.page); if (state.page === 'overview')
        growthChart();
    else {
        renderTable();
        $('search').addEventListener('input', e => { state.search = e.target.value; state.pageNo = 1; renderTable(); });
        $('filter').addEventListener('change', e => { state.filter = e.target.value; state.pageNo = 1; renderTable(); });
        $('pageSize').addEventListener('change', e => { state.size = Number(e.target.value); state.pageNo = 1; renderTable(); });
        $('prev').addEventListener('click', () => { state.pageNo--; renderTable(); });
        $('next').addEventListener('click', () => { state.pageNo++; renderTable(); });
        if (state.page === 'events')
            eventChart();
    }
}
async function navigate(page, force = false) {
    if (state.busy)
        return; state.busy = true; window.adminSpotlight?.unmount(); state.page = page; $('exportBtn').hidden = page === 'spotlight'; state.search = ''; state.filter = 'all'; state.pageNo = 1; const [crumb, h1, description] = navLabels[page]; $('crumb').textContent = crumb; $('pageTitle').innerHTML = `${esc(h1.split(' ')[0])} <span class="heading-light">${esc(h1.split(' ').slice(1).join(' '))}</span>`; $('pageDescription').textContent = description; document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page)); closeMenu(); $('content').innerHTML = empty('Loading your data…'); try {
            if (page === 'spotlight') {
                disposeCharts();
                showNotice('');
                await window.adminSpotlight.mount($('content'), {
                    apiBase: API_BASE,
                    onConnection: setConnected,
                    onUpdated: () => { $('updated').textContent = `Updated ${new Date().toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })}`; }
                });
                return;
            }
            await load(page, force);
            render();
            $('updated').textContent = `Updated ${new Date().toLocaleTimeString('en-GH', { hour: '2-digit', minute: '2-digit' })}`;
        }
    catch (e) {
        showNotice(e.message);
        $('content').innerHTML = empty('Unable to load this section. Check your permissions and API connection.');
    }
    finally {
        state.busy = false;
    }
}
function csvExport() {
    if (state.page === 'spotlight') return;
    const key = state.page; if (key === 'overview') {
        showNotice('Open a data directory (Users, Stores, Products, Subscriptions or Events) to export its records.');
        return;
    } const rows = rowsFor(key); const def = definitions[key]; const fields = { users: u => [u.name, u.email, u.university, u.affiliation, u.store?.storeName, u.createdAt], stores: s => [s.storeName, s.owner?.name || s.sellerName, s.storeCategory, s.productCount, s.plan, s.createdAt], products: p => [p.productName, p.storeId?.storeName, p.productCategory, p.productPrice, p.productStock, p.hidden ? 'Hidden' : p.featured ? 'Featured' : 'Listed'], plans: s => [s.storeName, s.owner?.name || s.sellerName, s.plan, s.planActivatedAt, s.planExpiresAt, s.planExpiresAt ? Math.ceil((new Date(s.planExpiresAt) - Date.now()) / 86400000) : ''], events: e => [e.type, e.storeId?.storeName, e.productId?.productName, e.createdAt] }; const quote = v => '"' + String(v ?? '').replace(/^[=+@\-\t\r]/, '\'$&').replace(/"/g, '""') + '"'; const csv = '\ufeff' + [def.headers, ...rows.map(fields[key])].map(r => r.map(quote).join(',')).join('\r\n'); const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); const a = document.createElement('a'); a.href = url; a.download = `universe-${key}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function init() {
    const now = new Date(); $('today').textContent = now.toLocaleDateString('en-GH', { month: 'short', day: 'numeric', year: 'numeric' }).toUpperCase(); $('year').textContent = now.getFullYear(); $('openNav').onclick = () => { $('sidebar').classList.add('open'); $('scrim').classList.add('open'); }; $('closeNav').onclick = closeMenu; $('scrim').onclick = closeMenu; document.querySelectorAll('[data-page]').forEach(b => b.onclick = () => navigate(b.dataset.page)); $('refresh').onclick = () => state.page === 'spotlight' ? window.adminSpotlight.refresh() : navigate(state.page, true); $('exportBtn').onclick = csvExport; $('logout').onclick = async () => {
        try {
            await fetch(API_BASE + '/auth/logout', { method: 'POST', credentials: 'include' });
        }
        finally {
            location.href = '/components/login.html';
        }
    }; window.addEventListener('resize', () => state.charts.forEach(c => c.resize())); document.addEventListener('keydown', e => {
        if (e.key === 'Escape')
            closeMenu();
    }); (async () => {
        try {
            await guard();
            setConnected(true);
            await navigate('overview');
        }
        catch (e) {
            setConnected(false);
            showNotice(e.message);
            $('content').innerHTML = `<div class="panel">${empty('Admin access is required. Please sign in with an authorised account.')}<div style="text-align:center;padding-bottom:30px"><a class="primary-btn" href="/components/login.html">Go to sign in</a></div></div>`;
        }
    })();
}
document.addEventListener('DOMContentLoaded', init);
