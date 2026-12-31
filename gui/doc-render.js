// Shared render helpers for contract and debt preview embeds.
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
:root{color-scheme:light dark;--bg:#f7f8fa;--panel:#fff;--text:#1f2937;--muted:#64748b;--border:#e2e8f0;--accent:#2563eb;--soft:#eff6ff;--warn:#b45309;--good:#047857;--code:#f1f5f9}
@media (prefers-color-scheme:dark){:root{--bg:#10151d;--panel:#171d27;--text:#e5e7eb;--muted:#94a3b8;--border:#2a3444;--accent:#60a5fa;--soft:#1b2a41;--warn:#fbbf24;--good:#34d399;--code:#1f2937}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;padding:20px 22px 40px}
h1{font-size:22px;margin:0 0 6px}h2{font-size:16px;margin:22px 0 8px;border-bottom:1px solid var(--border);padding-bottom:6px}h3{font-size:14px;margin:14px 0 6px}h4{margin:8px 0 6px;font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.header{margin-bottom:14px}.meta{color:var(--muted);font-size:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;background:var(--soft);color:var(--accent);font-weight:600}.badge.outbound{background:#fef3c7;color:#92400e}.badge.ok{background:#dcfce7;color:var(--good)}.badge.warn{background:#fef3c7;color:var(--warn)}
.desc{white-space:pre-wrap;color:var(--text);margin:8px 0;padding:12px 14px;background:var(--panel);border:1px solid var(--border);border-radius:8px}
.section{margin-top:8px}.muted{color:var(--muted)}.lead{font-weight:500;margin:6px 0 10px}.empty{color:var(--muted);margin:6px 0}.warning{color:var(--warn);font-size:12px;margin-top:4px}
.cards{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}.blk{background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin:8px 0;transition:border-color .12s,box-shadow .12s}.blk:hover{border-color:var(--accent)}.blk.is-quoted{border-color:var(--accent);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 25%,transparent)}
.cards .blk{margin:0}.card-title{font-weight:600;margin-bottom:4px}.card-title .badge{margin-left:4px}
.table-wrap{overflow-x:auto;background:var(--panel);border:1px solid var(--border);border-radius:8px}table{border-collapse:collapse;width:100%;font-size:12px}th,td{padding:7px 9px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}th{font-size:11px;color:var(--muted);background:color-mix(in srgb,var(--panel) 80%,var(--bg));font-weight:600}tr:last-child td{border-bottom:0}tbody tr:hover{background:var(--soft)}
.list{margin:8px 0;padding-left:18px;background:var(--panel);border:1px solid var(--border);border-radius:8px;padding:8px 12px 8px 28px}.list li{padding:3px 0}.list li+li{border-top:1px dashed var(--border)}
.tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:4px;background:var(--soft);color:var(--accent);margin-right:4px}.rule-id{font-weight:700;color:var(--accent);margin-right:4px}
.toolbar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.filter{background:var(--panel);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:5px 8px;font:inherit;min-width:220px}
.rules .blk,.transitions .blk{padding:7px 10px}.chips{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.node-chip,.state-chip{display:inline-block;padding:3px 8px;border-radius:6px;border:1px solid var(--border);background:var(--panel);font-size:12px}.node-chip:hover{border-color:var(--accent)}.node-chip.tech{background:#fff7ed}.node-chip.biz{background:var(--soft)}
.graph-groups{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}.group-title{font-weight:600;margin-bottom:4px}.edges{display:grid;gap:6px;margin-top:10px}.edge{display:flex;gap:8px;align-items:center;background:var(--panel);border:1px solid var(--border);border-radius:6px;padding:6px 9px;font-size:12px}.edge-arrow{color:var(--muted)}.edge-end{font-weight:500}
.cap-grid{display:grid;gap:8px;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));margin:8px 0}.cap{background:var(--panel);border:1px solid var(--border);border-left:4px solid var(--border);border-radius:7px;padding:8px 10px}.cap.core{border-left-color:#dc2626}.cap.support{border-left-color:#d97706}.cap.edge{border-left-color:#64748b}.cap.planned{border-style:dashed;border-left-style:dashed}.cap-name{font-weight:600}.cap-desc{font-size:11px;color:var(--muted);margin-top:2px}.cap-meta{font-size:10px;color:var(--muted);margin-top:4px}.filters{display:flex;gap:4px}.filters button{border:1px solid var(--border);background:var(--panel);color:var(--text);border-radius:5px;padding:3px 8px;font-size:11px;cursor:pointer}.filters button.active{border-color:var(--accent);color:var(--accent)}
.journey{margin:8px 0;padding-left:22px}.journey-step{padding:5px 0;border-bottom:1px dashed var(--border)}.journey-step.ctl{color:var(--muted);font-size:11px;list-style:none;margin-left:-16px}.arrow{color:var(--accent);margin:0 6px}.step-text{margin-left:6px}.step-control{font-family:ui-monospace,monospace}
.story-title{font-weight:600;margin-bottom:3px}.story-text{font-size:12px;color:var(--text)}
.diagram-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px}.diagram-title{font-weight:600}.diagram-zoom{display:flex;align-items:center;gap:4px}.diagram-zoom button{height:24px;min-width:24px;padding:0 7px;border:1px solid var(--border);border-radius:5px;background:var(--panel);color:var(--text);font-family:inherit;font-size:12px;cursor:pointer}.diagram-zoom button:hover{border-color:var(--accent);background:var(--soft)}.diagram-zoom span{min-width:38px;text-align:center;color:var(--muted);font-size:12px}.diagram-frame-wrap{height:560px;border:1px solid var(--border);border-radius:6px;overflow:auto;background:#fff;position:relative}.diagram-svg-wrap.is-pannable{cursor:grab}.diagram-svg-wrap.is-panning{cursor:grabbing;user-select:none}.diagram-svg-wrap.is-panning .diagram-svg{pointer-events:none}.diagram-svg{width:100%;min-height:100%}.diagram-svg svg{display:block;max-width:100%;height:auto}.diagram-loading{position:absolute;left:12px;top:12px;color:var(--muted);font-size:12px}.links{display:grid;gap:6px;margin:8px 0}.links .blk{margin:0;padding:7px 10px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--code);padding:1px 4px;border-radius:4px;font-size:11px}
.toast{position:fixed;right:18px;bottom:18px;background:var(--text);color:var(--bg);padding:8px 12px;border-radius:6px;font-size:12px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:99}.toast.show{opacity:.95}
.quote-bar{position:fixed;z-index:2147483646;display:none;align-items:center;gap:2px;padding:2px;border-radius:8px;background:var(--panel);box-shadow:0 0 0 1px var(--border),0 4px 14px rgba(15,23,42,.14)}.quote-bar.show{display:inline-flex}.quote-bar-btn{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:var(--text);font-family:inherit;font-size:13px;font-weight:530;line-height:20px;letter-spacing:-.04px;cursor:pointer;white-space:nowrap}.quote-bar-btn:hover{background:var(--soft)}.quote-bar-btn:active{background:color-mix(in srgb,var(--accent) 12%,transparent)}.quote-bar-btn svg{width:16px;height:16px;display:block;flex-shrink:0}@media print{body{padding:0}.blk{break-inside:avoid}}
`;
}

module.exports = {
    esc,
    commonCss,
};
