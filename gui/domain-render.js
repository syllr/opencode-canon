// DOMAIN entity topology graph -> self-contained HTML with vendored @cosmos.gl/graph.
const docRender = require("./doc-render");
const cosmosSource = require("./vendor/cosmos-graph-source.js");

function jsonScript(value) {
    return JSON.stringify(value === undefined ? null : value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function domainCss() {
    return `
html,body{height:100%}
body{padding:0;overflow:hidden;background:#ffffff}
.dg-root{--dg-sidebar-width:256px;--dg-bg:#ffffff;--dg-bg-subtle:#fafafa;--dg-surface:#ffffff;--dg-surface-muted:#f4f4f5;--dg-border:#e4e4e7;--dg-border-strong:#d4d4d8;--dg-text:#18181b;--dg-muted:#52525b;--dg-faint:#a1a1aa;--dg-accent:#5b5bd6;--dg-accent-soft:#eef2ff;--dg-node-bg:#ffffff;--dg-label-color:#1f2937;--dg-shadow:0 0 0 1px rgba(15,23,42,.05),0 4px 14px rgba(15,23,42,.06);--dg-hover-bg:rgba(255,255,255,.97);--dg-hover-border:rgba(148,163,184,.28);position:relative;width:100%;height:100%;min-height:0;display:flex;overflow:hidden;background:var(--dg-bg);color:var(--dg-text);font:13px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
@media (prefers-color-scheme:dark){body{background:#10151d}.dg-root{--dg-bg:#10151d;--dg-bg-subtle:#0d1219;--dg-surface:#171d27;--dg-surface-muted:#1d2531;--dg-border:#263241;--dg-border-strong:#334155;--dg-text:#e5e7eb;--dg-muted:#94a3b8;--dg-faint:#64748b;--dg-accent:#818cf8;--dg-accent-soft:#1e1b4b;--dg-node-bg:#171d27;--dg-label-color:#e5e7eb;--dg-shadow:0 0 0 1px rgba(148,163,184,.08),0 4px 14px rgba(0,0,0,.3);--dg-hover-bg:rgba(23,29,39,.98);--dg-hover-border:#334155}}
.dg-root *{box-sizing:border-box}
button,input{font-family:inherit}
.hidden{display:none!important}
.dg-sidebar{width:var(--dg-sidebar-width);min-width:var(--dg-sidebar-width);max-width:var(--dg-sidebar-width);display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--dg-border);background:var(--dg-bg-subtle);color:var(--dg-muted)}
.dg-root.sidebar-collapsed .dg-sidebar{width:0;min-width:0;max-width:0;border-right:0}
.dg-sidebar-head{display:flex;align-items:center;gap:8px;padding:11px 12px 8px}
.dg-sidebar-head strong{flex:1;min-width:0;overflow:hidden;color:var(--dg-text);font-size:12px;font-weight:760;text-overflow:ellipsis;white-space:nowrap}
.dg-sidebar-head button{width:28px;height:28px;display:grid;place-items:center;border:0;border-radius:7px;background:transparent;color:var(--dg-faint);cursor:pointer}
.dg-sidebar-head button:hover{background:var(--dg-surface);color:var(--dg-text);box-shadow:var(--dg-shadow)}
.dg-sidebar-body{flex:1;min-height:0;overflow:auto;padding:4px 12px 14px}
.dg-section+.dg-section{margin-top:14px}
.dg-section-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;color:var(--dg-faint);font-size:11px;font-weight:760}
.dg-section-title button{border:0;background:transparent;color:var(--dg-accent);cursor:pointer;font-size:10.5px;font-weight:700;padding:2px 4px;border-radius:5px}
.dg-section-title button:hover{background:var(--dg-accent-soft)}
.dg-legend-row,.dg-filter-row,.dg-domain-row,.dg-data-row,.dg-toggle-row{width:100%;min-height:30px;display:flex;align-items:center;gap:8px;padding:4px 7px;border:0;border-radius:7px;background:transparent;color:var(--dg-muted);cursor:pointer;text-align:left;font-size:12px}
.dg-legend-row{cursor:default}
.dg-filter-row:hover,.dg-domain-row:hover,.dg-data-row:hover:not(:disabled),.dg-toggle-row:hover{background:var(--dg-surface);color:var(--dg-text)}
.dg-filter-row.active,.dg-domain-row.active,.dg-data-row.active,.dg-toggle-row.active{background:var(--dg-surface);color:var(--dg-text);box-shadow:var(--dg-shadow)}
.dg-filter-row.dimmed,.dg-domain-row.dimmed,.dg-data-row.dimmed{opacity:.45}
.dg-domain-row.locked{cursor:default}
.dg-domain-row.locked:hover{background:var(--dg-surface);color:var(--dg-text)}
.dg-data-row:disabled,.dg-data-row.disabled{cursor:not-allowed;opacity:.38}
.dg-row-dot{width:8px;height:8px;flex:0 0 auto;border-radius:999px}
.dg-row-domain{flex:0 1 auto;max-width:74px;overflow:hidden;color:var(--dg-faint);font-size:10.5px;text-overflow:ellipsis;white-space:nowrap}
.dg-row-glyph{width:16px;height:16px;flex:0 0 auto;display:grid;place-items:center;border:1.6px solid currentColor;border-radius:5px;background:var(--dg-node-bg)}
.dg-row-glyph svg{width:62%;height:62%;display:block;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:2}
.dg-row-label{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-row-count{flex:0 0 auto;color:var(--dg-faint);font-size:11px;font-weight:650}
.dg-toggle-switch{width:30px;height:17px;flex:0 0 auto;position:relative;border:1px solid var(--dg-border-strong);border-radius:999px;background:var(--dg-surface-muted)}
.dg-toggle-switch i{position:absolute;top:1px;left:1px;width:13px;height:13px;border-radius:999px;background:#fff;box-shadow:0 1px 2px rgba(15,23,42,.12);transition:left 150ms ease}
.dg-toggle-row.active .dg-toggle-switch{border-color:var(--dg-accent);background:var(--dg-accent)}
.dg-toggle-row.active .dg-toggle-switch i{left:14px}
.dg-hint{color:var(--dg-faint);font-size:11px;line-height:1.55;margin-top:4px}
.dg-main{position:relative;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--dg-bg)}
.dg-content{position:relative;flex:1;min-height:0;overflow:hidden}
.dg-graph-shell{position:relative;width:100%;height:100%;overflow:hidden;background:var(--dg-bg);isolation:isolate}
.dg-cosmos-host{position:absolute;inset:0;z-index:2}
.dg-cosmos-host canvas{display:block;width:100%;height:100%;outline:none}
.dg-container-layer,.dg-node-layer,.dg-label-layer{position:absolute;inset:0;overflow:hidden;pointer-events:none;contain:layout paint}
.dg-container-layer{z-index:1}
.dg-node-layer{z-index:3}
.dg-label-layer{z-index:4}
.dg-container{position:absolute;left:0;top:0;border:1.2px solid color-mix(in srgb,var(--dg-container-color,#4f46e5) 26%,transparent);border-radius:22px;background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 5%,transparent);box-sizing:border-box;transition:opacity 140ms ease,box-shadow 120ms ease,border-color 120ms ease}
.dg-container.domain{border-radius:30px;background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 6%,transparent)}
.dg-container.domain.current{background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 7.5%,transparent)}
.dg-container.entity{border-radius:20px;background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 3.5%,transparent)}
.dg-container.group{border-radius:16px;border-width:1.1px;border-style:dashed;background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 4.5%,transparent)}
.dg-container.action,.dg-container.event{border-radius:18px;background:color-mix(in srgb,var(--dg-container-color,#4f46e5) 4%,transparent)}
.dg-container.dim{opacity:.35}
.dg-container.hover-target{border-color:var(--dg-container-color);border-style:solid;box-shadow:0 0 0 3px color-mix(in srgb,var(--dg-container-color) 17%,transparent)}
.dg-container.dragging{border-color:var(--dg-container-color);box-shadow:0 0 0 4px color-mix(in srgb,var(--dg-container-color) 20%,transparent)}
.dg-container-label{position:absolute;left:calc(10px * var(--dg-label-scale,1));top:calc(4px * var(--dg-label-scale,1));padding:1px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--dg-container-color,#4f46e5) 30%,var(--dg-border));background:var(--dg-bg);color:var(--dg-container-color,#4f46e5);font-size:10px;font-weight:750;line-height:15px;white-space:nowrap;pointer-events:none;transform:scale(var(--dg-label-scale,1));transform-origin:left top}
.dg-container.group .dg-container-label{font-size:9.5px;line-height:14px}
.dg-container.collapsed{border-radius:15px}
.dg-graph-shell.dg-container-hover .dg-cosmos-host canvas{cursor:grab!important}
.dg-graph-shell.dg-title-hover .dg-cosmos-host canvas{cursor:pointer!important}
.dg-graph-shell.dg-container-grabbing .dg-cosmos-host canvas{cursor:grabbing!important}
.dg-vector-node{position:absolute;left:0;top:0;display:inline-flex;align-items:center;justify-content:center;border:2px solid currentColor;border-radius:28%;background:var(--dg-node-bg);color:var(--dg-node-color,#2563eb);box-shadow:0 0 0 4px color-mix(in srgb,var(--dg-domain-color,var(--dg-node-color,#2563eb)) 13%,transparent),0 4px 12px rgba(15,23,42,.08);transform:translate3d(-50%,-50%,0);transition:opacity 140ms ease,box-shadow 140ms ease;will-change:transform,opacity}
.dg-vector-node.active{box-shadow:0 0 0 1px color-mix(in srgb,var(--dg-domain-color,#5b5bd6) 48%,transparent),0 0 0 5px color-mix(in srgb,var(--dg-domain-color,#5b5bd6) 12%,transparent),0 4px 12px rgba(15,23,42,.08)}
.dg-vector-node.center{box-shadow:0 0 0 2px var(--dg-domain-color,var(--dg-accent)),0 0 0 7px color-mix(in srgb,var(--dg-domain-color,var(--dg-accent)) 16%,transparent),0 6px 16px rgba(15,23,42,.14)}
.dg-vector-node svg{width:56%;height:56%;display:block;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
.dg-node-expand{position:absolute;top:-6px;right:-6px;z-index:2;min-width:16px;height:16px;padding:0 3px;border-radius:999px;border:1.5px solid var(--dg-bg);background:var(--dg-accent);color:#fff;box-sizing:border-box;font-size:11px;font-weight:800;line-height:13px;text-align:center;pointer-events:none;box-shadow:0 2px 5px rgba(15,23,42,.22)}
.dg-vector-node.expanded .dg-node-expand{background:#d97706}
.dg-label{position:absolute;left:0;top:0;pointer-events:none;letter-spacing:0;transform-origin:top center}
.dg-label.node{max-width:120px;overflow:hidden;color:var(--dg-label-color);font-size:11px;font-weight:650;line-height:1.3;opacity:.9;text-align:center;text-overflow:ellipsis;text-shadow:0 0 3px rgba(250,250,250,.95),0 0 8px rgba(250,250,250,.8);transform:translate3d(-50%,0,0);transition:opacity 180ms ease,color 180ms ease;white-space:nowrap}
@media (prefers-color-scheme:dark){.dg-label.node{text-shadow:0 0 3px rgba(16,21,29,.95),0 0 8px rgba(16,21,29,.8)}}
.dg-label.node.active{opacity:1;color:var(--dg-domain-color,var(--dg-node-color));font-weight:760}
.dg-label.node.center{color:var(--dg-domain-color,var(--dg-accent));font-weight:760}
.dg-label.node.related{opacity:.92}
.dg-hide-labels .dg-label.node{display:none}
.dg-toolbar,.dg-minimap,.dg-zoom,.dg-hover{position:absolute;z-index:8;border:1px solid rgba(15,23,42,.08);background:rgba(255,255,255,.94);box-shadow:var(--dg-shadow);backdrop-filter:blur(14px)}
@media (prefers-color-scheme:dark){.dg-toolbar,.dg-minimap,.dg-zoom,.dg-hover{border-color:#2a3444;background:rgba(23,29,39,.94)}}
.dg-toolbar{top:12px;left:12px;display:flex;gap:4px;padding:4px;border-radius:999px}
.dg-toolbar button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--dg-muted);cursor:pointer}
.dg-toolbar button:hover{background:var(--dg-surface-muted);color:var(--dg-text)}
.dg-toolbar button.dg-tool-drag{width:auto;padding:0 10px;display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:11.5px;font-weight:700;white-space:nowrap}
.dg-toolbar button.dg-tool-drag.active{background:color-mix(in srgb,var(--dg-accent) 12%,var(--dg-bg));color:var(--dg-accent)}
.dg-zoom{left:12px;bottom:12px;display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px}
.dg-zoom button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--dg-muted);cursor:pointer;font-size:16px;font-weight:600;line-height:1}
.dg-zoom button:hover{background:var(--dg-surface-muted);color:var(--dg-text)}
.dg-minimap{right:14px;bottom:12px;width:228px;max-width:calc(100% - 24px);display:grid;gap:8px;padding:10px 11px 11px;border-radius:10px}
.dg-minimap-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.dg-minimap-head strong{color:var(--dg-faint);font-size:11px;text-transform:uppercase}
.dg-minimap-head span{color:var(--dg-faint);font-size:11px;font-weight:650}
.dg-minimap svg{width:100%;height:auto;display:block;overflow:hidden;border:1px solid rgba(15,23,42,.07);border-radius:6px;background:var(--dg-bg);cursor:crosshair;user-select:none}
.dg-minimap rect{fill:var(--dg-bg)}
.dg-minimap line{opacity:.18;stroke-width:.75}
.dg-minimap circle{opacity:.8}
.dg-minimap .minimap-view{fill:rgba(79,70,229,.08);stroke:#4f46e5;stroke-width:1.2}
.dg-hover{width:308px;max-width:calc(100% - 24px);padding:12px;border-radius:10px;border-color:var(--dg-hover-border);background:var(--dg-hover-bg);color:var(--dg-text);box-shadow:0 18px 48px rgba(15,23,42,.14),0 0 0 3px rgba(79,70,229,.04);pointer-events:auto;overflow:hidden}
.dg-hover-actions{display:flex;justify-content:flex-end;margin-top:10px;padding-top:8px;border-top:1px solid var(--dg-border)}
.dg-hover-quote{height:26px;padding:0 12px;border:1px solid color-mix(in srgb,var(--dg-accent) 35%,var(--dg-border));border-radius:999px;background:var(--dg-accent-soft);color:var(--dg-accent);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}
.dg-hover-quote:hover{background:color-mix(in srgb,var(--dg-accent) 14%,var(--dg-bg))}
.dg-hover-head{min-width:0;display:flex;align-items:center;gap:10px;margin-bottom:9px}
.dg-hover-head>div{min-width:0;flex:1}
.dg-hover-head strong{display:block;color:var(--dg-text);font-size:13px;font-weight:760;line-height:1.35;white-space:normal;word-break:break-word}
.dg-hover-head span.dg-hover-sub{display:block;margin-top:1px;color:var(--dg-faint);font-size:11px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dg-hover-glyph{width:34px;height:34px;flex:0 0 auto;display:grid;place-items:center;border:2px solid currentColor;border-radius:28%;background:var(--dg-node-bg);box-sizing:border-box}
.dg-hover-glyph svg{width:56%;height:56%;display:block;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
.dg-hover-rows{display:grid;grid-template-columns:62px minmax(0,1fr);gap:5px 8px;font-size:11px;margin-left:44px}
.dg-hover-rows>span{color:var(--dg-faint)}
.dg-hover-rows>b{min-width:0;overflow:hidden;color:var(--dg-text);font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.dg-hover-desc{margin-top:9px;padding-top:8px;border-top:1px solid var(--dg-border);color:var(--dg-muted);font-size:11px;line-height:1.55;word-break:break-word}
.dg-hover-route{display:grid;gap:7px;margin-top:8px}
.dg-hover-entity{min-width:0;display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:var(--dg-surface-muted)}
.dg-hover-entity .dg-hover-glyph{width:26px;height:26px;border-width:1.7px}
.dg-hover-entity>div{min-width:0;flex:1}
.dg-hover-entity b{display:block;overflow:hidden;color:var(--dg-text);font-size:12px;font-weight:700;text-overflow:ellipsis;white-space:nowrap}
.dg-hover-entity span{display:block;overflow:hidden;margin-top:1px;color:var(--dg-faint);font-size:10.5px;text-overflow:ellipsis;white-space:nowrap}
.dg-empty{position:absolute;inset:0;z-index:12;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:var(--dg-bg);color:var(--dg-muted);font-size:12px;text-align:center}
@media (max-width:860px){.dg-root{--dg-sidebar-width:206px}.dg-minimap{width:180px}.dg-hover{width:280px}}
`;
}

function buildDomainHtml(options) {
    const data = {
        centerKey: options && options.centerKey ? options.centerKey : "",
        docPath: options && options.docPath ? options.docPath : "",
        domains: Array.isArray(options && options.domains) ? options.domains : [],
        relations: Array.isArray(options && options.relations) ? options.relations : [],
    };
    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>领域拓扑</title>
<style>${docRender.commonCss()}${domainCss()}</style>
</head>
<body>
<div id="app" class="dg-root">
  <aside class="dg-sidebar">
    <div class="dg-sidebar-head">
      <strong>DOMAIN · 拓扑</strong>
      <button type="button" id="sidebar-collapse" title="收起侧栏" aria-label="收起侧栏"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M3 4h6v16H5.5A2.5 2.5 0 0 1 3 17.5Z" fill="currentColor" fill-opacity=".22" stroke="none"/></svg></button>
    </div>
    <div class="dg-sidebar-body">
      <div class="dg-section">
        <div class="dg-section-title"><span>节点类型</span></div>
        <div id="legend"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>跨域关系筛选</span><button type="button" id="clear-filters" class="hidden">清空</button></div>
        <div id="relation-filters"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>领域</span></div>
        <div id="domain-list"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>聚合根</span></div>
        <div id="aggregate-list"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>只读视图</span></div>
        <div id="view-list"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>内部实体</span></div>
        <div id="internal-list"></div>
      </div>
      <div class="dg-section">
        <div class="dg-section-title"><span>显示设置</span></div>
        <div id="display-settings"></div>
      </div>
    </div>
  </aside>
  <main class="dg-main">
    <div class="dg-content">
      <div id="graph-shell" class="dg-graph-shell">
        <div id="graph-host" class="dg-cosmos-host"></div>
        <div id="container-layer" class="dg-container-layer"></div>
        <div id="node-layer" class="dg-node-layer"></div>
        <div id="label-layer" class="dg-label-layer"></div>
        <div class="dg-toolbar">
          <button type="button" id="sidebar-expand" class="hidden" title="展开侧栏" aria-label="展开侧栏"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M3 4h6v16H5.5A2.5 2.5 0 0 1 3 17.5Z" fill="currentColor" fill-opacity=".22" stroke="none"/></svg></button>
          <button type="button" id="btn-fit" title="适应画布" aria-label="适应画布"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><path d="M12 8v8M8 12h8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
          <button type="button" id="btn-drag-mode" class="dg-tool-drag" title="当前不可拖动，点击切换为可拖动" aria-label="拖动模式：不可拖动" aria-pressed="false"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/></svg><span id="drag-mode-label">不可拖动</span></button>
        </div>
        <div class="dg-zoom">
          <button type="button" id="zoom-in" title="放大" aria-label="放大">+</button>
          <button type="button" id="zoom-out" title="缩小" aria-label="缩小">−</button>
        </div>
        <div id="minimap" class="dg-minimap hidden">
          <div class="dg-minimap-head"><strong>全图</strong><span id="minimap-count"></span></div>
          <svg id="minimap-svg" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="拓扑缩略图"></svg>
        </div>
        <div id="hover-card" class="dg-hover hidden"></div>
        <div id="empty" class="dg-empty hidden"></div>
      </div>
    </div>
  </main>
</div>
<script>${cosmosSource}</script>
<script>
(function(){
'use strict';
var DATA = ${jsonScript(data)};
var SPACE = 4096;
var CENTER = SPACE / 2;
var ANIM_MS = 200;
var NODE_SIZE = 40;
var NODE_LABEL_SPACE = 20;
var CONTAINER_PAD_X = NODE_SIZE * 0.6;
var CONTAINER_PAD_TOP = NODE_SIZE * 0.7;
var CONTAINER_PAD_BOTTOM = NODE_SIZE * 1.2;
var CONTAINER_GAP = NODE_SIZE * 0.8;
var ENTITY_ROW_MAX = 720;
var DOMAIN_ROW_MAX = 980;
var GROUP_ROW_MAX = 560;
var MIN_ZOOM = 0.04;
var MAX_ZOOM = 8;
var BASE_LINK_WIDTH = 1.8;
var LINK_HOVER_WIDTH = 4.6;
var HOVER_ENTER_DELAY = 70;
var HOVER_LEAVE_DELAY = 140;
var NEIGHBOR_DOMAIN_COLOR = '#64748b';
var TYPE_COLORS = {
  domain: '#4f46e5',
  aggregate: '#d97706',
  view: '#0d9488',
  internal: '#64748b',
  action: '#ea580c',
  function: '#2563eb',
  event: '#9333ea'
};
var TYPE_LABELS = {
  domain: '域',
  aggregate: '聚合根',
  view: '只读视图',
  internal: '内部实体',
  action: 'Action',
  function: 'Function',
  event: '事件'
};
var TYPE_ICONS = {
  domain: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="18" r="2.2"/><path d="M12 7.2 5.7 16M12 7.2 18.3 16M7.2 18h9.6"/></svg>',
  aggregate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/></svg>',
  view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  internal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1.2"/></svg>',
  action: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/></svg>',
  function: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 20c4 0 4-16 8-16"/><path d="M9 8h9"/></svg>',
  event: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></svg>'
};
var REL_COLORS = { 归属: '#0d9488', 引用: '#2563eb', 包含: '#7c3aed', 派生: '#9333ea', 可见给: '#059669', 分享给: '#db2777', 调用: '#2563eb', 读取: '#0891b2', 写入: '#d97706', 共享: '#7c3aed', 事件: '#db2777', 读取结果: '#0891b2', 写入结果: '#d97706' };
var REL_PALETTE = ['#2563eb','#0891b2','#d97706','#7c3aed','#db2777','#059669','#4f46e5','#b45309'];
var state = {
  expandedDomains: {},
  expandedEntities: {},
  expandedLeafContainers: {},
  collapsedGroups: {},
  hiddenRelTypes: {},
  hiddenDomains: {},
  hiddenEntities: {},
  lockedNodeKey: null,
  lockedLinkIndex: null,
  hoveredNodeKey: null,
  hoveredLinkIndex: null,
  hoverCardHovered: false,
  suppressHoverUntilMove: false,
  hoverTitleId: null,
  hoverCardSubject: null,
  settings: { showLabels: true, showMiniMap: true, enableDrag: false },
  sidebarCollapsed: false,
  minimapMap: null,
  containerBoundsSpace: {},
  drag: null,
  customDrag: null,
  anim: null,
  animFrame: 0,
  freezeTimer: null,
  hoverContainerId: null,
  ignoreCanvasClickUntil: 0
};
var domainByKey = {};
var domains = Array.isArray(DATA.domains) ? DATA.domains.slice() : [];
var centerKey = DATA.centerKey && domains.some(function(d){ return d.key === DATA.centerKey; }) ? DATA.centerKey : (domains[0] ? domains[0].key : '');
var docPath = DATA.docPath || (domainByKey[centerKey] && domainByKey[centerKey].path) || ('docs/DOMAIN/' + centerKey + '/DOMAIN.md');
var relationSummary = Array.isArray(DATA.relations) ? DATA.relations : [];
var graph = null;
var activeNodes = [];
var activeLinks = [];
var activeNodeByKey = {};
var activeIndexByKey = {};
var adjacency = {};
var containerEls = {};
var containers = [];
var containerById = {};
var nodeParentContainer = {};
var nodeOwnContainer = {};
var nodeEls = {};
var labelEls = {};
var baseLinkColors = new Float32Array(0);
var baseLinkWidths = new Float32Array(0);
var lastLayoutPositions = null;
var overlayFrame = 0;
var hoverTimer = null;
var leaveTimer = null;
var lastPointer = { x: 40, y: 40 };
var shellEl, hostEl, containerLayer, nodeLayer, labelLayer, minimapEl, minimapSvg, hoverCardEl, emptyEl, legendEl, relationFiltersEl, domainListEl, aggregateListEl, viewListEl, internalListEl, displayEl;
function byId(id){ return document.getElementById(id); }
function escHtml(value){ return String(value === undefined || value === null ? '' : value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function clamp(value, min, max){ return Math.max(min, Math.min(max, value)); }
function hexToRgb(hex){
  var clean = String(hex || '#6366f1').replace('#','');
  if (clean.length === 3) clean = clean[0]+clean[0]+clean[1]+clean[1]+clean[2]+clean[2];
  return [parseInt(clean.slice(0,2),16)/255 || 0, parseInt(clean.slice(2,4),16)/255 || 0, parseInt(clean.slice(4,6),16)/255 || 0];
}
function ensureVisibleOnLight(r, g, b){
  var lum = 0.299 * r + 0.587 * g + 0.114 * b;
  if (lum > 0.78) return [r * 0.6, g * 0.6, b * 0.6];
  return [r, g, b];
}
function relationColor(type){
  if (REL_COLORS[type]) return REL_COLORS[type];
  var hash = 0;
  for (var i = 0; i < String(type).length; i += 1) hash = (hash * 31 + String(type).charCodeAt(i)) % 9973;
  return REL_PALETTE[Math.abs(hash) % REL_PALETTE.length];
}
function normalizeEntity(domainKey, entity){
  var e = entity || {};
  var ref = e.aggregateRootRef;
  var anchor = ref && typeof ref === 'object' ? String(ref.anchor || '') : String(ref || '');
  if (anchor.indexOf('#') >= 0) anchor = anchor.slice(anchor.indexOf('#') + 1);
  e.name = String(e.name || '');
  e.entityType = String(e.entityType || '业务对象');
  e._parentAnchor = anchor;
  e.properties = Array.isArray(e.properties) ? e.properties : [];
  e.links = Array.isArray(e.links) ? e.links : [];
  e.rules = Array.isArray(e.rules) ? e.rules : [];
  e.actions = Array.isArray(e.actions) ? e.actions : [];
  e.functions = Array.isArray(e.functions) ? e.functions : [];
  e.events = Array.isArray(e.events) ? e.events : [];
  e.physicalSources = Array.isArray(e.physicalSources) ? e.physicalSources : [];
  return e;
}
domains.forEach(function(d){
  d.entities = (Array.isArray(d.entities) ? d.entities : []).map(function(e){ return normalizeEntity(d.key, e); });
  d._entityByName = {};
  d.entities.forEach(function(e){ d._entityByName[e.name] = e; });
  d._roots = d.entities.filter(function(e){ return e.entityType !== '只读视图' && e.aggregateRoot; });
  d._views = d.entities.filter(function(e){ return e.entityType === '只读视图'; });
  d._internalsByRoot = {};
  d._parentByInternal = {};
  d.entities.forEach(function(e){
    if (!e._parentAnchor || e.entityType === '只读视图') return;
    if (!d._internalsByRoot[e._parentAnchor]) d._internalsByRoot[e._parentAnchor] = [];
    d._internalsByRoot[e._parentAnchor].push(e);
    d._parentByInternal[e.name] = e._parentAnchor;
  });
  domainByKey[d.key] = d;
});
if (centerKey && domainByKey[centerKey]) state.expandedDomains[centerKey] = true;
function visibleDomains(){
  var out = {};
  if (domainByKey[centerKey]) out[centerKey] = true;
  relationSummary.forEach(function(r){
    if (!r) return;
    if (r.from === centerKey && domainByKey[r.to]) out[r.to] = true;
    if (r.to === centerKey && domainByKey[r.from]) out[r.from] = true;
  });
  if (!Object.keys(out).length) domains.forEach(function(d){ out[d.key] = true; });
  return out;
}
function orderedVisibleDomainKeys(){
  return Object.keys(visibleDomains()).sort(function(a, b){
    if (a === centerKey) return -1;
    if (b === centerKey) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
}
function isDomainShown(domainKey){
  return domainKey === centerKey || !state.hiddenDomains[domainKey];
}
function isEntityShown(domainKey, name){
  if (!isDomainShown(domainKey)) return false;
  if (state.hiddenEntities[domainKey + '#' + name]) return false;
  var domain = domainByKey[domainKey];
  if (!domain) return false;
  var parent = domain._parentByInternal[name];
  if (parent && state.hiddenEntities[domainKey + '#' + parent]) return false;
  return true;
}
function domainEntityNodeKey(domainKey, name){ return 'entity:' + domainKey + ':' + name; }
function leafNodeKey(ownerKey, kind, index){ return 'leaf:' + ownerKey + ':' + kind + ':' + index; }
function leafContainerId(key){ return 'container:leaf:' + key; }
function groupContainerId(ownerKey, kind){ return 'container:group:' + ownerKey + ':' + kind; }
function domainViewGroupId(domainKey){ return 'container:group:domain:' + domainKey + ':view'; }
function targetDomainOfPath(path){
  var match = /(?:^|\\/)docs\\/DOMAIN\\/([^/]+)\\/DOMAIN\\.md$/.exec(String(path || ''));
  if (!match) match = /^docs\\/DOMAIN\\/([^/]+)\\/DOMAIN\\.md$/.exec(String(path || ''));
  return match ? match[1] : '';
}
function shownInternalsOf(domain, entity){
  return (domain._internalsByRoot[entity.name] || []).filter(function(child){ return isEntityShown(domain.key, child.name); });
}
function entityNodeMeta(domain, entity, kind){
  var parentAnchor = entity._parentAnchor || '';
  var internals = shownInternalsOf(domain, entity);
  if (kind === 'aggregate') {
    return {
      title: entity.name,
      sub: '聚合根' + (internals.length ? ' · ' + internals.length + ' 内部实体' : ''),
      description: entity.description || '',
      expandable: internals.length > 0 || entity.actions.length + entity.functions.length + entity.events.length > 0
    };
  }
  if (kind === 'view') {
    return {
      title: entity.name,
      sub: '只读视图',
      description: entity.description || '',
      expandable: entity.functions.length > 0
    };
  }
  return {
    title: entity.name,
    sub: '内部实体' + (parentAnchor ? ' · ' + parentAnchor : ''),
    description: entity.description || '',
    expandable: entity.actions.length + entity.functions.length + entity.events.length > 0
  };
}
function buildModel(){
  var visibleAll = visibleDomains();
  var visible = {};
  Object.keys(visibleAll).forEach(function(key){ if (isDomainShown(key)) visible[key] = true; });
  var nodes = [];
  var nodeByKey = {};
  var links = [];
  var linkByKey = {};
  var entityNodeByKey = {};
  var relationFacets = {};
  function addNode(node){
    if (nodeByKey[node.key]) return nodeByKey[node.key];
    node.size = NODE_SIZE;
    node.domainColor = node.domainKey === centerKey ? TYPE_COLORS.domain : NEIGHBOR_DOMAIN_COLOR;
    node.color = node.kind === 'domain' ? node.domainColor : (node.color || TYPE_COLORS[node.kind]);
    nodes.push(node);
    nodeByKey[node.key] = node;
    return node;
  }
  function addLink(link){
    var key = link.from + '|' + link.to + '|' + (link.kind === 'member' ? 'member' : link.label || '');
    var existing = linkByKey[key];
    if (existing) {
      if (link.description && existing.description.indexOf(link.description) < 0) {
        existing.description = existing.description ? existing.description + '；' + link.description : link.description;
      }
      return existing;
    }
    link.key = key;
    links.push(link);
    linkByKey[key] = link;
    return link;
  }
  function addLeaves(domain, entity, ownerKey, onlyFunctions){
    var groups = onlyFunctions
      ? [['function', 'Function', entity.functions]]
      : [['action', 'Action', entity.actions], ['function', 'Function', entity.functions], ['event', '事件', entity.events]];
    var entityEvents = {};
    entity.events.forEach(function(ev){ entityEvents[ev.name] = ev; });
    var entityActions = {};
    entity.actions.forEach(function(ac){ entityActions[ac.name] = ac; });
    groups.forEach(function(group){
      if (state.collapsedGroups[groupContainerId(ownerKey, group[0])]) return;
      group[2].forEach(function(item, index){
        var key = leafNodeKey(ownerKey, group[0], index);
        var relatedKind = group[0] === 'action' ? 'event' : group[0] === 'event' ? 'action' : '';
        var relatedNames = relatedKind === 'event'
          ? (Array.isArray(item.producedEvents) ? item.producedEvents : [])
          : relatedKind === 'action'
            ? (Array.isArray(item.triggeredActions) ? item.triggeredActions : [])
            : [];
        var expanded = relatedNames.length > 0 && !!state.expandedLeafContainers[key];
        addNode({
          key: key,
          kind: group[0],
          domainKey: domain.key,
          ownerKey: ownerKey,
          title: item.name,
          sub: group[1],
          description: item.description || '',
          expandable: relatedNames.length > 0,
          expanded: expanded,
          leafKind: group[1],
          relatedKind: relatedKind,
          relatedNames: relatedNames,
          relatedCount: relatedNames.length
        });
        addLink({ from: ownerKey, to: key, kind: 'member', label: '', arrow: false, color: '#cbd5e1' });
        if (!expanded) return;
        var relatedMap = relatedKind === 'event' ? entityEvents : entityActions;
        relatedNames.forEach(function(relatedName, relatedIndex){
          var relatedItem = relatedMap[relatedName];
          var childKey = leafNodeKey(key, relatedKind, relatedIndex);
          addNode({
            key: childKey,
            kind: relatedKind,
            domainKey: domain.key,
            ownerKey: ownerKey,
            title: relatedName,
            sub: TYPE_LABELS[relatedKind] || relatedKind,
            description: relatedItem ? (relatedItem.description || '') : '',
            expandable: false,
            expanded: false,
            leafKind: TYPE_LABELS[relatedKind] || relatedKind,
            nested: true,
            terminal: true,
            nestedUnder: key
          });
          addLink({ from: key, to: childKey, kind: 'member', label: '', arrow: false, color: '#cbd5e1' });
        });
      });
    });
  }
  function addEntityNode(domain, entity, kind, parentKey){
    if (!isEntityShown(domain.key, entity.name)) return;
    var key = domainEntityNodeKey(domain.key, entity.name);
    var meta = entityNodeMeta(domain, entity, kind);
    var expanded = !!state.expandedEntities[key];
    addNode({
      key: key,
      kind: kind,
      domainKey: domain.key,
      entityName: entity.name,
      title: meta.title,
      sub: meta.sub,
      description: meta.description,
      expandable: meta.expandable,
      expanded: expanded,
      entity: entity,
      childCount: kind === 'aggregate' ? shownInternalsOf(domain, entity).length : entity.functions.length
    });
    entityNodeByKey[domain.key + '#' + entity.name] = key;
    addLink({ from: parentKey, to: key, kind: 'member', label: '', arrow: false, color: TYPE_COLORS.domain });
    if (!expanded) return;
    if (kind === 'aggregate') {
      (domain._internalsByRoot[entity.name] || []).forEach(function(child){
        if (!isEntityShown(domain.key, child.name)) return;
        addEntityNode(domain, child, 'internal', key);
      });
      addLeaves(domain, entity, key, false);
    } else if (kind === 'view') {
      addLeaves(domain, entity, key, true);
    } else if (kind === 'internal') {
      addLeaves(domain, entity, key, false);
    }
  }
  var peekByDomain = {};
  function addPeek(domainKey, entity){
    var domain = domainByKey[domainKey];
    if (!domain || !entity || !isDomainShown(domainKey) || !isEntityShown(domainKey, entity.name)) return;
    var resolved = entity;
    if (resolved.entityType !== '只读视图' && !resolved.aggregateRoot) {
      var parentName = domain._parentByInternal[resolved.name];
      if (parentName && domain._entityByName[parentName]) resolved = domain._entityByName[parentName];
    }
    if (resolved.entityType !== '只读视图' && !resolved.aggregateRoot) return;
    if (!isEntityShown(domainKey, resolved.name)) return;
    if (!peekByDomain[domainKey]) peekByDomain[domainKey] = [];
    if (peekByDomain[domainKey].indexOf(resolved) < 0) peekByDomain[domainKey].push(resolved);
  }
  domains.forEach(function(domain){
    if (!domain || !isDomainShown(domain.key)) return;
    domain.entities.forEach(function(entity){
      if (!isEntityShown(domain.key, entity.name)) return;
      entity.links.forEach(function(link){
        var targetDomainKey = targetDomainOfPath(link.targetPath);
        if (!domainByKey[targetDomainKey] || !isDomainShown(targetDomainKey)) return;
        if (domain.key === centerKey && targetDomainKey !== centerKey) {
          var targetEntity = domainByKey[targetDomainKey]._entityByName[link.targetAnchor];
          if (targetEntity) addPeek(targetDomainKey, targetEntity);
        } else if (domain.key !== centerKey && targetDomainKey === centerKey) {
          if (isEntityShown(centerKey, link.targetAnchor)) addPeek(domain.key, entity);
        }
      });
    });
  });
  var domainKeys = Object.keys(visible).sort(function(a, b){
    if (a === centerKey) return -1;
    if (b === centerKey) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  domainKeys.forEach(function(key){
    var domain = domainByKey[key];
    if (!domain) return;
    addNode({
      key: 'domain:' + key,
      kind: 'domain',
      domainKey: key,
      title: domain.title,
      sub: domain._roots.length + ' 聚合根 · ' + domain._views.length + ' 只读视图',
      description: domain.description || '',
      expandable: domain._roots.length + domain._views.length > 0,
      expanded: !!state.expandedDomains[key],
      center: key === centerKey
    });
  });
  var viewCounts = {};
  domainKeys.forEach(function(key){
    var domain = domainByKey[key];
    if (!domain) return;
    var domainNodeKey = 'domain:' + key;
    var viewGroupCollapsed = !!state.collapsedGroups[domainViewGroupId(key)];
    if (state.expandedDomains[key]) {
      viewCounts[key] = domain._views.filter(function(entity){ return isEntityShown(domain.key, entity.name); }).length;
      domain._roots.forEach(function(entity){
        addEntityNode(domain, entity, 'aggregate', domainNodeKey);
      });
      if (!viewGroupCollapsed) {
        domain._views.forEach(function(entity){
          addEntityNode(domain, entity, 'view', domainNodeKey);
        });
      }
      return;
    }
    if (key !== centerKey) {
      var peeks = peekByDomain[key] || [];
      var viewCount = 0;
      peeks.forEach(function(entity){ if (entity.entityType === '只读视图') viewCount += 1; });
      viewCounts[key] = viewCount;
      peeks.forEach(function(entity){
        var kind = entity.entityType === '只读视图' ? 'view' : 'aggregate';
        if (kind === 'view' && viewGroupCollapsed) return;
        addEntityNode(domain, entity, kind, domainNodeKey);
      });
    }
  });
  function visibleNodeForEntity(domainKey, entityName){
    var domain = domainByKey[domainKey];
    if (!domain || !isEntityShown(domainKey, entityName)) return '';
    var entity = domain._entityByName[entityName];
    if (!entity) return '';
    var key = entityNodeByKey[domainKey + '#' + entityName];
    if (key && nodeByKey[key]) return key;
    var parentName = domain._parentByInternal[entityName];
    if (parentName) {
      var parentKey = entityNodeByKey[domainKey + '#' + parentName];
      if (parentKey && nodeByKey[parentKey]) return parentKey;
    }
    var domainNode = nodeByKey['domain:' + domainKey];
    if (domainNode) return domainNode.key;
    return '';
  }
  function isSameAggregateEntity(sourceDomain, sourceEntity, targetDomainKey, targetAnchor){
    var sName = sourceEntity.name;
    var sParent = sourceDomain._parentByInternal[sName] || (sourceEntity.aggregateRoot ? sName : '');
    var tDomain = domainByKey[targetDomainKey];
    if (!tDomain || targetDomainKey !== sourceDomain.key) return false;
    var tEntity = tDomain._entityByName[targetAnchor];
    if (!tEntity) return false;
    var tParent = tDomain._parentByInternal[targetAnchor] || (tEntity.aggregateRoot ? targetAnchor : '');
    return !!sParent && sParent === tParent;
  }
  function addRelationEdge(link, sourceDomainKey, sourceEntity, targetDomainKey, targetAnchor){
    if (sourceDomainKey !== centerKey && targetDomainKey !== centerKey) return;
    if (!isDomainShown(sourceDomainKey) || !isDomainShown(targetDomainKey)) return;
    if (!isEntityShown(sourceDomainKey, sourceEntity.name) || !isEntityShown(targetDomainKey, targetAnchor)) return;
    var fromKey = visibleNodeForEntity(sourceDomainKey, sourceEntity.name);
    var toKey = visibleNodeForEntity(targetDomainKey, targetAnchor);
    if (!fromKey || !toKey || fromKey === toKey) return;
    if (sourceDomainKey === targetDomainKey && isSameAggregateEntity(domainByKey[sourceDomainKey], sourceEntity, targetDomainKey, targetAnchor)) return;
    var fromNode = nodeByKey[fromKey];
    var toNode = nodeByKey[toKey];
    if (!fromNode || !toNode) return;
    if (fromNode.kind === 'domain' && toNode.kind === 'domain' && sourceDomainKey === targetDomainKey) return;
    var cross = sourceDomainKey !== targetDomainKey;
    var edgeKey = fromKey + '|' + toKey + '|' + link.name;
    var existing = null;
    for (var i = 0; i < links.length; i += 1) {
      if (links[i].kind === 'relation' && links[i].key === edgeKey) { existing = links[i]; break; }
    }
    var description = sourceEntity.name + ' → ' + link.targetLabel + '：' + link.description;
    if (existing) {
      if (existing.description.indexOf(description) < 0) existing.description = existing.description ? existing.description + '；' + description : description;
      return;
    }
    var relation = {
      key: edgeKey,
      from: fromKey,
      to: toKey,
      kind: 'relation',
      label: link.name,
      type: link.name,
      description: description,
      crossDomain: cross,
      sourceDomainKey: sourceDomainKey,
      targetDomainKey: targetDomainKey,
      arrow: true,
      color: relationColor(link.name)
    };
    links.push(relation);
    linkByKey[edgeKey] = relation;
    if (cross) relationFacets[link.name] = (relationFacets[link.name] || 0) + 1;
  }
  domains.forEach(function(domain){
    if (!domain || !isDomainShown(domain.key)) return;
    domain.entities.forEach(function(entity){
      if (!isEntityShown(domain.key, entity.name)) return;
      entity.links.forEach(function(link){
        var targetDomainKey = targetDomainOfPath(link.targetPath);
        var targetDomain = domainByKey[targetDomainKey];
        if (!targetDomain || !isDomainShown(targetDomainKey)) return;
        if (targetDomainKey === domain.key) {
          var targetEntity = domain._entityByName[link.targetAnchor];
          if (!targetEntity || entity.name === link.targetAnchor) return;
        }
        addRelationEdge(link, domain.key, entity, targetDomainKey, link.targetAnchor);
      });
    });
  });
  var hidden = state.hiddenRelTypes || {};
  var visibleLinks = links.filter(function(link){ return link.kind !== 'relation' || !hidden[link.type]; });
  return { nodes: nodes, nodeByKey: nodeByKey, links: visibleLinks, relationFacets: relationFacets, viewCounts: viewCounts };
}

// ---- Layout: radial star tree + overlap relaxation ----
function estimateLabelWidth(title){
  var width = 0;
  var str = String(title || '');
  for (var i = 0; i < str.length; i += 1) {
    width += str.charCodeAt(i) > 255 ? 11.2 : 6.5;
  }
  return Math.min(120, width) + 4;
}
function nodeContentWidth(node){
  return Math.max(NODE_SIZE, estimateLabelWidth(node.title));
}
function nodeItemBlock(node){
  var w = nodeContentWidth(node);
  var block = { w: w, h: NODE_SIZE + NODE_LABEL_SPACE, nodePositions: {}, boxes: {} };
  block.nodePositions[node.key] = [w / 2, NODE_SIZE / 2];
  return block;
}
function shiftBlockInto(target, block, dx, dy){
  Object.keys(block.nodePositions).forEach(function(key){
    var p = block.nodePositions[key];
    target.nodePositions[key] = [p[0] + dx, p[1] + dy];
  });
  Object.keys(block.boxes).forEach(function(id){
    var b = block.boxes[id];
    target.boxes[id] = { left: b.left + dx, top: b.top + dy, right: b.right + dx, bottom: b.bottom + dy };
  });
}
function packBlocks(blocks, limit, gap){
  var rows = [], row = [], rowW = 0;
  blocks.forEach(function(block){
    var needed = row.length ? rowW + gap + block.w : block.w;
    if (row.length && needed > limit) {
      rows.push({ items: row, w: rowW, h: Math.max.apply(null, row.map(function(b){ return b.h; })) });
      row = [];
      rowW = 0;
      needed = block.w;
    }
    row.push(block);
    rowW = needed;
  });
  if (row.length) rows.push({ items: row, w: rowW, h: Math.max.apply(null, row.map(function(b){ return b.h; })) });
  return rows;
}
function composeContainerBlock(container, headerBlock, childBlocks, limit){
  var rows = packBlocks(childBlocks, limit, CONTAINER_GAP);
  var rowsW = 0, rowsH = 0;
  rows.forEach(function(row, index){
    rowsW = Math.max(rowsW, row.w);
    rowsH += row.h + (index ? CONTAINER_GAP : 0);
  });
  var headerW = headerBlock ? headerBlock.w : 0;
  var headerH = headerBlock ? headerBlock.h : 0;
  var contentW = Math.max(headerW, rowsW);
  var contentH = headerH + (rows.length && headerBlock ? CONTAINER_GAP : 0) + rowsH;
  var boxW = contentW + CONTAINER_PAD_X * 2;
  var boxH = CONTAINER_PAD_TOP + contentH + CONTAINER_PAD_BOTTOM;
  var out = { w: boxW, h: boxH, nodePositions: {}, boxes: {} };
  if (headerBlock) {
    var hx = CONTAINER_PAD_X + (contentW - headerBlock.w) / 2;
    shiftBlockInto(out, headerBlock, hx, CONTAINER_PAD_TOP);
  }
  var y = CONTAINER_PAD_TOP + (headerBlock ? headerH + CONTAINER_GAP : 0);
  rows.forEach(function(row){
    var x = CONTAINER_PAD_X + (contentW - row.w) / 2;
    row.items.forEach(function(block){
      shiftBlockInto(out, block, x, y);
      x += block.w + CONTAINER_GAP;
    });
    y += row.h + CONTAINER_GAP;
  });
  out.boxes[container.id] = { left: 0, top: 0, right: boxW, bottom: boxH };
  return out;
}
function addContainer(meta){
  var parent = meta.parentId ? containerById[meta.parentId] : null;
  var entry = {
    id: meta.id,
    kind: meta.kind,
    title: meta.title,
    domainKey: meta.domainKey,
    color: meta.color,
    domainColor: meta.domainColor,
    nodeKey: meta.nodeKey || '',
    ownerKey: meta.ownerKey || '',
    groupKind: meta.groupKind || '',
    collapsed: !!meta.collapsed,
    parentId: meta.parentId || null,
    depth: parent ? parent.depth + 1 : 0,
    childContainerIds: [],
    nodeKeys: []
  };
  containers.push(entry);
  containerById[entry.id] = entry;
  if (parent) parent.childContainerIds.push(entry.id);
  return entry;
}
function groupTitleWithCount(title, count){
  return count > 0 ? title + ' · ' + count : title;
}
function compactGroupBlock(container){
  var labelW = estimateLabelWidth(container.title);
  var w = Math.max(NODE_SIZE, labelW + 18);
  var h = NODE_SIZE * 0.8;
  var out = { w: w, h: h, nodePositions: {}, boxes: {} };
  out.boxes[container.id] = { left: 0, top: 0, right: w, bottom: h };
  return out;
}
function entityGroupItems(node){
  var entity = node && node.entity;
  if (!entity) return {};
  if (node.kind === 'view') return { function: entity.functions || [] };
  return {
    action: entity.actions || [],
    function: entity.functions || [],
    event: entity.events || []
  };
}
function buildLeafContainer(node, parentId, childrenMap){
  var childKeys = childrenMap && childrenMap[node.key] ? childrenMap[node.key] : [];
  if (!childKeys.length) {
    nodeParentContainer[node.key] = parentId;
    return nodeItemBlock(node);
  }
  var id = leafContainerId(node.key);
  var container = addContainer({
    id: id,
    kind: node.kind,
    title: TYPE_LABELS[node.kind] || node.kind,
    domainKey: node.domainKey,
    color: TYPE_COLORS[node.kind],
    domainColor: node.domainColor,
    nodeKey: node.key,
    parentId: parentId
  });
  nodeOwnContainer[node.key] = id;
  nodeParentContainer[node.key] = parentId;
  var headerBlock = nodeItemBlock(node);
  var childBlocks = childKeys.map(function(key){
    var childNode = activeNodeByKey[key];
    if (!childNode) return null;
    nodeParentContainer[key] = id;
    return nodeItemBlock(childNode);
  }).filter(Boolean);
  if (!childBlocks.length) return compactGroupBlock(container);
  var cols = Math.max(1, Math.ceil(Math.sqrt(childBlocks.length * 1.5)));
  var maxW = 0;
  childBlocks.forEach(function(block){ if (block.w > maxW) maxW = block.w; });
  var limit = Math.max(maxW, Math.min(GROUP_ROW_MAX, cols * maxW + (cols - 1) * CONTAINER_GAP));
  var block = composeContainerBlock(container, headerBlock, childBlocks, limit);
  container.nodeKeys = Object.keys(block.nodePositions);
  return block;
}
function buildGroupBlock(ownerNode, kind, leafKeys, count, parentId, childrenMap){
  var id = groupContainerId(ownerNode.key, kind);
  var title = kind === 'action' ? 'Action' : kind === 'function' ? 'Function' : '事件';
  var collapsed = !!state.collapsedGroups[id];
  var container = addContainer({
    id: id,
    kind: 'group',
    title: groupTitleWithCount(title, count),
    domainKey: ownerNode.domainKey,
    color: TYPE_COLORS[kind],
    domainColor: ownerNode.domainColor,
    ownerKey: ownerNode.key,
    groupKind: kind,
    parentId: parentId,
    collapsed: collapsed
  });
  if (collapsed) {
    var compact = compactGroupBlock(container);
    container.nodeKeys = [];
    return compact;
  }
  var leafBlocks = leafKeys.map(function(key){
    var leafNode = activeNodeByKey[key];
    if (!leafNode) return null;
    var childKeys = childrenMap && childrenMap[key] ? childrenMap[key] : [];
    if ((leafNode.kind === 'action' || leafNode.kind === 'event') && leafNode.expanded && childKeys.length) {
      return buildLeafContainer(leafNode, id, childrenMap);
    }
    nodeParentContainer[key] = id;
    return nodeItemBlock(leafNode);
  }).filter(Boolean);
  if (!leafBlocks.length) {
    container.nodeKeys = [];
    return compactGroupBlock(container);
  }
  var countCols = Math.max(1, leafBlocks.length);
  var cols = Math.max(1, Math.ceil(Math.sqrt(countCols * 1.5)));
  var maxW = 0;
  leafBlocks.forEach(function(block){ if (block.w > maxW) maxW = block.w; });
  var limit = Math.max(maxW, Math.min(GROUP_ROW_MAX, cols * maxW + (cols - 1) * CONTAINER_GAP));
  var block = composeContainerBlock(container, null, leafBlocks, limit);
  container.nodeKeys = Object.keys(block.nodePositions);
  leafKeys.forEach(function(key){ nodeParentContainer[key] = id; });
  return block;
}
function buildViewGroupBlock(domainKey, viewNodes, childrenMap, parentId, count, domainColor){
  var id = domainViewGroupId(domainKey);
  var collapsed = !!state.collapsedGroups[id];
  var container = addContainer({
    id: id,
    kind: 'group',
    title: groupTitleWithCount('只读视图', count),
    domainKey: domainKey,
    color: TYPE_COLORS.view,
    domainColor: domainColor || TYPE_COLORS.view,
    ownerKey: 'domain:' + domainKey,
    groupKind: 'view',
    parentId: parentId,
    collapsed: collapsed
  });
  if (collapsed) {
    container.nodeKeys = [];
    return compactGroupBlock(container);
  }
  var viewBlocks = viewNodes.map(function(node){
    if (node.expanded && (childrenMap[node.key] || []).length) {
      return buildEntityBlock(node, id, childrenMap);
    }
    nodeParentContainer[node.key] = id;
    return nodeItemBlock(node);
  });
  if (!viewBlocks.length) {
    container.nodeKeys = [];
    return compactGroupBlock(container);
  }
  var block = composeContainerBlock(container, null, viewBlocks, ENTITY_ROW_MAX);
  container.nodeKeys = Object.keys(block.nodePositions);
  return block;
}
function buildEntityBlock(node, parentId, childrenMap){
  var id = 'container:entity:' + node.key;
  var container = addContainer({
    id: id,
    kind: 'entity',
    title: TYPE_LABELS[node.kind] || node.kind,
    domainKey: node.domainKey,
    color: node.domainColor,
    domainColor: node.domainColor,
    nodeKey: node.key,
    parentId: parentId
  });
  nodeOwnContainer[node.key] = id;
  nodeParentContainer[node.key] = parentId;
  var headerBlock = nodeItemBlock(node);
  var childBlocks = [];
  var childKeys = childrenMap[node.key] || [];
  childKeys.forEach(function(childKey){
    var childNode = activeNodeByKey[childKey];
    if (!childNode || childNode.kind !== 'internal') return;
    if (childNode.expanded && (childrenMap[childKey] || []).length) {
      childBlocks.push(buildEntityBlock(childNode, id, childrenMap));
    } else {
      childBlocks.push(nodeItemBlock(childNode));
      nodeParentContainer[childKey] = id;
    }
  });
  var leafKeysByKind = { action: [], function: [], event: [] };
  childKeys.forEach(function(childKey){
    var childNode = activeNodeByKey[childKey];
    if (!childNode) return;
    if (childNode.kind === 'action' || childNode.kind === 'function' || childNode.kind === 'event') {
      leafKeysByKind[childNode.kind].push(childKey);
    }
  });
  var items = entityGroupItems(node);
  ['action', 'function', 'event'].forEach(function(kind){
    var count = items[kind] ? items[kind].length : 0;
    if (!count && !leafKeysByKind[kind].length) return;
    childBlocks.push(buildGroupBlock(node, kind, leafKeysByKind[kind], count, id, childrenMap));
  });
  var block = composeContainerBlock(container, headerBlock, childBlocks, ENTITY_ROW_MAX);
  container.nodeKeys = Object.keys(block.nodePositions);
  return block;
}
function buildDomainBlock(domainKey, childrenMap, model){
  var domainNode = activeNodeByKey['domain:' + domainKey];
  if (!domainNode) return null;
  var id = 'container:domain:' + domainKey;
  var container = addContainer({
    id: id,
    kind: 'domain',
    title: domainNode.title,
    domainKey: domainKey,
    color: domainNode.domainColor,
    domainColor: domainNode.domainColor,
    nodeKey: domainNode.key,
    parentId: null
  });
  nodeOwnContainer[domainNode.key] = id;
  nodeParentContainer[domainNode.key] = null;
  var headerBlock = nodeItemBlock(domainNode);
  var childBlocks = [];
  var aggNodes = [];
  var viewNodes = [];
  activeNodes.forEach(function(node){
    if (node.domainKey !== domainKey) return;
    if (node.kind === 'aggregate') aggNodes.push(node);
    else if (node.kind === 'view') viewNodes.push(node);
  });
  aggNodes.forEach(function(node){
    if (node.expanded && (childrenMap[node.key] || []).length) {
      childBlocks.push(buildEntityBlock(node, id, childrenMap));
    } else {
      childBlocks.push(nodeItemBlock(node));
      nodeParentContainer[node.key] = id;
    }
  });
  var viewCount = model && model.viewCounts ? (model.viewCounts[domainKey] || 0) : 0;
  if (viewCount > 0 || viewNodes.length > 0) {
    childBlocks.push(buildViewGroupBlock(domainKey, viewNodes, childrenMap, id, viewCount || viewNodes.length, domainNode.domainColor));
  }
  var block = composeContainerBlock(container, headerBlock, childBlocks, DOMAIN_ROW_MAX);
  container.nodeKeys = Object.keys(block.nodePositions);
  return block;
}
function computeContainerLayout(model){
  containers = [];
  containerById = {};
  nodeParentContainer = {};
  nodeOwnContainer = {};
  var childrenMap = {};
  activeLinks.forEach(function(link){
    if (link.kind !== 'member') return;
    if (!childrenMap[link.from]) childrenMap[link.from] = [];
    childrenMap[link.from].push(link.to);
  });
  var domainNodes = activeNodes.filter(function(node){ return node.kind === 'domain'; });
  var layouts = {};
  domainNodes.forEach(function(node){
    var block = buildDomainBlock(node.domainKey, childrenMap, model);
    if (!block) return;
    layouts[node.domainKey] = { block: block, domainKey: node.domainKey, origin: [0, 0], center: [0, 0] };
  });
  var rootLayout = layouts[centerKey] || (domainNodes.length ? layouts[domainNodes[0].domainKey] : null);
  if (!rootLayout) return { positions: {}, containerBounds: {} };
  rootLayout.origin = [-rootLayout.block.w / 2, -rootLayout.block.h / 2];
  rootLayout.center = [0, 0];
  var currentNodesGlobal = {};
  Object.keys(rootLayout.block.nodePositions).forEach(function(key){
    var p = rootLayout.block.nodePositions[key];
    currentNodesGlobal[key] = [rootLayout.origin[0] + p[0], rootLayout.origin[1] + p[1]];
  });
  var neighborKeys = Object.keys(layouts).filter(function(key){ return key !== rootLayout.domainKey; });
  if (neighborKeys.length) {
    var desired = neighborKeys.map(function(domainKey, index){
      var sx = 0, sy = 0, count = 0;
      model.links.forEach(function(link){
        if (link.kind !== 'relation' || !link.crossDomain) return;
        var point = null;
        if (link.sourceDomainKey === rootLayout.domainKey && link.targetDomainKey === domainKey) point = currentNodesGlobal[link.from];
        else if (link.sourceDomainKey === domainKey && link.targetDomainKey === rootLayout.domainKey) point = currentNodesGlobal[link.to];
        if (point) { sx += point[0]; sy += point[1]; count += 1; }
      });
      var angle = count && (Math.abs(sx) > 0.001 || Math.abs(sy) > 0.001)
        ? Math.atan2(sy, sx)
        : (index / neighborKeys.length) * Math.PI * 2 - Math.PI / 2;
      if (angle < 0) angle += Math.PI * 2;
      return { key: domainKey, angle: angle };
    });
    desired.sort(function(a, b){ return a.angle - b.angle || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0); });
    var currentRadius = Math.max(rootLayout.block.w, rootLayout.block.h) / 2;
    desired.forEach(function(item, index){
      var layout = layouts[item.key];
      var block = layout.block;
      var maxHalf = Math.max(block.w, block.h) / 2;
      var angle = desired.length === 1 ? desired[0].angle : desired[0].angle + index * Math.PI * 2 / desired.length;
      var radius = currentRadius + maxHalf + CONTAINER_GAP + 180;
      layout.center = [Math.cos(angle) * radius, Math.sin(angle) * radius];
      layout.origin = [layout.center[0] - block.w / 2, layout.center[1] - block.h / 2];
    });
    var order = [rootLayout.domainKey].concat(desired.map(function(item){ return item.key; }));
    function boxOfDomain(domainKey){
      var layout = layouts[domainKey];
      return {
        minX: layout.origin[0], minY: layout.origin[1],
        maxX: layout.origin[0] + layout.block.w,
        maxY: layout.origin[1] + layout.block.h
      };
    }
    function moveDomain(domainKey, dx, dy){
      layouts[domainKey].origin[0] += dx;
      layouts[domainKey].origin[1] += dy;
    }
    for (var pass = 0; pass < 3000; pass += 1) {
      var boxes = {};
      order.forEach(function(domainKey){ boxes[domainKey] = boxOfDomain(domainKey); });
      var moved = false;
      for (var i = 0; i < order.length; i += 1) {
        for (var j = i + 1; j < order.length; j += 1) {
          var aKey = order[i], bKey = order[j];
          var aBox = boxes[aKey], bBox = boxes[bKey];
          var ox = Math.min(aBox.maxX, bBox.maxX) - Math.max(aBox.minX, bBox.minX) + CONTAINER_GAP;
          var oy = Math.min(aBox.maxY, bBox.maxY) - Math.max(aBox.minY, bBox.minY) + CONTAINER_GAP;
          if (ox <= 0 || oy <= 0) continue;
          moved = true;
          var dx = (bBox.minX + bBox.maxX) / 2 - (aBox.minX + aBox.maxX) / 2;
          var dy = (bBox.minY + bBox.maxY) / 2 - (aBox.minY + aBox.maxY) / 2;
          if (ox <= oy) {
            var dirX = Math.abs(dx) < 0.01 ? 1 : (dx >= 0 ? 1 : -1);
            if (aKey === rootLayout.domainKey) moveDomain(bKey, dirX * ox, 0);
            else if (bKey === rootLayout.domainKey) moveDomain(aKey, -dirX * ox, 0);
            else { moveDomain(bKey, dirX * ox * 0.5, 0); moveDomain(aKey, -dirX * ox * 0.5, 0); }
          } else {
            var dirY = Math.abs(dy) < 0.01 ? 1 : (dy >= 0 ? 1 : -1);
            if (aKey === rootLayout.domainKey) moveDomain(bKey, 0, dirY * oy);
            else if (bKey === rootLayout.domainKey) moveDomain(aKey, 0, -dirY * oy);
            else { moveDomain(bKey, 0, dirY * oy * 0.5); moveDomain(aKey, 0, -dirY * oy * 0.5); }
          }
          boxes[aKey] = boxOfDomain(aKey);
          boxes[bKey] = boxOfDomain(bKey);
        }
      }
      if (!moved) break;
    }
  }
  var positions = {};
  var containerBounds = {};
  Object.keys(layouts).forEach(function(domainKey){
    var layout = layouts[domainKey];
    var ox = layout.origin[0], oy = layout.origin[1];
    Object.keys(layout.block.nodePositions).forEach(function(key){
      var p = layout.block.nodePositions[key];
      positions[key] = [CENTER + ox + p[0], CENTER - (oy + p[1])];
    });
    Object.keys(layout.block.boxes).forEach(function(id){
      var b = layout.block.boxes[id];
      containerBounds[id] = {
        minX: CENTER + ox + b.left,
        maxX: CENTER + ox + b.right,
        minY: CENTER - (oy + b.bottom),
        maxY: CENTER - (oy + b.top)
      };
    });
  });
  activeNodes.forEach(function(node){
    if (!positions[node.key]) positions[node.key] = [CENTER, CENTER];
  });
  return { positions: positions, containerBounds: containerBounds };
}

// ---- Hover / lock / focus ----
function hasLock(){ return false; }
function getFocusState(){
  if (state.hoveredNodeKey !== null) return { kind: 'node', key: state.hoveredNodeKey };
  if (state.hoveredLinkIndex !== null && activeLinks[state.hoveredLinkIndex]) return { kind: 'link', index: state.hoveredLinkIndex };
  return null;
}
function cancelHoverTimers(){
  if (hoverTimer) { clearTimeout(hoverTimer); hoverTimer = null; }
  if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
}
function updatePointerFromEvent(ev){
  if (!ev || !shellEl) return;
  if (Number.isFinite(ev.clientX) && Number.isFinite(ev.clientY)) {
    var rect = shellEl.getBoundingClientRect();
    lastPointer = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }
}
function positionHoverCard(x, y){
  if (!hoverCardEl || hoverCardEl.classList.contains('hidden')) return;
  var shellRect = shellEl.getBoundingClientRect();
  var cardWidth = hoverCardEl.offsetWidth || 308;
  var cardHeight = hoverCardEl.offsetHeight || 120;
  var margin = 10;
  var offset = 14;
  var left = x > shellRect.width - cardWidth - offset - margin ? x - cardWidth - offset : x + offset;
  var top = y + offset;
  left = Math.max(margin, Math.min(shellRect.width - cardWidth - margin, left));
  top = Math.max(margin, Math.min(shellRect.height - cardHeight - margin, top));
  hoverCardEl.style.left = Math.round(left) + 'px';
  hoverCardEl.style.top = Math.round(top) + 'px';
}
function hideHoverCard(){
  if (hoverCardEl) hoverCardEl.classList.add('hidden');
  state.hoverCardHovered = false;
  state.hoverCardSubject = null;
}
function nodeCenter(key){
  var el = nodeEls[key];
  if (!el || !shellEl) return null;
  var shellRect = shellEl.getBoundingClientRect();
  var rect = el.getBoundingClientRect();
  return {
    x: rect.left - shellRect.left + rect.width / 2,
    y: rect.top - shellRect.top + rect.height / 2
  };
}
function pinNodeCard(key){
  if (!nodeEls[key]) return;
  var c = nodeCenter(key);
  if (c) positionHoverCard(c.x, c.y);
}
function glyphHtmlForNode(node){
  var kind = node && node.kind ? node.kind : 'internal';
  return '<span class="dg-hover-glyph" style="color:' + escHtml(node && node.color ? node.color : TYPE_COLORS[kind]) + '">' + (TYPE_ICONS[kind] || '') + '</span>';
}
function nodeDetailRows(node){
  var rows = [];
  var nodeDomain = domainByKey[node.domainKey];
  if (node.kind === 'domain') {
    rows.push(['类型', '领域']);
    rows.push(['聚合根', String(nodeDomain ? nodeDomain._roots.length : 0) + ' 个']);
    rows.push(['只读视图', String(nodeDomain ? nodeDomain._views.length : 0) + ' 个']);
  } else if (node.kind === 'aggregate') {
    var entity = node.entity;
    rows.push(['类型', '聚合根（业务对象）']);
    if (entity.instanceKey) rows.push(['实例标识', entity.instanceKey]);
    if (node.childCount) rows.push(['内部实体', String(node.childCount) + ' 个']);
    rows.push(['成员', '属性 ' + entity.properties.length + ' · 关系 ' + entity.links.length + ' · 规则 ' + entity.rules.length]);
    rows.push(['行为', 'Action ' + entity.actions.length + ' · Function ' + entity.functions.length + ' · 事件 ' + entity.events.length]);
  } else if (node.kind === 'view') {
    var ve = node.entity;
    rows.push(['类型', '只读视图']);
    if (ve.instanceKey) rows.push(['实例标识', ve.instanceKey]);
    rows.push(['成员', '属性 ' + ve.properties.length + ' · 关系 ' + ve.links.length + ' · 规则 ' + ve.rules.length]);
    rows.push(['Function', String(ve.functions.length) + ' 个']);
  } else if (node.kind === 'internal') {
    var ie = node.entity;
    rows.push(['类型', '内部实体']);
    rows.push(['所属聚合根', ie._parentAnchor || '']);
    if (ie.instanceKey) rows.push(['实例标识', ie.instanceKey]);
    rows.push(['行为', 'Action ' + ie.actions.length + ' · Function ' + ie.functions.length + ' · 事件 ' + ie.events.length]);
  } else {
    rows.push(['类型', node.leafKind || TYPE_LABELS[node.kind] || '']);
    rows.push(['所属', node.ownerKey ? (activeNodeByKey[node.ownerKey] ? activeNodeByKey[node.ownerKey].title : '') : '']);
    if (node.relatedKind === 'event' && node.relatedNames && node.relatedNames.length) {
      rows.push(['产生事件', node.relatedNames.join('、')]);
    } else if (node.relatedKind === 'action' && node.relatedNames && node.relatedNames.length) {
      rows.push(['触发 Action', node.relatedNames.join('、')]);
    }
  }
  if (node.kind !== 'domain') {
    rows.push(['所属域', nodeDomain ? nodeDomain.title : node.domainKey]);
  }
  if (node.kind !== 'domain' && node.entity && node.entity.physicalSources && node.entity.physicalSources.length) {
    rows.push(['Data', node.entity.physicalSources.map(function(s){ return s.path; }).join('、')]);
  }
  return rows;
}
function hoverCardShell(headHtml, bodyHtml, desc, subject){
  var html = headHtml + bodyHtml;
  if (desc) html += '<div class="dg-hover-desc">' + escHtml(desc) + '</div>';
  html += '<div class="dg-hover-actions"><button type="button" class="dg-hover-quote" data-quote-action>引用</button></div>';
  hoverCardEl.innerHTML = html;
  hoverCardEl.classList.remove('hidden');
  state.hoverCardSubject = subject;
  state.hoverCardHovered = false;
}
function showNodeCard(key){
  var node = activeNodeByKey[key];
  if (!node || !hoverCardEl) return;
  var rows = nodeDetailRows(node);
  var head = '<div class="dg-hover-head">' + glyphHtmlForNode(node)
    + '<div><strong>' + escHtml(node.title) + '</strong><span class="dg-hover-sub">' + escHtml(TYPE_LABELS[node.kind] || node.kind) + (node.sub ? ' · ' + escHtml(node.sub) : '') + '</span></div></div>';
  var body = '<div class="dg-hover-rows">' + rows.map(function(r){ return '<span>' + escHtml(r[0]) + '</span><b>' + escHtml(r[1]) + '</b>'; }).join('') + '</div>';
  hoverCardShell(head, body, node.description, { kind: 'node', key: key });
}
function showLinkCard(linkIndex){
  var link = activeLinks[linkIndex];
  if (!link || link.kind !== 'relation' || !hoverCardEl) return;
  var fromNode = activeNodeByKey[link.from];
  var toNode = activeNodeByKey[link.to];
  if (!fromNode || !toNode) return;
  var head = '<div class="dg-hover-head"><span class="dg-hover-glyph" style="color:' + escHtml(link.color) + '">' + (TYPE_ICONS[fromNode.kind] || '') + '</span>'
    + '<div><strong>' + escHtml(link.label || '关系') + '</strong><span class="dg-hover-sub">' + escHtml(link.crossDomain ? '跨域关系' : '域内关系') + '</span></div></div>';
  var body = '<div class="dg-hover-route">'
    + '<div class="dg-hover-entity">' + glyphHtmlForNode(fromNode) + '<div><b>' + escHtml(fromNode.title) + '</b><span>' + escHtml((domainByKey[fromNode.domainKey] || {}).title || fromNode.domainKey) + '</span></div></div>'
    + '<div class="dg-hover-entity">' + glyphHtmlForNode(toNode) + '<div><b>' + escHtml(toNode.title) + '</b><span>' + escHtml((domainByKey[toNode.domainKey] || {}).title || toNode.domainKey) + '</span></div></div>'
    + '</div>';
  hoverCardShell(head, body, link.description, { kind: 'link', index: linkIndex });
}
function domainDocLabel(){
  var parts = String(docPath || '').split('/');
  return parts[parts.length - 1] || 'DOMAIN.md';
}
function nodeSourcePath(node){
  var anchor = '';
  if (node.kind === 'domain') anchor = '领域';
  else if (node.entityName) anchor = node.entityName;
  else if (node.kind === 'action' || node.kind === 'function' || node.kind === 'event') {
    var owner = activeNodeByKey[node.ownerKey];
    anchor = (owner && owner.entityName ? owner.entityName : '') + '/' + (TYPE_LABELS[node.kind] || node.kind) + '/' + node.title;
  } else anchor = node.title;
  return docPath + '#' + anchor;
}
function postHostMessage(payload){
  if (!(window.opencode && typeof window.opencode.postMessage === 'function')) return false;
  try { window.opencode.postMessage(payload); return true; } catch (_) { return false; }
}
function quoteHoverSubject(){
  var subject = state.hoverCardSubject;
  if (!subject) return false;
  var payload = null;
  if (subject.kind === 'node') {
    var node = activeNodeByKey[subject.key];
    if (!node) return false;
    var rows = nodeDetailRows(node);
    if (node.kind === 'domain') rows.push(['操作', state.expandedDomains[node.domainKey] ? '点击收起成员' : '点击展开全部聚合根与只读视图']);
    var lines = [node.title, '类型：' + (TYPE_LABELS[node.kind] || node.kind) + ' · 所属域：' + (((domainByKey[node.domainKey] || {}).title) || node.domainKey)];
    rows.forEach(function(r){
      if (r[0] === '类型' || r[0] === '所属域') return;
      lines.push(r[0] + '：' + r[1]);
    });
    if (node.description) lines.push('描述：' + node.description);
    payload = {
      type: 'domain-quote',
      docPath: docPath,
      label: domainDocLabel(),
      source: nodeSourcePath(node),
      text: lines.join('\\n'),
      nodeKey: node.key,
      nodeKind: node.kind
    };
  } else if (subject.kind === 'link') {
    var link = activeLinks[subject.index];
    if (!link || link.kind !== 'relation') return false;
    var fromNode = activeNodeByKey[link.from];
    var toNode = activeNodeByKey[link.to];
    if (!fromNode || !toNode) return false;
    var fromDomain = (domainByKey[fromNode.domainKey] || {}).title || fromNode.domainKey;
    var toDomain = (domainByKey[toNode.domainKey] || {}).title || toNode.domainKey;
    var lines2 = [
      (link.label || '关系') + '（' + (link.crossDomain ? '跨域关系' : '域内关系') + '）',
      '起点：' + fromNode.title + '（' + (TYPE_LABELS[fromNode.kind] || fromNode.kind) + ' · ' + fromDomain + '）',
      '终点：' + toNode.title + '（' + (TYPE_LABELS[toNode.kind] || toNode.kind) + ' · ' + toDomain + '）'
    ];
    if (link.description) lines2.push('描述：' + link.description);
    payload = {
      type: 'domain-quote',
      docPath: docPath,
      label: domainDocLabel(),
      source: docPath + '#关系/' + fromNode.title + '→' + toNode.title + '/' + (link.label || '关系'),
      text: lines2.join('\\n'),
      fromKey: link.from,
      toKey: link.to,
      relation: link.label || ''
    };
  }
  if (!payload) return false;
  return postHostMessage(payload);
}
function clearLock(){
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  cancelHoverTimers();
  hideHoverCard();
  applyFocusVisuals();
  scheduleOverlaySync();
}
function scheduleHoverNode(key){
  if (state.suppressHoverUntilMove) return;
  cancelHoverTimers();
  hoverTimer = setTimeout(function(){
    hoverTimer = null;
    if (state.suppressHoverUntilMove) return;
    state.hoveredNodeKey = key;
    state.hoveredLinkIndex = null;
    showNodeCard(key);
    positionHoverCard(lastPointer.x, lastPointer.y);
    applyFocusVisuals();
    scheduleOverlaySync();
  }, HOVER_ENTER_DELAY);
}
function scheduleHoverLink(linkIndex){
  if (state.suppressHoverUntilMove) return;
  if (!activeLinks[linkIndex] || activeLinks[linkIndex].kind !== 'relation') return;
  cancelHoverTimers();
  hoverTimer = setTimeout(function(){
    hoverTimer = null;
    if (state.suppressHoverUntilMove) return;
    state.hoveredNodeKey = null;
    state.hoveredLinkIndex = linkIndex;
    showLinkCard(linkIndex);
    positionHoverCard(lastPointer.x, lastPointer.y);
    applyFocusVisuals();
    scheduleOverlaySync();
  }, HOVER_ENTER_DELAY);
}
function scheduleLeave(){
  cancelHoverTimers();
  leaveTimer = setTimeout(function(){
    leaveTimer = null;
    if (state.hoverCardHovered) return;
    if (state.hoveredNodeKey === null && state.hoveredLinkIndex === null) return;
    state.hoveredNodeKey = null;
    state.hoveredLinkIndex = null;
    hideHoverCard();
    applyFocusVisuals();
    scheduleOverlaySync();
  }, HOVER_LEAVE_DELAY);
}
function renderPreservingHover(){
  if (!graph) return;
  try {
    var store = graph.store;
    var preserve = !hasLock();
    var hp = preserve && store ? store.hoveredPoint : undefined;
    var hl = preserve && store ? store.hoveredLinkIndex : undefined;
    var currentEvent = graph.currentEvent;
    graph.render();
    if (store && preserve) {
      store.hoveredPoint = hp;
      store.hoveredLinkIndex = hl;
    }
    graph.currentEvent = currentEvent;
  } catch (_) {}
}
function applyFocusVisuals(){
  if (!graph) return;
  var focus = getFocusState();
  var activeSet = {};
  var relatedSet = {};
  if (focus) {
    if (focus.kind === 'node') {
      activeSet[focus.key] = true;
      (adjacency[focus.key] || []).forEach(function(key){ if (key !== focus.key) relatedSet[key] = true; });
    } else if (focus.kind === 'link' && activeLinks[focus.index]) {
      activeSet[activeLinks[focus.index].from] = true;
      activeSet[activeLinks[focus.index].to] = true;
    }
  }
  activeNodes.forEach(function(node){
    var el = nodeEls[node.key];
    var label = labelEls[node.key];
    if (!el) return;
    var isActive = !!activeSet[node.key];
    var isRelated = !!relatedSet[node.key];
    var isCenter = node.key === ('domain:' + centerKey);
    if (focus) {
      var opacity = isCenter ? 1 : isActive ? 1 : isRelated ? 0.92 : 0.18;
      el.style.opacity = opacity;
      el.classList.toggle('active', isActive || isCenter);
      if (label) {
        label.style.opacity = isCenter ? 1 : isRelated ? 0.92 : opacity;
        label.classList.toggle('active', isActive || isCenter);
        label.classList.toggle('related', isRelated && !isActive && !isCenter);
      }
    } else {
      el.style.opacity = 1;
      el.classList.toggle('active', isCenter);
      if (label) {
        label.style.opacity = 0.9;
        label.classList.toggle('active', isCenter);
        label.classList.remove('related');
      }
    }
  });
  var activeDomains = {};
  if (focus) {
    Object.keys(activeSet).forEach(function(key){ if (activeNodeByKey[key]) activeDomains[activeNodeByKey[key].domainKey] = true; });
    Object.keys(relatedSet).forEach(function(key){ if (activeNodeByKey[key]) activeDomains[activeNodeByKey[key].domainKey] = true; });
  }
  Object.keys(containerEls).forEach(function(id){
    var container = containerById[id];
    var active = !focus || !container || !!activeDomains[container.domainKey];
    containerEls[id].classList.toggle('dim', !active);
  });
  var colors = new Float32Array(baseLinkColors);
  var widths = new Float32Array(baseLinkWidths);
  if (focus) {
    if (focus.kind === 'node') {
      activeLinks.forEach(function(link, index){
        var connected = link.from === focus.key || link.to === focus.key;
        if (connected) {
          colors[index * 4 + 3] = Math.min(1, (link.kind === 'member' ? 0.35 : 0.95));
          widths[index] = link.kind === 'member' ? 1.4 : LINK_HOVER_WIDTH;
        } else {
          colors[index * 4 + 3] = (link.kind === 'member' ? 0.08 : 0.08);
          widths[index] = BASE_LINK_WIDTH;
        }
      });
    } else if (focus.kind === 'link') {
      activeLinks.forEach(function(link, index){
        if (index === focus.index) {
          colors[index * 4 + 3] = 0.96;
          widths[index] = LINK_HOVER_WIDTH;
        } else {
          colors[index * 4 + 3] = 0.08;
          widths[index] = BASE_LINK_WIDTH;
        }
      });
    }
  }
  try {
    graph.setLinkColors(colors);
    graph.setLinkWidths(widths);
    renderPreservingHover();
  } catch (_) {}
}

// ---- Overlay sync / minimap ----
function scheduleOverlaySync(){
  if (overlayFrame) return;
  overlayFrame = window.requestAnimationFrame(function(){
    overlayFrame = 0;
    syncOverlays();
  });
}
function updateMinimap(pos){
  if (!state.settings.showMiniMap || !graph || !minimapSvg || !pos || !pos.length) return;
  var width = shellEl.clientWidth || 1;
  var height = shellEl.clientHeight || 1;
  var a = [0, 0], b = [width, height];
  try { a = graph.screenToSpacePosition([0, 0]); b = graph.screenToSpacePosition([width, height]); } catch (_) { return; }
  var viewMinX = Math.min(a[0], b[0]), viewMaxX = Math.max(a[0], b[0]);
  var viewMinY = Math.min(a[1], b[1]), viewMaxY = Math.max(a[1], b[1]);
  var minX = viewMinX, maxX = viewMaxX, minY = viewMinY, maxY = viewMaxY;
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2], y = pos[index * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  });
  var rangeX = Math.max(1, maxX - minX), rangeY = Math.max(1, maxY - minY);
  var W = 220, H = 130, P = 10;
  var scale = Math.min((W - P * 2) / rangeX, (H - P * 2) / rangeY);
  var offsetX = P + ((W - P * 2) - rangeX * scale) / 2 - minX * scale;
  var offsetY = P + ((H - P * 2) - rangeY * scale) / 2 - minY * scale;
  state.minimapMap = { minX: minX, minY: minY, scale: scale, offsetX: offsetX, offsetY: offsetY };
  var html = '';
  activeLinks.forEach(function(link){
    if (link.kind !== 'relation') return;
    var si = activeIndexByKey[link.from], ti = activeIndexByKey[link.to];
    if (si === undefined || ti === undefined) return;
    html += '<line x1="' + (pos[si * 2] * scale + offsetX).toFixed(1) + '" y1="' + (pos[si * 2 + 1] * scale + offsetY).toFixed(1) + '" x2="' + (pos[ti * 2] * scale + offsetX).toFixed(1) + '" y2="' + (pos[ti * 2 + 1] * scale + offsetY).toFixed(1) + '" stroke="' + escHtml(link.color) + '"></line>';
  });
  html += '<rect class="minimap-view" x="' + (viewMinX * scale + offsetX).toFixed(1) + '" y="' + (viewMinY * scale + offsetY).toFixed(1) + '" width="' + Math.max(2, (viewMaxX - viewMinX) * scale).toFixed(1) + '" height="' + Math.max(2, (viewMaxY - viewMinY) * scale).toFixed(1) + '" rx="3"></rect>';
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2], y = pos[index * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    html += '<circle cx="' + (x * scale + offsetX).toFixed(1) + '" cy="' + (y * scale + offsetY).toFixed(1) + '" r="2.4" fill="' + escHtml(node.color) + '"></circle>';
  });
  minimapSvg.innerHTML = html;
  var countEl = byId('minimap-count');
  if (countEl) countEl.textContent = activeNodes.length + ' 个节点';
}
function currentNodeScale(){
  var zoom = 1;
  try { zoom = graph.getZoomLevel() || 1; } catch (_) {}
  return clamp(zoom, 0.05, MAX_ZOOM);
}
function copyBounds(b){
  if (!b) return null;
  return { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY };
}
function currentContainerBounds(id){
  var finalBounds = state.containerBoundsSpace ? state.containerBoundsSpace[id] : null;
  if (!finalBounds) return null;
  if (state.anim && state.anim.containerFrom && state.anim.containerFrom[id]) {
    var from = state.anim.containerFrom[id];
    var p = state.anim.progress;
    return {
      minX: from.minX + (finalBounds.minX - from.minX) * p,
      maxX: from.maxX + (finalBounds.maxX - from.maxX) * p,
      minY: from.minY + (finalBounds.minY - from.minY) * p,
      maxY: from.maxY + (finalBounds.maxY - from.maxY) * p
    };
  }
  return finalBounds;
}
function containerScreenRect(id){
  var b = currentContainerBounds(id);
  if (!b || !graph) return null;
  try {
    var p1 = graph.spaceToScreenPosition([b.minX, b.minY]);
    var p2 = graph.spaceToScreenPosition([b.maxX, b.maxY]);
    return {
      left: Math.min(p1[0], p2[0]),
      right: Math.max(p1[0], p2[0]),
      top: Math.min(p1[1], p2[1]),
      bottom: Math.max(p1[1], p2[1])
    };
  } catch (_) { return null; }
}
function syncOverlays(){
  if (!graph || !activeNodes.length) return;
  var pos;
  try { pos = graph.getPointPositions(); } catch (_) { return; }
  if (!pos || !pos.length) return;
  var nodeScale = currentNodeScale();
  var anim = state.anim;
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2], y = pos[index * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    var screen = [0, 0];
    try { screen = graph.spaceToScreenPosition([x, y]); } catch (_) { return; }
    var sx = Math.round(screen[0] * 10) / 10;
    var sy = Math.round(screen[1] * 10) / 10;
    var birth = !!(anim && anim.birth && anim.birth[node.key]);
    var scale = birth ? nodeScale * (0.4 + 0.6 * anim.progress) : nodeScale;
    var el = nodeEls[node.key];
    if (el) {
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
      el.style.transform = 'translate3d(-50%,-50%,0) scale(' + scale.toFixed(3) + ')';
      if (birth) el.style.opacity = String(Math.min(1, 0.15 + 0.85 * anim.progress));
    }
    var label = labelEls[node.key];
    if (label) {
      label.style.left = sx + 'px';
      label.style.top = (sy + NODE_SIZE / 2 * scale + 5 * scale) + 'px';
      label.style.transform = 'translate3d(-50%,0,0) scale(' + scale.toFixed(3) + ')';
      if (birth) label.style.opacity = String(Math.min(1, 0.15 + 0.85 * anim.progress));
    }
  });
  Object.keys(containerEls).forEach(function(id){
    var el = containerEls[id];
    var rect = containerScreenRect(id);
    if (!rect) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.setProperty('--dg-label-scale', nodeScale.toFixed(3));
    el.style.left = rect.left.toFixed(1) + 'px';
    el.style.top = rect.top.toFixed(1) + 'px';
    el.style.width = Math.max(0, rect.right - rect.left).toFixed(1) + 'px';
    el.style.height = Math.max(0, rect.bottom - rect.top).toFixed(1) + 'px';
  });
  if (state.settings.showMiniMap) updateMinimap(pos);
}
function buildOverlays(){
  containerLayer.innerHTML = '';
  nodeLayer.innerHTML = '';
  labelLayer.innerHTML = '';
  containerEls = {};
  nodeEls = {};
  labelEls = {};
  var sortedContainers = containers.map(function(container, index){ return { container: container, index: index }; })
    .sort(function(a, b){ return a.container.depth - b.container.depth || a.index - b.index; });
  sortedContainers.forEach(function(item){
    var container = item.container;
    var el = document.createElement('div');
    el.className = 'dg-container ' + container.kind + (container.kind === 'domain' && container.domainKey === centerKey ? ' current' : '') + (container.collapsed ? ' collapsed' : '');
    el.setAttribute('data-container-id', container.id);
    el.style.setProperty('--dg-container-color', container.color);
    el.innerHTML = '<span class="dg-container-label">' + escHtml(container.title) + '</span>';
    containerLayer.appendChild(el);
    containerEls[container.id] = el;
  });
  activeNodes.forEach(function(node){
    var el = document.createElement('div');
    el.className = 'dg-vector-node ' + node.kind;
    if (node.key === ('domain:' + centerKey)) el.classList.add('center');
    if (node.expanded) el.classList.add('expanded');
    el.style.width = NODE_SIZE + 'px';
    el.style.height = NODE_SIZE + 'px';
    el.style.setProperty('--dg-node-color', node.color);
    el.style.setProperty('--dg-domain-color', node.domainColor);
    el.style.color = node.color;
    el.innerHTML = (TYPE_ICONS[node.kind] || '') + (node.expandable ? '<span class="dg-node-expand">' + (node.expanded ? '−' : '+') + '</span>' : '');
    nodeLayer.appendChild(el);
    nodeEls[node.key] = el;
    var label = document.createElement('div');
    label.className = 'dg-label node' + (node.key === ('domain:' + centerKey) ? ' center' : '');
    label.textContent = node.title;
    label.title = node.title;
    label.style.setProperty('--dg-node-color', node.color);
    label.style.setProperty('--dg-domain-color', node.domainColor);
    labelLayer.appendChild(label);
    labelEls[node.key] = label;
  });
}
function destroyGraph(){
  cancelHoverTimers();
  if (state.animFrame) { cancelAnimationFrame(state.animFrame); state.animFrame = 0; }
  state.anim = null;
  if (state.freezeTimer) { clearTimeout(state.freezeTimer); state.freezeTimer = null; }
  state.drag = null;
  state.customDrag = null;
  state.containerBoundsSpace = {};
  if (overlayFrame) { cancelAnimationFrame(overlayFrame); overlayFrame = 0; }
  if (graph) { try { graph.destroy(); } catch (_) {} graph = null; }
  hostEl.innerHTML = '';
  state.hoverContainerId = null;
  if (shellEl) shellEl.classList.remove('dg-container-hover');
  containerLayer.innerHTML = '';
  nodeLayer.innerHTML = '';
  labelLayer.innerHTML = '';
  if (minimapSvg) minimapSvg.innerHTML = '';
  containerEls = {};
  nodeEls = {};
  labelEls = {};
  state.minimapMap = null;
}
function applyZoomBounds(){
  if (!graph) return;
  try {
    var behavior = graph.zoomInstance && graph.zoomInstance.behavior;
    if (behavior && behavior.scaleExtent) behavior.scaleExtent([MIN_ZOOM, MAX_ZOOM]);
  } catch (_) {}
}
function fitGraph(duration){
  if (!graph || !activeNodes.length) return;
  try {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var hasBounds = false;
    Object.keys(state.containerBoundsSpace || {}).forEach(function(id){
      var b = state.containerBoundsSpace[id];
      if (!b) return;
      hasBounds = true;
      if (b.minX < minX) minX = b.minX;
      if (b.maxX > maxX) maxX = b.maxX;
      if (b.minY < minY) minY = b.minY;
      if (b.maxY > maxY) maxY = b.maxY;
    });
    var pos = null;
    try { pos = graph.getPointPositions(); } catch (_) { pos = null; }
    activeNodes.forEach(function(node, index){
      var p = null;
      if (pos && pos[index * 2] !== undefined) p = [pos[index * 2], pos[index * 2 + 1]];
      else if (lastLayoutPositions && lastLayoutPositions[node.key]) p = lastLayoutPositions[node.key];
      if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
      hasBounds = true;
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    });
    if (!hasBounds || !Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) return;
    var margin = CONTAINER_PAD_TOP + CONTAINER_GAP;
    minX -= margin; maxX += margin; minY -= margin; maxY += margin;
    if (maxX - minX < 160) { var cx = (minX + maxX) / 2; minX = cx - 80; maxX = cx + 80; }
    if (maxY - minY < 120) { var cy = (minY + maxY) / 2; minY = cy - 60; maxY = cy + 60; }
    graph.setZoomTransformByPointPositions([minX, minY, maxX, maxY], duration || 0, undefined, 0.06);
    graph.render();
  } catch (_) {}
  scheduleOverlaySync();
  if (duration) setTimeout(scheduleOverlaySync, duration + 60);
  else setTimeout(scheduleOverlaySync, 80);
}
function centerOnContainer(containerId, nodeKey, zoomLevel, duration){
  if (!graph) return false;
  var box = containerId && state.containerBoundsSpace ? state.containerBoundsSpace[containerId] : null;
  var target = box ? [box.minX, box.minY, box.maxX, box.maxY] : null;
  if (!target && nodeKey && activeIndexByKey[nodeKey] !== undefined) {
    try {
      var pos = graph.getPointPositions();
      var index = activeIndexByKey[nodeKey];
      var x = pos[index * 2], y = pos[index * 2 + 1];
      if (Number.isFinite(x) && Number.isFinite(y)) target = [x, y, x, y];
    } catch (_) {}
  }
  if (!target) return false;
  var zoom = Number.isFinite(zoomLevel) && zoomLevel > 0 ? zoomLevel : graph.getZoomLevel();
  try {
    graph.setZoomTransformByPointPositions(target, duration || 0, clamp(zoom, MIN_ZOOM, MAX_ZOOM), 0);
    graph.render();
  } catch (_) { return false; }
  scheduleOverlaySync();
  if (duration) setTimeout(scheduleOverlaySync, duration + 60);
  else setTimeout(scheduleOverlaySync, 80);
  return true;
}
// ---- Sidebar ----
function renderDisplaySettings(){
  var settings = [
    ['showLabels', '节点标签'],
    ['showMiniMap', '小地图']
  ];
  displayEl.innerHTML = settings.map(function(item){
    return '<button type="button" class="dg-toggle-row' + (state.settings[item[0]] ? ' active' : '') + '" data-toggle="' + item[0] + '"><span class="dg-row-label">' + item[1] + '</span><span class="dg-toggle-switch"><i></i></span></button>';
  }).join('');
}
function renderEntityList(el, kind, label){
  if (!el) return;
  var html = '';
  orderedVisibleDomainKeys().forEach(function(domainKey){
    var domain = domainByKey[domainKey];
    if (!domain) return;
    var entities = kind === 'aggregate' ? domain._roots : kind === 'view' ? domain._views : domain.entities.filter(function(e){
      return e.entityType !== '只读视图' && !e.aggregateRoot;
    });
    entities.forEach(function(entity){
      var id = domainKey + '#' + entity.name;
      var domainHidden = !isDomainShown(domainKey);
      var parent = kind === 'internal' ? domain._parentByInternal[entity.name] : '';
      var parentHidden = !!(parent && state.hiddenEntities[domainKey + '#' + parent]);
      var disabled = domainHidden || parentHidden;
      var hidden = !!state.hiddenEntities[id];
      var cls = 'dg-data-row' + (disabled ? ' disabled' : hidden ? ' dimmed' : ' active');
      var title = domain.title + ' · ' + entity.name + (hidden ? '（已隐藏）' : '');
      html += '<button type="button" class="' + cls + '"' + (disabled ? ' disabled' : ' data-toggle-entity="' + escHtml(id) + '"') + ' title="' + escHtml(title) + '">'
        + '<span class="dg-row-glyph" style="color:' + TYPE_COLORS[kind] + '">' + TYPE_ICONS[kind] + '</span>'
        + '<span class="dg-row-label">' + escHtml(entity.name) + '</span>'
        + '<span class="dg-row-domain">' + escHtml(domain.title) + '</span></button>';
    });
  });
  el.innerHTML = html || '<div class="dg-hint">暂无' + label + '</div>';
}
function renderSidebar(model){
  var orderedDomains = orderedVisibleDomainKeys();
  var counts = {};
  model.nodes.forEach(function(n){ counts[n.kind] = (counts[n.kind] || 0) + 1; });
  legendEl.innerHTML = ['domain', 'aggregate', 'view', 'internal', 'action', 'function', 'event'].map(function(kind){
    return '<div class="dg-legend-row"><span class="dg-row-glyph" style="color:' + TYPE_COLORS[kind] + '">' + TYPE_ICONS[kind] + '</span><span class="dg-row-label">' + TYPE_LABELS[kind] + '</span><span class="dg-row-count">' + (counts[kind] || 0) + '</span></div>';
  }).join('');
  var facets = model.relationFacets || {};
  var types = Object.keys(facets).sort();
  var hiddenCount = types.filter(function(t){ return state.hiddenRelTypes[t]; }).length;
  byId('clear-filters').classList.toggle('hidden', hiddenCount === 0);
  relationFiltersEl.innerHTML = types.length ? types.map(function(type){
    var hidden = !!state.hiddenRelTypes[type];
    return '<button type="button" class="dg-filter-row' + (hidden ? ' dimmed' : ' active') + '" data-rel-type="' + escHtml(type) + '" title="显示/隐藏 ' + escHtml(type) + ' 关系"><span class="dg-row-dot" style="background:' + relationColor(type) + '"></span><span class="dg-row-label">' + escHtml(type) + '</span><span class="dg-row-count">' + facets[type] + '</span></button>';
  }).join('') : '<div class="dg-hint">暂无跨域关系</div>';
  domainListEl.innerHTML = orderedDomains.map(function(key){
    var domain = domainByKey[key];
    if (!domain) return '';
    var locked = key === centerKey;
    var shown = isDomainShown(key);
    var cls = 'dg-domain-row' + (shown ? ' active' : ' dimmed') + (locked ? ' locked' : '');
    var dot = key === centerKey ? TYPE_COLORS.domain : NEIGHBOR_DOMAIN_COLOR;
    return '<button type="button" class="' + cls + '"' + (locked ? '' : ' data-toggle-domain="' + escHtml(key) + '"') + ' title="' + escHtml(domain.title + (locked ? '（当前域，固定显示）' : shown ? '（点击隐藏）' : '（已隐藏，点击显示）')) + '">'
      + '<span class="dg-row-dot" style="background:' + dot + '"></span><span class="dg-row-label">' + escHtml(domain.title) + '</span><span class="dg-row-count">' + (domain._roots.length + domain._views.length) + '</span></button>';
  }).join('');
  renderEntityList(aggregateListEl, 'aggregate', '聚合根');
  renderEntityList(viewListEl, 'view', '只读视图');
  renderEntityList(internalListEl, 'internal', '内部实体');
  renderDisplaySettings();
}

function containerSubtreeIds(id){
  var out = [];
  var stack = [id];
  while (stack.length) {
    var current = stack.pop();
    if (out.indexOf(current) >= 0) continue;
    out.push(current);
    var container = containerById[current];
    if (!container) continue;
    container.childContainerIds.forEach(function(childId){ stack.push(childId); });
  }
  return out;
}
function containerNodesForIds(ids){
  var seen = {};
  var out = [];
  ids.forEach(function(id){
    var container = containerById[id];
    if (!container) return;
    container.nodeKeys.forEach(function(key){
      if (seen[key]) return;
      seen[key] = true;
      out.push(key);
    });
  });
  return out;
}
function nodeContentBoxSpace(node, pos){
  var w = nodeContentWidth(node);
  return {
    minX: pos[0] - w / 2,
    maxX: pos[0] + w / 2,
    minY: pos[1] - (NODE_SIZE / 2 + NODE_LABEL_SPACE),
    maxY: pos[1] + NODE_SIZE / 2
  };
}
function containerInnerBox(bounds){
  if (!bounds) return null;
  return {
    minX: bounds.minX + CONTAINER_PAD_X,
    maxX: bounds.maxX - CONTAINER_PAD_X,
    minY: bounds.minY + CONTAINER_PAD_BOTTOM,
    maxY: bounds.maxY - CONTAINER_PAD_TOP
  };
}
function clampRangeForBox(box, parentInner){
  if (!box || !parentInner) return null;
  var minDx = parentInner.minX - box.minX;
  var maxDx = parentInner.maxX - box.maxX;
  var minDy = parentInner.minY - box.minY;
  var maxDy = parentInner.maxY - box.maxY;
  if (minDx > maxDx) { minDx = maxDx = (minDx + maxDx) / 2; }
  if (minDy > maxDy) { minDy = maxDy = (minDy + maxDy) / 2; }
  return { minDx: minDx, maxDx: maxDx, minDy: minDy, maxDy: maxDy };
}
function screenDeltaToSpace(dx, dy){
  if (!dx && !dy) return [0, 0];
  try {
    var a = graph.screenToSpacePosition([0, 0]);
    var b = graph.screenToSpacePosition([dx, dy]);
    return [b[0] - a[0], b[1] - a[1]];
  } catch (_) { return [0, 0]; }
}
function dragClampedDelta(drag, dxScreen, dyScreen){
  var delta = screenDeltaToSpace(dxScreen, dyScreen);
  if (drag && drag.clamp) {
    delta[0] = clamp(delta[0], drag.clamp.minDx, drag.clamp.maxDx);
    delta[1] = clamp(delta[1], drag.clamp.minDy, drag.clamp.maxDy);
  }
  return delta;
}
function applyDragPositions(drag, delta){
  if (!drag || !graph) return;
  var arr = new Float32Array(activeNodes.length * 2);
  activeNodes.forEach(function(node, index){
    var p = drag.startPositions[node.key] || [CENTER, CENTER];
    arr[index * 2] = p[0];
    arr[index * 2 + 1] = p[1];
  });
  drag.groupKeys.forEach(function(key){
    var index = activeIndexByKey[key];
    if (index === undefined) return;
    arr[index * 2] += delta[0];
    arr[index * 2 + 1] += delta[1];
  });
  try {
    graph.setPointPositions(arr);
    renderPreservingHover();
  } catch (_) {}
  drag.movedContainerIds.forEach(function(id){
    var startBounds = drag.containerStartBounds[id];
    if (!startBounds) return;
    state.containerBoundsSpace[id] = {
      minX: startBounds.minX + delta[0],
      maxX: startBounds.maxX + delta[0],
      minY: startBounds.minY + delta[1],
      maxY: startBounds.maxY + delta[1]
    };
  });
  drag.groupKeys.forEach(function(key){
    var p = drag.startPositions[key];
    if (p && lastLayoutPositions) lastLayoutPositions[key] = [p[0] + delta[0], p[1] + delta[1]];
  });
  syncOverlays();
}
function installDragMouseClamp(){
  if (!graph || graph.__dgMouseClampInstalled) return;
  var original = graph.updateMousePosition;
  if (typeof original !== 'function') return;
  graph.updateMousePosition = function(e){
    original.call(graph, e);
    if (!state.drag || state.drag.mode !== 'node' || !graph.store) return;
    var drag = state.drag;
    var px = e && Number.isFinite(e.x) ? e.x : lastPointer.x;
    var py = e && Number.isFinite(e.y) ? e.y : lastPointer.y;
    var delta = dragClampedDelta(drag, px - drag.startX, py - drag.startY);
    var p = drag.startPositions[drag.key];
    if (!p) return;
    graph.store.mousePosition = [p[0] + delta[0], p[1] + delta[1]];
  };
  graph.__dgMouseClampInstalled = true;
}
function beginNodeDrag(ev){
  if (!graph || !graph.store) return;
  if (state.anim) finishAnimation(true);
  var store = graph.store;
  var index = store.draggingPointIndex !== undefined ? store.draggingPointIndex : (store.hoveredPoint ? store.hoveredPoint.index : undefined);
  if (index === undefined || !activeNodes[index]) return;
  var node = activeNodes[index];
  var positions;
  try { positions = graph.getPointPositions(); } catch (_) { return; }
  if (!positions || !positions.length) return;
  var startPositions = {};
  activeNodes.forEach(function(n, i){ startPositions[n.key] = [positions[i * 2], positions[i * 2 + 1]]; });
  var drag = {
    mode: 'node',
    key: node.key,
    startPositions: startPositions,
    startX: ev && Number.isFinite(ev.x) ? ev.x : lastPointer.x,
    startY: ev && Number.isFinite(ev.y) ? ev.y : lastPointer.y,
    groupKeys: [],
    movedContainerIds: [],
    containerStartBounds: {},
    containerId: null,
    parentId: null,
    clamp: null
  };
  var ownId = nodeOwnContainer[node.key];
  if (node.kind === 'domain') {
    var domainContainerId = ownId || ('container:domain:' + node.domainKey);
    drag.containerId = domainContainerId;
    drag.movedContainerIds = containerSubtreeIds(domainContainerId);
    drag.groupKeys = containerNodesForIds(drag.movedContainerIds);
  } else if (ownId && containerById[ownId]) {
    var container = containerById[ownId];
    drag.containerId = ownId;
    drag.parentId = container.parentId || null;
    drag.movedContainerIds = containerSubtreeIds(ownId);
    drag.groupKeys = containerNodesForIds(drag.movedContainerIds);
    if (drag.parentId && state.containerBoundsSpace[drag.parentId]) {
      drag.clamp = clampRangeForBox(state.containerBoundsSpace[ownId], containerInnerBox(state.containerBoundsSpace[drag.parentId]));
    }
  } else {
    drag.parentId = nodeParentContainer[node.key] || null;
    drag.groupKeys = [node.key];
    if (drag.parentId && state.containerBoundsSpace[drag.parentId]) {
      drag.clamp = clampRangeForBox(nodeContentBoxSpace(node, startPositions[node.key]), containerInnerBox(state.containerBoundsSpace[drag.parentId]));
    }
  }
  drag.movedContainerIds.forEach(function(id){
    if (state.containerBoundsSpace[id]) drag.containerStartBounds[id] = copyBounds(state.containerBoundsSpace[id]);
  });
  state.drag = drag;
  cancelHoverTimers();
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  clearContainerHover();
  applyFocusVisuals();
  var indicatorId = drag.containerId || drag.parentId;
  if (indicatorId && containerEls[indicatorId]) containerEls[indicatorId].classList.add('dragging');
}
function moveNodeDrag(ev){
  if (!state.drag || !graph || state.drag.mode !== 'node') return;
  var drag = state.drag;
  var px = ev && Number.isFinite(ev.x) ? ev.x : lastPointer.x;
  var py = ev && Number.isFinite(ev.y) ? ev.y : lastPointer.y;
  var delta = dragClampedDelta(drag, px - drag.startX, py - drag.startY);
  applyDragPositions(drag, delta);
}
function endNodeDrag(ev){
  if (!state.drag || state.drag.mode !== 'node') return;
  moveNodeDrag(ev);
  var drag = state.drag;
  var indicatorId = drag.containerId || drag.parentId;
  if (indicatorId && containerEls[indicatorId]) containerEls[indicatorId].classList.remove('dragging');
  state.drag = null;
  scheduleOverlaySync();
}
function nodeIconAtScreen(sx, sy){
  if (!graph) return null;
  var pos;
  try { pos = graph.getPointPositions(); } catch (_) { return null; }
  var radius = NODE_SIZE / 2 * currentNodeScale() + 4;
  var r2 = radius * radius;
  for (var i = 0; i < activeNodes.length; i += 1) {
    var x = pos[i * 2], y = pos[i * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    var screen;
    try { screen = graph.spaceToScreenPosition([x, y]); } catch (_) { continue; }
    var dx = sx - screen[0], dy = sy - screen[1];
    if (dx * dx + dy * dy <= r2) return activeNodes[i];
  }
  return null;
}
function containerAtScreen(sx, sy){
  var order = containers.map(function(container, index){ return { container: container, index: index }; })
    .sort(function(a, b){ return b.container.depth - a.container.depth || b.index - a.index; });
  for (var i = 0; i < order.length; i += 1) {
    var container = order[i].container;
    var rect = containerScreenRect(container.id);
    if (!rect) continue;
    if (sx >= rect.left - 2 && sx <= rect.right + 2 && sy >= rect.top - 2 && sy <= rect.bottom + 2) return container;
  }
  return null;
}
function containerTitleAtScreen(sx, sy){
  if (!shellEl) return null;
  var shellRect = shellEl.getBoundingClientRect();
  var order = containers.map(function(container, index){ return { container: container, index: index }; })
    .sort(function(a, b){ return b.container.depth - a.container.depth || b.index - a.index; });
  for (var i = 0; i < order.length; i += 1) {
    var container = order[i].container;
    var el = containerEls[container.id];
    if (!el) continue;
    var label = el.querySelector('.dg-container-label');
    if (!label) continue;
    var r = label.getBoundingClientRect();
    var left = r.left - shellRect.left, top = r.top - shellRect.top;
    var right = r.right - shellRect.left, bottom = r.bottom - shellRect.top;
    if (sx >= left - 3 && sx <= right + 3 && sy >= top - 3 && sy <= bottom + 3) return container;
  }
  return null;
}
function clearContainerHover(){
  if (state.hoverContainerId && containerEls[state.hoverContainerId]) {
    containerEls[state.hoverContainerId].classList.remove('hover-target');
  }
  state.hoverContainerId = null;
  state.hoverTitleId = null;
  if (shellEl) {
    shellEl.classList.remove('dg-container-hover');
    shellEl.classList.remove('dg-title-hover');
  }
}
function updateContainerHover(ev){
  if (!shellEl || !graph) return;
  if (state.drag || state.customDrag || state.anim) { clearContainerHover(); return; }
  var rect = shellEl.getBoundingClientRect();
  var sx = ev.clientX - rect.left;
  var sy = ev.clientY - rect.top;
  if (nodeIconAtScreen(sx, sy)) { clearContainerHover(); return; }
  if (graph.store && graph.store.hoveredLinkIndex !== undefined) {
    clearContainerHover();
    return;
  }
  var titleContainer = containerTitleAtScreen(sx, sy);
  if (titleContainer) {
    if (state.hoverContainerId === titleContainer.id && state.hoverTitleId === titleContainer.id) return;
    clearContainerHover();
    if (containerEls[titleContainer.id]) {
      state.hoverContainerId = titleContainer.id;
      state.hoverTitleId = titleContainer.id;
      containerEls[titleContainer.id].classList.add('hover-target');
      shellEl.classList.add('dg-title-hover');
    }
    return;
  }
  if (!state.settings.enableDrag) { clearContainerHover(); return; }
  var container = containerAtScreen(sx, sy);
  if ((container ? container.id : null) === state.hoverContainerId && !state.hoverTitleId) return;
  clearContainerHover();
  if (container && containerEls[container.id]) {
    state.hoverContainerId = container.id;
    state.hoverTitleId = null;
    containerEls[container.id].classList.add('hover-target');
    shellEl.classList.add('dg-container-hover');
  }
}
function beginContainerDrag(containerId, sx, sy, titleContainerId){
  if (!graph) return;
  if (state.anim) finishAnimation(true);
  var container = containerById[containerId];
  if (!container) return;
  var positions;
  try { positions = graph.getPointPositions(); } catch (_) { return; }
  var startPositions = {};
  activeNodes.forEach(function(node, index){ startPositions[node.key] = [positions[index * 2], positions[index * 2 + 1]]; });
  var movedContainerIds = containerSubtreeIds(containerId);
  var drag = {
    mode: 'container',
    key: containerId,
    containerId: containerId,
    parentId: container.parentId || null,
    startPositions: startPositions,
    startX: sx,
    startY: sy,
    groupKeys: containerNodesForIds(movedContainerIds),
    movedContainerIds: movedContainerIds,
    containerStartBounds: {},
    clamp: null,
    moved: false,
    titleContainerId: titleContainerId || null
  };
  movedContainerIds.forEach(function(id){
    if (state.containerBoundsSpace[id]) drag.containerStartBounds[id] = copyBounds(state.containerBoundsSpace[id]);
  });
  if (drag.parentId && state.containerBoundsSpace[drag.parentId] && state.containerBoundsSpace[containerId]) {
    drag.clamp = clampRangeForBox(state.containerBoundsSpace[containerId], containerInnerBox(state.containerBoundsSpace[drag.parentId]));
  }
  state.customDrag = drag;
  cancelHoverTimers();
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  clearContainerHover();
  applyFocusVisuals();
  if (containerEls[containerId]) containerEls[containerId].classList.add('dragging');
  shellEl.classList.add('dg-container-grabbing');
  state.ignoreCanvasClickUntil = Date.now() + 600;
}
function moveContainerDrag(ev){
  if (!state.customDrag || !graph || !shellEl) return;
  if (!ev || !Number.isFinite(ev.clientX) || !Number.isFinite(ev.clientY)) return;
  var drag = state.customDrag;
  var rect = shellEl.getBoundingClientRect();
  var sx = ev.clientX - rect.left;
  var sy = ev.clientY - rect.top;
  var rawDx = sx - drag.startX;
  var rawDy = sy - drag.startY;
  if (Math.abs(rawDx) > 2 || Math.abs(rawDy) > 2) drag.moved = true;
  var delta = dragClampedDelta(drag, rawDx, rawDy);
  applyDragPositions(drag, delta);
}
function handleBackgroundClick(ev, skipGuard){
  if (!skipGuard && Date.now() < state.ignoreCanvasClickUntil) return;
  updatePointerFromEvent(ev);
  cancelHoverTimers();
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  applyFocusVisuals();
  scheduleOverlaySync();
}
function clearHoverForToggle(){
  cancelHoverTimers();
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.suppressHoverUntilMove = true;
  hideHoverCard();
}
function toggleContainerTitle(containerId){
  var container = containerById[containerId];
  if (!container) return;
  var focus = { containerId: containerId, nodeKey: container.nodeKey || null };
  clearHoverForToggle();
  if (container.kind === 'group') {
    state.collapsedGroups[containerId] = !state.collapsedGroups[containerId];
    rebuild(false, true, focus);
    return;
  }
  if (container.kind === 'domain') {
    state.expandedDomains[container.domainKey] = !state.expandedDomains[container.domainKey];
    rebuild(false, true, focus);
    return;
  }
  if (container.kind === 'entity' && container.nodeKey) {
    var node = activeNodeByKey[container.nodeKey];
    if (!node) return;
    if (node.kind !== 'aggregate' && node.kind !== 'view' && node.kind !== 'internal') return;
    if (!node.expandable && !state.expandedEntities[node.key]) return;
    state.expandedEntities[node.key] = !state.expandedEntities[node.key];
    rebuild(false, true, focus);
    return;
  }
  if ((container.kind === 'action' || container.kind === 'event') && container.nodeKey) {
    var leaf = activeNodeByKey[container.nodeKey];
    if (!leaf || !leaf.expandable || leaf.terminal) return;
    state.expandedLeafContainers[leaf.key] = !state.expandedLeafContainers[leaf.key];
    rebuild(false, true, focus);
  }
}
function endContainerDrag(ev){
  if (!state.customDrag) return;
  moveContainerDrag(ev);
  var drag = state.customDrag;
  state.customDrag = null;
  if (containerEls[drag.containerId]) containerEls[drag.containerId].classList.remove('dragging');
  if (shellEl) shellEl.classList.remove('dg-container-grabbing');
  if (!drag.moved) {
    if (drag.titleContainerId) toggleContainerTitle(drag.titleContainerId);
    else handleBackgroundClick(ev, true);
  }
  state.ignoreCanvasClickUntil = Date.now() + 300;
  scheduleOverlaySync();
}
function onHostMouseDown(ev){
  if (ev.button !== 0 || !graph || !shellEl) return;
  var rect = shellEl.getBoundingClientRect();
  var sx = ev.clientX - rect.left;
  var sy = ev.clientY - rect.top;
  if (!state.settings.enableDrag) {
    var disabledTitle = containerTitleAtScreen(sx, sy);
    if (disabledTitle) {
      ev.preventDefault();
      ev.stopPropagation();
      toggleContainerTitle(disabledTitle.id);
    }
    return;
  }
  var hitNode = nodeIconAtScreen(sx, sy);
  if (hitNode) {
    var hitIndex = activeIndexByKey[hitNode.key];
    if (hitIndex !== undefined && graph.store) {
      var hitPos = null;
      try { var positions = graph.getPointPositions(); hitPos = [positions[hitIndex * 2], positions[hitIndex * 2 + 1]]; } catch (_) {}
      graph.store.hoveredPoint = { index: hitIndex, position: hitPos || [CENTER, CENTER] };
    }
    return;
  }
  if (graph.store && graph.store.hoveredLinkIndex !== undefined) return;
  var titleContainer = containerTitleAtScreen(sx, sy);
  var container = titleContainer || containerAtScreen(sx, sy);
  if (!container) return;
  ev.preventDefault();
  ev.stopPropagation();
  beginContainerDrag(container.id, sx, sy, titleContainer ? titleContainer.id : null);
  state.ignoreCanvasClickUntil = Date.now() + 600;
}
function finishAnimation(snap){
  if (!state.anim) return;
  if (state.animFrame) { cancelAnimationFrame(state.animFrame); state.animFrame = 0; }
  var anim = state.anim;
  state.anim = null;
  if (snap && graph && activeNodes.length) {
    var arr = new Float32Array(activeNodes.length * 2);
    activeNodes.forEach(function(node, index){
      var p = anim.to[node.key] || [CENTER, CENTER];
      arr[index * 2] = p[0];
      arr[index * 2 + 1] = p[1];
    });
    try { graph.setPointPositions(arr); graph.render(); } catch (_) {}
  }
  applyFocusVisuals();
  scheduleOverlaySync();
}
function startRebuildAnimation(oldPositions, targetPositions, oldContainerBounds){
  if (!graph || !activeNodes.length) return;
  var parentByKey = {};
  activeLinks.forEach(function(link){
    if (link.kind === 'member' && activeNodeByKey[link.from] && activeNodeByKey[link.to]) parentByKey[link.to] = link.from;
  });
  var fromMap = {}, toMap = {}, birth = {};
  activeNodes.forEach(function(node){
    var finalP = targetPositions[node.key] || lastLayoutPositions[node.key] || [CENTER, CENTER];
    toMap[node.key] = [finalP[0], finalP[1]];
    if (oldPositions && oldPositions[node.key]) {
      fromMap[node.key] = [oldPositions[node.key][0], oldPositions[node.key][1]];
    } else {
      var parentKey = parentByKey[node.key];
      var anchor = null;
      if (parentKey && oldPositions && oldPositions[parentKey]) anchor = oldPositions[parentKey];
      else if (parentKey && targetPositions[parentKey]) anchor = targetPositions[parentKey];
      fromMap[node.key] = anchor ? [anchor[0], anchor[1]] : [finalP[0], finalP[1]];
      birth[node.key] = true;
    }
  });
  var containerFrom = {};
  containers.forEach(function(container){
    var finalBounds = state.containerBoundsSpace[container.id];
    if (!finalBounds) return;
    var from = oldContainerBounds && oldContainerBounds[container.id] ? copyBounds(oldContainerBounds[container.id]) : null;
    var ancestorId = container.parentId;
    while (!from && ancestorId && oldContainerBounds) {
      if (oldContainerBounds[ancestorId]) { from = copyBounds(oldContainerBounds[ancestorId]); break; }
      var ancestor = containerById[ancestorId];
      ancestorId = ancestor ? ancestor.parentId : null;
    }
    if (!from) from = copyBounds(finalBounds);
    containerFrom[container.id] = from;
  });
  state.anim = {
    startTime: (window.performance && window.performance.now ? window.performance.now() : Date.now()),
    duration: ANIM_MS,
    from: fromMap,
    to: toMap,
    birth: birth,
    containerFrom: containerFrom,
    progress: 0
  };
  state.containerBoundsSpace = state.containerBoundsSpace || {};
  var startArr = new Float32Array(activeNodes.length * 2);
  activeNodes.forEach(function(node, index){
    var p = fromMap[node.key] || toMap[node.key];
    startArr[index * 2] = p[0];
    startArr[index * 2 + 1] = p[1];
  });
  try { graph.setPointPositions(startArr); graph.render(); } catch (_) {}
  syncOverlays();
  function step(now){
    if (!state.anim || !graph) return;
    var anim = state.anim;
    var t = Math.min(1, Math.max(0, (now - anim.startTime) / anim.duration));
    var ease = 1 - Math.pow(1 - t, 3);
    anim.progress = ease;
    var arr = new Float32Array(activeNodes.length * 2);
    activeNodes.forEach(function(node, index){
      var from = anim.from[node.key] || anim.to[node.key];
      var to = anim.to[node.key] || from;
      arr[index * 2] = from[0] + (to[0] - from[0]) * ease;
      arr[index * 2 + 1] = from[1] + (to[1] - from[1]) * ease;
    });
    try { graph.setPointPositions(arr); graph.render(); } catch (_) {}
    syncOverlays();
    if (t < 1) {
      state.animFrame = window.requestAnimationFrame(step);
    } else {
      state.animFrame = 0;
      state.anim = null;
      try {
        var finalArr = new Float32Array(activeNodes.length * 2);
        activeNodes.forEach(function(node, index){
          var p = anim.to[node.key] || [CENTER, CENTER];
          finalArr[index * 2] = p[0];
          finalArr[index * 2 + 1] = p[1];
        });
        graph.setPointPositions(finalArr);
        graph.render();
      } catch (_) {}
      applyFocusVisuals();
      syncOverlays();
      if (state.lockedNodeKey !== null) {
        showNodeCard(state.lockedNodeKey);
        setTimeout(function(){
          if (state.lockedNodeKey !== null) pinNodeCard(state.lockedNodeKey);
          scheduleOverlaySync();
        }, 20);
      } else if (state.lockedLinkIndex !== null) {
        showLinkCard(state.lockedLinkIndex);
      }
      scheduleOverlaySync();
    }
  }
  state.animFrame = window.requestAnimationFrame(step);
}

function rebuild(fit, animate, focus){
  var oldPositions = null;
  var oldContainerBounds = null;
  var oldZoom = null;
  if (graph && activeNodes.length) {
    try { oldZoom = graph.getZoomLevel(); } catch (_) { oldZoom = null; }
  }
  if (animate && graph && activeNodes.length) {
    try {
      var oldPos = graph.getPointPositions();
      oldPositions = {};
      activeNodes.forEach(function(node, index){
        oldPositions[node.key] = [oldPos[index * 2], oldPos[index * 2 + 1]];
      });
      oldContainerBounds = {};
      Object.keys(state.containerBoundsSpace || {}).forEach(function(id){
        oldContainerBounds[id] = copyBounds(state.containerBoundsSpace[id]);
      });
    } catch (_) { oldPositions = null; oldContainerBounds = null; }
  }
  destroyGraph();
  var model = buildModel();
  activeNodes = model.nodes;
  activeLinks = model.links;
  activeNodeByKey = model.nodeByKey;
  activeIndexByKey = {};
  adjacency = {};
  activeNodes.forEach(function(node, index){ activeIndexByKey[node.key] = index; adjacency[node.key] = []; });
  activeLinks.forEach(function(link){
    if (adjacency[link.from] && adjacency[link.from].indexOf(link.to) < 0) adjacency[link.from].push(link.to);
    if (adjacency[link.to] && adjacency[link.to].indexOf(link.from) < 0) adjacency[link.to].push(link.from);
  });
  if (state.lockedNodeKey !== null && activeIndexByKey[state.lockedNodeKey] === undefined) state.lockedNodeKey = null;
  if (state.lockedLinkIndex !== null && !activeLinks[state.lockedLinkIndex]) state.lockedLinkIndex = null;
  renderSidebar(model);
  if (!activeNodes.length) {
    if (emptyEl) { emptyEl.textContent = '暂无领域文档'; emptyEl.classList.remove('hidden'); }
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');
  var layout = computeContainerLayout(model);
  lastLayoutPositions = layout.positions;
  state.containerBoundsSpace = layout.containerBounds || {};
  var positions = new Float32Array(activeNodes.length * 2);
  activeNodes.forEach(function(node, index){
    var p = lastLayoutPositions[node.key] || [CENTER, CENTER];
    positions[index * 2] = p[0];
    positions[index * 2 + 1] = p[1];
  });
  var pointColors = new Float32Array(activeNodes.length * 4);
  var pointSizes = new Float32Array(activeNodes.length);
  activeNodes.forEach(function(node, index){
    pointColors[index * 4 + 3] = 0;
    pointSizes[index] = NODE_SIZE;
  });
  var linkPairs = new Float32Array(activeLinks.length * 2);
  baseLinkColors = new Float32Array(activeLinks.length * 4);
  baseLinkWidths = new Float32Array(activeLinks.length);
  var arrows = [];
  activeLinks.forEach(function(link, index){
    var si = activeIndexByKey[link.from], ti = activeIndexByKey[link.to];
    linkPairs[index * 2] = si;
    linkPairs[index * 2 + 1] = ti;
    var fromNodeForLink = activeNodeByKey[link.from];
    var memberCurrent = link.kind === 'member' && fromNodeForLink && fromNodeForLink.domainKey === centerKey;
    var memberColor = memberCurrent ? TYPE_COLORS.domain : NEIGHBOR_DOMAIN_COLOR;
    var rgb = hexToRgb(link.kind === 'member' ? memberColor : (link.color || '#64748b'));
    if (link.kind === 'relation') {
      var visible = ensureVisibleOnLight.apply(null, rgb);
      if (link.crossDomain) {
        rgb = visible;
      } else {
        rgb = [visible[0] * 0.6 + 0.4 * 0.58, visible[1] * 0.6 + 0.4 * 0.64, visible[2] * 0.6 + 0.4 * 0.72];
      }
    } else {
      var memberVisible = ensureVisibleOnLight.apply(null, rgb);
      rgb = memberVisible;
    }
    baseLinkColors[index * 4] = rgb[0];
    baseLinkColors[index * 4 + 1] = rgb[1];
    baseLinkColors[index * 4 + 2] = rgb[2];
    if (link.kind === 'member') {
      baseLinkColors[index * 4 + 3] = memberCurrent ? 0.48 : 0.34;
      baseLinkWidths[index] = memberCurrent ? 1.7 : 1.35;
    } else if (link.crossDomain) {
      baseLinkColors[index * 4 + 3] = 0.96;
      baseLinkWidths[index] = 3.3;
    } else {
      baseLinkColors[index * 4 + 3] = 0.34;
      baseLinkWidths[index] = 1.5;
    }
    arrows.push(link.kind === 'relation' && link.arrow !== false);
  });
  try {
    graph = new window.Cosmos.Graph(hostEl, {
      backgroundColor: 'rgba(0,0,0,0)',
      spaceSize: SPACE,
      enableSimulation: false,
      fitViewOnInit: false,
      rescalePositions: false,
      pointDefaultColor: '#6366f1',
      pointDefaultSize: NODE_SIZE,
      pointSizeScale: 1,
      pointOpacity: 0.98,
      pointGreyoutOpacity: 0.15,
      linkDefaultColor: '#94a3b8',
      linkDefaultWidth: BASE_LINK_WIDTH,
      linkWidthScale: 1,
      linkOpacity: 0.75,
      linkGreyoutOpacity: 0.035,
      linkDefaultArrows: true,
      linkArrowsSizeScale: 1.1,
      curvedLinks: true,
      curvedLinkWeight: 0.5,
      curvedLinkControlPointDistance: 0.25,
      hoveredLinkColor: '#4f46e5',
      hoveredLinkWidthIncrease: 5,
      hoveredLinkCursor: 'pointer',
      renderHoveredPointRing: false,
      hoveredPointRingColor: '#5b5bd6',
      focusedPointRingColor: '#5b5bd6',
      hoveredPointCursor: 'pointer',
      scalePointsOnZoom: false,
      scaleLinksOnZoom: false,
      enableDrag: !!state.settings.enableDrag,
      enableZoom: true,
      pixelRatio: Math.max(2, Math.min(window.devicePixelRatio || 2, 3)),
      pointSamplingDistance: 48,
      renderLinks: true,
      attribution: '',
      onClick: function(index, pointPosition, ev){
        if (index === undefined) return;
        var node = activeNodes[index];
        if (!node) return;
        updatePointerFromEvent(ev);
        handleNodeClick(node.key);
      },
      onPointMouseOver: function(index, pointPosition, ev){
        updatePointerFromEvent(ev);
        var node = activeNodes[index];
        if (node) scheduleHoverNode(node.key);
      },
      onPointMouseOut: function(){
        scheduleLeave();
      },
      onMouseMove: function(index, pointPosition, ev){
        updatePointerFromEvent(ev);
      },
      onLinkMouseOver: function(linkIndex){
        scheduleHoverLink(linkIndex);
      },
      onLinkMouseOut: function(){
        scheduleLeave();
      },
      onLinkClick: function(){},
      onBackgroundClick: function(ev){ handleBackgroundClick(ev); },
      onZoom: function(){ scheduleOverlaySync(); },
      onZoomEnd: function(){ scheduleOverlaySync(); },
      onDragStart: function(ev){ beginNodeDrag(ev); },
      onDrag: function(ev){
        if (!state.drag) beginNodeDrag(ev);
        if (state.drag) moveNodeDrag(ev);
      },
      onDragEnd: function(ev){ endNodeDrag(ev); },
      onSimulationTick: function(){ scheduleOverlaySync(); },
      onSimulationEnd: function(){ scheduleOverlaySync(); }
    });
  } catch (error) {
    graph = null;
    hostEl.innerHTML = '';
    nodeLayer.innerHTML = '';
    labelLayer.innerHTML = '';
    if (window.console && console.error) console.error('渲染领域拓扑失败', error);
    return;
  }
  try {
    graph.setPointPositions(positions);
    graph.setPointColors(pointColors);
    graph.setPointSizes(pointSizes);
    graph.setLinks(linkPairs);
    graph.setLinkColors(baseLinkColors);
    graph.setLinkWidths(baseLinkWidths);
    graph.setLinkArrows(arrows);
    graph.render();
    applyZoomBounds();
    if (Number.isFinite(oldZoom) && oldZoom > 0) {
      try { graph.setZoomLevel(clamp(oldZoom, MIN_ZOOM, MAX_ZOOM), 0); graph.render(); } catch (_) {}
    }
    installDragMouseClamp();
  } catch (error) {
    destroyGraph();
    if (window.console && console.error) console.error('渲染领域拓扑失败', error);
    return;
  }
  buildOverlays();
  applyDisplaySettings();
  if (oldPositions) {
    if (fit) fitGraph(ANIM_MS);
    else if (focus) centerOnContainer(focus.containerId, focus.nodeKey, oldZoom, ANIM_MS);
    applyFocusVisuals();
    startRebuildAnimation(oldPositions, lastLayoutPositions, oldContainerBounds);
  } else {
    if (fit) fitGraph(0);
    else if (focus) centerOnContainer(focus.containerId, focus.nodeKey, oldZoom, 0);
    applyFocusVisuals();
    syncOverlays();
    if (state.lockedNodeKey !== null) {
      showNodeCard(state.lockedNodeKey);
      setTimeout(function(){ pinNodeCard(state.lockedNodeKey); scheduleOverlaySync(); }, 60);
    } else if (state.lockedLinkIndex !== null) {
      showLinkCard(state.lockedLinkIndex);
      setTimeout(scheduleOverlaySync, 60);
    }
  }
}
function handleNodeClick(key){
  var node = activeNodeByKey[key];
  if (!node) return;
  var leafExpandable = (node.kind === 'action' || node.kind === 'event') && node.expandable && !node.terminal;
  var expandable = node.kind === 'domain' || ((node.kind === 'aggregate' || node.kind === 'view' || node.kind === 'internal') && node.expandable) || leafExpandable;
  clearHoverForToggle();
  applyFocusVisuals();
  scheduleOverlaySync();
  if (!expandable) return;
  if (node.kind === 'domain') {
    state.expandedDomains[node.domainKey] = !state.expandedDomains[node.domainKey];
  } else if (leafExpandable) {
    state.expandedLeafContainers[key] = !state.expandedLeafContainers[key];
  } else {
    state.expandedEntities[key] = !state.expandedEntities[key];
  }
  rebuild(false, true, {
    containerId: node.kind === 'domain' ? ('container:domain:' + node.domainKey) : leafExpandable ? leafContainerId(key) : ('container:entity:' + key),
    nodeKey: key
  });
}
function updateDragModeButton(){
  var btn = byId('btn-drag-mode');
  if (!btn) return;
  var enabled = !!state.settings.enableDrag;
  var label = byId('drag-mode-label');
  if (label) label.textContent = enabled ? '可拖动' : '不可拖动';
  btn.classList.toggle('active', enabled);
  btn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
  btn.setAttribute('aria-label', '拖动模式：' + (enabled ? '可拖动' : '不可拖动'));
  btn.title = enabled ? '当前可拖动，点击切换为不可拖动' : '当前不可拖动，点击切换为可拖动';
}
function applyDisplaySettings(){
  if (!shellEl) return;
  updateDragModeButton();
  shellEl.classList.toggle('dg-hide-labels', !state.settings.showLabels);
  if (minimapEl) minimapEl.classList.toggle('hidden', !state.settings.showMiniMap);
  if (state.settings.showMiniMap && graph) {
    try { updateMinimap(graph.getPointPositions()); } catch (_) {}
  }
  if (graph) {
    try { graph.setConfig({ enableDrag: !!state.settings.enableDrag }); } catch (_) {}
  }
  scheduleOverlaySync();
}
function setSidebarCollapsed(collapsed){
  state.sidebarCollapsed = !!collapsed;
  byId('app').classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
  byId('sidebar-expand').classList.toggle('hidden', !state.sidebarCollapsed);
  setTimeout(function(){ if (graph) fitGraph(ANIM_MS); else scheduleOverlaySync(); }, 60);
}
function bindEvents(){
  legendEl = byId('legend');
  relationFiltersEl = byId('relation-filters');
  domainListEl = byId('domain-list');
  aggregateListEl = byId('aggregate-list');
  viewListEl = byId('view-list');
  internalListEl = byId('internal-list');
  displayEl = byId('display-settings');
  relationFiltersEl.addEventListener('click', function(ev){
    var btn = ev.target.closest ? ev.target.closest('[data-rel-type]') : null;
    if (!btn) return;
    var type = btn.getAttribute('data-rel-type');
    if (state.hiddenRelTypes[type]) delete state.hiddenRelTypes[type];
    else state.hiddenRelTypes[type] = true;
    rebuild(true, true);
  });
  byId('clear-filters').addEventListener('click', function(){
    state.hiddenRelTypes = {};
    rebuild(true, true);
  });
  domainListEl.addEventListener('click', function(ev){
    var btn = ev.target.closest ? ev.target.closest('[data-toggle-domain]') : null;
    if (!btn) return;
    var key = btn.getAttribute('data-toggle-domain');
    if (!key || key === centerKey || !domainByKey[key]) return;
    if (state.hiddenDomains[key]) delete state.hiddenDomains[key];
    else state.hiddenDomains[key] = true;
    clearHoverForToggle();
    rebuild(true, true);
  });
  [aggregateListEl, viewListEl, internalListEl].forEach(function(el){
    el.addEventListener('click', function(ev){
      var btn = ev.target.closest ? ev.target.closest('[data-toggle-entity]') : null;
      if (!btn || btn.disabled) return;
      var id = btn.getAttribute('data-toggle-entity');
      if (!id) return;
      if (state.hiddenEntities[id]) delete state.hiddenEntities[id];
      else state.hiddenEntities[id] = true;
      clearHoverForToggle();
      rebuild(true, true);
    });
  });
  displayEl.addEventListener('click', function(ev){
    var btn = ev.target.closest ? ev.target.closest('[data-toggle]') : null;
    if (!btn) return;
    var key = btn.getAttribute('data-toggle');
    if (!(key in state.settings)) return;
    state.settings[key] = !state.settings[key];
    renderDisplaySettings();
    applyDisplaySettings();
  });
  byId('sidebar-collapse').addEventListener('click', function(){ setSidebarCollapsed(true); });
  byId('sidebar-expand').addEventListener('click', function(){ setSidebarCollapsed(false); });
  byId('btn-fit').addEventListener('click', function(){ fitGraph(ANIM_MS); });
  byId('btn-drag-mode').addEventListener('click', function(){
    state.settings.enableDrag = !state.settings.enableDrag;
    applyDisplaySettings();
  });
  byId('zoom-in').addEventListener('click', function(){
    if (!graph) return;
    try { graph.setZoomLevel(clamp(graph.getZoomLevel() * 1.25, MIN_ZOOM, MAX_ZOOM), ANIM_MS); } catch (_) {}
    scheduleOverlaySync();
    setTimeout(scheduleOverlaySync, ANIM_MS + 60);
  });
  byId('zoom-out').addEventListener('click', function(){
    if (!graph) return;
    try { graph.setZoomLevel(clamp(graph.getZoomLevel() * 0.8, MIN_ZOOM, MAX_ZOOM), ANIM_MS); } catch (_) {}
    scheduleOverlaySync();
    setTimeout(scheduleOverlaySync, ANIM_MS + 60);
  });
  minimapSvg.addEventListener('click', function(ev){
    if (!graph || !state.minimapMap) return;
    var rect = minimapSvg.getBoundingClientRect();
    var mx = (ev.clientX - rect.left) * (220 / Math.max(1, rect.width));
    var my = (ev.clientY - rect.top) * (130 / Math.max(1, rect.height));
    var map = state.minimapMap;
    var sx = (mx - map.offsetX) / map.scale;
    var sy = (my - map.offsetY) / map.scale;
    try {
      var zoom = graph.getZoomLevel();
      graph.setZoomTransformByPointPositions([sx, sy], 220, zoom);
      graph.render();
      scheduleOverlaySync();
    } catch (_) {}
  });
  document.addEventListener('keydown', function(ev){
    if (ev.key === 'Escape') clearLock();
  });
  hostEl.addEventListener('mousedown', onHostMouseDown, true);
  hostEl.addEventListener('mousemove', function(ev){
    updatePointerFromEvent(ev);
    updateContainerHover(ev);
  });
  hostEl.addEventListener('mouseleave', function(){ clearContainerHover(); });
  hoverCardEl.addEventListener('mouseenter', function(){
    state.hoverCardHovered = true;
    cancelHoverTimers();
  });
  hoverCardEl.addEventListener('mouseleave', function(){
    state.hoverCardHovered = false;
    scheduleLeave();
  });
  hoverCardEl.addEventListener('mousedown', function(ev){ ev.stopPropagation(); });
  hoverCardEl.addEventListener('click', function(ev){
    var btn = ev.target && ev.target.closest ? ev.target.closest('[data-quote-action]') : null;
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    quoteHoverSubject();
  });
  window.addEventListener('mousemove', function(ev){
    updatePointerFromEvent(ev);
    if (state.suppressHoverUntilMove) state.suppressHoverUntilMove = false;
    if (state.customDrag) moveContainerDrag(ev);
  });
  window.addEventListener('mouseup', function(ev){
    if (state.customDrag) endContainerDrag(ev);
  });
  window.addEventListener('resize', function(){ scheduleOverlaySync(); });
  shellEl.addEventListener('mouseleave', function(){
    clearContainerHover();
    if (state.hoveredNodeKey === null && state.hoveredLinkIndex === null) return;
    state.hoveredNodeKey = null;
    state.hoveredLinkIndex = null;
    hideHoverCard();
    applyFocusVisuals();
    scheduleOverlaySync();
  });
}
function initialize(){
  shellEl = byId('graph-shell');
  hostEl = byId('graph-host');
  containerLayer = byId('container-layer');
  nodeLayer = byId('node-layer');
  labelLayer = byId('label-layer');
  minimapEl = byId('minimap');
  minimapSvg = byId('minimap-svg');
  hoverCardEl = byId('hover-card');
  emptyEl = byId('empty');
  bindEvents();
  rebuild(true);
}
initialize();
})();
</script>
</body>
</html>`;
}

module.exports = {
    buildDomainHtml,
};
