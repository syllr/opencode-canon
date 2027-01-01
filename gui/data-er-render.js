// DATA ER topology graph -> self-contained UnifiedModel-style HTML with vendored @cosmos.gl/graph.
const docRender = require("./doc-render");
const cosmosSource = require("./vendor/cosmos-graph-source.js");

function jsonScript(value) {
    return JSON.stringify(value === undefined ? null : value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function erCss() {
    return `
html,body{height:100%}
body{padding:0;overflow:hidden;background:#ffffff}
.eto-root{--eto-sidebar-width:256px;--eto-bg:#ffffff;--eto-bg-subtle:#fafafa;--eto-surface:#ffffff;--eto-surface-muted:#f4f4f5;--eto-border:#e4e4e7;--eto-border-strong:#d4d4d8;--eto-panel-border:#e4e4e7;--eto-text:#18181b;--eto-muted:#52525b;--eto-faint:#a1a1aa;--eto-accent:#5b5bd6;--eto-accent-soft:#eef2ff;--eto-amber:#d97706;--eto-node-bg:#ffffff;--eto-shadow-card:0 0 0 1px rgba(15,23,42,.05),0 3px 10px rgba(15,23,42,.05);--eto-hover-bg:rgba(255,255,255,.97);--eto-hover-border:rgba(148,163,184,.26);--eto-label-color:#1f2937;--eto-edge-label-bg:rgba(255,255,255,.97);position:relative;width:100%;height:100%;min-height:0;display:flex;overflow:hidden;background:var(--eto-bg);color:var(--eto-text);font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
@media (prefers-color-scheme:dark){body{background:#10151d}.eto-root{--eto-bg:#10151d;--eto-bg-subtle:#0d1219;--eto-surface:#171d27;--eto-surface-muted:#1d2531;--eto-border:#263241;--eto-border-strong:#334155;--eto-panel-border:#263241;--eto-text:#e5e7eb;--eto-muted:#94a3b8;--eto-faint:#64748b;--eto-accent:#818cf8;--eto-accent-soft:#1e1b4b;--eto-amber:#fbbf24;--eto-node-bg:#171d27;--eto-shadow-card:0 0 0 1px rgba(148,163,184,.08),0 3px 10px rgba(0,0,0,.25);--eto-hover-bg:rgba(23,29,39,.98);--eto-hover-border:#334155;--eto-label-color:#e5e7eb;--eto-edge-label-bg:rgba(23,29,39,.97)}}
.eto-root *{box-sizing:border-box;scrollbar-color:rgba(113,113,122,.34) transparent;scrollbar-width:thin}
.eto-root *::-webkit-scrollbar{width:10px;height:10px}
.eto-root *::-webkit-scrollbar-thumb{border:3px solid transparent;border-radius:999px;background:rgba(113,113,122,.34);background-clip:padding-box}
button,input{font-family:inherit}
.hidden{display:none!important}
.eto-sidebar{width:var(--eto-sidebar-width);min-width:var(--eto-sidebar-width);max-width:var(--eto-sidebar-width);display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--eto-panel-border);background:var(--eto-bg-subtle);color:var(--eto-muted)}
.eto-root.sidebar-collapsed .eto-sidebar{width:0;min-width:0;max-width:0;border-right:0}
.eto-sidebar-head{display:flex;align-items:center;gap:8px;padding:11px 12px 8px}
.eto-sidebar-head strong{flex:1;min-width:0;overflow:hidden;color:var(--eto-text);font-size:12px;font-weight:760;text-overflow:ellipsis;white-space:nowrap}
.eto-sidebar-head button{width:28px;height:28px;display:grid;place-items:center;border:0;border-radius:7px;background:transparent;color:var(--eto-faint);cursor:pointer}
.eto-sidebar-head button:hover{background:var(--eto-surface);color:var(--eto-text);box-shadow:var(--eto-shadow-card)}
.eto-sidebar-body{flex:1;min-height:0;overflow:auto;padding:4px 12px 14px}
.eto-stats-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:4px 0 14px}
.eto-stat-card{min-width:0;padding:10px;border-radius:10px;background:var(--eto-surface);box-shadow:var(--eto-shadow-card)}
.eto-stat-card strong{display:block;color:var(--eto-text);font-size:19px;line-height:1}
.eto-stat-card span,.eto-stat-card small{display:block;margin-top:4px;color:var(--eto-muted);font-size:11px}
.eto-stat-card small{margin-top:2px;color:var(--eto-faint)}
.eto-sidebar-section + .eto-sidebar-section{margin-top:14px}
.eto-sidebar-section-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;color:var(--eto-faint);font-size:11px;font-weight:760;letter-spacing:0;text-transform:none}
.eto-section-clear{border:0;background:transparent;color:var(--eto-accent);cursor:pointer;font-size:10.5px;font-weight:700;padding:2px 4px;border-radius:5px}
.eto-section-clear:hover{background:var(--eto-accent-soft)}
.eto-sidebar-section-body{display:flex;flex-direction:column;gap:2px}
.eto-filter-row{width:100%;min-height:30px;display:flex;align-items:center;gap:8px;padding:4px 7px;border:0;border-radius:7px;background:transparent;color:var(--eto-muted);cursor:pointer;text-align:left;font-size:12px}
.eto-filter-row:hover,.eto-filter-row.active{background:var(--eto-surface);color:var(--eto-text)}
.eto-filter-row.active{box-shadow:var(--eto-shadow-card)}
.eto-filter-row.dimmed{opacity:.45}
.eto-filter-row.locked{cursor:default}
.eto-filter-label{min-width:0;flex:1}
.eto-filter-label b{display:block;overflow:hidden;color:inherit;font-size:12px;font-weight:600;line-height:1.25;text-overflow:ellipsis;white-space:nowrap}
.eto-type-dot{width:8px;height:8px;flex:0 0 auto;border-radius:999px}
.eto-filter-count{flex:0 0 auto;color:var(--eto-faint);font-size:11px;font-weight:650}
.eto-muted{color:var(--eto-faint);font-size:11.5px;line-height:1.5}
.eto-layout-toggle{width:100%;min-height:30px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 7px;border:0;border-radius:7px;background:transparent;color:var(--eto-muted);cursor:pointer;font-size:12px;text-align:left}
.eto-layout-toggle:hover:not(:disabled){background:var(--eto-surface);color:var(--eto-text)}
.eto-layout-toggle:disabled{cursor:not-allowed;opacity:.52}
.eto-layout-switch{position:relative;width:30px;height:17px;flex:0 0 auto;border:1px solid var(--eto-border-strong);border-radius:999px;background:var(--eto-surface-muted)}
.eto-layout-switch i{position:absolute;top:1px;left:1px;width:13px;height:13px;border-radius:999px;background:#fff;box-shadow:0 1px 2px rgba(15,23,42,.12);transition:left 150ms ease}
.eto-layout-toggle.active .eto-layout-switch{border-color:var(--eto-accent);background:var(--eto-accent)}
.eto-layout-toggle.active .eto-layout-switch i{left:14px}
.eto-main{position:relative;z-index:2;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--eto-bg)}
.eto-content-area{position:relative;flex:1;min-height:0;overflow:hidden}
.eto-canvas-panel{position:absolute;inset:0;width:100%;min-width:0;min-height:0;overflow:hidden;background:var(--eto-bg)}
.eto-graph-shell{position:relative;width:100%;min-width:0;height:100%;overflow:hidden;background:var(--eto-bg);isolation:isolate}
.eto-cosmos-host{position:absolute;inset:0;z-index:2}
.eto-cosmos-host canvas{display:block;width:100%;height:100%;outline:none}
.eto-container-layer{position:absolute;inset:0;z-index:1;overflow:hidden;pointer-events:none;contain:layout paint}
.eto-container{position:absolute;left:0;top:0;border:1.2px solid color-mix(in srgb,var(--eto-container-color,#4f46e5) 26%,transparent);border-radius:20px;background:color-mix(in srgb,var(--eto-container-color,#4f46e5) 3.5%,transparent);box-sizing:border-box;transition:opacity 140ms ease,box-shadow 120ms ease,border-color 120ms ease}
.eto-container.group{border-radius:15px;border-width:1.1px;border-style:dashed;background:color-mix(in srgb,var(--eto-container-color,#4f46e5) 4.5%,transparent)}
.eto-container.collapsed{border-radius:15px}
.eto-container.hover-target{border-color:var(--eto-container-color);border-style:solid;box-shadow:0 0 0 3px color-mix(in srgb,var(--eto-container-color) 17%,transparent)}
.eto-container-label{position:absolute;left:calc(10px * var(--eto-label-scale,1));top:calc(4px * var(--eto-label-scale,1));padding:1px 7px;border-radius:999px;border:1px solid color-mix(in srgb,var(--eto-container-color,#4f46e5) 30%,var(--eto-border));background:var(--eto-bg);color:var(--eto-container-color,#4f46e5);font-size:10px;font-weight:750;line-height:15px;white-space:nowrap;pointer-events:none;transform:scale(var(--eto-label-scale,1));transform-origin:left top}
.eto-container.group .eto-container-label{font-size:9.5px;line-height:14px}
.eto-graph-shell.eto-title-hover .eto-cosmos-host canvas{cursor:pointer!important}
.eto-cosmos-vector-layer{position:absolute;inset:0;z-index:3;overflow:hidden;pointer-events:none;contain:layout paint}
.eto-cosmos-label-layer{position:absolute;inset:0;z-index:4;overflow:hidden;pointer-events:none;contain:layout paint}
.eto-cosmos-vector-node{position:absolute;left:0;top:0;display:inline-flex;align-items:center;justify-content:center;border:2px solid currentColor;border-radius:28%;background:var(--eto-node-bg);color:var(--eto-node-color,#2563eb);box-sizing:border-box;box-shadow:0 0 0 4px color-mix(in srgb,var(--eto-node-color,#2563eb) 10%,transparent),0 4px 12px rgba(15,23,42,.08);transform:translate3d(-50%,-50%,0);transition:opacity 140ms ease,box-shadow 140ms ease;will-change:transform,opacity}
.eto-cosmos-vector-node.active{box-shadow:0 0 0 1px rgba(91,91,214,.42),0 0 0 5px rgba(91,91,214,.08),0 4px 12px rgba(15,23,42,.08)}
.eto-cosmos-vector-node.center{box-shadow:0 0 0 2px var(--eto-accent),0 0 0 7px color-mix(in srgb,var(--eto-accent) 16%,transparent),0 6px 16px rgba(15,23,42,.14)}
.eto-node-expand{position:absolute;top:-6px;right:-6px;z-index:2;min-width:16px;height:16px;padding:0 3px;border-radius:999px;border:1.5px solid var(--eto-surface);background:var(--eto-accent);color:#fff;box-sizing:border-box;font-size:11px;font-weight:800;line-height:13px;text-align:center;pointer-events:none;box-shadow:0 2px 5px rgba(15,23,42,.22)}
.eto-cosmos-vector-node.expanded .eto-node-expand{background:var(--eto-amber)}
.eto-cosmos-vector-node svg{width:56%;height:56%;display:block;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
.eto-cosmos-label{position:absolute;left:0;top:0;pointer-events:none;letter-spacing:0}
.eto-cosmos-label.node{max-width:150px;overflow:hidden;color:var(--eto-label-color);font-size:11.5px;font-weight:650;line-height:1.3;opacity:.9;text-align:center;text-overflow:ellipsis;text-shadow:0 0 3px rgba(250,250,250,.95),0 0 8px rgba(250,250,250,.8);transform:translate3d(-50%,0,0);transition:opacity 180ms ease,color 180ms ease;white-space:nowrap;transform-origin:top center}
.eto-cosmos-label.node.field{max-width:110px;font-size:10px;font-weight:600}
@media (prefers-color-scheme:dark){.eto-cosmos-label.node{text-shadow:0 0 3px rgba(16,21,29,.95),0 0 8px rgba(16,21,29,.8)}}
.eto-cosmos-label.node.active{opacity:1;color:var(--eto-node-color);font-weight:760}
.eto-cosmos-label.node.center{color:var(--eto-accent);font-weight:760}
.eto-cosmos-label.node.related{opacity:.92}
.hide-node-labels .eto-cosmos-label.node{display:none}
.eto-cosmos-toolbar,.eto-cosmos-minimap,.eto-cosmos-hover{position:absolute;z-index:8;border:1px solid rgba(15,23,42,.08);background:rgba(255,255,255,.94);box-shadow:var(--eto-shadow-card);backdrop-filter:blur(14px)}
@media (prefers-color-scheme:dark){.eto-cosmos-toolbar,.eto-cosmos-minimap,.eto-cosmos-hover{border-color:#2a3444;background:rgba(23,29,39,.94)}}
.eto-cosmos-toolbar{top:12px;left:12px;display:flex;gap:4px;padding:4px;border-radius:999px}
.eto-cosmos-toolbar button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--eto-muted);cursor:pointer}
.eto-cosmos-toolbar button:hover{background:var(--eto-surface-muted);color:var(--eto-text)}
.eto-cosmos-toolbar button.eto-tool-drag{width:auto;padding:0 10px;display:inline-flex;align-items:center;gap:5px;font:inherit;font-size:11.5px;font-weight:700;white-space:nowrap}
.eto-cosmos-toolbar button.eto-tool-drag.active{background:color-mix(in srgb,var(--eto-accent) 12%,var(--eto-bg));color:var(--eto-accent)}
.eto-zoom-controls{position:absolute;left:12px;bottom:12px;z-index:8;display:flex;align-items:center;gap:2px;padding:4px;border:1px solid rgba(15,23,42,.08);border-radius:999px;background:rgba(255,255,255,.94);box-shadow:var(--eto-shadow-card);backdrop-filter:blur(14px)}
@media (prefers-color-scheme:dark){.eto-zoom-controls{border-color:#2a3444;background:rgba(23,29,39,.94)}}
.eto-zoom-controls button{width:30px;height:30px;display:grid;place-items:center;border:0;border-radius:999px;background:transparent;color:var(--eto-muted);cursor:pointer;font-size:16px;font-weight:600;line-height:1}
.eto-zoom-controls button:hover{background:var(--eto-surface-muted);color:var(--eto-text)}
.eto-cosmos-minimap{right:14px;bottom:12px;width:228px;max-width:calc(100% - 24px);display:grid;gap:8px;padding:10px 11px 11px;border-radius:10px}
.eto-cosmos-minimap-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.eto-cosmos-minimap-head strong{color:var(--eto-faint);font-size:11px;text-transform:uppercase}
.eto-cosmos-minimap-head span{color:var(--eto-faint);font-size:11px;font-weight:650}
.eto-cosmos-minimap svg{width:100%;height:auto;display:block;overflow:hidden;border:1px solid rgba(15,23,42,.07);border-radius:6px;background:var(--eto-bg);cursor:crosshair;user-select:none}
.eto-cosmos-minimap rect{fill:var(--eto-bg)}
.eto-cosmos-minimap line{opacity:.16;stroke-width:.75}
.eto-cosmos-minimap circle{opacity:.78}
.eto-cosmos-minimap .minimap-view{fill:rgba(79,70,229,.08);stroke:#4f46e5;stroke-width:1.2}
.eto-cosmos-hover{width:308px;max-width:calc(100% - 24px);padding:12px;border-radius:10px;border-color:var(--eto-hover-border);background:var(--eto-hover-bg);color:var(--eto-text);box-shadow:0 18px 48px rgba(15,23,42,.14),0 0 0 3px rgba(79,70,229,.04);pointer-events:auto;overflow:hidden}
.eto-cosmos-hover-actions{display:flex;justify-content:flex-end;margin-top:10px;padding-top:8px;border-top:1px solid var(--eto-border)}
.eto-cosmos-hover-quote{height:26px;padding:0 12px;border:1px solid color-mix(in srgb,var(--eto-accent) 35%,var(--eto-border));border-radius:999px;background:var(--eto-accent-soft);color:var(--eto-accent);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}
.eto-cosmos-hover-quote:hover{background:color-mix(in srgb,var(--eto-accent) 14%,var(--eto-bg))}
.eto-cosmos-hover-title{min-width:0;display:flex;align-items:center;gap:10px;margin-bottom:9px}
.eto-cosmos-hover-title>div{min-width:0;flex:1}
.eto-cosmos-hover-title strong,.eto-cosmos-hover-title span,.eto-cosmos-hover-entity b,.eto-cosmos-hover-entity span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.eto-cosmos-hover-title strong{font-size:13px;font-weight:760;color:var(--eto-text);white-space:normal;word-break:break-word;overflow:visible;text-overflow:clip}
.eto-cosmos-hover-title span{margin-top:1px;color:var(--eto-faint);font-size:11px;font-weight:500}
.eto-cosmos-hover-glyph{width:34px;height:34px;flex:0 0 auto;display:grid;place-items:center;border:2px solid currentColor;border-radius:28%;background:var(--eto-node-bg);box-sizing:border-box;font-size:11px;font-weight:760}
.eto-cosmos-hover-glyph svg{width:56%;height:56%;display:block;fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;stroke-width:1.8}
.eto-cosmos-hover-rows{display:grid;grid-template-columns:58px minmax(0,1fr);gap:5px 8px;font-size:11px;margin-left:44px}
.eto-cosmos-hover-rows>span{color:var(--eto-faint)}
.eto-cosmos-hover-rows>b{min-width:0;overflow:hidden;color:var(--eto-text);font-weight:650;text-overflow:ellipsis;white-space:nowrap}
.eto-cosmos-hover-desc{margin-top:9px;padding-top:8px;border-top:1px solid var(--eto-border);color:var(--eto-muted);font-size:11px;line-height:1.55;word-break:break-word}
.eto-cosmos-hover-route{display:grid;gap:7px;margin-top:8px}
.eto-cosmos-hover-entity{min-width:0;display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;background:var(--eto-surface-muted)}
.eto-cosmos-hover-entity .eto-cosmos-hover-glyph{width:26px;height:26px;border-width:1.7px}
.eto-cosmos-hover-entity>div{min-width:0;flex:1}
.eto-cosmos-hover-entity b{font-size:12px;font-weight:700;color:var(--eto-text)}
.eto-cosmos-hover-entity span{margin-top:1px;color:var(--eto-faint);font-size:10.5px}
.issues{flex:0 0 auto;max-height:90px;overflow:auto;padding:7px 12px;border-top:1px solid rgba(217,119,6,.25);background:rgba(255,251,235,.92);color:#b45309;font-size:11px;line-height:1.5}
@media (prefers-color-scheme:dark){.issues{background:rgba(120,53,15,.22);color:#fbbf24}}
.issues-title{font-weight:700;margin-bottom:2px}
#empty{position:absolute;inset:0;z-index:10;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;background:var(--eto-bg);color:var(--eto-muted);font-size:12px;text-align:center}
#empty button{height:28px;padding:0 12px;border:1px solid var(--eto-border);border-radius:8px;background:var(--eto-surface);color:var(--eto-text);cursor:pointer;font-size:12px;font-weight:650}
@media (max-width:860px){.eto-root{--eto-sidebar-width:206px}.eto-cosmos-minimap{width:180px}.eto-cosmos-hover{width:280px}}
@media (max-width:640px){.eto-root{--eto-sidebar-width:174px}.eto-stats-grid{gap:6px}.eto-stat-card{padding:8px}.eto-stat-card strong{font-size:17px}}
`;
}

function buildDataErHtml(input) {
    const centerPath = String(input && input.centerPath ? input.centerPath : "");
    const centerMatch = /^docs\/DOMAIN\/([^/]+)\/data\//.exec(centerPath);
    const centerDomain = centerMatch ? centerMatch[1] : "";
    const issues = Array.isArray(input && input.issues) ? input.issues : [];
    const payload = {
        centerPath,
        models: Array.isArray(input && input.models) ? input.models : [],
        relations: Array.isArray(input && input.relations) ? input.relations : [],
        issues: centerDomain
            ? issues.filter((issue) => String((issue && issue.path) || "").startsWith(`docs/DOMAIN/${centerDomain}/`))
            : issues.filter((issue) => issue && issue.path === centerPath),
    };
    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${docRender.commonCss()}${erCss()}</style>
</head>
<body>
<div id="app" class="eto-root">
  <aside id="sidebar" class="eto-sidebar">
    <div class="eto-sidebar-head">
      <strong>DATA · 拓扑</strong>
      <button type="button" id="sidebar-collapse" title="收起侧栏" aria-label="收起侧栏"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M3 4h6v16H5.5A2.5 2.5 0 0 1 3 17.5Z" fill="currentColor" fill-opacity=".22" stroke="none"/></svg></button>
    </div>
    <div class="eto-sidebar-body">
      <div class="eto-stats-grid">
        <div class="eto-stat-card"><strong id="stat-docs">0</strong><span>数据文档</span><small id="stat-docs-total"></small></div>
        <div class="eto-stat-card"><strong id="stat-relations">0</strong><span>字段关系</span><small id="stat-relations-total"></small></div>
      </div>
      <div id="facet-sections"></div>
      <div class="eto-sidebar-section">
        <div class="eto-sidebar-section-title"><span>显示设置</span></div>
        <div id="display-settings"></div>
      </div>
    </div>
  </aside>
  <section class="eto-main">
    <div class="eto-content-area">
      <main class="eto-canvas-panel">
        <div id="graph-shell" class="eto-graph-shell">
          <div id="graph-host" class="eto-cosmos-host"></div>
          <div id="container-layer" class="eto-container-layer"></div>
          <div id="vector-layer" class="eto-cosmos-vector-layer"></div>
          <div id="labels-layer" class="eto-cosmos-label-layer"></div>
          <div class="eto-cosmos-toolbar">
            <button type="button" id="sidebar-expand" class="hidden" title="展开侧栏" aria-label="展开侧栏"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/><path d="M3 4h6v16H5.5A2.5 2.5 0 0 1 3 17.5Z" fill="currentColor" fill-opacity=".22" stroke="none"/></svg></button>
            <button type="button" id="btn-fit" title="适应画布" aria-label="适应画布"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><path d="M12 8v8M8 12h8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button>
            <button type="button" id="btn-drag-mode" class="eto-tool-drag" title="当前不可拖动，点击切换为可拖动" aria-label="拖动模式：不可拖动" aria-pressed="false"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/></svg><span id="drag-mode-label">不可拖动</span></button>
          </div>
          <div class="eto-zoom-controls">
            <button type="button" id="zoom-in" title="放大" aria-label="放大">+</button>
            <button type="button" id="zoom-out" title="缩小" aria-label="缩小">−</button>
          </div>
          <div id="minimap" class="eto-cosmos-minimap hidden">
            <div class="eto-cosmos-minimap-head"><strong>全图</strong><span id="minimap-count"></span></div>
            <svg id="minimap-svg" viewBox="0 0 220 130" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="拓扑缩略图"></svg>
          </div>
          <div id="hover-card" class="eto-cosmos-hover hidden"></div>
          <div id="empty" class="hidden"></div>
        </div>
      </main>
    </div>
    <div id="issues" class="issues hidden"></div>
  </section>
</div>
<script>${cosmosSource}</script>
<script>
(function(){
'use strict';
var DATA = ${jsonScript(payload)};
var SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5.5" r="2.1" fill="currentColor" stroke="none"/><circle cx="6" cy="18" r="2.1" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="2.1" fill="currentColor" stroke="none"/><path d="M12 7.8 6.8 16M12 7.8 17.2 16M8.1 18h7.8"/></svg>';
var ROLE_ICONS = {
  aggregate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="M12 12 4 7.5M12 12l8-4.5M12 12v9"/></svg>',
  internal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><rect x="9" y="9" width="6" height="6" rx="1.2"/></svg>',
  view: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>',
  field: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>'
};
var ROLE_COLORS = { aggregate: '#d97706', internal: '#64748b', view: '#0d9488', field: '#2563eb' };
var ROLE_LABELS = { aggregate: '聚合根', internal: '内部实体', view: '只读视图', field: '字段' };
var NODE_SIZE = 40;
var FIELD_SIZE = 30;
var NODE_LABEL_SPACE = 20;
var FIELD_LABEL_SPACE = 17;
var CONTAINER_PAD_X = NODE_SIZE * 0.6;
var CONTAINER_PAD_TOP = NODE_SIZE * 0.7;
var CONTAINER_PAD_BOTTOM = NODE_SIZE * 1.2;
var CONTAINER_GAP = NODE_SIZE * 0.8;
var COMPACT_GROUP_H = NODE_SIZE * 0.8;
var GROUP_ROW_MAX = 560;
var ENTITY_ROW_MAX = 720;
var PALETTE = ['#2563eb','#0c7f64','#d97706','#7c3aed','#db2777','#0891b2','#65a30d','#dc2626','#475569','#9333ea','#b45309','#0d9488'];
var SPACE = 8192;
var CENTER = SPACE / 2;
var BASE_LINK_WIDTH = 2.025;
var BASE_LINK_OPACITY = 0.68;
var LINK_HOVER_WIDTH = 5.425;
var MIN_ZOOM = 0.04;
var MAX_ZOOM = 8;
var HOVER_ENTER_DELAY = 70;
var HOVER_LEAVE_DELAY = 140;
var state = {
  filters: { relations: [] },
  centerPath: '',
  hiddenDocs: {},
  expanded: {},
  fieldGroupOpen: {},
  suppressHoverUntilMove: false,
  hoverCardHovered: false,
  hoverCardSubject: null,
  hoverTitleId: null,
  pendingTitleClick: null,
  ignoreCanvasClickUntil: 0,
  containerBoundsSpace: {},
  sidebarCollapsed: false,
  settings: { showLabels: true, showMiniMap: false, enableDrag: false },
  lockedNodeKey: null,
  lockedLinkIndex: null,
  hoveredNodeKey: null,
  hoveredLinkIndex: null,
  minimapMap: null
};
var dataset = buildDataset();
if (dataset.docByPath[DATA.centerPath]) state.centerPath = DATA.centerPath;
if (state.centerPath) state.expanded[state.centerPath] = true;
var activeDocs = [];
var activeEdges = [];
var activeNodes = [];
var activeLinks = [];
var activeIndexByKey = {};
var activeNodeByKey = {};
var lastLayoutPositions = null;
var adjacency = {};
var graph = null;
var nodeEls = {};
var nodeLabelEls = {};
var containerEls = {};
var containers = [];
var containerById = {};
var baseLinkColors = new Float32Array(0);
var baseLinkWidths = new Float32Array(0);
var overlayFrame = 0;
var hoverTimer = null;
var leaveTimer = null;
var clickTimer = null;
var pendingClickKey = null;
var lastPointer = { x: 40, y: 40 };

var shellEl, hostEl, containerLayer, vectorLayer, labelsLayer, minimapEl, minimapSvg, hoverCardEl, emptyEl, issuesEl, facetsEl, displayEl, statsDocsEl, statsDocsTotalEl, statsRelationsEl, statsRelationsTotalEl;
function byId(id){ return document.getElementById(id); }

function escHtml(value){
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function clamp(value, min, max){ return Math.max(min, Math.min(max, value)); }
function hashToUnit(value){
  var hash = 2166136261;
  var str = String(value || '');
  for (var i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}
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
function basename(path){ var parts = String(path || '').split('/'); return parts[parts.length - 1] || ''; }

function buildDataset(){
  var docs = [];
  var docByPath = {};
  var centerMatch = /^docs\\/DOMAIN\\/([^/]+)\\/data\\//.exec(String(DATA.centerPath || ''));
  var centerDomain = centerMatch ? centerMatch[1] : '';
  var rawModels = Array.isArray(DATA.models) ? DATA.models.slice() : [];
  rawModels.sort(function(a,b){ return String(a && a.path || '') < String(b && b.path || '') ? -1 : String(a && a.path || '') > String(b && b.path || '') ? 1 : 0; });
  rawModels.forEach(function(model){
    if (!model || !model.path || docByPath[model.path]) return;
    var path = String(model.path);
    var parsedSlug = basename(path).replace(/\\.md$/i, '');
    var domain = String(model.domain || 'default');
    if (centerDomain && domain !== centerDomain) return;
    var role = ROLE_ICONS[model.role] ? model.role : 'internal';
    var doc = {
      path: path,
      domain: domain,
      role: role,
      roleLabel: ROLE_LABELS[role],
      slug: String(model.slug || parsedSlug || path),
      title: String(model.title || model.slug || parsedSlug || path),
      description: String(model.description || '').replace(/\\s+/g, ' ').trim(),
      color: ROLE_COLORS[role] || PALETTE[docs.length % PALETTE.length],
      fields: Array.isArray(model.fields) ? model.fields.slice() : [],
      degree: 0,
      outCount: 0,
      inCount: 0
    };
    docs.push(doc);
    docByPath[path] = doc;
  });
  var edges = [];
  var rawRelations = Array.isArray(DATA.relations) ? DATA.relations.slice() : [];
  rawRelations.forEach(function(relation){
    if (!relation || relation.from === relation.to || !docByPath[relation.from] || !docByPath[relation.to]) return;
    var field = String(relation.field || '').trim();
    var type = String(relation.type || '').trim();
    var description = String(relation.description || '').replace(/\\s+/g, ' ').trim();
    edges.push({
      from: String(relation.from),
      to: String(relation.to),
      type: type,
      field: field,
      description: description,
      key: field || '关联',
      label: field || docByPath[relation.to].title
    });
  });
  edges.sort(function(a,b){
    return a.from < b.from ? -1 : a.from > b.from ? 1 : a.field < b.field ? -1 : a.field > b.field ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0;
  });
  edges.forEach(function(edge){
    var fromDoc = docByPath[edge.from];
    var toDoc = docByPath[edge.to];
    fromDoc.degree += 1; fromDoc.outCount += 1;
    toDoc.degree += 1; toDoc.inCount += 1;
  });
  var adjacency = {};
  docs.forEach(function(doc){ adjacency[doc.path] = []; });
  edges.forEach(function(edge){
    if (!adjacency[edge.from] || !adjacency[edge.to]) return;
    adjacency[edge.from].push({ path: edge.to, edge: edge });
    adjacency[edge.to].push({ path: edge.from, edge: edge });
  });
  return { docs: docs, edges: edges, docByPath: docByPath, adjacency: adjacency };
}

function computeFacets(){
  var relationCounts = {};
  dataset.edges.forEach(function(edge){
    relationCounts[edge.key] = (relationCounts[edge.key] || 0) + 1;
  });
  var docs = dataset.docs.map(function(doc){ return { value: doc.path, label: doc.title, color: doc.color, role: doc.role, roleLabel: doc.roleLabel, count: 1 }; });
  docs.sort(function(a,b){ return a.label.localeCompare(b.label); });
  var relations = Object.keys(relationCounts).map(function(key){ return { value: key, label: key, count: relationCounts[key] }; });
  relations.sort(function(a,b){ return b.count - a.count || a.label.localeCompare(b.label); });
  return { docs: docs, relations: relations };
}
var facets = computeFacets();

function hasFilters(filters){
  var f = filters || state.filters;
  return f.relations.length > 0;
}

function buildVisibleGraph(){
  var center = state.centerPath;
  var centerDoc = dataset.docByPath[center];
  var result = { docs: [], edges: [] };
  if (!centerDoc) return result;
  var f = state.filters;
  function relationAllowed(edge){
    return !f.relations.length || f.relations.indexOf(edge.key) >= 0;
  }
  function nodeAllowed(doc){
    if (doc.path === center) return true;
    if (state.hiddenDocs && state.hiddenDocs[doc.path]) return false;
    return true;
  }
  var allowed = {};
  dataset.docs.forEach(function(doc){
    if (!nodeAllowed(doc)) return;
    allowed[doc.path] = true;
    result.docs.push({
      key: doc.path,
      path: doc.path,
      parentKey: null,
      depth: 0,
      title: doc.title,
      domain: doc.domain,
      role: doc.role,
      roleLabel: doc.roleLabel,
      slug: doc.slug,
      color: doc.color,
      description: doc.description,
      fields: doc.fields || [],
      degree: doc.degree,
      outCount: doc.outCount,
      inCount: doc.inCount,
      hasNeighbors: (dataset.adjacency[doc.path] || []).length > 0
    });
  });
  dataset.edges.forEach(function(edge){
    if (edge.from === edge.to) return;
    if (!allowed[edge.from] || !allowed[edge.to]) return;
    if (!relationAllowed(edge)) return;
    result.edges.push({
      fromKey: edge.from,
      toKey: edge.to,
      fromPath: edge.from,
      toPath: edge.to,
      type: edge.type,
      field: edge.field,
      description: edge.description,
      key: edge.key,
      label: edge.label
    });
  });
  return result;
}

function toggleValue(list, value){
  return list.indexOf(value) >= 0 ? list.filter(function(item){ return item !== value; }) : list.concat([value]);
}

function updateStats(filtered){
  var totalDocs = dataset.docs.length;
  var totalEdges = dataset.edges.length;
  var visiblePaths = {};
  filtered.docs.forEach(function(doc){ visiblePaths[doc.path] = true; });
  var visibleDocs = Object.keys(visiblePaths).length;
  var visibleEdges = filtered.edges.length;
  statsDocsEl.textContent = String(visibleDocs);
  statsDocsTotalEl.textContent = visibleDocs !== totalDocs ? '共 ' + totalDocs : '';
  statsRelationsEl.textContent = String(visibleEdges);
  statsRelationsTotalEl.textContent = visibleEdges !== totalEdges ? '共 ' + totalEdges : '';
}

function renderFacets(){
  var html = '';
  var hasRelation = state.filters.relations.length > 0;
  html += '<section class="eto-sidebar-section"><div class="eto-sidebar-section-title"><span>数据文档</span></div><div class="eto-sidebar-section-body">';
  facets.docs.forEach(function(item, index){
    var locked = item.value === state.centerPath;
    var hidden = !locked && !!state.hiddenDocs[item.value];
    var active = !hidden;
    var cls = 'eto-filter-row' + (active ? ' active' : ' dimmed') + (locked ? ' locked' : '');
    var title = item.roleLabel + ' · ' + item.label + (locked ? ' · 当前文档（固定显示）' : hidden ? ' · 已隐藏，点击显示' : ' · 点击隐藏');
    html += '<button type="button" class="' + cls + '"' + (locked ? '' : ' data-facet="docs" data-index="' + index + '"') + ' title="' + escHtml(title) + '">'
      + '<span class="eto-type-dot" style="background:' + escHtml(item.color) + '"></span><span class="eto-filter-label"><b>' + escHtml(item.label) + '</b></span><span class="eto-filter-count">' + escHtml(item.roleLabel) + '</span></button>';
  });
  if (!facets.docs.length) html += '<div class="eto-muted">暂无可显示的数据文档</div>';
  html += '</div></section>';

  html += '<section class="eto-sidebar-section"><div class="eto-sidebar-section-title"><span>关系字段</span>'
    + (hasRelation ? '<button type="button" class="eto-section-clear" data-action="clear-relations">清空</button>' : '')
    + '</div><div class="eto-sidebar-section-body">';
  facets.relations.forEach(function(item, index){
    var active = state.filters.relations.indexOf(item.value) >= 0;
    var dimmed = hasRelation && !active;
    html += '<button type="button" class="eto-filter-row' + (active ? ' active' : '') + (dimmed ? ' dimmed' : '') + '" data-facet="relations" data-index="' + index + '" title="' + escHtml(item.label) + ' · ' + item.count + '">'
      + '<span class="eto-type-dot" style="background:#64748b"></span><span class="eto-filter-label"><b>' + escHtml(item.label) + '</b></span><span class="eto-filter-count">' + item.count + '</span></button>';
  });
  if (!facets.relations.length) html += '<div class="eto-muted">暂无可筛选的关系字段</div>';
  html += '</div></section>';
  facetsEl.innerHTML = html;
}

function renderDisplayPanel(){
  var s = state.settings;
  displayEl.innerHTML = toggleHtml('showLabels', '节点标签', s.showLabels, false)
    + toggleHtml('showMiniMap', '小地图', s.showMiniMap, false);
}

function toggleHtml(key, label, active, disabled){
  return '<button type="button" class="eto-layout-toggle' + (active ? ' active' : '') + '" data-toggle="' + key + '"' + (disabled ? ' disabled' : '') + '><span>' + escHtml(label) + '</span><span class="eto-layout-switch"><i></i></span></button>';
}

function renderIssues(){
  if (!DATA.issues || !DATA.issues.length) {
    issuesEl.classList.add('hidden');
    issuesEl.innerHTML = '';
    return;
  }
  var html = '<div class="issues-title">校验问题 ' + DATA.issues.length + ' 项</div>';
  DATA.issues.forEach(function(issue){
    html += '<div>' + escHtml((issue.path || '') + ': ' + (issue.message || '')) + '</div>';
  });
  issuesEl.innerHTML = html;
  issuesEl.classList.remove('hidden');
}

function applyFilterChange(){
  renderFacets();
  refreshGraph(true);
}

function clearAllFilters(){
  state.filters = { relations: [] };
  applyFilterChange();
}

function clearTransientHover(){
  cancelHoverTimers();
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  applyFocusVisuals();
  scheduleOverlaySync();
}

function getFocusState(){
  if (state.hoveredNodeKey !== null) return { kind: 'node', key: state.hoveredNodeKey };
  if (state.hoveredLinkIndex !== null && activeLinks[state.hoveredLinkIndex]) return { kind: 'link', index: state.hoveredLinkIndex };
  return null;
}

function cancelClickTimer(){
  if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
  pendingClickKey = null;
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

function glyphHtml(doc){
  var role = doc && doc.role ? doc.role : 'internal';
  return '<span class="eto-cosmos-hover-glyph" style="color:' + escHtml(doc && doc.color ? doc.color : ROLE_COLORS[role]) + '">' + (ROLE_ICONS[role] || SHARE_ICON) + '</span>';
}
function glyphHtmlNode(node){
  var role = node && node.role ? node.role : 'internal';
  return '<span class="eto-cosmos-hover-glyph" style="color:' + escHtml(node && node.color ? node.color : ROLE_COLORS[role]) + '">' + (ROLE_ICONS[role] || SHARE_ICON) + '</span>';
}
function dataHoverShell(head, body, desc, subject){
  var html = head + body;
  if (desc) html += '<div class="eto-cosmos-hover-desc">' + escHtml(desc) + '</div>';
  html += '<div class="eto-cosmos-hover-actions"><button type="button" class="eto-cosmos-hover-quote" data-quote-action>引用</button></div>';
  hoverCardEl.innerHTML = html;
  hoverCardEl.classList.remove('hidden');
  state.hoverCardSubject = subject;
  state.hoverCardHovered = false;
}
function showNodeCard(key){
  var node = activeNodeByKey[key];
  if (!node) return;
  if (node.kind === 'field') {
    var fdoc = dataset.docByPath[node.path];
    var head = '<div class="eto-cosmos-hover-title">' + glyphHtmlNode(node)
      + '<div><strong>' + escHtml(node.title) + '</strong><span>' + escHtml('字段 · ' + (fdoc ? fdoc.title : node.docTitle)) + '</span></div></div>';
    var rows = '<div class="eto-cosmos-hover-rows">'
      + '<span>类型</span><b>字段</b>'
      + '<span>所属 Data</span><b>' + escHtml(fdoc ? fdoc.title : node.docTitle) + '</b>'
      + '<span>域</span><b>' + escHtml(fdoc ? fdoc.domain : node.domain) + '</b>'
      + '<span>字段类型</span><b>' + escHtml(node.fieldType || '-') + '</b>'
      + '<span>必填</span><b>' + escHtml(node.fieldRequirement || '-') + '</b>'
      + '</div>';
    dataHoverShell(head, rows, node.description, { kind: 'node', key: key });
    return;
  }
  var doc = dataset.docByPath[node.path];
  if (!doc) return;
  var operation = node.key === state.centerPath
    ? '单击展开/收起字段 · 双击同步'
    : '单击展开/收起字段 · 双击设为中心';
  var dhead = '<div class="eto-cosmos-hover-title">' + glyphHtmlNode(node)
    + '<div><strong>' + escHtml(doc.title) + '</strong><span>' + escHtml(doc.roleLabel + ' · ' + doc.domain) + '</span></div></div>';
  var dbody = '<div class="eto-cosmos-hover-rows">'
    + '<span>类型</span><b>' + escHtml(doc.roleLabel) + '</b>'
    + '<span>域</span><b>' + escHtml(doc.domain) + '</b>'
    + '<span>字段</span><b>' + (doc.fields ? doc.fields.length : 0) + ' 个</b>'
    + '<span>引用</span><b>' + doc.outCount + ' 条 / 被引 ' + doc.inCount + ' 条</b>'
    + '<span>操作</span><b>' + escHtml(operation) + '</b>'
    + '</div>';
  dataHoverShell(dhead, dbody, doc.description, { kind: 'node', key: key });
}
function showLinkCard(linkIndex){
  var edge = activeLinks[linkIndex];
  if (!edge) return;
  var fromDoc = dataset.docByPath[edge.fromPath];
  var toDoc = dataset.docByPath[edge.toPath];
  if (!fromDoc || !toDoc) return;
  var head = '<div class="eto-cosmos-hover-title"><span class="eto-cosmos-hover-glyph" style="color:#5b5bd6">' + SHARE_ICON + '</span>'
    + '<div><strong>' + escHtml(edge.field || '关联') + '</strong><span>' + escHtml(edge.type ? edge.type + ' · 字段引用' : '字段引用') + '</span></div></div>';
  var body = '<div class="eto-cosmos-hover-route">'
    + '<div class="eto-cosmos-hover-entity">' + glyphHtml(fromDoc) + '<div><b>' + escHtml(fromDoc.title) + '</b><span>' + escHtml(fromDoc.roleLabel) + '</span></div></div>'
    + '<div class="eto-cosmos-hover-entity">' + glyphHtml(toDoc) + '<div><b>' + escHtml(toDoc.title) + '</b><span>' + escHtml(toDoc.roleLabel) + '</span></div></div>'
    + '</div>';
  dataHoverShell(head, body, edge.description, { kind: 'link', index: linkIndex });
}
function hideHoverCard(){
  if (hoverCardEl) hoverCardEl.classList.add('hidden');
  state.hoverCardHovered = false;
  state.hoverCardSubject = null;
}
function clearLock(){
  cancelClickTimer();
  cancelHoverTimers();
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  applyFocusVisuals();
  scheduleOverlaySync();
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
    var doc = dataset.docByPath[node.path];
    if (!doc) return false;
    if (node.kind === 'field') {
      var flines = [
        node.title,
        '类型：字段 · 所属 Data：' + doc.title + '（' + doc.domain + '）',
        '字段类型：' + (node.fieldType || '-') + ' · ' + (node.fieldRequirement || '-')
      ];
      if (node.description) flines.push('描述：' + node.description);
      payload = {
        type: 'data-quote',
        docPath: doc.path,
        label: basename(doc.path),
        source: doc.path + '#' + doc.title + '/字段/' + node.title,
        text: flines.join('\\n'),
        nodeKey: node.key,
        nodeKind: 'field',
        field: node.title
      };
    } else {
      var dlines = [
        doc.title,
        '类型：' + doc.roleLabel + ' · 域：' + doc.domain,
        '字段：' + (doc.fields ? doc.fields.length : 0) + ' 个',
        '引用：' + doc.outCount + ' 条 / 被引 ' + doc.inCount + ' 条'
      ];
      if (doc.description) dlines.push('描述：' + doc.description);
      payload = {
        type: 'data-quote',
        docPath: doc.path,
        label: basename(doc.path),
        source: doc.path + '#' + doc.title,
        text: dlines.join('\\n'),
        nodeKey: node.key,
        nodeKind: 'doc'
      };
    }
  } else if (subject.kind === 'link') {
    var edge = activeLinks[subject.index];
    if (!edge) return false;
    var fromDoc = dataset.docByPath[edge.fromPath];
    var toDoc = dataset.docByPath[edge.toPath];
    if (!fromDoc || !toDoc) return false;
    var llines = [
      (edge.field || '物理关联') + '（' + (edge.type ? edge.type + ' · 字段引用' : '字段引用') + '）',
      '字段：' + (edge.field || '-'),
      '起点：' + fromDoc.title + '（' + fromDoc.roleLabel + '）',
      '终点：' + toDoc.title + '（' + toDoc.roleLabel + '）'
    ];
    if (edge.description) llines.push('描述：' + edge.description);
    payload = {
      type: 'data-quote',
      docPath: fromDoc.path,
      label: basename(fromDoc.path),
      source: fromDoc.path + '#物理关联/' + (edge.field || '关系') + '→' + toDoc.title,
      text: llines.join('\\n'),
      fromPath: edge.fromPath,
      toPath: edge.toPath,
      field: edge.field || ''
    };
  }
  if (!payload) return false;
  return postHostMessage(payload);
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
  if (!activeLinks[linkIndex]) return;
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
    var preserve = true;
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
      var neighbors = adjacency[focus.key] || [];
      neighbors.forEach(function(key){ if (key !== focus.key) relatedSet[key] = true; });
    } else if (focus.kind === 'link' && activeLinks[focus.index]) {
      activeSet[activeLinks[focus.index].from] = true;
      activeSet[activeLinks[focus.index].to] = true;
      if (activeLinks[focus.index].fromNode) activeSet[activeLinks[focus.index].fromNode] = true;
    }
  }
  activeNodes.forEach(function(node){
    var el = nodeEls[node.key];
    var label = nodeLabelEls[node.key];
    if (!el) return;
    var isActive = !!activeSet[node.key];
    var isRelated = !!relatedSet[node.key];
    var isCenterNode = node.key === state.centerPath;
    if (focus) {
      var opacity = isCenterNode ? 1 : isActive ? 1 : isRelated ? 0.92 : 0.18;
      el.style.opacity = opacity;
      el.classList.toggle('active', isActive || isCenterNode);
      if (label) {
        label.style.opacity = isCenterNode ? 1 : isRelated ? 0.92 : opacity;
        label.classList.toggle('active', isActive || isCenterNode);
        label.classList.toggle('related', isRelated && !isActive && !isCenterNode);
      }
    } else {
      var current = node.key === state.centerPath;
      el.style.opacity = 1;
      el.classList.toggle('active', current);
      if (label) {
        label.style.opacity = 0.9;
        label.classList.toggle('active', current);
        label.classList.remove('related');
      }
    }
  });
  var colors = new Float32Array(baseLinkColors);
  var widths = new Float32Array(baseLinkWidths);
  if (focus) {
    if (focus.kind === 'node') {
      activeLinks.forEach(function(link, index){
        var connected = link.from === focus.key || link.to === focus.key || link.fromNode === focus.key;
        if (connected) {
          colors[index * 4 + 3] = Math.min(1, BASE_LINK_OPACITY + 0.45);
          widths[index] = LINK_HOVER_WIDTH;
        } else {
          colors[index * 4 + 3] = BASE_LINK_OPACITY * 0.18;
          widths[index] = BASE_LINK_WIDTH;
        }
      });
    } else if (focus.kind === 'link') {
      activeLinks.forEach(function(link, index){
        if (index === focus.index) {
          colors[index * 4] = 0.31;
          colors[index * 4 + 1] = 0.27;
          colors[index * 4 + 2] = 0.9;
          colors[index * 4 + 3] = 0.96;
          widths[index] = LINK_HOVER_WIDTH;
        } else {
          colors[index * 4 + 3] = BASE_LINK_OPACITY * 0.18;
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

function scheduleOverlaySync(){
  if (overlayFrame) return;
  overlayFrame = window.requestAnimationFrame(function(){
    overlayFrame = 0;
    syncOverlays();
  });
}

function updateMinimap(pos){
  if (!state.settings.showMiniMap || !graph) return;
  if (!minimapSvg || !pos || !pos.length) return;
  var width = shellEl.clientWidth || 1;
  var height = shellEl.clientHeight || 1;
  var a = [0, 0];
  var b = [width, height];
  try {
    a = graph.screenToSpacePosition([0, 0]);
    b = graph.screenToSpacePosition([width, height]);
  } catch (_) { return; }
  var viewMinX = Math.min(a[0], b[0]);
  var viewMaxX = Math.max(a[0], b[0]);
  var viewMinY = Math.min(a[1], b[1]);
  var viewMaxY = Math.max(a[1], b[1]);
  var minX = viewMinX, maxX = viewMaxX, minY = viewMinY, maxY = viewMaxY;
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2];
    var y = pos[index * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  });
  var rangeX = Math.max(1, maxX - minX);
  var rangeY = Math.max(1, maxY - minY);
  var W = 220, H = 130, P = 10;
  var scale = Math.min((W - P * 2) / rangeX, (H - P * 2) / rangeY);
  var offsetX = P + ((W - P * 2) - rangeX * scale) / 2 - minX * scale;
  var offsetY = P + ((H - P * 2) - rangeY * scale) / 2 - minY * scale;
  state.minimapMap = { minX: minX, minY: minY, scale: scale, offsetX: offsetX, offsetY: offsetY };
  var html = '';
  activeLinks.forEach(function(link){
    var si = activeIndexByKey[link.from];
    var ti = activeIndexByKey[link.to];
    if (si === undefined || ti === undefined) return;
    var x1 = pos[si * 2] * scale + offsetX;
    var y1 = pos[si * 2 + 1] * scale + offsetY;
    var x2 = pos[ti * 2] * scale + offsetX;
    var y2 = pos[ti * 2 + 1] * scale + offsetY;
    html += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + escHtml(link.fromColor) + '"></line>';
  });
  var vx = viewMinX * scale + offsetX;
  var vy = viewMinY * scale + offsetY;
  var vw = Math.max(2, (viewMaxX - viewMinX) * scale);
  var vh = Math.max(2, (viewMaxY - viewMinY) * scale);
  html += '<rect class="minimap-view" x="' + vx.toFixed(1) + '" y="' + vy.toFixed(1) + '" width="' + vw.toFixed(1) + '" height="' + vh.toFixed(1) + '" rx="3"></rect>';
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2] * scale + offsetX;
    var y = pos[index * 2 + 1] * scale + offsetY;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    html += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="2.4" fill="' + escHtml(node.color) + '"></circle>';
  });
  minimapSvg.innerHTML = html;
  var countEl = byId('minimap-count');
  if (countEl) countEl.textContent = activeNodes.length + ' 个节点';
}

function dataNodeScale(){
  var zoom = 1;
  try { zoom = graph.getZoomLevel() || 1; } catch (_) {}
  return clamp(zoom, 0.05, MAX_ZOOM);
}
function dataContainerScreenRect(id){
  var b = state.containerBoundsSpace ? state.containerBoundsSpace[id] : null;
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
function containerTitleAtScreen(sx, sy){
  if (!shellEl) return null;
  var shellRect = shellEl.getBoundingClientRect();
  var order = containers.map(function(container, index){ return { container: container, index: index }; })
    .sort(function(a, b){ return b.container.depth - a.container.depth || b.index - a.index; });
  for (var i = 0; i < order.length; i += 1) {
    var container = order[i].container;
    var el = containerEls[container.id];
    if (!el) continue;
    var label = el.querySelector('.eto-container-label');
    if (!label) continue;
    var r = label.getBoundingClientRect();
    var left = r.left - shellRect.left, top = r.top - shellRect.top;
    var right = r.right - shellRect.left, bottom = r.bottom - shellRect.top;
    if (sx >= left - 3 && sx <= right + 3 && sy >= top - 3 && sy <= bottom + 3) return container;
  }
  return null;
}
function clearDataTitleHover(){
  if (state.hoverTitleId && containerEls[state.hoverTitleId]) {
    containerEls[state.hoverTitleId].classList.remove('hover-target');
  }
  state.hoverTitleId = null;
  if (shellEl) shellEl.classList.remove('eto-title-hover');
}
function updateDataTitleHover(ev){
  if (!shellEl || !ev) return;
  var rect = shellEl.getBoundingClientRect();
  var sx = ev.clientX - rect.left;
  var sy = ev.clientY - rect.top;
  var hit = containerTitleAtScreen(sx, sy);
  var id = hit ? hit.id : null;
  if (id === state.hoverTitleId) return;
  clearDataTitleHover();
  if (id && containerEls[id]) {
    state.hoverTitleId = id;
    containerEls[id].classList.add('hover-target');
    shellEl.classList.add('eto-title-hover');
  }
}

function syncOverlays(){
  if (!graph || !activeNodes.length) return;
  var pos;
  try { pos = graph.getPointPositions(); } catch (_) { return; }
  if (!pos || !pos.length) return;
  var scale = dataNodeScale();
  activeNodes.forEach(function(node, index){
    var x = pos[index * 2];
    var y = pos[index * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    var screen = [0, 0];
    try { screen = graph.spaceToScreenPosition([x, y]); } catch (_) { return; }
    var sx = Math.round(screen[0] * 10) / 10;
    var sy = Math.round(screen[1] * 10) / 10;
    var el = nodeEls[node.key];
    if (el) {
      el.style.left = sx + 'px';
      el.style.top = sy + 'px';
      el.style.transform = 'translate3d(-50%,-50%,0) scale(' + scale.toFixed(3) + ')';
    }
    var label = nodeLabelEls[node.key];
    if (label) {
      label.style.left = sx + 'px';
      label.style.top = (sy + node.size / 2 * scale + 5 * scale) + 'px';
      label.style.transform = 'translate3d(-50%,0,0) scale(' + scale.toFixed(3) + ')';
    }
  });
  Object.keys(containerEls).forEach(function(id){
    var el = containerEls[id];
    var rect = dataContainerScreenRect(id);
    if (!rect) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.setProperty('--eto-label-scale', scale.toFixed(3));
    el.style.left = rect.left.toFixed(1) + 'px';
    el.style.top = rect.top.toFixed(1) + 'px';
    el.style.width = Math.max(0, rect.right - rect.left).toFixed(1) + 'px';
    el.style.height = Math.max(0, rect.bottom - rect.top).toFixed(1) + 'px';
  });
  if (state.settings.showMiniMap) updateMinimap(pos);
}

function buildOverlays(layout){
  containerLayer.innerHTML = '';
  vectorLayer.innerHTML = '';
  labelsLayer.innerHTML = '';
  containerEls = {};
  nodeEls = {};
  nodeLabelEls = {};
  var sortedContainers = containers.map(function(container, index){ return { container: container, index: index }; })
    .sort(function(a, b){ return a.container.depth - b.container.depth || a.index - b.index; });
  sortedContainers.forEach(function(item){
    var container = item.container;
    var el = document.createElement('div');
    el.className = 'eto-container ' + container.kind + (container.collapsed ? ' collapsed' : '');
    el.setAttribute('data-container-id', container.id);
    el.style.setProperty('--eto-container-color', container.color);
    el.innerHTML = '<span class="eto-container-label">' + escHtml(container.title) + '</span>';
    containerLayer.appendChild(el);
    containerEls[container.id] = el;
  });
  activeNodes.forEach(function(node){
    var el = document.createElement('div');
    el.className = 'eto-cosmos-vector-node role-' + node.role + (node.kind === 'field' ? ' field' : '');
    var isCenter = node.kind === 'doc' && node.key === state.centerPath;
    var expanded = node.kind === 'doc' && !!state.expanded[node.key];
    var showBadge = node.kind === 'doc' && !isCenter && node.fields && node.fields.length > 0;
    if (isCenter) el.classList.add('center');
    if (expanded && !isCenter) el.classList.add('expanded');
    el.style.width = node.size + 'px';
    el.style.height = node.size + 'px';
    el.style.setProperty('--eto-node-color', node.color);
    el.style.color = node.color;
    el.innerHTML = (ROLE_ICONS[node.role] || SHARE_ICON) + (showBadge ? '<span class="eto-node-expand">' + (expanded ? '−' : '+') + '</span>' : '');
    vectorLayer.appendChild(el);
    nodeEls[node.key] = el;
    var label = document.createElement('div');
    label.className = 'eto-cosmos-label node' + (isCenter ? ' center' : '') + (node.kind === 'field' ? ' field' : '');
    label.textContent = node.title;
    label.style.setProperty('--eto-node-color', node.color);
    labelsLayer.appendChild(label);
    nodeLabelEls[node.key] = label;
  });
}

function destroyGraph(){
  cancelClickTimer();
  cancelHoverTimers();
  if (overlayFrame) {
    cancelAnimationFrame(overlayFrame);
    overlayFrame = 0;
  }
  if (graph) {
    try { graph.destroy(); } catch (_) {}
    graph = null;
  }
  hostEl.innerHTML = '';
  containerLayer.innerHTML = '';
  vectorLayer.innerHTML = '';
  labelsLayer.innerHTML = '';
  if (minimapSvg) minimapSvg.innerHTML = '';
  containerEls = {};
  containers = [];
  containerById = {};
  nodeEls = {};
  nodeLabelEls = {};
  state.containerBoundsSpace = {};
  state.hoverTitleId = null;
  state.pendingTitleClick = null;
  if (shellEl) shellEl.classList.remove('eto-title-hover');
  state.minimapMap = null;
}

function estimateLabelWidth(title){
  var width = 0;
  var str = String(title || '');
  for (var i = 0; i < str.length; i += 1) {
    width += str.charCodeAt(i) > 255 ? 11.6 : 6.8;
  }
  return Math.min(150, width) + 4;
}

function applyZoomBounds(){
  if (!graph) return;
  try {
    var behavior = graph.zoomInstance && graph.zoomInstance.behavior;
    if (behavior && behavior.scaleExtent) behavior.scaleExtent([MIN_ZOOM, MAX_ZOOM]);
  } catch (_) {}
}

function fitGraph(duration){
  if (!graph) return;
  try {
    var rootKey = state.centerPath;
    var pos = null;
    try { pos = graph.getPointPositions(); } catch (_) { pos = null; }
    var rootX = CENTER, rootY = CENTER;
    var rootIndex = activeIndexByKey[rootKey];
    if (pos && rootIndex !== undefined && pos[rootIndex * 2] !== undefined) {
      rootX = pos[rootIndex * 2];
      rootY = pos[rootIndex * 2 + 1];
    }
    var maxDX = 0, maxDY = 0, has = false;
    activeNodes.forEach(function(node, index){
      var x = null, y = null;
      if (pos && pos[index * 2] !== undefined) { x = pos[index * 2]; y = pos[index * 2 + 1]; }
      else if (lastLayoutPositions && lastLayoutPositions[node.key]) { x = lastLayoutPositions[node.key][0]; y = lastLayoutPositions[node.key][1]; }
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      has = true;
      maxDX = Math.max(maxDX, Math.abs(x - rootX));
      maxDY = Math.max(maxDY, Math.abs(y - rootY));
    });
    Object.keys(state.containerBoundsSpace || {}).forEach(function(id){
      var b = state.containerBoundsSpace[id];
      if (!b) return;
      has = true;
      maxDX = Math.max(maxDX, Math.abs(b.minX - rootX), Math.abs(b.maxX - rootX));
      maxDY = Math.max(maxDY, Math.abs(b.minY - rootY), Math.abs(b.maxY - rootY));
    });
    if (!has) return;
    maxDX = Math.max(maxDX, 120);
    maxDY = Math.max(maxDY, 90);
    var margin = CONTAINER_PAD_TOP + CONTAINER_GAP;
    graph.setZoomTransformByPointPositions([rootX - maxDX - margin, rootY - maxDY - margin, rootX + maxDX + margin, rootY + maxDY + margin], duration || 0, undefined, 0.08);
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

function showEmptyState(isEmpty, message, allowClear){
  if (!isEmpty) {
    emptyEl.classList.add('hidden');
    emptyEl.innerHTML = '';
    return;
  }
  emptyEl.innerHTML = '<div>' + escHtml(message || '没有可展示的数据文档') + '</div>'
    + (allowClear !== false && hasFilters() ? '<button type="button" data-action="clear-filters">清空筛选</button>' : '');
  emptyEl.classList.remove('hidden');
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
  shellEl.classList.toggle('hide-node-labels', !state.settings.showLabels);
  var showMiniMap = !!state.settings.showMiniMap;
  minimapEl.classList.toggle('hidden', !showMiniMap);
  if (showMiniMap && graph) {
    try { updateMinimap(graph.getPointPositions()); } catch (_) {}
  }
  if (graph) {
    try { graph.setConfig({ enableDrag: !!state.settings.enableDrag }); } catch (_) {}
  }
  scheduleOverlaySync();
}

function occurrenceEntityContainerId(occKey){ return 'eto-container:entity:' + occKey; }
function occurrenceFieldGroupId(occKey){ return 'eto-container:group:' + occKey + ':fields'; }
function fieldNodeKey(occKey, index){ return 'eto-field:' + occKey + ':' + index; }
function fieldGroupOpenFor(occKey){
  if (Object.prototype.hasOwnProperty.call(state.fieldGroupOpen, occKey)) return !!state.fieldGroupOpen[occKey];
  return occKey !== state.centerPath;
}
function isEntityExpandedOcc(occ){
  return occ.key === state.centerPath || !!state.expanded[occ.key];
}
function estimateFieldLabelWidth(title){
  var width = 0;
  var str = String(title || '');
  for (var i = 0; i < str.length; i += 1) {
    width += str.charCodeAt(i) > 255 ? 10.2 : 5.8;
  }
  return Math.min(100, width) + 4;
}
function dataNodeBlockWidth(node){
  if (node.kind === 'field') return Math.max(node.size, estimateFieldLabelWidth(node.title));
  return Math.max(node.size, estimateLabelWidth(node.title));
}
function dataNodeItemBlock(node){
  var w = dataNodeBlockWidth(node);
  var labelSpace = node.kind === 'field' ? FIELD_LABEL_SPACE : NODE_LABEL_SPACE;
  var block = { w: w, h: node.size + labelSpace, nodePositions: {}, boxes: {} };
  block.nodePositions[node.key] = [w / 2, node.size / 2];
  return block;
}
function dataShiftBlockInto(target, block, dx, dy){
  Object.keys(block.nodePositions).forEach(function(key){
    var p = block.nodePositions[key];
    target.nodePositions[key] = [p[0] + dx, p[1] + dy];
  });
  Object.keys(block.boxes).forEach(function(id){
    var b = block.boxes[id];
    target.boxes[id] = { left: b.left + dx, top: b.top + dy, right: b.right + dx, bottom: b.bottom + dy };
  });
}
function dataPackBlocks(blocks, limit, gap){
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
function dataComposeContainerBlock(container, headerBlock, childBlocks, limit){
  var rows = dataPackBlocks(childBlocks, limit, CONTAINER_GAP);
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
    dataShiftBlockInto(out, headerBlock, hx, CONTAINER_PAD_TOP);
  }
  var y = CONTAINER_PAD_TOP + (headerBlock ? headerH + CONTAINER_GAP : 0);
  rows.forEach(function(row){
    var x = CONTAINER_PAD_X + (contentW - row.w) / 2;
    row.items.forEach(function(block){
      dataShiftBlockInto(out, block, x, y);
      x += block.w + CONTAINER_GAP;
    });
    y += row.h + CONTAINER_GAP;
  });
  out.boxes[container.id] = { left: 0, top: 0, right: boxW, bottom: boxH };
  return out;
}
function dataCompactGroupBlock(container){
  var titleW = Math.max(estimateFieldLabelWidth(container.title), estimateLabelWidth(container.title));
  var w = Math.max(NODE_SIZE, titleW + 18);
  var out = { w: w, h: COMPACT_GROUP_H, nodePositions: {}, boxes: {} };
  out.boxes[container.id] = { left: 0, top: 0, right: w, bottom: COMPACT_GROUP_H };
  return out;
}
function addDataContainer(meta){
  var parent = meta.parentId ? containerById[meta.parentId] : null;
  var entry = {
    id: meta.id,
    kind: meta.kind,
    title: meta.title,
    color: meta.color,
    domainKey: meta.domainKey || '',
    nodeKey: meta.nodeKey || '',
    parentId: meta.parentId || null,
    depth: parent ? parent.depth + 1 : 0,
    collapsed: !!meta.collapsed,
    childContainerIds: [],
    nodeKeys: []
  };
  containers.push(entry);
  containerById[entry.id] = entry;
  if (parent) parent.childContainerIds.push(entry.id);
  return entry;
}
function buildDataOccurrenceBlock(occ){
  var node = activeNodeByKey[occ.key];
  if (!isEntityExpandedOcc(occ)) return dataNodeItemBlock(node);
  var doc = dataset.docByPath[occ.path] || occ;
  var id = occurrenceEntityContainerId(occ.key);
  var container = addDataContainer({
    id: id,
    kind: 'entity',
    title: ROLE_LABELS[doc.role] || doc.role || '数据',
    color: doc.color || ROLE_COLORS[doc.role] || '#4f46e5',
    domainKey: doc.domain || '',
    nodeKey: occ.key
  });
  var headerBlock = dataNodeItemBlock(node);
  var childBlocks = [];
  var fields = occ.fields || [];
  if (fields.length) {
    var gid = occurrenceFieldGroupId(occ.key);
    var open = fieldGroupOpenFor(occ.key);
    var group = addDataContainer({
      id: gid,
      kind: 'group',
      title: '字段 · ' + fields.length,
      color: ROLE_COLORS.field,
      domainKey: doc.domain || '',
      nodeKey: occ.key,
      parentId: id,
      collapsed: !open
    });
    if (!open) {
      childBlocks.push(dataCompactGroupBlock(group));
    } else {
      var fieldBlocks = [];
      fields.forEach(function(field, index){
        var fk = fieldNodeKey(occ.key, index);
        var fn = activeNodeByKey[fk];
        if (fn) fieldBlocks.push(dataNodeItemBlock(fn));
      });
      if (fieldBlocks.length) {
        var maxW = 0;
        fieldBlocks.forEach(function(block){ if (block.w > maxW) maxW = block.w; });
        var cols = Math.max(1, Math.ceil(Math.sqrt(fieldBlocks.length * 2.4)));
        var limit = Math.max(maxW, Math.min(GROUP_ROW_MAX, cols * maxW + (cols - 1) * CONTAINER_GAP));
        var fieldGroupBlock = dataComposeContainerBlock(group, null, fieldBlocks, limit);
        group.nodeKeys = Object.keys(fieldGroupBlock.nodePositions);
        childBlocks.push(fieldGroupBlock);
      } else {
        childBlocks.push(dataCompactGroupBlock(group));
      }
    }
  }
  var block = dataComposeContainerBlock(container, headerBlock, childBlocks, ENTITY_ROW_MAX);
  container.nodeKeys = Object.keys(block.nodePositions);
  return block;
}
function computeDataContainerLayout(docs){
  containers = [];
  containerById = {};
  var containerBounds = {};
  var positions = {};
  if (!docs.length) {
    state.containerBoundsSpace = {};
    return { positions: positions };
  }
  var blocksByKey = {};
  docs.forEach(function(occ){ blocksByKey[occ.key] = buildDataOccurrenceBlock(occ); });
  var byKey = {};
  docs.forEach(function(occ){ byKey[occ.key] = occ; });
  var root = byKey[state.centerPath] || docs[0];
  function blockRadius(key){
    var b = blocksByKey[key] || { w: NODE_SIZE, h: NODE_SIZE + NODE_LABEL_SPACE };
    return Math.hypot(b.w, b.h) / 2;
  }
  var positionsByKey = {};
  positionsByKey[root.key] = [0, 0];
  var otherKeys = docs.map(function(d){ return d.key; }).filter(function(key){ return key !== root.key; });
  otherKeys.sort(function(a, b){
    var da = byKey[a], db = byKey[b];
    return db.degree - da.degree || da.title.localeCompare(db.title) || (a < b ? -1 : a > b ? 1 : 0);
  });
  var maxOtherRadius = 48;
  otherKeys.forEach(function(key){ maxOtherRadius = Math.max(maxOtherRadius, blockRadius(key)); });
  var ringCount = otherKeys.length <= 8 ? (otherKeys.length ? 1 : 0) : Math.ceil(otherKeys.length / 8);
  var base = ringCount ? Math.floor(otherKeys.length / ringCount) : 0;
  var extra = ringCount ? otherKeys.length % ringCount : 0;
  var cursorIndex = 0;
  for (var ringIndex = 0; ringIndex < ringCount; ringIndex += 1) {
    var count = base + (ringIndex < extra ? 1 : 0);
    if (!count) continue;
    var dist = blockRadius(root.key) + maxOtherRadius + 160 + ringIndex * 180;
    for (var idx = 0; idx < count; idx += 1) {
      var key = otherKeys[cursorIndex];
      cursorIndex += 1;
      var angle = -Math.PI / 2 + (idx / count) * Math.PI * 2 + (ringIndex % 2 ? Math.PI / count : 0);
      positionsByKey[key] = [Math.cos(angle) * dist, Math.sin(angle) * dist];
    }
  }
  // prevent blocks from overlapping: root pinned, others pushed apart
  var gap = 64;
  var keys = docs.map(function(d){ return d.key; });
  for (var pass = 0; pass < 3000; pass += 1) {
    var moved = false;
    for (var i = 0; i < keys.length; i += 1) {
      for (var j = i + 1; j < keys.length; j += 1) {
        var ka = keys[i], kb = keys[j];
        var pa = positionsByKey[ka], pb = positionsByKey[kb];
        var ba = blocksByKey[ka], bb = blocksByKey[kb];
        if (!pa || !pb || !ba || !bb) continue;
        var dx = pb[0] - pa[0];
        var dy = pb[1] - pa[1];
        var ox = (ba.w + bb.w) / 2 + gap - Math.abs(dx);
        var oy = (ba.h + bb.h) / 2 + gap - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        var aRoot = ka === root.key, bRoot = kb === root.key;
        var shareA = aRoot ? 0 : (bRoot ? 1 : 0.5);
        var shareB = bRoot ? 0 : (aRoot ? 1 : 0.5);
        if (ox <= oy) {
          var dirX = dx >= 0 ? 1 : -1;
          if (Math.abs(dx) < 0.001) dirX = hashToUnit(ka + kb) > 0.5 ? 1 : -1;
          pa[0] -= dirX * ox * shareA; pb[0] += dirX * ox * shareB;
        } else {
          var dirY = dy >= 0 ? 1 : -1;
          if (Math.abs(dy) < 0.001) dirY = hashToUnit(ka + kb + 'y') > 0.5 ? 1 : -1;
          pa[1] -= dirY * oy * shareA; pb[1] += dirY * oy * shareB;
        }
        if (aRoot) positionsByKey[ka] = [0, 0];
        if (bRoot) positionsByKey[kb] = [0, 0];
      }
    }
    if (!moved) break;
  }
  // convert block-local layout coordinates (y down) to Cosmos space (y up)
  docs.forEach(function(occ){
    var block = blocksByKey[occ.key];
    var center = positionsByKey[occ.key] || [0, 0];
    var left = center[0] - block.w / 2;
    var top = center[1] - block.h / 2;
    Object.keys(block.nodePositions).forEach(function(key){
      var p = block.nodePositions[key];
      positions[key] = [CENTER + left + p[0], CENTER - (top + p[1])];
    });
    Object.keys(block.boxes).forEach(function(id){
      var b = block.boxes[id];
      containerBounds[id] = {
        minX: CENTER + left + b.left,
        maxX: CENTER + left + b.right,
        minY: CENTER - (top + b.bottom),
        maxY: CENTER - (top + b.top)
      };
    });
  });
  activeNodes.forEach(function(node){
    if (!positions[node.key]) positions[node.key] = [CENTER, CENTER];
  });
  state.containerBoundsSpace = containerBounds;
  return { positions: positions };
}

function buildGraph(filtered, fit, camera){
  activeDocs = filtered.docs;
  activeEdges = filtered.edges;
  activeNodes = [];
  activeNodeByKey = {};
  activeLinks = [];
  activeIndexByKey = {};
  adjacency = {};
  activeDocs.forEach(function(doc){
    activeNodeByKey[doc.key] = {
      key: doc.key,
      kind: 'doc',
      path: doc.path,
      parentKey: doc.parentKey,
      depth: doc.depth,
      hasNeighbors: !!doc.hasNeighbors,
      title: doc.title,
      domain: doc.domain,
      role: doc.role,
      roleLabel: doc.roleLabel,
      slug: doc.slug,
      description: doc.description,
      color: doc.color,
      size: NODE_SIZE,
      degree: doc.degree,
      fields: doc.fields || []
    };
    activeNodes.push(activeNodeByKey[doc.key]);
    adjacency[doc.key] = [];
  });
  activeDocs.forEach(function(doc){
    if (!isEntityExpandedOcc(doc) || !fieldGroupOpenFor(doc.key)) return;
    var fields = doc.fields || [];
    fields.forEach(function(field, index){
      var fk = fieldNodeKey(doc.key, index);
      var fnode = {
        key: fk,
        kind: 'field',
        path: doc.path,
        parentKey: doc.key,
        depth: doc.depth + 1,
        title: field.name,
        domain: doc.domain,
        role: 'field',
        roleLabel: '字段',
        slug: field.name,
        description: field.description || '',
        color: ROLE_COLORS.field,
        size: FIELD_SIZE,
        degree: 0,
        field: field,
        fieldIndex: index,
        docKey: doc.key,
        docTitle: doc.title,
        fieldType: field.type || '',
        fieldRequirement: field.requirement || (field.required ? '必填' : '可选')
      };
      activeNodeByKey[fk] = fnode;
      activeNodes.push(fnode);
      adjacency[fk] = [];
    });
  });
  activeNodes.forEach(function(node, index){
    activeIndexByKey[node.key] = index;
    if (!adjacency[node.key]) adjacency[node.key] = [];
  });
  activeEdges.forEach(function(edge){
    var ti = activeIndexByKey[edge.toKey];
    if (ti === undefined) return;
    var sourceKey = edge.fromKey;
    var fromNode = activeNodeByKey[edge.fromKey];
    if (edge.field && fromNode) {
      var fields = fromNode.fields || [];
      for (var fi = 0; fi < fields.length; fi += 1) {
        if (fields[fi].name !== edge.field) continue;
        var fk = fieldNodeKey(edge.fromKey, fi);
        if (activeIndexByKey[fk] !== undefined) { sourceKey = fk; break; }
      }
    }
    var si = activeIndexByKey[sourceKey];
    if (si === undefined) return;
    activeLinks.push({
      from: edge.fromKey,
      fromNode: sourceKey,
      to: edge.toKey,
      fromPath: edge.fromPath,
      toPath: edge.toPath,
      type: edge.type,
      field: edge.field,
      description: edge.description,
      key: edge.key,
      label: edge.label,
      source: si,
      target: ti,
      fromColor: dataset.docByPath[edge.fromPath] ? dataset.docByPath[edge.fromPath].color : '#8fa1b7'
    });
    if (adjacency[edge.fromKey] && adjacency[edge.fromKey].indexOf(edge.toKey) < 0) adjacency[edge.fromKey].push(edge.toKey);
    if (adjacency[edge.toKey] && adjacency[edge.toKey].indexOf(edge.fromKey) < 0) adjacency[edge.toKey].push(edge.fromKey);
    if (sourceKey !== edge.fromKey && adjacency[sourceKey] && adjacency[sourceKey].indexOf(edge.toKey) < 0) adjacency[sourceKey].push(edge.toKey);
  });
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  hideHoverCard();
  if (!activeDocs.length) {
    if (!dataset.docByPath[state.centerPath]) {
      showEmptyState(true, '找不到当前数据文档', false);
    } else {
      showEmptyState(true, '暂无可展示的数据文档', false);
    }
    return;
  }
  showEmptyState(false);
  var layout = computeDataContainerLayout(activeDocs);
  lastLayoutPositions = layout.positions;
  var positions = new Float32Array(activeNodes.length * 2);
  activeNodes.forEach(function(node, index){
    var p = layout.positions[node.key] || [CENTER, CENTER];
    positions[index * 2] = p[0];
    positions[index * 2 + 1] = p[1];
  });
  var pointColors = new Float32Array(activeNodes.length * 4);
  var pointSizes = new Float32Array(activeNodes.length);
  activeNodes.forEach(function(node, index){
    pointColors[index * 4 + 3] = 0;
    pointSizes[index] = node.size;
  });
  var linkPairs = new Float32Array(activeLinks.length * 2);
  baseLinkColors = new Float32Array(activeLinks.length * 4);
  baseLinkWidths = new Float32Array(activeLinks.length);
  activeLinks.forEach(function(link, index){
    linkPairs[index * 2] = link.source;
    linkPairs[index * 2 + 1] = link.target;
    var fromDoc = dataset.docByPath[link.fromPath];
    var rgb = ensureVisibleOnLight.apply(null, hexToRgb(fromDoc ? fromDoc.color : '#8fa1b7'));
    baseLinkColors[index * 4] = rgb[0] * 0.45 + 0.55 * 0.58;
    baseLinkColors[index * 4 + 1] = rgb[1] * 0.45 + 0.55 * 0.64;
    baseLinkColors[index * 4 + 2] = rgb[2] * 0.45 + 0.55 * 0.72;
    baseLinkColors[index * 4 + 3] = BASE_LINK_OPACITY;
    baseLinkWidths[index] = BASE_LINK_WIDTH;
  });
  var arrows = [];
  for (var i = 0; i < activeLinks.length; i += 1) arrows.push(true);
  try {
    graph = new window.Cosmos.Graph(hostEl, {
      backgroundColor: 'rgba(0,0,0,0)',
      spaceSize: SPACE,
      enableSimulation: false,
      fitViewOnInit: false,
      rescalePositions: false,
      simulationFriction: 0.88,
      simulationGravity: 0.08,
      simulationRepulsion: 2.4,
      simulationDecay: 7000,
      simulationLinkSpring: 0.38,
      simulationLinkDistance: 48,
      simulationCluster: 0,
      simulationCenter: 0.04,
      simulationRepulsionTheta: 0.9,
      useClassicQuadtree: true,
      pointDefaultColor: '#6366f1',
      pointDefaultSize: 16,
      pointSizeScale: 1,
      pointOpacity: 0.98,
      pointGreyoutOpacity: 0.15,
      linkDefaultColor: '#8fa1b7',
      linkDefaultWidth: BASE_LINK_WIDTH,
      linkWidthScale: 1,
      linkOpacity: BASE_LINK_OPACITY,
      linkGreyoutOpacity: 0.035,
      linkDefaultArrows: true,
      linkArrowsSizeScale: 1.15,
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
        updatePointerFromEvent(ev);
        if (Date.now() < state.ignoreCanvasClickUntil) return;
        var node = activeNodes[index];
        if (!node) return;
        if (node.kind === 'field') {
          cancelClickTimer();
          state.hoveredNodeKey = null;
          state.hoveredLinkIndex = null;
          state.suppressHoverUntilMove = true;
          hideHoverCard();
          applyFocusVisuals();
          scheduleOverlaySync();
          return;
        }
        var key = node.key;
        if (clickTimer && pendingClickKey === key) {
          cancelClickTimer();
          clearLock();
          setCenter(node.path, true);
          return;
        }
        cancelClickTimer();
        pendingClickKey = key;
        clickTimer = setTimeout(function(){
          clickTimer = null;
          pendingClickKey = null;
          handleNodeSingleClick(key);
        }, 220);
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
      onBackgroundClick: function(ev){
        cancelClickTimer();
        updatePointerFromEvent(ev);
        if (Date.now() < state.ignoreCanvasClickUntil) return;
        cancelHoverTimers();
        state.hoveredNodeKey = null;
        state.hoveredLinkIndex = null;
        hideHoverCard();
        applyFocusVisuals();
        scheduleOverlaySync();
      },
      onZoom: function(){ scheduleOverlaySync(); },
      onZoomEnd: function(){ scheduleOverlaySync(); },
      onDrag: function(){ scheduleOverlaySync(); },
      onDragEnd: function(){ scheduleOverlaySync(); },
      onSimulationTick: function(){ scheduleOverlaySync(); },
      onSimulationEnd: function(){ scheduleOverlaySync(); }
    });
  } catch (error) {
    graph = null;
    hostEl.innerHTML = '';
    vectorLayer.innerHTML = '';
    labelsLayer.innerHTML = '';
    if (window.console && console.error) console.error('渲染拓扑图失败', error);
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
  } catch (error) {
    destroyGraph();
    if (window.console && console.error) console.error('渲染拓扑图失败', error);
    return;
  }
  buildOverlays(layout);
  applyDisplaySettings();
  if (fit) fitGraph(0);
  else if (camera) centerOnContainer(camera.containerId, camera.nodeKey, camera.zoom, 0);
  applyFocusVisuals();
  syncOverlays();
  setTimeout(scheduleOverlaySync, 60);
}
function refreshGraph(fit, focus){
  var camera = null;
  if (focus) {
    var zoom = null;
    if (graph) { try { zoom = graph.getZoomLevel(); } catch (_) {} }
    camera = { zoom: zoom, containerId: focus.containerId || null, nodeKey: focus.nodeKey || null };
  }
  destroyGraph();
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  clearDataTitleHover();
  var visible = buildVisibleGraph();
  updateStats(visible);
  buildGraph(visible, !!fit && !camera, camera);
  if (state.settings.showMiniMap && graph) {
    try { updateMinimap(graph.getPointPositions()); } catch (_) {}
  }
}

function handleNodeSingleClick(key){
  if (activeIndexByKey[key] === undefined) return;
  var node = activeNodeByKey[key];
  if (node && node.kind === 'field') return;
  cancelHoverTimers();
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  state.suppressHoverUntilMove = true;
  hideHoverCard();
  if (key === state.centerPath) {
    state.fieldGroupOpen[key] = !fieldGroupOpenFor(key);
  } else if (state.expanded[key]) {
    delete state.expanded[key];
  } else {
    state.expanded[key] = true;
  }
  refreshGraph(false, { containerId: occurrenceEntityContainerId(key), nodeKey: key });
}
function toggleDataContainerTitle(containerId){
  var container = containerById[containerId];
  if (!container) return;
  cancelClickTimer();
  cancelHoverTimers();
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  state.suppressHoverUntilMove = true;
  hideHoverCard();
  var key = container.nodeKey;
  var focus = { containerId: containerId, nodeKey: key || null };
  if (container.kind === 'group' && key) {
    state.fieldGroupOpen[key] = !fieldGroupOpenFor(key);
    refreshGraph(false, focus);
    return;
  }
  if (container.kind === 'entity' && key) {
    if (key === state.centerPath) {
      state.fieldGroupOpen[key] = !fieldGroupOpenFor(key);
    } else if (state.expanded[key]) {
      delete state.expanded[key];
    } else {
      state.expanded[key] = true;
    }
    refreshGraph(false, focus);
  }
}
function fieldNodeAtScreen(sx, sy){
  if (!graph) return null;
  var pos;
  try { pos = graph.getPointPositions(); } catch (_) { return null; }
  var scale = dataNodeScale();
  for (var i = 0; i < activeNodes.length; i += 1) {
    var node = activeNodes[i];
    if (node.kind !== 'field') continue;
    var x = pos[i * 2], y = pos[i * 2 + 1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    var screen;
    try { screen = graph.spaceToScreenPosition([x, y]); } catch (_) { continue; }
    var radius = node.size / 2 * scale + 4;
    var dx = sx - screen[0], dy = sy - screen[1];
    if (dx * dx + dy * dy <= radius * radius) return node;
  }
  return null;
}
function onDataHostMouseDown(ev){
  if (ev.button !== 0 || !graph || !shellEl) return;
  var rect = shellEl.getBoundingClientRect();
  var sx = ev.clientX - rect.left;
  var sy = ev.clientY - rect.top;
  var title = containerTitleAtScreen(sx, sy);
  if (title) {
    ev.preventDefault();
    ev.stopPropagation();
    state.pendingTitleClick = title.id;
    state.ignoreCanvasClickUntil = Date.now() + 400;
    return;
  }
  if (fieldNodeAtScreen(sx, sy)) {
    ev.preventDefault();
    ev.stopPropagation();
    state.ignoreCanvasClickUntil = Date.now() + 200;
  }
}

function setCenter(path, syncOuter){
  if (!dataset.docByPath[path]) return;
  cancelClickTimer();
  cancelHoverTimers();
  clearDataTitleHover();
  state.centerPath = path;
  state.expanded = {};
  state.expanded[path] = true;
  state.fieldGroupOpen = {};
  state.lockedNodeKey = null;
  state.lockedLinkIndex = null;
  state.hoveredNodeKey = null;
  state.hoveredLinkIndex = null;
  state.suppressHoverUntilMove = true;
  hideHoverCard();
  delete state.hiddenDocs[path];
  if (syncOuter) postCenter(path);
  renderFacets();
  refreshGraph(true);
}

function setSidebarCollapsed(collapsed){
  state.sidebarCollapsed = !!collapsed;
  var app = byId('app');
  var expandBtn = byId('sidebar-expand');
  if (app) app.classList.toggle('sidebar-collapsed', state.sidebarCollapsed);
  if (expandBtn) expandBtn.classList.toggle('hidden', !state.sidebarCollapsed);
  scheduleOverlaySync();
  setTimeout(function(){
    if (graph) refreshGraph(true);
    else scheduleOverlaySync();
  }, 50);
}

function postCenter(path){
  try {
    if (window.opencode && typeof window.opencode.postMessage === 'function') {
      window.opencode.postMessage({ type: 'data-center', path: path });
    }
  } catch (_) {}
}

function initialize(){
  shellEl = byId('graph-shell');
  hostEl = byId('graph-host');
  containerLayer = byId('container-layer');
  vectorLayer = byId('vector-layer');
  labelsLayer = byId('labels-layer');
  minimapEl = byId('minimap');
  minimapSvg = byId('minimap-svg');
  hoverCardEl = byId('hover-card');
  emptyEl = byId('empty');
  issuesEl = byId('issues');
  facetsEl = byId('facet-sections');
  displayEl = byId('display-settings');
  statsDocsEl = byId('stat-docs');
  statsDocsTotalEl = byId('stat-docs-total');
  statsRelationsEl = byId('stat-relations');
  statsRelationsTotalEl = byId('stat-relations-total');

  renderIssues();
  renderFacets();
  renderDisplayPanel();

  facetsEl.addEventListener('click', function(ev){
    var target = ev.target;
    var actionEl = target.closest ? target.closest('[data-action="clear-relations"]') : null;
    if (actionEl) {
      state.filters.relations = [];
      applyFilterChange();
      return;
    }
    var row = target.closest ? target.closest('[data-facet]') : null;
    if (!row) return;
    var kind = row.getAttribute('data-facet');
    var index = Number(row.getAttribute('data-index'));
    var list = kind === 'docs' ? facets.docs : facets.relations;
    var item = list[index];
    if (!item) return;
    if (kind === 'docs') {
      if (item.value === state.centerPath) return;
      if (state.hiddenDocs[item.value]) delete state.hiddenDocs[item.value];
      else state.hiddenDocs[item.value] = true;
      applyFilterChange();
      return;
    }
    if (kind === 'relations') state.filters.relations = toggleValue(state.filters.relations, item.value);
    applyFilterChange();
  });

  displayEl.addEventListener('click', function(ev){
    var target = ev.target;
    var toggleEl = target.closest ? target.closest('[data-toggle]') : null;
    if (!toggleEl || toggleEl.disabled) return;
    var key = toggleEl.getAttribute('data-toggle');
    state.settings[key] = !state.settings[key];
    renderDisplayPanel();
    applyDisplaySettings();
  });

  emptyEl.addEventListener('click', function(ev){
    var target = ev.target;
    if (target.closest && target.closest('[data-action="clear-filters"]')) clearAllFilters();
  });

  byId('btn-fit').addEventListener('click', function(){ fitGraph(260); });
  byId('btn-drag-mode').addEventListener('click', function(){
    state.settings.enableDrag = !state.settings.enableDrag;
    applyDisplaySettings();
  });
  byId('zoom-in').addEventListener('click', function(){
    if (!graph) return;
    try { graph.setZoomLevel(clamp(graph.getZoomLevel() * 1.25, MIN_ZOOM, MAX_ZOOM), 160); } catch (_) {}
  });
  byId('zoom-out').addEventListener('click', function(){
    if (!graph) return;
    try { graph.setZoomLevel(clamp(graph.getZoomLevel() * 0.8, MIN_ZOOM, MAX_ZOOM), 160); } catch (_) {}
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
  hostEl.addEventListener('mousedown', onDataHostMouseDown, true);
  hostEl.addEventListener('mousemove', function(ev){
    updatePointerFromEvent(ev);
    updateDataTitleHover(ev);
  });
  hostEl.addEventListener('mouseleave', function(){
    clearDataTitleHover();
  });
  shellEl.addEventListener('mouseleave', function(){
    clearDataTitleHover();
    if (state.hoveredNodeKey === null && state.hoveredLinkIndex === null) return;
    cancelHoverTimers();
    state.hoveredNodeKey = null;
    state.hoveredLinkIndex = null;
    hideHoverCard();
    applyFocusVisuals();
    scheduleOverlaySync();
  });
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
  window.addEventListener('resize', function(){ scheduleOverlaySync(); });
  byId('sidebar-collapse').addEventListener('click', function(){ setSidebarCollapsed(true); });
  byId('sidebar-expand').addEventListener('click', function(){ setSidebarCollapsed(false); });
  document.addEventListener('keydown', function(ev){
    if (ev.key !== 'Escape') return;
    cancelClickTimer();
    clearTransientHover();
  });
  window.addEventListener('mousemove', function(ev){
    updatePointerFromEvent(ev);
    if (state.suppressHoverUntilMove) state.suppressHoverUntilMove = false;
  });
  window.addEventListener('mouseup', function(ev){
    if (!state.pendingTitleClick) return;
    var id = state.pendingTitleClick;
    state.pendingTitleClick = null;
    state.ignoreCanvasClickUntil = Date.now() + 320;
    toggleDataContainerTitle(id);
  });

  var initialVisible = buildVisibleGraph();
  updateStats(initialVisible);
  buildGraph(initialVisible, true);
}

initialize();
})();
</script>
</body>
</html>`;
}

module.exports = {
    buildDataErHtml,
};
