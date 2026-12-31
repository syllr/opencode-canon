// Technical debt entry -> self-contained HTML preview (embedded by the debt tab).
const docRender = require("./doc-render");

const esc = docRender.esc;

function jsonScript(value) {
    return JSON.stringify(value === undefined ? null : value).replace(/</g, "\\u003c");
}

function quoteBlock(pointer, label, inner) {
    return `<div class="qblock" data-quote-block data-pointer="${esc(pointer)}" data-block-key="${esc(pointer)}" data-block-label="${esc(label)}">${inner}</div>`;
}

function severityClass(severity) {
    if (severity === "高") return "high";
    if (severity === "中") return "mid";
    if (severity === "低") return "low";
    return "";
}

function textValue(value, required) {
    if (value) return `<div class="field-val">${esc(value)}</div>`;
    return required
        ? `<div class="field-val missing">未填写（必填）</div>`
        : `<div class="field-val muted">未填写</div>`;
}

function field(pointer, label, value, required) {
    return quoteBlock(pointer, label, `<div class="field"><div class="field-label">${esc(label)}</div>${textValue(value, required)}</div>`);
}

function debtCss() {
    return `
body{padding:14px 16px 28px}
.title-row{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.title-row h1{margin:0;font-size:15px;line-height:1.4;word-break:break-word}
.badges{display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;flex-shrink:0}
.badge.high{background:#fee2e2;color:#b91c1c}
.badge.mid{background:#fef3c7;color:#92400e}
.badge.low{background:#dcfce7;color:#047857}
.meta-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px}
.source-line{margin-top:10px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--muted);cursor:pointer;word-break:break-all;text-decoration:underline;text-underline-offset:2px}
.source-line:hover{color:var(--accent)}
.field{margin:10px 0 0;padding:8px 10px;background:var(--panel);border:1px solid var(--border);border-radius:8px}
.field-label{font-size:12px;font-weight:600;color:var(--muted);margin-bottom:4px}
.field-val{font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
.field-val.missing{color:var(--warn);font-weight:600}
.issues{margin:10px 0 0;padding:8px 10px;border:1px solid color-mix(in srgb,var(--warn) 45%,var(--border));border-radius:8px;background:color-mix(in srgb,var(--warn) 8%,var(--panel))}
.issues-title{font-size:12px;font-weight:600;color:var(--warn);margin-bottom:3px}
.issues div.issue{font-size:12px;color:var(--warn);line-height:1.5}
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
    var suffix = pointer && pointer !== "header" ? "/" + pointer : "";
    return {
      type: "debt-quote",
      text: text,
      pointer: pointer,
      label: "技术债",
      source: META.docPath + "#/items/" + META.itemIndex + suffix
    };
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
    if (closest(ev && ev.target, ".quote-bar,input,textarea,button,a,select")) return;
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
      if (file) post({ type: "debt-open", filePath: file, line: Number(source.getAttribute("data-open-line") || 0) });
    }
  });
})();
</script>`;
}

function buildDebtHtml(opts) {
    const options = opts || {};
    const entry = options.entry || {};
    const docPath = String(entry.docPath || "docs/TECH-DEBT.json");
    const itemIndex = Number.isInteger(entry.itemIndex) ? entry.itemIndex : 0;
    const title = String(entry.title || "未命名技术债");
    const fallbackPath =
        typeof entry.filePath === "string" && entry.filePath && entry.filePath !== "未关联代码" ? entry.filePath : "";
    const refs =
        Array.isArray(entry.codeRefs) && entry.codeRefs.length
            ? entry.codeRefs
            : fallbackPath
              ? [{ path: fallbackPath, line: Number(entry.line || 0) }]
              : [];
    const badges = [];
    if (entry.kind) badges.push(`<span class="badge">${esc(entry.kind)}</span>`);
    if (entry.severity) badges.push(`<span class="badge ${esc(severityClass(entry.severity))}">${esc(entry.severity)}</span>`);
    else badges.push(`<span class="badge warn">未分级</span>`);
    if (!entry.trigger) badges.push(`<span class="badge warn">未写触发条件</span>`);
    const refHtml = refs.length
        ? refs
              .map(
                  (ref) =>
                      `<div class="source-line" data-open-file="${esc(ref.path || "")}" data-open-line="${esc(ref.line || 0)}">${esc(String(ref.path || "") + (ref.line ? ":" + ref.line : ""))}</div>`,
              )
              .join("")
        : `<div class="field-val muted">未关联代码</div>`;
    const htmlParts = [];
    htmlParts.push(
        `<div class="header">` +
            `<div class="title-row">${quoteBlock("title", "标题", `<h1>${esc(title)}</h1>`)}<div class="badges">${badges.join("")}</div></div>` +
            `<div class="meta-row">` +
            quoteBlock("codeRefs", "关联代码", refHtml) +
            `</div></div>`,
    );
    if (entry.issues && entry.issues.length) {
        htmlParts.push(
            `<div class="issues"><div class="issues-title">标记问题（${entry.issues.length}）</div>` +
                entry.issues.map((issue) => `<div class="issue">${esc(issue)}</div>`).join("") +
                `</div>`,
        );
    }
    if (entry.id) htmlParts.push(field("id", "ID", entry.id, false));
    htmlParts.push(field("kind", "类型", entry.kind, true));
    htmlParts.push(field("severity", "级别", entry.severity, true));
    htmlParts.push(field("defect", "缺陷", entry.defect, true));
    htmlParts.push(field("reason", "原因", entry.reason, false));
    htmlParts.push(field("consequence", "后果", entry.consequence, true));
    htmlParts.push(field("trigger", "触发", entry.trigger, false));
    htmlParts.push(field("plan", "方案", entry.plan, false));
    const meta = {
        docPath,
        itemIndex,
        title,
    };
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<style>${docRender.commonCss()}${debtCss()}</style>
</head>
<body data-doc-type="debt">
${htmlParts.join("")}
${scriptHtml(meta)}
</body>
</html>`;
}

module.exports = {
    buildDebtHtml,
};
