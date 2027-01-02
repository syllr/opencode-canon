// GLOSSARY readable term cards -> self-contained HTML embed with cross-linked by-domain / by-term views.

const ALL_DOMAIN = "__all__";

function esc(value) {
    return String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function cardCss() {
    return `
:root{color-scheme:light dark;--gc-bg:#ffffff;--gc-card:#ffffff;--gc-subtle:#fafafa;--gc-border:#e4e4e7;--gc-text:#18181b;--gc-body:#3f3f46;--gc-muted:#71717a;--gc-accent:#5b5bd6;--gc-on-accent:#ffffff;--gc-accent-soft:#eef2ff;--gc-ui:#0f766e;--gc-ui-soft:#ccfbf1;--gc-ui-empty:#71717a;--gc-ui-empty-soft:#f2f2f3;--gc-danger:#b91c1c;--gc-warn-bg:#fffbeb;--gc-warn-border:#fde68a;--gc-warn-text:#92400e}
@media (prefers-color-scheme:dark){:root{--gc-bg:#10151d;--gc-card:#171d27;--gc-subtle:#0d1219;--gc-border:#263241;--gc-text:#f4f4f5;--gc-body:#d4d4d8;--gc-muted:#94a3b8;--gc-accent:#a5b4fc;--gc-on-accent:#1e1b4b;--gc-accent-soft:#1e1b4b;--gc-ui:#5eead4;--gc-ui-soft:#134e4a;--gc-ui-empty:#94a3b8;--gc-ui-empty-soft:#1e293b;--gc-danger:#fca5a5;--gc-warn-bg:#3a2a12;--gc-warn-border:#7c4a12;--gc-warn-text:#fbbf24}}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;overflow:auto;background:var(--gc-bg);color:var(--gc-text);font:13px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}
.gc-page{max-width:920px;margin:0 auto;padding:14px 18px 28px}
.gc-head{display:flex;align-items:center;flex-wrap:wrap;gap:10px;padding:2px 0 10px}
.gc-title{display:flex;align-items:baseline;gap:10px;margin-right:auto}
.gc-title h1{margin:0;font-size:15px;font-weight:750;letter-spacing:0}
.gc-title span{color:var(--gc-muted);font-size:11.5px}
.gc-switch{display:inline-flex;padding:2px;border:1px solid var(--gc-border);border-radius:9px;background:var(--gc-subtle)}
.gc-tab{appearance:none;border:0;background:transparent;color:var(--gc-muted);padding:4px 10px;border-radius:7px;font:inherit;font-size:11.5px;font-weight:650;line-height:1.5;cursor:pointer}
.gc-tab.is-active{background:var(--gc-card);color:var(--gc-text);box-shadow:0 1px 2px rgba(15,23,42,.08)}
.gc-view[hidden]{display:none}
.gc-issues{margin:0 0 14px;padding:9px 12px;border:1px solid var(--gc-warn-border);border-radius:10px;background:var(--gc-warn-bg);color:var(--gc-warn-text);font-size:11.5px;line-height:1.55}
.gc-issues strong{display:block;margin-bottom:3px;font-size:12px}
.gc-issues ul{margin:0;padding-left:18px}
.gc-issues li{word-break:break-word}
.gc-section-label{margin:2px 0 10px;color:var(--gc-muted);font-size:11px;font-weight:700}
.gc-group{margin:0 0 20px;scroll-margin-top:10px}
.gc-group:last-child{margin-bottom:0}
.gc-group.gc-all{padding:10px 12px;border:1px solid var(--gc-border);border-radius:12px;background:var(--gc-subtle)}
.gc-group-head{margin:0 0 8px;padding-bottom:6px;border-bottom:1px solid var(--gc-border)}
.gc-group-toggle{display:flex;align-items:center;gap:8px;width:100%;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.gc-chevron{display:inline-block;width:10px;color:var(--gc-muted);font-size:10px;line-height:1;transition:transform .15s ease}
.gc-group-toggle[aria-expanded="false"] .gc-chevron{transform:rotate(-90deg)}
.gc-group-title{margin:0;color:var(--gc-text);font-size:13px;font-weight:750}
.gc-group-head .gc-key{padding:1px 7px;border-radius:999px;background:var(--gc-subtle);color:var(--gc-muted);font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}
.gc-group.gc-all .gc-group-head .gc-key{background:var(--gc-accent-soft);color:var(--gc-accent)}
.gc-group-head .gc-count{margin-left:auto;color:var(--gc-muted);font-size:11px}
.gc-group-body[hidden]{display:none}
.gc-note{margin:-2px 0 8px;color:var(--gc-muted);font-size:11.5px;line-height:1.55}
.gc-cards{display:flex;flex-direction:column;gap:8px}
.gc-card{padding:10px 12px;border:1px solid var(--gc-border);border-radius:10px;background:var(--gc-card);box-shadow:0 1px 2px rgba(15,23,42,.04);scroll-margin-top:10px}
.gc-card-head{display:flex;align-items:flex-start;gap:8px;margin-bottom:6px}
.gc-card-head h3{flex:1;min-width:0;margin:0;font-size:13.5px;font-weight:750;line-height:1.45;word-break:break-word}
.gc-tags{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;max-width:55%}
.gc-tag{appearance:none;border:0;padding:1px 7px;border-radius:999px;background:var(--gc-accent-soft);color:var(--gc-accent);font:inherit;font-size:10.5px;font-weight:650;line-height:1.55;white-space:nowrap;cursor:pointer}
.gc-tag-link:hover{filter:brightness(.96);text-decoration:underline}
.gc-tag-all{background:var(--gc-accent);color:var(--gc-on-accent)}
.gc-tag-ui{background:var(--gc-ui-soft);color:var(--gc-ui)}
.gc-tag-ui.is-empty{background:var(--gc-ui-empty-soft);color:var(--gc-ui-empty)}
.gc-tag-ui:hover{filter:brightness(.96)}
.gc-ui-modal{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,42,.68)}
.gc-ui-modal.show{display:flex}
.gc-ui-dialog{display:flex;flex-direction:column;gap:8px;width:fit-content;max-width:min(92vw,1000px);max-height:92vh;padding:12px;border:1px solid var(--gc-border);border-radius:12px;background:var(--gc-card);box-shadow:0 12px 40px rgba(15,23,42,.3)}
.gc-ui-bar{display:flex;align-items:center;gap:8px;padding:0 2px}
.gc-ui-bar strong{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--gc-text);font-size:12px;font-weight:700}
.gc-ui-close{appearance:none;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--gc-muted);font:inherit;font-size:0;line-height:0;cursor:pointer;transition:background-color .15s ease,color .15s ease}
.gc-ui-close:hover{background:var(--gc-subtle);color:var(--gc-text)}
.gc-ui-close:focus-visible{outline:2px solid var(--gc-accent);outline-offset:1px}
.gc-ui-close svg{display:block;width:14px;height:14px}
.gc-ui-frame,.gc-upload-stage{display:flex;align-items:center;justify-content:center;padding:20px;border:1px solid var(--gc-border);border-radius:10px;background:var(--gc-subtle);max-width:100%;overflow:auto;outline:none}
.gc-ui-frame:focus-visible,.gc-upload-stage:focus-visible{border-color:var(--gc-accent);box-shadow:0 0 0 2px var(--gc-accent-soft)}
.gc-ui-frame img,.gc-upload-stage img{display:block;width:auto;height:auto;max-width:min(calc(92vw - 64px),920px);max-height:min(60vh,640px);object-fit:contain;border-radius:6px;background:#fff}
.gc-ui-viewer-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.gc-ui-viewer-status:empty{display:none}
.gc-ui-viewer-status{margin:0;color:var(--gc-muted);font-size:11.5px;line-height:1.45;word-break:break-word}
.gc-upload-dialog{display:flex;flex-direction:column;gap:10px;width:fit-content;max-width:min(92vw,1000px);max-height:92vh;padding:12px;border:1px solid var(--gc-border);border-radius:12px;background:var(--gc-card);box-shadow:0 12px 40px rgba(15,23,42,.3)}
.gc-upload-source{appearance:none;flex:0 0 auto;height:24px;padding:0 8px;border:1px solid var(--gc-border);border-radius:7px;background:transparent;color:var(--gc-text);font:inherit;font-size:11.5px;font-weight:650;cursor:pointer}
.gc-upload-source:hover{background:var(--gc-subtle)}
.gc-upload-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:28px 36px;text-align:center}
.gc-upload-empty-title{color:var(--gc-text);font-size:12.5px;font-weight:650}
.gc-upload-empty-sub{color:var(--gc-muted);font-size:11.5px}
.gc-upload-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.gc-upload-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:28px;padding:0 12px;border:1px solid var(--gc-border);border-radius:8px;background:var(--gc-card);color:var(--gc-text);font:inherit;font-size:12px;font-weight:650;cursor:pointer}
.gc-upload-btn:hover{background:var(--gc-subtle)}
.gc-upload-btn-primary{border-color:transparent;background:var(--gc-accent);color:var(--gc-on-accent)}
.gc-upload-btn-primary:hover{background:var(--gc-accent);filter:brightness(.96)}
.gc-upload-btn:disabled{opacity:.45;cursor:not-allowed;filter:none}
.gc-ui-delete{color:var(--gc-danger)}
.gc-ui-delete:hover{background:color-mix(in srgb,var(--gc-danger) 10%,var(--gc-card))}
.gc-upload-status{margin:0;min-height:16px;color:var(--gc-muted);font-size:11.5px;line-height:1.45;word-break:break-word}
.gc-flash{outline:2px solid var(--gc-accent);outline-offset:2px}
.gc-field{display:grid;grid-template-columns:86px minmax(0,1fr);gap:8px;margin-top:4px;font-size:12.5px;line-height:1.6}
.gc-field span{color:var(--gc-muted);font-size:11.5px;line-height:1.75;white-space:nowrap}
.gc-field p{margin:0;color:var(--gc-body);white-space:pre-wrap;word-break:break-word}
.gc-card-foot{display:flex;justify-content:flex-end;margin-top:6px}
.gc-quote-btn{appearance:none;height:24px;padding:0 10px;border:1px solid color-mix(in srgb,var(--gc-accent) 35%,var(--gc-border));border-radius:999px;background:var(--gc-accent-soft);color:var(--gc-accent);font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}
.gc-quote-btn:hover{background:color-mix(in srgb,var(--gc-accent) 14%,var(--gc-bg))}
.gc-quote-bar{position:fixed;z-index:2147483646;display:none;align-items:center;gap:2px;padding:2px;border-radius:8px;background:var(--gc-card);box-shadow:0 0 0 1px var(--gc-border),0 4px 14px rgba(15,23,42,.14)}
.gc-quote-bar.show{display:inline-flex}
.gc-quote-bar-btn{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:var(--gc-text);font-family:inherit;font-size:13px;font-weight:530;line-height:20px;letter-spacing:-.04px;cursor:pointer;white-space:nowrap}
.gc-quote-bar-btn:hover{background:var(--gc-accent-soft)}
.gc-empty{display:grid;place-items:center;min-height:220px;color:var(--gc-muted);font-size:13px}
.gc-empty-group{padding:8px 12px;border:1px dashed var(--gc-border);border-radius:10px;color:var(--gc-muted);font-size:12px}
@media (max-width:620px){.gc-page{padding:12px}.gc-field{grid-template-columns:1fr;gap:1px}.gc-tags{max-width:48%}}
`;
}

function domainMetaMap(domains) {
    const map = new Map();
    for (const domain of Array.isArray(domains) ? domains : []) {
        if (!domain || !domain.key) continue;
        map.set(String(domain.key), {
            key: String(domain.key),
            title: String(domain.title || domain.key),
            description: String(domain.description || ""),
        });
    }
    return map;
}

function termDomains(term) {
    return Array.isArray(term && term.domains) ? term.domains.filter(Boolean).map(String) : [];
}

function isUniversalTerm(term) {
    return !!(term && (term.allDomains || !termDomains(term).length));
}

function scopeTags(term, domainsMeta) {
    if (isUniversalTerm(term)) {
        return [{ label: "全部领域", key: ALL_DOMAIN, all: true }];
    }
    return termDomains(term).map((key) => {
        const meta = domainsMeta.get(key);
        return { label: meta && meta.title !== meta.key ? meta.title : key, key, all: false };
    });
}

function uiInfo(term, uiImages) {
    if (!term || term.ui === null || term.ui === undefined) return { tag: "", path: "", hasImage: false };
    const path = String(term.ui || "");
    const hasImage = !!path && !!(uiImages && uiImages[path]);
    const title = hasImage ? "查看 UI 截图" : "上传 UI 截图";
    return {
        tag: `<button type="button" class="gc-tag gc-tag-ui${hasImage ? "" : " is-empty"}" title="${title}">UI</button>`,
        path,
        hasImage,
    };
}

function renderCard(term, domainsMeta, uiImages) {
    const ui = uiInfo(term, uiImages);
    const tags = scopeTags(term, domainsMeta);
    const tagHtml = ui.tag + tags
        .map((tag) => {
            const className = `gc-tag gc-tag-link${tag.all ? " gc-tag-all" : ""}`;
            const title = tag.all ? ' title="适用于当前所有领域及以后新增的领域"' : "";
            return `<button type="button" class="${className}" data-domain="${esc(tag.key)}"${title}>${esc(tag.label)}</button>`;
        })
        .join("");
    return `<article class="gc-card" data-ui-path="${esc(ui.path)}" data-ui-has-image="${ui.hasImage ? "true" : "false"}">
  <div class="gc-card-head">
    <h3>${esc(term.name)}</h3>
    <div class="gc-tags">${tagHtml}</div>
  </div>
  <div class="gc-field"><span>别名 / 禁止混用</span><p data-field="aliases">${esc(term.aliases)}</p></div>
  <div class="gc-field"><span>含义</span><p data-field="meaning">${esc(term.meaning)}</p></div>
  <div class="gc-card-foot"><button type="button" class="gc-quote-btn">引用</button></div>
</article>`;
}

function buildDomainData(payload) {
    const terms = Array.isArray(payload && payload.terms) ? payload.terms : [];
    const allTerms = [];
    const byDomain = new Map();
    const keySet = new Set();
    for (const domain of Array.isArray(payload && payload.domains) ? payload.domains : []) {
        if (domain && domain.key) keySet.add(String(domain.key));
    }
    for (const term of terms) {
        if (isUniversalTerm(term)) {
            allTerms.push(term);
            continue;
        }
        for (const key of termDomains(term)) {
            keySet.add(key);
            if (!byDomain.has(key)) byDomain.set(key, []);
            byDomain.get(key).push(term);
        }
    }
    return { allTerms, byDomain, keys: Array.from(keySet).sort() };
}

function renderCards(terms, domainsMeta, uiImages) {
    return `<div class="gc-cards">${terms.map((term) => renderCard(term, domainsMeta, uiImages)).join("")}</div>`;
}

function groupHead(label, keyLabel, count) {
    const key = keyLabel ? `<span class="gc-key">${esc(keyLabel)}</span>` : "";
    return `<h2 class="gc-group-head"><button type="button" class="gc-group-toggle" data-group-toggle aria-expanded="true"><span class="gc-chevron" aria-hidden="true">▾</span><span class="gc-group-title">${esc(label)}</span>${key}<span class="gc-count">${count} 条</span></button></h2>`;
}

function renderDomainView(payload, domainsMeta, uiImages) {
    const { allTerms, byDomain, keys } = buildDomainData(payload);
    const allBody = allTerms.length
        ? renderCards(allTerms, domainsMeta, uiImages)
        : '<div class="gc-empty-group">暂无全部领域术语</div>';
    const parts = [
        `<section class="gc-group gc-all" data-domain-group="${ALL_DOMAIN}" id="gc-all">
  ${groupHead("全部领域", "通配", allTerms.length)}
  <div class="gc-group-body">
    <p class="gc-note">适用于当前所有领域及以后新增的领域，不是并列的某个领域。</p>
    ${allBody}
  </div>
</section>`,
        `<div class="gc-section-label">领域 · ${keys.length}</div>`,
    ];
    if (!keys.length) {
        parts.push('<div class="gc-empty-group">docs/DOMAIN 暂无领域</div>');
        return parts.join("\n");
    }
    for (const key of keys) {
        const meta = domainsMeta.get(key) || { key, title: key };
        const label = meta.title || key;
        const list = byDomain.get(key) || [];
        const keyBadge = key !== label ? key : "";
        const note = allTerms.length
            ? `<p class="gc-note">另含全部领域通用术语 ${allTerms.length} 条，同样适用于本领域</p>`
            : "";
        const body = list.length
            ? renderCards(list, domainsMeta, uiImages)
            : '<div class="gc-empty-group">暂无专属术语</div>';
        parts.push(`<section class="gc-group" data-domain-group="${esc(key)}">
  ${groupHead(label, keyBadge, list.length)}
  <div class="gc-group-body">
    ${note}${body}
  </div>
</section>`);
    }
    return parts.join("\n");
}

function renderTermView(payload, domainsMeta, uiImages) {
    const terms = Array.isArray(payload && payload.terms) ? payload.terms : [];
    return renderCards(terms, domainsMeta, uiImages);
}

function jsonForScript(value) {
    return JSON.stringify(value && typeof value === "object" && !Array.isArray(value) ? value : {})
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function viewScript(uiImages) {
    return `<script>
(function () {
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".gc-tab"));
  var views = Array.prototype.slice.call(document.querySelectorAll(".gc-view"));
  var groups = Array.prototype.slice.call(document.querySelectorAll("[data-domain-group]"));
  var page = document.querySelector(".gc-page");
  var docPath = (page && page.getAttribute("data-doc-path")) || "docs/GLOSSARY.md";
  var uiImages = ${jsonForScript(uiImages)};
  var quoteBar = null;
  var pendingQuote = null;
  var uiModal = null;
  var uiUploadModal = null;
  var uploadSeq = 0;
  var MAX_PASTE_CHARS = 900000;
  var uploadPreview = null;
  var uploadBusy = false;
  var uploadLoading = false;
  var uploadSession = 0;
  var uploadLoadSeq = 0;
  var activeReader = null;
  var viewerBusy = false;
  function closest(node, selector) {
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return el && el.closest ? el.closest(selector) : null;
  }
  function postHostMessage(payload) {
    if (!(window.opencode && typeof window.opencode.postMessage === "function")) return false;
    try { window.opencode.postMessage(payload); return true; } catch (_) { return false; }
  }
  function termNameOf(card) {
    var title = card ? card.querySelector("h3") : null;
    return title ? String(title.textContent || "") : "";
  }
  function quoteTerm(card, text) {
    var name = termNameOf(card);
    if (!name || !text) return false;
    return postHostMessage({
      type: "glossary-quote",
      docPath: docPath,
      label: "术语",
      source: docPath + "#" + name,
      term: name,
      text: text
    });
  }
  function termQuoteText(card) {
    var name = termNameOf(card);
    var domains = [];
    var tags = card.querySelectorAll(".gc-tags .gc-tag-link");
    for (var i = 0; i < tags.length; i += 1) {
      var key = tags[i].getAttribute("data-domain");
      domains.push(key === "__all__" ? "全部领域" : key);
    }
    var aliases = card.querySelector('[data-field="aliases"]');
    var meaning = card.querySelector('[data-field="meaning"]');
    return [
      name,
      "关联领域：" + domains.join("、"),
      "别名 / 禁止混用：" + (aliases ? String(aliases.textContent || "") : ""),
      "含义：" + (meaning ? String(meaning.textContent || "") : "")
    ].join("\\n");
  }
  function selectionRect(selObj) {
    try {
      var range = selObj.getRangeAt(0);
      var rects = Array.prototype.slice.call(range.getClientRects()).filter(function (r) { return r.width > 0 && r.height > 0; });
      if (rects.length) {
        var left = Math.min.apply(null, rects.map(function (r) { return r.left; }));
        var right = Math.max.apply(null, rects.map(function (r) { return r.right; }));
        var top = Math.min.apply(null, rects.map(function (r) { return r.top; }));
        var bottom = Math.max.apply(null, rects.map(function (r) { return r.bottom; }));
        return { left: left, right: right, top: top, bottom: bottom };
      }
      var r = range.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    } catch (_) { return { left: 8, right: 8, top: 8, bottom: 8 }; }
  }
  function clearSelection() {
    try { if (window.getSelection) window.getSelection().removeAllRanges(); } catch (_) {}
  }
  function hideQuoteBar() {
    if (quoteBar) quoteBar.classList.remove("show");
    pendingQuote = null;
  }
  function updateViewerButtons() {
    if (!uiModal) return;
    var replaceBtn = uiModal.querySelector(".gc-ui-replace");
    var deleteBtn = uiModal.querySelector(".gc-ui-delete");
    if (replaceBtn) replaceBtn.disabled = viewerBusy;
    if (deleteBtn) deleteBtn.disabled = viewerBusy;
  }
  function ensureUiModal() {
    if (uiModal) return uiModal;
    uiModal = document.createElement("div");
    uiModal.className = "gc-ui-modal";
    uiModal.setAttribute("role", "dialog");
    uiModal.setAttribute("aria-modal", "true");
    uiModal.setAttribute("aria-label", "UI 截图");
    uiModal.innerHTML = '<div class="gc-ui-dialog"><div class="gc-ui-bar"><strong></strong><button type="button" class="gc-ui-close" title="关闭" aria-label="关闭"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div><div class="gc-ui-frame"><img alt=""></div><div class="gc-ui-viewer-actions"><button type="button" class="gc-upload-btn gc-ui-replace">✎ 替换</button><button type="button" class="gc-upload-btn gc-ui-delete">删除</button></div><p class="gc-ui-viewer-status" role="status" aria-live="polite"></p></div>';
    uiModal.addEventListener("click", function (ev) {
      if (ev.target === uiModal) closeUiModal();
    });
    uiModal.querySelector(".gc-ui-close").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      closeUiModal();
    });
    uiModal.querySelector(".gc-ui-replace").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (viewerBusy) return;
      var termName = uiModal.getAttribute("data-term") || "";
      var img = uiModal.querySelector("img");
      var imageUrl = img ? img.getAttribute("src") || "" : "";
      if (termName) openUiUploadModal(termName, true, imageUrl);
    });
    uiModal.querySelector(".gc-ui-delete").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      if (viewerBusy) return;
      var termName = uiModal.getAttribute("data-term") || "";
      if (!termName) return;
      viewerBusy = true;
      updateViewerButtons();
      setViewerStatus("正在删除截图…");
      if (!postHostMessage({ type: "glossary-ui-delete", docPath: docPath, term: termName })) {
        viewerBusy = false;
        updateViewerButtons();
        setViewerStatus("当前环境不支持删除截图");
      }
    });
    document.body.appendChild(uiModal);
    return uiModal;
  }
  function openUiModal(termName, imageUrl) {
    hideQuoteBar();
    var modal = ensureUiModal();
    viewerBusy = false;
    updateViewerButtons();
    var img = modal.querySelector("img");
    img.src = imageUrl;
    img.alt = termName + " UI 截图";
    modal.querySelector(".gc-ui-bar strong").textContent = termName;
    setViewerStatus("");
    modal.setAttribute("data-term", termName);
    modal.classList.add("show");
  }
  function closeUiModal() {
    if (!uiModal) return;
    viewerBusy = false;
    updateViewerButtons();
    uiModal.classList.remove("show");
    uiModal.removeAttribute("data-term");
    setViewerStatus("");
    var img = uiModal.querySelector("img");
    if (img) img.removeAttribute("src");
  }
  function setViewerStatus(text) {
    if (!uiModal) return;
    var status = uiModal.querySelector(".gc-ui-viewer-status");
    if (status) status.textContent = text || "";
  }
  function uploadTerm() {
    return uiUploadModal ? uiUploadModal.getAttribute("data-term") || "" : "";
  }
  function setUploadStatus(text) {
    if (!uiUploadModal) return;
    var status = uiUploadModal.querySelector(".gc-upload-status");
    if (status) status.textContent = text || "";
  }
  function uploadStatusIs(text) {
    if (!uiUploadModal) return false;
    var status = uiUploadModal.querySelector(".gc-upload-status");
    return !!status && status.textContent === text;
  }
  function imageFromTransfer(transfer) {
    if (!transfer) return null;
    var items = transfer.items;
    if (items && items.length) {
      for (var i = 0; i < items.length; i += 1) {
        var item = items[i];
        if (item && item.type && item.type.indexOf("image/") === 0 && typeof item.getAsFile === "function") {
          var file = item.getAsFile();
          if (file) return file;
        }
      }
    }
    var files = transfer.files;
    if (files && files.length) {
      for (var j = 0; j < files.length; j += 1) {
        if (files[j] && files[j].type && files[j].type.indexOf("image/") === 0) return files[j];
      }
    }
    return null;
  }
  function savePayloadFor(termName, dataUrl, mime) {
    return { type: "glossary-ui-save", docPath: docPath, term: termName, dataUrl: dataUrl, mime: mime };
  }
  function payloadLength(payload) {
    try { return JSON.stringify(payload).length; } catch (_) { return Infinity; }
  }
  function blobFromDataUrl(dataUrl) {
    try {
      var match = /^data:([^;,]+)?;base64,(.*)$/.exec(String(dataUrl || ""));
      if (!match) return null;
      var bin = atob(match[2]);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: match[1] || "image/png" });
    } catch (_) {
      return null;
    }
  }
  function loadBlobImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = null;
      try { url = URL.createObjectURL(blob); } catch (error) { reject(error); return; }
      var img = new Image();
      img.onload = function () {
        try { URL.revokeObjectURL(url); } catch (_) {}
        resolve(img);
      };
      img.onerror = function () {
        try { URL.revokeObjectURL(url); } catch (_) {}
        reject(new Error("无法读取截图"));
      };
      img.src = url;
    });
  }
  function compressPasteImage(termName, blob) {
    return loadBlobImage(blob).then(function (img) {
      var width = img.naturalWidth || img.width;
      var height = img.naturalHeight || img.height;
      if (!width || !height) throw new Error("无法读取截图尺寸");
      var scale = Math.min(1, 1600 / Math.max(width, height));
      var quality = 0.86;
      var canvas = document.createElement("canvas");
      var ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("当前环境不支持图片压缩");
      for (var attempt = 0; attempt < 10; attempt += 1) {
        var w = Math.max(1, Math.round(width * scale));
        var h = Math.max(1, Math.round(height * scale));
        canvas.width = w;
        canvas.height = h;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var dataUrl = canvas.toDataURL("image/webp", quality);
        if (dataUrl.indexOf("data:image/webp") === 0) {
          var payload = savePayloadFor(termName, dataUrl, "image/webp");
          if (payloadLength(payload) <= MAX_PASTE_CHARS) return payload;
        }
        quality -= 0.1;
        if (quality <= 0.55) {
          scale *= 0.8;
          quality = 0.78;
        }
      }
      throw new Error("截图过大，压缩后仍无法上传");
    });
  }
  function updateUploadButtons() {
    if (!uiUploadModal) return;
    var confirmBtn = uiUploadModal.querySelector(".gc-upload-confirm");
    if (confirmBtn) confirmBtn.disabled = uploadBusy || uploadLoading || !uploadPreview;
  }
  function cancelActiveReader() {
    if (!activeReader) return;
    var reader = activeReader;
    activeReader = null;
    try { reader.abort(); } catch (_) {}
  }
  function renderUploadStage() {
    if (!uiUploadModal) return;
    var stage = uiUploadModal.querySelector(".gc-upload-stage");
    if (!stage) return;
    stage.innerHTML = "";
    if (uploadPreview && uploadPreview.dataUrl) {
      var img = document.createElement("img");
      img.src = uploadPreview.dataUrl;
      img.alt = "UI 截图预览";
      stage.appendChild(img);
      return;
    }
    var empty = document.createElement("div");
    empty.className = "gc-upload-empty";
    var title = document.createElement("div");
    title.className = "gc-upload-empty-title";
    title.textContent = "点击此处，按 ⌘V / Ctrl+V 粘贴截图";
    var sub = document.createElement("div");
    sub.className = "gc-upload-empty-sub";
    sub.textContent = "或点击右上角「选择文件」（PNG、JPG、WebP）";
    empty.appendChild(title);
    empty.appendChild(sub);
    stage.appendChild(empty);
  }
  function normalizePreviewMime(type) {
    var mime = String(type || "").toLowerCase();
    if (mime === "image/jpg") mime = "image/jpeg";
    if (mime === "image/png" || mime === "image/jpeg" || mime === "image/webp") return mime;
    return "";
  }
  function setUploadPreview(dataUrl, mime, blob) {
    if (!dataUrl || dataUrl.indexOf("data:") !== 0) return false;
    uploadPreview = { dataUrl: dataUrl, mime: mime || "image/png", blob: blob || blobFromDataUrl(dataUrl) };
    renderUploadStage();
    updateUploadButtons();
    setUploadStatus("已载入，点击「确定」保存");
    return true;
  }
  function loadPreviewFile(blob) {
    if (uploadBusy) return;
    if (!blob) {
      setUploadStatus("剪贴板里没有图片");
      return;
    }
    var mime = normalizePreviewMime(blob.type);
    if (!mime) {
      setUploadStatus("仅支持 PNG / JPG / WebP 截图");
      return;
    }
    uploadLoadSeq += 1;
    var loadSeq = uploadLoadSeq;
    var session = uploadSession;
    cancelActiveReader();
    uploadLoading = true;
    updateUploadButtons();
    setUploadStatus("正在读取截图…");
    var reader = new FileReader();
    activeReader = reader;
    var isCurrent = function () {
      return loadSeq === uploadLoadSeq && session === uploadSession && uiUploadModal && uiUploadModal.classList.contains("show");
    };
    reader.onload = function () {
      if (!isCurrent()) return;
      uploadLoading = false;
      activeReader = null;
      var dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl || dataUrl.indexOf("data:") !== 0) {
        updateUploadButtons();
        setUploadStatus("读取截图失败");
        return;
      }
      setUploadPreview(dataUrl, mime, blob);
    };
    reader.onerror = function () {
      if (!isCurrent()) return;
      uploadLoading = false;
      activeReader = null;
      updateUploadButtons();
      setUploadStatus("读取截图失败");
    };
    reader.onabort = function () {
      if (!isCurrent()) return;
      uploadLoading = false;
      activeReader = null;
      updateUploadButtons();
    };
    reader.readAsDataURL(blob);
  }
  function postSavePayload(payload) {
    setUploadStatus("正在保存截图…");
    uploadBusy = true;
    updateUploadButtons();
    if (!postHostMessage(payload)) {
      uploadBusy = false;
      updateUploadButtons();
      setUploadStatus("当前环境不支持上传截图");
      return;
    }
    var token = ++uploadSeq;
    window.setTimeout(function () {
      if (token !== uploadSeq) return;
      if (uiUploadModal && uiUploadModal.classList.contains("show") && uploadStatusIs("正在保存截图…")) {
        uploadBusy = false;
        updateUploadButtons();
        setUploadStatus("保存超时，请重试");
      }
    }, 10000);
  }
  function confirmUpload() {
    if (uploadBusy || uploadLoading) return;
    if (!uploadPreview || !uploadPreview.dataUrl) {
      setUploadStatus("请先粘贴或选择截图");
      return;
    }
    var termName = uploadTerm();
    if (!termName) return;
    var session = uploadSession;
    var payload = savePayloadFor(termName, uploadPreview.dataUrl, uploadPreview.mime);
    if (payloadLength(payload) <= MAX_PASTE_CHARS) {
      postSavePayload(payload);
      return;
    }
    var blob = uploadPreview.blob;
    setUploadStatus("正在压缩截图…");
    uploadBusy = true;
    updateUploadButtons();
    compressPasteImage(termName, blob).then(function (compressed) {
      if (session !== uploadSession || !uiUploadModal || !uiUploadModal.classList.contains("show") || uploadTerm() !== termName) return;
      postSavePayload(compressed);
    }).catch(function (error) {
      if (session !== uploadSession || !uiUploadModal || !uiUploadModal.classList.contains("show")) return;
      uploadBusy = false;
      updateUploadButtons();
      setUploadStatus(error && error.message ? error.message : "压缩截图失败");
    });
  }
  function ensureUiUploadModal() {
    if (uiUploadModal) return uiUploadModal;
    uiUploadModal = document.createElement("div");
    uiUploadModal.className = "gc-ui-modal";
    uiUploadModal.setAttribute("role", "dialog");
    uiUploadModal.setAttribute("aria-modal", "true");
    uiUploadModal.setAttribute("aria-label", "上传 UI 截图");
    uiUploadModal.innerHTML = '<div class="gc-upload-dialog"><div class="gc-ui-bar"><strong></strong><button type="button" class="gc-upload-source gc-upload-file">选择文件</button><button type="button" class="gc-upload-close gc-ui-close" title="关闭" aria-label="关闭"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div><div class="gc-upload-stage" tabindex="0" role="group" aria-label="粘贴或选择截图区域"></div><div class="gc-upload-actions"><button type="button" class="gc-upload-btn gc-upload-cancel">关闭</button><button type="button" class="gc-upload-btn gc-upload-btn-primary gc-upload-confirm" disabled>确定</button></div><p class="gc-upload-status" role="status" aria-live="polite"></p><input type="file" class="gc-upload-file-input" accept="image/png,image/jpeg,image/webp" hidden></div>';
    uiUploadModal.addEventListener("click", function (ev) {
      if (ev.target === uiUploadModal) closeUiUploadModal();
    });
    uiUploadModal.querySelector(".gc-upload-close").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      closeUiUploadModal();
    });
    uiUploadModal.querySelector(".gc-upload-cancel").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      closeUiUploadModal();
    });
    uiUploadModal.querySelector(".gc-upload-stage").addEventListener("click", function () {
      this.focus();
    });
    uiUploadModal.querySelector(".gc-upload-file").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      var input = uiUploadModal.querySelector(".gc-upload-file-input");
      if (input) input.click();
    });
    uiUploadModal.querySelector(".gc-upload-file-input").addEventListener("change", function (ev) {
      var file = ev.target.files && ev.target.files[0];
      ev.target.value = "";
      if (file) loadPreviewFile(file);
    });
    uiUploadModal.querySelector(".gc-upload-confirm").addEventListener("click", function (ev) {
      ev.preventDefault();
      ev.stopPropagation();
      confirmUpload();
    });
    document.body.appendChild(uiUploadModal);
    return uiUploadModal;
  }
  function openUiUploadModal(termName, isReplace, existingImageUrl) {
    hideQuoteBar();
    if (uiModal && uiModal.classList.contains("show")) closeUiModal();
    var modal = ensureUiUploadModal();
    modal.querySelector(".gc-ui-bar strong").textContent = (isReplace ? "替换 UI 截图 · " : "上传 UI 截图 · ") + termName;
    modal.setAttribute("data-term", termName);
    uploadSeq += 1;
    uploadSession += 1;
    uploadLoadSeq += 1;
    cancelActiveReader();
    uploadBusy = false;
    uploadLoading = false;
    uploadPreview = null;
    var input = modal.querySelector(".gc-upload-file-input");
    if (input) input.value = "";
    setUploadStatus("");
    modal.classList.add("show");
    if (existingImageUrl && existingImageUrl.indexOf("data:") === 0) {
      var match = /^data:([^;,]+)?;/.exec(existingImageUrl);
      setUploadPreview(existingImageUrl, normalizePreviewMime(match && match[1]) || "image/png", null);
    } else {
      renderUploadStage();
      updateUploadButtons();
    }
    var stage = modal.querySelector(".gc-upload-stage");
    if (stage) stage.focus();
  }
  function closeUiUploadModal() {
    if (!uiUploadModal) return;
    uploadSeq += 1;
    uploadSession += 1;
    uploadLoadSeq += 1;
    cancelActiveReader();
    uploadBusy = false;
    uploadLoading = false;
    uploadPreview = null;
    uiUploadModal.classList.remove("show");
    uiUploadModal.removeAttribute("data-term");
    setUploadStatus("");
  }
  window.addEventListener("opencode:message", function (ev) {
    var data = ev && ev.detail;
    if (!data || data.type !== "glossary-ui-save-error") return;
    var message = String(data.message || "请重试");
    if (uiUploadModal && uiUploadModal.classList.contains("show")) {
      uploadSeq += 1;
      uploadBusy = false;
      uploadLoading = false;
      updateUploadButtons();
      setUploadStatus("保存失败：" + message);
      return;
    }
    if (uiModal && uiModal.classList.contains("show")) {
      viewerBusy = false;
      updateViewerButtons();
      setViewerStatus("操作失败：" + message);
    }
  });
  function ensureQuoteBar() {
    if (quoteBar) return quoteBar;
    quoteBar = document.createElement("div");
    quoteBar.className = "gc-quote-bar";
    quoteBar.setAttribute("role", "toolbar");
    quoteBar.setAttribute("aria-label", "引用所选内容");
    quoteBar.innerHTML = '<button type="button" class="gc-quote-bar-btn" title="引用" aria-label="引用"><span>引用</span></button>';
    var btn = quoteBar.querySelector(".gc-quote-bar-btn");
    btn.addEventListener("mousedown", function (ev) { ev.preventDefault(); ev.stopPropagation(); });
    btn.addEventListener("click", function (ev) {
      ev.preventDefault(); ev.stopPropagation();
      var item = pendingQuote;
      if (!item) return;
      if (quoteTerm(item.card, item.text)) {
        hideQuoteBar();
        clearSelection();
      }
    });
    document.body.appendChild(quoteBar);
    return quoteBar;
  }
  function placeQuoteBar(rect) {
    var height = quoteBar.offsetHeight || 0;
    var width = quoteBar.offsetWidth || 0;
    var below = rect.bottom + 8;
    var top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - 8 - height);
    var left = Math.min(Math.max(8, (rect.left + rect.right) / 2 - width / 2), Math.max(8, window.innerWidth - width - 8));
    quoteBar.style.left = left + "px";
    quoteBar.style.top = top + "px";
  }
  function showQuoteBar(rect, quote) {
    ensureQuoteBar();
    pendingQuote = quote;
    quoteBar.classList.add("show");
    placeQuoteBar(rect);
  }
  function selectionCard(selObj) {
    var range = selObj.getRangeAt(0);
    var anchorEl = range.startContainer && range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer && range.startContainer.parentElement;
    var focusEl = range.endContainer && range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer && range.endContainer.parentElement;
    var startCard = closest(anchorEl, ".gc-card");
    var endCard = closest(focusEl, ".gc-card");
    if (!startCard || startCard !== endCard) return null;
    return startCard;
  }
  function handleSelection(ev) {
    if (closest(ev && ev.target, ".gc-quote-bar,.gc-ui-modal,.gc-tag-ui,input,textarea,a,select")) return;
    var selObj = window.getSelection ? window.getSelection() : null;
    var text = selObj ? String(selObj).trim() : "";
    if (!text || !selObj || !selObj.rangeCount) { hideQuoteBar(); return; }
    var card = selectionCard(selObj);
    if (!card || !termNameOf(card)) { hideQuoteBar(); return; }
    showQuoteBar(selectionRect(selObj), { text: text, card: card });
  }
  function select(view) {
    tabs.forEach(function (tab) {
      var on = tab.getAttribute("data-view") === view;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-pressed", on ? "true" : "false");
    });
    views.forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-view") !== view;
    });
  }
  function setExpanded(group, expanded) {
    var toggle = group.querySelector("[data-group-toggle]");
    var body = group.querySelector(".gc-group-body");
    if (!toggle || !body) return;
    toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    body.hidden = !expanded;
  }
  function flash(el) {
    el.classList.remove("gc-flash");
    void el.offsetWidth;
    el.classList.add("gc-flash");
    window.setTimeout(function () { el.classList.remove("gc-flash"); }, 1600);
  }
  function focusTarget(el) {
    el.scrollIntoView({ block: "start" });
    flash(el);
  }
  function findGroup(key) {
    for (var i = 0; i < groups.length; i += 1) {
      if (groups[i].getAttribute("data-domain-group") === key) return groups[i];
    }
    return null;
  }
  function goToDomain(key) {
    select("domain");
    var group = findGroup(key);
    if (!group) return;
    setExpanded(group, true);
    focusTarget(group);
  }
  tabs.forEach(function (tab) {
    tab.addEventListener("click", function () {
      select(tab.getAttribute("data-view"));
      document.body.scrollTop = 0;
      window.scrollTo(0, 0);
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-group-toggle]"), function (toggle) {
    toggle.addEventListener("click", function () {
      var group = toggle.closest ? toggle.closest(".gc-group") : null;
      if (!group) return;
      setExpanded(group, toggle.getAttribute("aria-expanded") !== "true");
    });
  });
  document.addEventListener("click", function (ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    if (target.closest(".gc-ui-modal")) return;
    var uiTag = target.closest(".gc-tag-ui");
    if (uiTag) {
      var uiCard = uiTag.closest(".gc-card");
      if (!uiCard) return;
      var uiTerm = termNameOf(uiCard);
      var uiPath = uiCard.getAttribute("data-ui-path") || "";
      if (uiCard.getAttribute("data-ui-has-image") === "true" && uiPath && uiImages[uiPath]) {
        openUiModal(uiTerm, uiImages[uiPath]);
      } else if (uiTerm) {
        openUiUploadModal(uiTerm, false);
      }
      return;
    }
    var quoteBtn = target.closest(".gc-quote-btn");
    if (quoteBtn) {
      var card = quoteBtn.closest(".gc-card");
      if (card) quoteTerm(card, termQuoteText(card));
      return;
    }
    var tag = target.closest(".gc-tag-link");
    if (tag) {
      goToDomain(tag.getAttribute("data-domain"));
    }
  });
  document.addEventListener("mouseup", handleSelection);
  document.addEventListener("paste", function (ev) {
    if (!uiUploadModal || !uiUploadModal.classList.contains("show")) return;
    var file = imageFromTransfer(ev.clipboardData || window.clipboardData);
    if (!file) return;
    ev.preventDefault();
    loadPreviewFile(file);
  });
  document.addEventListener("keyup", function (ev) {
    if (ev.key === "Escape") {
      if (uiUploadModal && uiUploadModal.classList.contains("show")) { closeUiUploadModal(); return; }
      if (uiModal && uiModal.classList.contains("show")) { closeUiModal(); return; }
      hideQuoteBar();
      return;
    }
    if (ev.shiftKey || ev.key === "ArrowLeft" || ev.key === "ArrowRight" || ev.key === "ArrowUp" || ev.key === "ArrowDown") handleSelection(ev);
  });
  document.addEventListener("mousedown", function (ev) {
    if (closest(ev.target, ".gc-quote-bar")) return;
    hideQuoteBar();
  }, true);
  document.addEventListener("scroll", function (ev) {
    if (closest(ev.target, ".gc-quote-bar")) return;
    hideQuoteBar();
  }, true);
  document.addEventListener("selectionchange", function () {
    try { if (!String(window.getSelection ? window.getSelection() : "").trim()) hideQuoteBar(); } catch (_) {}
  });
})();
</script>`;
}

function buildGlossaryHtml(payload) {
    const safe = payload && typeof payload === "object" ? payload : {};
    const terms = Array.isArray(safe.terms) ? safe.terms : [];
    const issues = Array.isArray(safe.issues) ? safe.issues : [];
    const domainsMeta = domainMetaMap(safe.domains);
    const uiImages = safe.uiImages && typeof safe.uiImages === "object" && !Array.isArray(safe.uiImages) ? safe.uiImages : {};
    const domainCount = buildDomainData(safe).keys.length;
    const body = [];
    if (issues.length) {
        body.push(
            `<div class="gc-issues"><strong>格式问题 · ${issues.length}</strong><ul>${issues.map((message) => `<li>${esc(message)}</li>`).join("")}</ul></div>`,
        );
    }
    if (!terms.length) {
        body.push('<div class="gc-empty">GLOSSARY 暂无术语</div>');
    } else {
        body.push(`<div class="gc-view" data-view="domain">${renderDomainView(safe, domainsMeta, uiImages)}</div>`);
        body.push(`<div class="gc-view" data-view="term" hidden>${renderTermView(safe, domainsMeta, uiImages)}</div>`);
    }
    const toggle = terms.length
        ? `<div class="gc-switch" role="group" aria-label="分组方式"><button type="button" class="gc-tab is-active" data-view="domain" aria-pressed="true">按领域分组</button><button type="button" class="gc-tab" data-view="term" aria-pressed="false">按术语分组</button></div>`
        : "";
    const title = safe.title || "GLOSSARY";
    const docPath = safe.docPath || "docs/GLOSSARY.md";
    const summary = `${terms.length} 条术语${terms.length ? ` · ${domainCount} 个领域` : ""}`;
    return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${cardCss()}</style>
</head>
<body>
<main class="gc-page" data-doc-path="${esc(docPath)}">
  <header class="gc-head"><div class="gc-title"><h1>${esc(title)}</h1><span>${esc(summary)}</span></div>${toggle}</header>
  ${body.join("\n  ")}
</main>
${terms.length ? viewScript(uiImages) : ""}
</body>
</html>`;
}

module.exports = {
    buildGlossaryHtml,
};
