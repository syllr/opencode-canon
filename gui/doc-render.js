// Shared render helpers for debt preview embeds.
function esc(value) {
    return String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function commonCss() {
    return `
:root{color-scheme:light dark;--bg:#f7f8fa;--panel:#fff;--text:#1f2937;--muted:#64748b;--border:#e2e8f0;--accent:#2563eb;--soft:#eff6ff;--warn:#b45309}
@media (prefers-color-scheme:dark){:root{--bg:#10151d;--panel:#171d27;--text:#e5e7eb;--muted:#94a3b8;--border:#2a3444;--accent:#60a5fa;--soft:#1b2a41;--warn:#fbbf24}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
.badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;background:var(--soft);color:var(--accent);font-weight:600}.badge.warn{background:#fef3c7;color:var(--warn)}.muted{color:var(--muted)}
.quote-bar{position:fixed;z-index:2147483646;display:none;align-items:center;gap:2px;padding:2px;border-radius:8px;background:var(--panel);box-shadow:0 0 0 1px var(--border),0 4px 14px rgba(15,23,42,.14)}.quote-bar.show{display:inline-flex}.quote-bar-btn{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:var(--text);font-family:inherit;font-size:13px;font-weight:530;line-height:20px;letter-spacing:-.04px;cursor:pointer;white-space:nowrap}.quote-bar-btn:hover{background:var(--soft)}.quote-bar-btn:active{background:color-mix(in srgb,var(--accent) 12%,transparent)}@media print{body{padding:0}}
`;
}

module.exports = {
    esc,
    commonCss,
};
