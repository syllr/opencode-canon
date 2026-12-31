// Contract entry + CodeGraph topology graph -> self-contained HTML preview (embedded by the contracts panel).
const docRender = require("./doc-render");
const contractSchema = require("./contract-schema");

const esc = docRender.esc;

function jsonScript(value) {
    return JSON.stringify(value === undefined ? null : value).replace(/</g, "\\u003c");
}

function quoteBlock(pointer, label, inner, extraClass) {
    return `<div class="qblock${extraClass ? " " + extraClass : ""}" data-quote-block data-pointer="${esc(pointer)}" data-block-key="${esc(pointer)}" data-block-label="${esc(label)}">${inner}</div>`;
}

function flattenError(value, prefix, out) {
    if (value === null || value === undefined) return;
    if (typeof value !== "object") {
        out.push({ key: prefix, value: String(value) });
        return;
    }
    for (const key of Object.keys(value)) flattenError(value[key], prefix ? prefix + "." + key : key, out);
}

function entryKindHeading(kind) {
    if (kind === "outbound") return "调用拓扑 · Outbound（调用方向外展开到出口）";
    if (kind === "job") return "调用拓扑 · Job（定时触发向下展开）";
    return "调用拓扑 · Inbound（入口向下展开）";
}

function errorHeading(kind) {
    if (kind === "outbound") return "调用错误处理（retry.error）";
    if (kind === "job") return "任务错误处理（response.error）";
    return "对外错误响应（response.error）";
}

function renderGraph(graph, graphLoading, graphError, kind) {
    const heading = entryKindHeading(kind);
    if (graphError) {
        return (
            quoteBlock("topology", "调用拓扑", `<div class="field-label">${esc(heading)}</div>`) +
            `<div class="warning">${esc(graphError)}</div>`
        );
    }
    if (!graph) {
        return (
            quoteBlock("topology", "调用拓扑", `<div class="field-label">${esc(heading)}</div>`) +
            `<div class="muted">${graphLoading ? "计算调用拓扑…" : "准备调用拓扑…"}</div>`
        );
    }
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    const layerById = new Map(graph.nodes.map((node) => [node.id, node.displayLayer]));
    const backCount = graph.edges.filter((edge) => layerById.has(edge.from) && layerById.has(edge.to) && layerById.get(edge.to) <= layerById.get(edge.from)).length;
    const headInner =
        `<div class="graph-head"><span class="graph-title">${esc(heading)}</span>` +
        `<span class="muted">${esc(String(graph.nodeCount) + " 个节点 · " + String(graph.edgeCount) + " 条边")}</span>` +
        (graph.truncated ? `<span class="badge warn">已截断</span>` : "") +
        (backCount ? `<span class="back-legend">虚线 = 环/回边</span>` : "") +
        `<span class="muted graph-hint">单击节点选中后可引用，双击打开源码</span></div>`;
    const head = quoteBlock("topology", "调用拓扑", headInner);
    if (!graph.nodes.length) return head + `<div class="muted">没有找到调用关系。</div>`;

    const nodeW = Number(graph.nodeW) || 220;
    const nodeH = Number(graph.nodeH) || 54;
    const shapes = [];
    for (const edge of graph.edges) {
        const from = byId.get(edge.from);
        const to = byId.get(edge.to);
        if (!from || !to) continue;
        const back = (to.displayLayer || 0) <= (from.displayLayer || 0);
        const dataAttrs = `data-from="${esc(edge.from)}" data-to="${esc(edge.to)}"`;
        if (!back) {
            const sx = from.x + nodeW / 2;
            const sy = from.y + nodeH;
            const tx = to.x + nodeW / 2;
            const ty = to.y;
            const bend = Math.max(20, (ty - sy) * 0.5);
            const d = `M ${sx} ${sy} C ${sx} ${sy + bend} ${tx} ${ty - bend} ${tx} ${ty}`;
            shapes.push(`<path class="edge" ${dataAttrs} d="${esc(d)}" />`);
            shapes.push(`<polygon class="arrow" ${dataAttrs} points="${tx},${ty} ${tx - 4},${ty - 9} ${tx + 4},${ty - 9}" />`);
            continue;
        }
        const ax = from.x + nodeW / 2;
        const ay = from.y + nodeH / 2;
        const bx = to.x + nodeW / 2;
        const by = to.y + nodeH / 2;
        const dx = bx - ax;
        const dy = by - ay;
        if (!dx && !dy) continue;
        const hw = nodeW / 2;
        const hh = nodeH / 2;
        const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
        const start = [ax + dx * t, ay + dy * t];
        const finish = [bx - dx * t, by - dy * t];
        shapes.push(`<line class="edge back" ${dataAttrs} x1="${start[0]}" y1="${start[1]}" x2="${finish[0]}" y2="${finish[1]}" />`);
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const basePoint = [finish[0] - ux * 7, finish[1] - uy * 7];
        shapes.push(
            `<polygon class="arrow back" ${dataAttrs} points="${finish[0]},${finish[1]} ${basePoint[0] - uy * 3.5},${basePoint[1] + ux * 3.5} ${basePoint[0] + uy * 3.5},${basePoint[1] - ux * 3.5}" />`,
        );
    }
    const nodeHtml = graph.nodes
        .map((node) => {
            const isEntry = node.id === graph.entryNodeId;
            const classes = ["node"];
            if (isEntry) classes.push("entry");
            if (node.contractKind) classes.push(node.contractKind);
            const meta = (node.contractKind ? node.contractKind + " · " : "") + (node.filePath ? node.filePath.split("/").pop() + ":" + node.startLine : "");
            const title = (node.filePath || "") + ":" + node.startLine + (node.contractKind ? " · " + node.contractKind : "");
            return (
                `<div class="${classes.join(" ")}" style="left:${node.x}px;top:${node.y}px;width:${nodeW}px;height:${nodeH}px" ` +
                `data-node-id="${esc(node.id)}" data-file="${esc(node.filePath || "")}" data-line="${esc(node.startLine || 0)}" ` +
                `data-name="${esc(node.name || "")}" data-kind="${esc(node.contractKind || "")}" tabindex="0" role="button" title="${esc(title)}">` +
                `<div class="node-name">${esc(node.name || "(anonymous)")}${node.loop ? `<span class="loop">↺</span>` : ""}</div>` +
                `<div class="node-meta">${esc(meta || "—")}</div></div>`
            );
        })
        .join("");
    return (
        head +
        `<div class="graph-scroll"><div class="graph-canvas" style="width:${graph.width}px;height:${graph.height}px">` +
        `<svg class="graph-svg" width="${graph.width}" height="${graph.height}" viewBox="0 0 ${graph.width} ${graph.height}">${shapes.join("")}</svg>` +
        nodeHtml +
        `<button type="button" class="node-quote-btn" hidden>引用</button>` +
        `</div></div>`
    );
}

function contractCss() {
    return `
body{padding:14px 16px 28px}
.title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.title-row h1{margin:0;font-size:15px;line-height:1.4;word-break:break-word}.badge.job{background:#dcfce7;color:var(--good)}
.meta{margin-top:4px}
.qblock{padding:3px 0}
.method-name{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:16px;font-weight:600;color:var(--text);word-break:break-word}
.field-label{font-size:14px;font-weight:600;color:var(--text);margin:12px 0 4px}
.qblock[data-pointer="params"] .field-label,.qblock[data-pointer="returns"] .field-label{margin-top:6px}
.sig{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.55;background:var(--code);border:1px solid var(--border);border-radius:6px;padding:7px 9px;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--text)}
.source-line{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--muted);padding:6px 0;cursor:pointer;word-break:break-all}
.source-line:hover{color:var(--accent)}
.error-key{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--muted);margin-top:6px}
.error-val{font-size:12px;color:var(--text);white-space:pre-wrap;word-break:break-word}
.graph-head{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin:4px 0 8px}
.graph-title{font-size:12px;font-weight:600;color:var(--text)}
.back-legend{font-size:10px;color:var(--warn);font-weight:600}
.graph-hint{font-size:10px}
.graph-scroll{border:1px solid var(--border);border-radius:8px;background:var(--bg);overflow:auto;max-height:62vh}
.graph-canvas{position:relative}
.graph-svg{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}
.edge{fill:none;stroke:var(--muted);stroke-width:1.25}
.edge.back{stroke:var(--warn);stroke-dasharray:4 3}
.edge.active{stroke:var(--accent);stroke-width:1.8}
.edge.back.active{stroke:var(--warn)}
.arrow{fill:var(--muted)}
.arrow.back{fill:var(--warn)}
.arrow.active{fill:var(--accent)}
.arrow.back.active{fill:var(--warn)}
.graph-canvas.has-selection .edge:not(.active),.graph-canvas.has-selection .arrow:not(.active){opacity:.25}
.graph-canvas.has-selection .node:not(.selected){opacity:.8}
.node{position:absolute;z-index:2;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:1px;padding:5px 8px;border-radius:6px;background:var(--panel);border:1px solid var(--border);box-shadow:0 1px 2px rgba(15,23,42,.05);cursor:pointer;user-select:none;overflow:hidden}
.node:hover{border-color:var(--accent)}
.node.entry{border-color:var(--accent);border-width:1.5px;background:var(--soft)}
.node.outbound{border-color:var(--warn);border-width:1.25px}
.node.inbound{border-color:var(--accent);border-width:1.25px}
.node.job{border-color:var(--good);border-width:1.25px}
.node.entry.job{background:var(--panel);border-color:var(--good);border-width:1.5px}
.node.selected{box-shadow:0 0 0 2px color-mix(in srgb,var(--accent) 32%,transparent);border-color:var(--accent)}
.node-name{font-size:11px;font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.node-meta{font-size:10px;color:var(--muted);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.node .loop{color:var(--warn);margin-left:4px}
.node-quote-btn{position:absolute;z-index:6;height:24px;padding:0 9px;border:1px solid var(--border);border-radius:6px;background:var(--panel);color:var(--text);font:12px/22px -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(15,23,42,.16);white-space:nowrap}
.node-quote-btn:hover{background:var(--soft);border-color:var(--accent);color:var(--accent)}
`;
}

function scriptHtml(meta) {
    return `<script>
(function(){
  var META = ${jsonScript(meta)};
  var bar = null;
  var pending = null;
  function closest(node, selector){
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return el && el.closest ? el.closest(selector) : null;
  }
  function post(payload){
    if (!(window.opencode && typeof window.opencode.postMessage === "function")) return false;
    try { window.opencode.postMessage(payload); return true; } catch (_) { return false; }
  }
  function selectionRect(selObj){
    try {
      var range = selObj.getRangeAt(0);
      var rects = Array.prototype.slice.call(range.getClientRects()).filter(function(r){ return r.width > 0 && r.height > 0; });
      if (rects.length) {
        var left = Math.min.apply(null, rects.map(function(r){ return r.left; }));
        var right = Math.max.apply(null, rects.map(function(r){ return r.right; }));
        var top = Math.min.apply(null, rects.map(function(r){ return r.top; }));
        var bottom = Math.max.apply(null, rects.map(function(r){ return r.bottom; }));
        return { left: left, right: right, top: top, bottom: bottom, width: right - left, height: bottom - top };
      }
      var r = range.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    } catch(_) { return { left: 8, right: 8, top: 8, bottom: 8, width: 0, height: 0 }; }
  }
  function clearSelection(){
    try { if (window.getSelection) window.getSelection().removeAllRanges(); } catch(_) {}
  }
  function hideBar(){ if (bar) bar.classList.remove("show"); pending = null; }
  function ensureBar(){
    if (bar) return bar;
    bar = document.createElement("div");
    bar.className = "quote-bar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "引用所选内容");
    bar.innerHTML = '<button type="button" class="quote-bar-btn" title="引用" aria-label="引用"><span>引用</span></button>';
    var btn = bar.querySelector(".quote-bar-btn");
    btn.addEventListener("mousedown", function(ev){ ev.preventDefault(); ev.stopPropagation(); });
    btn.addEventListener("click", function(ev){
      ev.preventDefault(); ev.stopPropagation();
      var item = pending;
      if (!item) return;
      if (post(item.payload)) {
        hideBar();
        clearSelection();
      }
    });
    document.body.appendChild(bar);
    return bar;
  }
  function placeBar(rect){
    var height = bar.offsetHeight || 0;
    var width = bar.offsetWidth || 0;
    var below = rect.bottom + 8;
    var top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - 8 - height);
    var left = Math.min(Math.max(8, (rect.left + rect.right) / 2 - width / 2), Math.max(8, window.innerWidth - width - 8));
    bar.style.left = left + "px";
    bar.style.top = top + "px";
  }
  function showBar(rect, payload){
    ensureBar();
    pending = { payload: payload, rect: rect };
    bar.classList.add("show");
    placeBar(rect);
  }
  function blockPayload(el, text){
    var pointer = el ? (el.getAttribute("data-pointer") || "header") : "header";
    var base = META.filePath ? META.filePath + ":" + META.startLine : META.title;
    var blockLabel = el ? (el.getAttribute("data-block-label") || "") : "";
    var label = (META.methodName || META.title) + (blockLabel ? " · " + blockLabel : "");
    return { type: "contract-quote", text: text, pointer: pointer, label: label, source: base + "#" + pointer };
  }
  function payloadForSelection(selObj){
    var range = selObj.getRangeAt(0);
    var text = String(selObj).trim();
    if (!text) return null;
    var anchorEl = range.startContainer && range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer && range.startContainer.parentElement;
    var focusEl = range.endContainer && range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer && range.endContainer.parentElement;
    var block = closest(anchorEl, "[data-quote-block]") || closest(focusEl, "[data-quote-block]") || document.querySelector("[data-quote-block]");
    return blockPayload(block, text);
  }
  function handleSelection(ev){
    if (closest(ev && ev.target, ".quote-bar,input,textarea,button,a,select,.node")) return;
    var selObj = window.getSelection ? window.getSelection() : null;
    var text = selObj ? String(selObj).trim() : "";
    if (!text || !selObj || !selObj.rangeCount) { hideBar(); return; }
    var payload = payloadForSelection(selObj);
    if (!payload) return;
    showBar(selectionRect(selObj), payload);
  }
  document.addEventListener("mouseup", function(ev){ handleSelection(ev); });
  document.addEventListener("keyup", function(ev){
    if (ev.key === "Escape") { hideBar(); return; }
    if (ev.shiftKey || ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown") handleSelection(ev);
  });
  document.addEventListener("mousedown", function(ev){
    if (closest(ev.target, ".quote-bar")) return;
    hideBar();
  }, true);
  document.addEventListener("scroll", function(ev){
    if (closest(ev.target, ".quote-bar")) return;
    hideBar();
  }, true);
  document.addEventListener("selectionchange", function(){
    try { if (!String(window.getSelection ? window.getSelection() : "").trim()) hideBar(); } catch(_) {}
  });

  document.addEventListener("click", function(ev){
    if (String(window.getSelection ? window.getSelection() : "").trim()) return;
    var source = closest(ev.target, ".source-line");
    if (source) {
      var file = source.getAttribute("data-open-file") || "";
      if (file) post({ type: "contract-open", filePath: file, line: Number(source.getAttribute("data-open-line") || 0) });
    }
  });

  var canvas = document.querySelector(".graph-canvas");
  if (canvas) {
    var btn = canvas.querySelector(".node-quote-btn");
    var selected = null;
    function clearNodeSelection(){
      if (!selected) return;
      selected.classList.remove("selected");
      selected = null;
      canvas.classList.remove("has-selection");
      var active = canvas.querySelectorAll(".edge.active,.arrow.active");
      for (var i = 0; i < active.length; i += 1) active[i].classList.remove("active");
      if (btn) btn.hidden = true;
    }
    function selectNode(node){
      clearNodeSelection();
      selected = node;
      node.classList.add("selected");
      canvas.classList.add("has-selection");
      var id = node.getAttribute("data-node-id") || "";
      var edges = canvas.querySelectorAll("[data-from],[data-to]");
      for (var i = 0; i < edges.length; i += 1) {
        if (edges[i].getAttribute("data-from") === id || edges[i].getAttribute("data-to") === id) edges[i].classList.add("active");
      }
      if (btn) {
        var left = node.offsetLeft + node.offsetWidth - 52;
        var top = Math.max(4, node.offsetTop - 12);
        btn.style.left = Math.max(4, left) + "px";
        btn.style.top = top + "px";
        btn.hidden = false;
      }
    }
    canvas.addEventListener("click", function(ev){
      if (closest(ev.target, ".node-quote-btn")) return;
      var node = closest(ev.target, ".node");
      if (node) {
        if (window.getSelection) { try { window.getSelection().removeAllRanges(); } catch (_) {} }
        hideBar();
        selectNode(node);
        return;
      }
      clearNodeSelection();
    });
    canvas.addEventListener("dblclick", function(ev){
      var node = closest(ev.target, ".node");
      if (!node) return;
      var file = node.getAttribute("data-file") || "";
      if (!file) return;
      post({ type: "contract-open", filePath: file, line: Number(node.getAttribute("data-line") || 0) });
    });
    canvas.addEventListener("keydown", function(ev){
      var node = closest(ev.target, ".node");
      if (!node) return;
      if (ev.key === "Enter") {
        ev.preventDefault();
        var file = node.getAttribute("data-file") || "";
        if (file) post({ type: "contract-open", filePath: file, line: Number(node.getAttribute("data-line") || 0) });
      } else if (ev.key === " ") {
        ev.preventDefault();
        selectNode(node);
      }
    });
    if (btn) {
      btn.addEventListener("click", function(ev){
        ev.stopPropagation();
        if (!selected) return;
        var file = selected.getAttribute("data-file") || "";
        var line = Number(selected.getAttribute("data-line") || 0);
        var name = selected.getAttribute("data-name") || "";
        var base = file ? file + ":" + line : (META.filePath ? META.filePath + ":" + META.startLine : META.title);
        var source = base + "#" + name;
        var label = name || (file ? file.split("/").pop() + ":" + line : META.title);
        var text = name + (file ? " (" + file + ":" + line + ")" : "");
        if (post({ type: "contract-quote", text: text, pointer: "topology/node/" + (selected.getAttribute("data-node-id") || ""), label: label, source: source })) {
          clearNodeSelection();
          hideBar();
          clearSelection();
        }
      });
    }
    document.addEventListener("keydown", function(ev){
      if (ev.key === "Escape") clearNodeSelection();
    });
    document.addEventListener("click", function(ev){
      if (canvas.contains(ev.target)) return;
      clearNodeSelection();
    });
  }
})();
</script>`;
}

function buildContractHtml(opts) {
    const options = opts || {};
    const entry = options.entry || {};
    const node = entry.node || {};
    const kind = String(entry.kind || "");
    const kindClass = kind === "outbound" || kind === "job" || kind === "inbound" ? kind : "";
    const filePath = String(node.filePath || "");
    const startLine = Number(node.startLine || 0);
    const title = String(entry.title || entry.id || "");
    const signature = contractSchema.splitSignature(node.signature || "", node.returnType || "");
    const errors = [];
    if (entry.response) flattenError(entry.response.error || {}, "response.error", errors);
    if (entry.retry) flattenError(entry.retry.error || {}, "retry.error", errors);
    const metaParts = [];
    if (entry.component) metaParts.push("组件：" + entry.component);
    if (entry.module) metaParts.push("模块：" + entry.module);
    if (entry.id) metaParts.push("id：" + entry.id);
    if (entry.target) metaParts.push("target：" + entry.target);
    const sourceText =
        (node.kind ? String(node.kind) + " · " : "") +
        filePath +
        ":" +
        startLine +
        (node.visibility ? " · " + node.visibility : "") +
        (node.isExported ? " · exported" : "");
    const basename = filePath ? filePath.split("/").pop() : "";
    const label = basename ? basename + ":" + startLine : title || "契约";
    const htmlParts = [];
    htmlParts.push(
        `<div class="header">` +
            `<div class="title-row">${quoteBlock("title", "契约标题", `<h1>${esc(title)}</h1>`)}<span class="badge ${esc(kindClass)}">${esc(kind)}</span></div>` +
            (metaParts.length ? quoteBlock("meta", "契约元信息", `<div class="meta">${esc(metaParts.join(" · "))}</div>`) : "") +
            `</div>`,
    );
    htmlParts.push(quoteBlock("method", "方法名", `<div class="method-name">${esc(node.name || "(anonymous)")}</div>`));
    htmlParts.push(quoteBlock("params", "入参", `<div class="field-label">入参</div><pre class="sig">${esc(signature.params || "—")}</pre>`));
    htmlParts.push(quoteBlock("returns", "出参", `<div class="field-label">出参</div><pre class="sig">${esc(signature.returns || "—")}</pre>`));
    htmlParts.push(
        quoteBlock(
            "source",
            "源码位置",
            `<div class="source-line" data-open-file="${esc(filePath)}" data-open-line="${esc(startLine)}">${esc(sourceText || "—")}</div>`,
        ),
    );
    if (errors.length) {
        htmlParts.push(quoteBlock("errors", "错误处理", `<div class="field-label">${esc(errorHeading(kind))}</div>`));
        errors.forEach((row, index) => {
            htmlParts.push(
                quoteBlock(
                    `errors-${index}`,
                    row.key,
                    `<div class="error-key">${esc(row.key)}</div><div class="error-val">${esc(row.value)}</div>`,
                ),
            );
        });
    }
    htmlParts.push(renderGraph(options.graph || null, !!options.graphLoading, options.graphError || "", kind));
    const meta = {
        filePath,
        startLine,
        component: entry.component || "",
        module: entry.module || "",
        id: entry.id || "",
        methodName: node.name || "",
        title,
        label,
    };
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(node.name || title || "契约")}</title>
<style>${docRender.commonCss()}${contractCss()}</style>
</head>
<body data-doc-type="contract">
${htmlParts.join("")}
<div id="toast" class="toast"></div>
${scriptHtml(meta)}
</body>
</html>`;
}

module.exports = {
    buildContractHtml,
};
