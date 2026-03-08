// ── SafeGuard Pro · Admin Dashboard ──────────────────────────────────────────
'use strict';

const API_BASE_URL = window.location.origin;

// ─── Auth Check ───────────────────────────────────────────────────────────────
// Only run auth check if we are NOT on the login page
(function () {
    const isLoginPage = window.location.pathname.includes('login');
    if (isLoginPage) return;
    const token = sessionStorage.getItem('sg_auth_token');
    if (!token) {
        window.location.replace('/admin');
    }
})();

// ─── Cached State ─────────────────────────────────────────────────────────────
// Store a stable, sorted JSON string of the last known state.
// We ONLY re-render a section when its data actually changes.
const _state = {
    stats: null,
    scams: null
};

// ─── Utilities ────────────────────────────────────────────────────────────────
function fmt(n) { return new Intl.NumberFormat('en-US').format(n || 0); }

function timeAgo(iso) {
    if (!iso) return 'N/A';
    const diff = Math.round((Date.now() - new Date(iso)) / 1000);
    if (diff < 60) return diff + 's ago';
    if (diff < 3600) return Math.round(diff / 60) + 'm ago';
    if (diff < 86400) return Math.round(diff / 3600) + 'h ago';
    return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(iso));
}

function esc(s) {
    if (!s) return '';
    return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function stableJSON(obj) {
    // Produces a deterministic JSON string regardless of key insertion order
    if (Array.isArray(obj)) return '[' + obj.map(stableJSON).join(',') + ']';
    if (obj && typeof obj === 'object') {
        return '{' + Object.keys(obj).sort().map(k => JSON.stringify(k) + ':' + stableJSON(obj[k])).join(',') + '}';
    }
    return JSON.stringify(obj);
}

// ─── Fetch & Diff ─────────────────────────────────────────────────────────────
let _busy = false;

async function loadData() {
    if (_busy) return;
    _busy = true;
    try {
        const token = sessionStorage.getItem('sg_auth_token');
        const headers = token ? { 'Authorization': 'Basic ' + token } : {};

        const [sRes, rRes] = await Promise.all([
            fetch(API_BASE_URL + '/stats', { headers }),
            fetch(API_BASE_URL + '/recent-scams?limit=10', { headers })
        ]);

        // Handle expired / invalid session
        if (sRes.status === 401 || rRes.status === 401) {
            sessionStorage.removeItem('sg_auth_token');
            window.location.replace('/admin');
            return;
        }

        const stats = await sRes.json();
        const scamsObj = await rRes.json();

        // Compare against last known state — only re-render on actual changes
        const newStatsKey = stableJSON(stats);
        const newScamsKey = stableJSON(scamsObj.scams || []);

        if (newStatsKey !== _state.stats) {
            _state.stats = newStatsKey;
            renderMetrics(stats);
            renderSources(stats.by_source || {});
            renderRisk(stats.by_risk_level || {});
        }

        if (newScamsKey !== _state.scams) {
            _state.scams = newScamsKey;
            renderFeed(scamsObj.scams || []);
        }

    } catch (err) {
        console.error('[Dashboard] Fetch error:', err);
    } finally {
        _busy = false;
    }
}

// ─── Metric Cards ─────────────────────────────────────────────────────────────
function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
}

function renderMetrics(stats) {
    setText('total-messages', fmt(stats.total_messages));
    setText('scams-detected', fmt(stats.scams_detected));
    setText('women-threats', fmt(stats.women_threats));
    setText('cache-size', fmt(stats.cache_size));
}

// ─── Source Intelligence ──────────────────────────────────────────────────────
const SOURCE_ICONS = {
    whatsapp: { icon: 'fa-brands fa-whatsapp', color: '#25D366', bg: 'rgba(37,211,102,0.1)' },
    gmail: { icon: 'fa-solid fa-envelope', color: '#EA4335', bg: 'rgba(234,67,53,0.1)' },
    sms: { icon: 'fa-solid fa-comment-sms', color: '#60A5FA', bg: 'rgba(96,165,250,0.1)' },
    default: { icon: 'fa-solid fa-globe', color: 'var(--text-tertiary)', bg: 'rgba(255,255,255,0.05)' }
};

function renderSources(data) {
    const list = document.getElementById('source-list');
    if (!list) return;

    const sorted = Object.entries(data).sort((a, b) => b[1] - a[1]);

    if (sorted.length === 0) {
        list.innerHTML = '<div class="text-muted text-sm text-center py-4">Awaiting vector data</div>';
        document.getElementById('top-source').textContent = '...';
        return;
    }

    document.getElementById('top-source').textContent = sorted[0][0].toUpperCase();

    list.innerHTML = sorted.slice(0, 3).map(([name, count], idx) => {
        const cfg = SOURCE_ICONS[name.toLowerCase()] || SOURCE_ICONS.default;
        const col = idx === 0 ? 'var(--danger)' : cfg.color;
        const bg = idx === 0 ? 'var(--danger-dim)' : cfg.bg;
        return `
        <div class="source-card">
            <div class="source-info">
                <div class="source-icon" style="background:${bg};color:${col}">
                    <i class="${cfg.icon}"></i>
                </div>
                <div>
                    <div class="s-name">${esc(name)}</div>
                    <div class="s-count">${idx === 0 ? 'Primary Vector' : 'Secondary Vector'}</div>
                </div>
            </div>
            <div class="source-stat">${fmt(count)} hits</div>
        </div>`;
    }).join('');
}

// ─── Risk Distribution ────────────────────────────────────────────────────────
const RISK_ORDER = ['critical', 'high', 'medium', 'low'];

function renderRisk(data) {
    const el = document.getElementById('risk-distribution');
    if (!el) return;

    const total = Object.values(data).reduce((a, b) => a + b, 0);
    if (total === 0) {
        el.innerHTML = '<div class="text-muted text-sm text-center">No risk profile yet.</div>';
        return;
    }

    el.innerHTML = RISK_ORDER
        .filter(l => data[l])
        .map(level => {
            const pct = Math.round((data[level] / total) * 100);
            return `
            <div class="risk-bar-group">
                <div class="bar-labels">
                    <span class="bar-name">${level}</span>
                    <span class="bar-value">${pct}%</span>
                </div>
                <div class="bar-track">
                    <div class="bar-fill fill-${level}" style="width:${pct}%"></div>
                </div>
            </div>`;
        }).join('');
}

// ─── Live Threat Feed ─────────────────────────────────────────────────────────
function renderFeed(scams) {
    const tbody = document.getElementById('alerts-table-body');
    if (!tbody) return;

    if (!scams || scams.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4">
            <div class="empty-state text-center text-muted" style="padding:40px">
                <i class="fa-solid fa-shield-check" style="font-size:32px;margin-bottom:12px;display:block"></i>
                <p>Zero active threats detected</p>
            </div>
        </td></tr>`;
        return;
    }

    tbody.innerHTML = scams.map(scam => {
        const initial = (/[A-Z]/i.test(scam.sender[0]) ? scam.sender[0] : '?').toUpperCase();
        const pct = Math.round((scam.confidence || 0) * 100);
        const snippet = esc(scam.message || '');
        const src = (scam.source || 'unknown').toLowerCase();
        const avatarStyle = src === 'gmail'
            ? 'background:rgba(234,67,53,0.2);color:#EA4335'
            : 'background:rgba(255,255,255,0.1);color:#fff';
        const srcIcon = src === 'whatsapp' ? 'fa-brands fa-whatsapp'
            : src === 'gmail' ? 'fa-solid fa-envelope'
                : 'fa-solid fa-message';
        return `
        <tr>
            <td>
                <div class="sender-cell">
                    <div class="sender-avatar" style="${avatarStyle}">${initial}</div>
                    <div class="sender-details">
                        <span class="s-id">${esc(scam.sender)}</span>
                        <span class="s-platform">
                            <i class="${srcIcon}"></i>
                            ${esc(scam.source)} &bull; ${timeAgo(scam.timestamp)}
                        </span>
                    </div>
                </div>
            </td>
            <td>
                <div class="snippet-text snippet-hover" data-fulltext="${snippet}">
                    <i class="fa-solid fa-quote-left" style="font-size:10px;opacity:.4;margin-right:6px"></i>${snippet}
                </div>
            </td>
            <td><span class="chip ${esc(scam.risk_level)}">${esc(scam.risk_level)}</span></td>
            <td>
                <div style="font-size:12px;font-weight:500;display:flex;gap:6px;align-items:center">
                    <i class="fa-solid fa-robot text-muted"></i> ${pct}% Confidence
                </div>
            </td>
        </tr>`;
    }).join('');

    setupTooltips();
}

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function setupTooltips() {
    const tip = document.getElementById('tooltip');
    if (!tip) return;
    document.querySelectorAll('.snippet-hover').forEach(el => {
        el.addEventListener('mousemove', e => {
            tip.style.opacity = '1';
            tip.innerHTML = `<strong>Raw Intercept:</strong><br><span style="color:var(--text-secondary)">${el.getAttribute('data-fulltext')}</span>`;
            let x = e.pageX, y = e.pageY - 15;
            if (x + 125 > window.innerWidth) x = window.innerWidth - 125;
            tip.style.left = x + 'px';
            tip.style.top = y + 'px';
        });
        el.addEventListener('mouseleave', () => { tip.style.opacity = '0'; });
    });
}

// ─── Navigation ───────────────────────────────────────────────────────────────
function setupNavigation() {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', e => {
            e.preventDefault();
            if (link.id === 'logout-btn') {
                sessionStorage.removeItem('sg_auth_token');
                window.location.replace('/admin');
                return;
            }
            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
            const target = document.getElementById('tab-' + link.getAttribute('data-tab'));
            if (target) target.classList.add('active');
        });
    });
}

// ─── Settings Toggles ─────────────────────────────────────────────────────────
function setupToggles() {
    document.querySelectorAll('.toggle-switch').forEach(t => {
        t.addEventListener('click', () => t.classList.toggle('active'));
    });
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    setupNavigation();
    setupToggles();
    loadData(); // Initial load
    setInterval(loadData, 30000); // Silent background refresh every 30s
});
