// JSON document -> self-contained HTML preview page (embedded by the docs panel).
const { TYPES } = require("./doc-schema");

function esc(value) {
    return String(value === undefined || value === null ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function attrs(obj) {
    return Object.keys(obj)
        .filter((key) => obj[key] !== undefined && obj[key] !== null && obj[key] !== "")
        .map((key) => `${key}="${esc(obj[key])}"`)
        .join(" ");
}

function block(kind, key, label, pointer, inner, extra) {
    const rest = { ...(extra || {}) };
    const className = rest.className || "";
    delete rest.className;
    const a = attrs({
        class: "blk " + className,
        "data-doc-block": kind,
        "data-block-key": key,
        "data-block-label": label,
        "data-pointer": pointer,
        ...rest,
    });
    return `<div ${a}>${inner}</div>`;
}

function table(headers, rows, keyPrefix, pointerPrefix, labelPrefix) {
    if (!rows.length) return `<p class="empty">暂无</p>`;
    const head = headers.map((h) => `<th>${esc(h)}</th>`).join("");
    const body = rows
        .map((row, index) => {
            const cells = row.map((cell) => `<td>${cell}</td>`).join("");
            return `<tr ${attrs({
                "data-doc-block": "row",
                "data-block-key": `${keyPrefix}/${index}`,
                "data-block-label": `${labelPrefix || "条目"} ${index + 1}`,
                "data-pointer": `${pointerPrefix}/${index}`,
            })}>${cells}</tr>`;
        })
        .join("");
    return `<div class="table-wrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function inlineCode(text) {
    return esc(text).replace(/`([^`]+)`/g, "<code>$1</code>");
}

function list(items, keyPrefix, pointerPrefix, labelPrefix, renderItem, blockKind) {
    if (!items || !items.length) return `<p class="empty">暂无</p>`;
    return `<ul class="list">${items
        .map((item, index) => {
            const label = `${labelPrefix || "条目"} ${index + 1}`;
            const content = renderItem ? renderItem(item, index) : esc(item);
            return `<li ${attrs({
                "data-doc-block": blockKind || "item",
                "data-block-key": `${keyPrefix}/${index}`,
                "data-block-label": label,
                "data-pointer": `${pointerPrefix}/${index}`,
            })}>${content}</li>`;
        })
        .join("")}</ul>`;
}

function renderGraph(graph, keyPrefix, pointerPrefix, labelPrefix) {
    if (!graph) return `<p class="empty">暂无关系数据</p>`;
    const nodes = graph.nodes || [];
    const edges = graph.edges || [];
    const groups = graph.groups || [];
    const byId = {};
    for (const n of nodes) byId[n.id] = n;
    const groupHtml = groups.length
        ? groups
              .map((g, gi) => {
                  const members = (g.members || [])
                      .map((id) => nodes.find((n) => n.id === id))
                      .filter(Boolean)
                      .map((n) => {
                          const idx = nodes.indexOf(n);
                          return `<span ${attrs({
                              class: "node-chip",
                              "data-doc-block": "graph-node",
                              "data-block-key": `${keyPrefix}/nodes/${idx}`,
                              "data-block-label": `${labelPrefix} · ${n.label}`,
                              "data-pointer": `${pointerPrefix}/nodes/${idx}`,
                              "data-node-id": n.id,
                          })}>${esc(n.label)}</span>`;
                      })
                      .join("");
                  return block("graph-group", `${keyPrefix}/groups/${gi}`, `${labelPrefix} · ${g.label}`, `${pointerPrefix}/groups/${gi}`, `<div class="group-title">${esc(g.label)}</div><div class="chips">${members || `<span class="empty">空</span>`}</div>`);
              })
              .join("")
        : "";
    const ungrouped = nodes
        .filter((n) => !groups.some((g) => (g.members || []).includes(n.id)))
        .map((n) => {
            const idx = nodes.indexOf(n);
            return `<span ${attrs({
                class: "node-chip",
                "data-doc-block": "graph-node",
                "data-block-key": `${keyPrefix}/nodes/${idx}`,
                "data-block-label": `${labelPrefix} · ${n.label}`,
                "data-pointer": `${pointerPrefix}/nodes/${idx}`,
                "data-node-id": n.id,
            })}>${esc(n.label)}</span>`;
        })
        .join("");
    const edgeHtml = edges.length
        ? `<div class="edges">${edges
              .map((e, i) => {
                  const from = byId[e.from] ? byId[e.from].label : e.from;
                  const to = byId[e.to] ? byId[e.to].label : e.to;
                  return `<div ${attrs({
                      class: "edge",
                      "data-doc-block": "graph-edge",
                      "data-block-key": `${keyPrefix}/edges/${i}`,
                      "data-block-label": `${labelPrefix} · ${from} → ${to}`,
                      "data-pointer": `${pointerPrefix}/edges/${i}`,
                  })}><span class="edge-end">${esc(from)}</span><span class="edge-arrow">→${e.label ? ` ${esc(e.label)}` : ""}→</span><span class="edge-end">${esc(to)}</span></div>`;
              })
              .join("")}</div>`
        : `<p class="empty">暂无关系</p>`;
    return `<div class="graph">${ungrouped ? `<div class="chips">${ungrouped}</div>` : ""}${groupHtml ? `<div class="graph-groups">${groupHtml}</div>` : ""}${edgeHtml}</div>`;
}

function renderDiagrams(doc, opts) {
    const diagrams = doc.diagrams || [];
    if (!diagrams.length) return "";
    const assets = (opts && opts.diagramAssets) || {};
    return `<section class="section"><h2>图</h2>${diagrams
        .map((d, index) => {
            const asset = assets[d.src];
            const label = `${d.title || d.id}${d.alt ? " · " + d.alt : ""}`;
            const hostId = `diagram-${esc(d.id)}`;
            const loadingId = `diagram-loading-${esc(d.id)}`;
            let body;
            if (asset && typeof asset === "object" && typeof asset.svgGzBase64 === "string") {
                const b64 = safeJson(asset.svgGzBase64);
                const idJs = safeJson(d.id);
                body = `<div class="diagram-frame-wrap diagram-svg-wrap"><div class="diagram-loading" id="${loadingId}">加载图…</div><div class="diagram-svg" id="${hostId}" data-diagram-id="${esc(d.id)}" data-diagram-src="${esc(d.src)}"></div></div><script>(function(){var host=document.getElementById("diagram-"+${idJs});var loading=document.getElementById("${loadingId}");try{var bin=atob(${b64});var bytes=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text().then(function(svg){host.innerHTML=svg;if(loading)loading.style.display="none";}).catch(function(e){if(loading)loading.textContent="图加载失败："+e;});}catch(e){if(loading)loading.textContent="图加载失败："+e;}})();</script>`;
            } else {
                body = `<p class="empty">图资产未找到：${esc(d.src)}</p>`;
            }
            return block("diagram", `diagrams/${index}`, label, `/diagrams/${index}`, `<div class="diagram-title">${esc(d.title || d.id)}</div>${body}`, { "data-diagram-id": d.id, "data-diagram-title": d.title || d.id, "data-diagram-src": d.src });
        })
        .join("")}</section>`;
}

function safeJson(value) {
    return JSON.stringify(String(value === undefined || value === null ? "" : value))
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

function renderGlossary(doc) {
    const terms = doc.terms || [];
    const rows = terms.map((t, index) => {
        const key = t.key || `term-${index + 1}`;
        return `<tr ${attrs({
            "data-doc-block": "term",
            "data-block-key": `terms/${index}`,
            "data-block-label": `术语 · ${t.term || key}`,
            "data-pointer": `/terms/${index}`,
            "data-search": [t.term, t.aliases, t.meaning, t.domains].filter(Boolean).join(" "),
        })}><td><strong>${esc(t.term)}</strong></td><td>${esc(t.aliases || "")}</td><td>${inlineCode(t.meaning || "")}</td><td>${esc(t.domains || "")}</td></tr>`;
    });
    return `<section class="section"><div class="toolbar"><h2>术语</h2><input class="filter" id="search" placeholder="搜索术语 / 含义 / 域" oninput="filterRows(this.value)"></div><div class="table-wrap"><table id="terms-table"><thead><tr><th>术语</th><th>别名 / 禁止混用</th><th>含义</th><th>涉及域</th></tr></thead><tbody>${rows.join("")}</tbody></table></div></section>`;
}

function renderBusiness(doc) {
    const participants = table(
        ["参与方", "角色", "系统内外", "定位与职责"],
        (doc.participants || []).map((p) => [esc(p.party), esc(p.role), esc(p.side), esc(p.responsibility)]),
        "participants",
        "/participants",
        "参与方",
    );
    const chain = list(doc.valueChain || [], "valueChain", "/valueChain", "价值链步骤", (s) => `<span class="tag">${esc(s.actor)}</span> ${esc(s.action)}`, "value-chain");
    const models = table(
        ["业务模式", "适用场景", "关键机制", "说明"],
        (doc.businessModels || []).map((m) => [esc(m.name), esc(m.scenario), esc(m.mechanism), esc(m.note)]),
        "businessModels",
        "/businessModels",
        "业务模式",
    );
    const rules = table(
        ["规则编号", "适用范围", "规则"],
        (doc.rules || []).map((r) => [esc(r.id), esc(r.scope), inlineCode(r.text)]),
        "rules",
        "/rules",
        "业务规则",
    );
    return `<section class="section"><h2>参与方与角色</h2>${participants}</section>
<section class="section"><h2>业务主线（价值链）</h2>${chain}</section>
<section class="section"><h2>业务模式</h2>${models}</section>
<section class="section"><h2>业务规则</h2>${rules}</section>`;
}

function renderCapability(doc) {
    const domains = doc.domains || [];
    const legend = doc.legend ? `<p class="muted">${esc(doc.legend)}</p>` : "";
    const body = domains
        .map((d, di) => {
            const items = (d.capabilities || [])
                .map((c, ci) => {
                    const cls = ["cap", c.priority || "edge", c.planned ? "planned" : ""].filter(Boolean).join(" ");
                    const meta = [c.priority === "core" ? "核心" : c.priority === "support" ? "支撑" : "边缘", c.planned ? "规划中" : ""].filter(Boolean).join(" · ");
                    return `<div ${attrs({
                        class: cls,
                        "data-doc-block": "capability",
                        "data-block-key": `${di}/capabilities/${ci}`,
                        "data-block-label": `能力 · ${c.name}`,
                        "data-pointer": `/domains/${di}/capabilities/${ci}`,
                    })}><div class="cap-name" data-doc-block="capability-name" data-block-key="domains/${di}/capabilities/${ci}/name" data-block-label="能力名称 · ${esc(c.name)}" data-pointer="/domains/${di}/capabilities/${ci}/name">${esc(c.name)}</div>${c.description ? `<div class="cap-desc" data-doc-block="capability-description" data-block-key="domains/${di}/capabilities/${ci}/description" data-block-label="能力描述 · ${esc(c.name)}" data-pointer="/domains/${di}/capabilities/${ci}/description">${esc(c.description)}</div>` : ""}<div class="cap-meta">${esc(meta)}</div></div>`;
                })
                .join("");
            return block("capability-domain", `domains/${di}`, `能力域 · ${d.name}`, `/domains/${di}`, `<h3>${esc(d.name)}</h3><div class="cap-grid">${items}</div>`);
        })
        .join("");
    return `<section class="section"><div class="toolbar"><h2>产品能力</h2><div class="filters"><button onclick="filterCaps('all',this)">全部</button><button onclick="filterCaps('core',this)">核心</button><button onclick="filterCaps('support',this)">支撑</button><button onclick="filterCaps('edge',this)">边缘</button><button onclick="filterCaps('planned',this)">规划中</button></div></div>${legend}${body}</section>`;
}

function renderRole(doc) {
    const position = doc.position ? `<p class="lead" data-doc-block="position" data-block-key="position" data-block-label="角色定位" data-pointer="/position">${esc(doc.position)}</p>` : "";
    const journey = (doc.journey || [])
        .map((s, i) => {
            const key = `journey/${i}`;
            const label = s.kind === "message" ? `旅程 · ${s.from || ""} → ${s.to || ""}${s.text ? "：" + s.text : ""}` : `旅程 · ${s.kind || "步骤"}${s.label ? " " + s.label : ""}`;
            let inner;
            if (s.kind === "message") {
                inner = `<span class="tag">${esc(s.from || "")}</span><span class="arrow">${s.return ? "↩" : "→"}</span><span class="tag">${esc(s.to || "")}</span><span class="step-text">${esc(s.text || "")}</span>`;
            } else {
                inner = `<span class="step-control">${esc(s.kind || "")}</span><span class="step-text">${esc(s.label || s.text || "")}</span>`;
            }
            return `<li ${attrs({
                class: "journey-step " + (s.kind === "message" ? "msg" : "ctl"),
                "data-doc-block": "journey",
                "data-block-key": key,
                "data-block-label": label,
                "data-pointer": "/" + key,
            })}>${inner}</li>`;
        })
        .join("");
    const stories = (doc.stories || [])
        .map((s, i) => {
            return block("story", `stories/${i}`, `用户故事 · ${s.title || i + 1}`, `/stories/${i}`, `<div class="story-title">${esc(s.title || "")}</div><div class="story-text">${inlineCode(s.story || "")}</div>`);
        })
        .join("");
    return `<section class="section">${position ? `<div class="card lead-card">${position}</div>` : ""}<h2>用户旅程</h2><ol class="journey">${journey}</ol></section><section class="section"><h2>用户故事</h2><div class="cards">${stories}</div></section>`;
}

function renderArchitecture(doc, opts) {
    const apps = (doc.applications || [])
        .map((a, i) => block("application", `applications/${i}`, `应用 · ${a.name}`, `/applications/${i}`, `<div class="card-title">${esc(a.name)}</div><div class="muted">${esc((a.directories || []).join("、"))}</div><div>${esc(a.responsibility || "")}</div>`))
        .join("");
    const modules = table(
        ["模块", "归属应用", "对应业务域"],
        (doc.modules || []).map((m) => [esc(m.name), esc((m.apps || []).join("、")), esc(m.domain)]),
        "modules",
        "/modules",
        "模块",
    );
    const relations = list(doc.relations || [], "relations", "/relations", "关系", (r) => `<span class="tag">${esc(r.from)}</span> → <span class="tag">${esc(r.to)}</span>${r.label ? `<span class="muted"> · ${esc(r.label)}</span>` : ""}`);
    const tech = (doc.techChoices || [])
        .map((t, ti) => {
            const rows = (t.items || [])
                .map((it, ii) => `<tr ${attrs({
                    "data-doc-block": "tech-choice",
                    "data-block-key": `techChoices/${ti}/items/${ii}`,
                    "data-block-label": `技术选型 · ${t.app} · ${it.dimension}`,
                    "data-pointer": `/techChoices/${ti}/items/${ii}`,
                })}><td>${esc(it.dimension)}</td><td>${inlineCode(it.choice || "")}</td><td>${esc(it.note || "")}</td></tr>`)
                .join("");
            return block("tech-app", `techChoices/${ti}`, `技术选型 · ${t.app}`, `/techChoices/${ti}`, `<h3>${esc(t.app)}</h3><div class="table-wrap"><table><thead><tr><th>维度</th><th>选型</th><th>说明</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        })
        .join("");
    const versions = list(doc.versionCompatibility || [], "versionCompatibility", "/versionCompatibility", "版本兼容", (v) => inlineCode(v));
    const infra = table(
        ["依赖", "类型", "用途"],
        (doc.infrastructure || []).map((x) => [esc(x.dependency), esc(x.type), inlineCode(x.purpose)]),
        "infrastructure",
        "/infrastructure",
        "基础设施",
    );
    return `<section class="section"><h2>应用划分</h2><div class="cards">${apps}</div></section>
<section class="section"><h2>模块划分</h2>${modules}</section>
<section class="section"><h2>应用与模块关系</h2>${relations}</section>
${renderDiagrams(doc, opts)}
<section class="section"><h2>技术选型</h2>${tech}</section>
<section class="section"><h2>版本与兼容</h2>${versions}</section>
<section class="section"><h2>基础设施摘要</h2>${infra}${doc.deployNotes ? `<p class="muted">${esc(doc.deployNotes)}</p>` : ""}</section>`;
}

function renderConstraints(doc) {
    const items = (doc.items || [])
        .map((it, i) => block("constraint", `items/${i}`, `约束 · ${it.category}`, `/items/${i}`, `<div class="card-title">${esc(it.category)}</div><div>${inlineCode(it.requirement || "")}</div>`))
        .join("");
    return `<section class="section"><h2>非功能约束</h2><div class="cards">${items}</div></section>`;
}

function renderContract(doc, opts) {
    const codeData = (opts && opts.codeData) || null;
    const files = (codeData && codeData.files) || {};
    const codeReady = !!(codeData && codeData.ready);
    const entryHtml = (entry, side, baseKey, pointer) => {
        const fileInfo = files[entry.file] || { nodes: [], calls: [] };
        const nodes = fileInfo.nodes || [];
        const functions = (entry.functions || [])
            .map((fn, fi) => {
                const sym = nodes.find((n) => n.name === fn && ["function", "method", "class", "variable", "constant"].includes(n.kind));
                const callInfo = sym ? (fileInfo.calls || []).filter((c) => c.source === sym.id || c.target === sym.id).slice(0, 12) : [];
                const detail = sym
                    ? `<div class="fn-signature"><code>${esc(sym.signature || sym.name)}</code></div><div class="muted">${esc(sym.kind)} · ${esc(entry.file)}:${sym.startLine}</div>${callInfo.length ? `<div class="calls">${callInfo.map((c) => `<span class="call-chip">${c.source === sym.id ? "→ " + esc(c.targetName) : "← " + esc(c.sourceName)}</span>`).join("")}</div>` : ""}`
                    : `<div class="warning">${codeReady ? "CodeGraph 未找到该函数符号：" + esc(fn) : "CodeGraph 索引未就绪；仅显示文档声明。"}</div>`;
                return block("contract-function", `${baseKey}/functions/${fi}`, `${entry.title} · ${fn}`, `${pointer}/functions/${fi}`, `<div class="fn-name">${esc(fn)}</div>${detail}`);
            })
            .join("");
        return block("contract-entry", baseKey, `${side === "inbound" ? "对外发布" : "对外调用"} · ${entry.title || entry.id}`, pointer, `<div class="card-title">${esc(entry.title || entry.id)} <span class="badge ${side}">${side}</span>${entry.target ? ` <span class="muted">→ ${esc(entry.target)}</span>` : ""}</div><div class="file-path">${esc(entry.file)}</div><div class="fn-list">${functions}</div>`);
    };
    const componentList = doc.components || [];
    const byComponentId = {};
    for (const c of componentList) byComponentId[c.id] = c;
    const links = [];
    componentList.forEach((c, ci) => {
        (c.outbound || []).forEach((e, ei) => {
            if (!e || !e.target) return;
            const target = byComponentId[e.target];
            const targetInbound = target
                ? (target.inbound || []).map((x) => x.title || x.id).join("、")
                : "";
            links.push(
                block(
                    "contract-link",
                    `links/${ci}/${ei}`,
                    `跨组件调用 · ${c.name || c.id} → ${e.target}`,
                    `/components/${ci}/outbound/${ei}`,
                    `<span class="tag">${esc(c.name || c.id)}</span><span class="edge-arrow">→</span><span class="tag">${esc(e.target)}</span><span class="muted"> · ${esc(e.title || e.id)}${targetInbound ? " → " + esc(targetInbound) : ""}</span>`,
                ),
            );
        });
    });
    const linkHtml = links.length ? `<div class="links">${links.join("")}</div>` : "";
    const components = componentList
        .map((c, ci) => {
            const inbound = (c.inbound || []).map((e, ei) => entryHtml(e, "inbound", `components/${ci}/inbound/${ei}`, `/components/${ci}/inbound/${ei}`)).join("") || `<p class="empty">暂无</p>`;
            const outbound = (c.outbound || []).map((e, ei) => entryHtml(e, "outbound", `components/${ci}/outbound/${ei}`, `/components/${ci}/outbound/${ei}`)).join("") || `<p class="empty">暂无</p>`;
            return block("contract-component", `components/${ci}`, `组件 · ${c.name || c.id}`, `/components/${ci}`, `<h3>${esc(c.name || c.id)}</h3><div class="contract-columns"><div><h4>inbound</h4>${inbound}</div><div><h4>outbound</h4>${outbound}</div></div>`);
        })
        .join("");
    const errorRetry = doc.errorRetry || {};
    const labels = {
        response: "错误响应字段",
        retryable: "可重试范围",
        idempotencyBackoff: "幂等与退避",
        retryAfter: "Retry-After",
        branching: "分支判定",
    };
    const errorHtml = Object.keys(labels)
        .filter((k) => typeof errorRetry[k] === "string" && errorRetry[k].trim())
        .map((k, i) => block("contract-error", `errorRetry/${k}`, `错误与重试契约 · ${labels[k]}`, `/errorRetry/${k}`, `<div class="card-title">${esc(labels[k])}</div><div>${inlineCode(errorRetry[k])}</div>`))
        .join("");
    const codeState = codeData ? (codeReady ? `<span class="badge ok">CodeGraph 已索引</span>` : `<span class="badge warn">CodeGraph 未就绪</span>`) : "";
    return `<section class="section"><div class="toolbar"><h2>组件契约</h2>${codeState}</div>${linkHtml}${components}</section>${errorHtml ? `<section class="section"><h2>错误与重试契约</h2><div class="cards">${errorHtml}</div></section>` : ""}`;
}

function renderDomainMap(doc, opts) {
    const domains = table(
        ["业务域", "类型", "职责", "核心聚合", "依赖", "被依赖"],
        (doc.domains || []).map((d) => [esc(d.name), esc(d.type), esc(d.responsibility), esc((d.aggregates || []).join("、")), esc((d.dependsOn || []).join("、")), esc((d.dependedBy || []).join("、"))]),
        "domains",
        "/domains",
        "业务域",
    );
    const deps = table(
        ["域", "关联域", "依赖方向"],
        (doc.dependencies || []).map((d) => [esc(d.from), esc(d.to), esc(d.direction || d.note || "")]),
        "dependencies",
        "/dependencies",
        "依赖",
    );
    const mods = table(
        ["源", "关系", "目标", "依据 / 说明"],
        (doc.moduleRelations || []).map((m) => [esc(m.from), esc(m.relation), esc(m.to), inlineCode(m.evidence || "")]),
        "moduleRelations",
        "/moduleRelations",
        "模块关系",
    );
    return `<section class="section"><h2>业务域清单</h2>${domains}</section><section class="section"><h2>业务域依赖关系</h2>${deps}</section><section class="section"><h2>模块关系</h2>${mods}</section>${renderDiagrams(doc, opts)}`;
}

function renderDataModelMap(doc, opts) {
    const modelMap = new Map();
    for (const m of doc.models || []) {
        const key = [m.model, m.domain, m.aggregate].join("\u0000");
        if (!modelMap.has(key)) modelMap.set(key, { model: m.model, domain: m.domain, aggregate: m.aggregate, assets: [] });
        modelMap.get(key).assets.push({ asset: m.asset, storage: m.storage, type: m.type });
    }
    const modelKeys = Array.from(modelMap.keys());
    const models = Array.from(modelMap.values())
        .map((m, i) => {
            const rows = m.assets
                .map((a, ai) => `<tr ${attrs({
                    "data-doc-block": "model-asset",
                    "data-block-key": `models/${i}/assets/${ai}`,
                    "data-block-label": `资产 · ${a.asset}`,
                    "data-pointer": `/models/${i}/assets/${ai}`,
                })}><td>${esc(a.asset)}</td><td>${esc(a.storage)}</td><td>${esc(a.type)}</td></tr>`)
                .join("");
            return block("data-model", `models/${i}`, `数据模型 · ${m.model}`, `/models/${i}`, `<h3>${esc(m.model)} <span class="muted">${esc(m.domain || "")}</span></h3><div class="table-wrap"><table><thead><tr><th>数据资产</th><th>存储介质</th><th>类型</th></tr></thead><tbody>${rows}</tbody></table></div>`);
        })
        .join("");
    const storages = table(
        ["存储类型", "技术", "承载数据", "备注"],
        (doc.storages || []).map((s) => [esc(s.kind), esc(s.tech), esc(s.carries), esc(s.note)]),
        "storages",
        "/storages",
        "存储",
    );
    const panorama = (doc.panorama || [])
        .map((p, i) => block("panorama-group", `panorama/${i}`, `数据全景 · ${p.storage}`, `/panorama/${i}`, `<h3>${esc(p.storage)}</h3><div class="chips">${(p.items || []).map((it) => `<span class="node-chip ${it.type === "技术数据" ? "tech" : "biz"}">${esc(it.name)}</span>`).join("")}</div>`))
        .join("");
    return `<section class="section"><h2>数据模型清单</h2>${models}</section><section class="section"><h2>存储选型与拓扑</h2>${storages}</section>${panorama ? `<section class="section"><h2>数据全景</h2><div class="graph-groups">${panorama}</div></section>` : ""}${renderDiagrams(doc, opts)}`;
}

function renderDomain(doc, opts) {
    const aggregates = (doc.aggregates || [])
        .map((a, ai) => {
            const rules = (a.rules || [])
                .map((r, ri) => block("rule", `aggregates/${ai}/rules/${ri}`, `规则 ${r.id || ri + 1}`, `/aggregates/${ai}/rules/${ri}`, `<span class="rule-id">${esc(r.id || "")}</span> <span>${inlineCode(r.text || "")}</span>`))
                .join("");
            const states = (a.states || [])
                .map((st, si) => {
                    const stateChips = (st.states || []).map((s) => `<span class="state-chip">${esc(s.label || s.key)}</span>`).join("");
                    const transitions = (st.transitions || [])
                        .map((t, ti) => block("transition", `aggregates/${ai}/states/${si}/transitions/${ti}`, `状态迁移 · ${t.fromLabel || t.from} → ${t.toLabel || t.to}`, `/aggregates/${ai}/states/${si}/transitions/${ti}`, `<span class="tag">${esc(t.fromLabel || t.from)}</span> → <span class="tag">${esc(t.toLabel || t.to)}</span><span class="muted">${t.trigger ? "：" + esc(t.trigger) : ""}</span>`))
                        .join("");
                    return block("state-machine", `aggregates/${ai}/states/${si}`, `状态语义 · ${st.name || a.name}`, `/aggregates/${ai}/states/${si}`, `<div class="card-title">${esc(st.name || "状态")}</div><div class="chips">${stateChips}</div><div class="transitions">${transitions || `<p class="empty">暂无迁移</p>`}</div>`);
                })
                .join("");
            const events = a.events && a.events.length
                ? list(a.events, `aggregates/${ai}/events`, `/aggregates/${ai}/events`, "领域事件", (e) => `${e.id ? `<span class="tag">${esc(e.id)}</span> ` : ""}${esc(e.name || e.text || "")}${e.description ? `<span class="muted">：${esc(e.description)}</span>` : ""}`)
                : `<p class="empty">暂无领域事件</p>`;
            const notes = a.stateNotes && a.stateNotes.length ? `<div class="notes">${a.stateNotes.map((n) => `<p class="muted">${inlineCode(n)}</p>`).join("")}</div>` : "";
            return block("aggregate", `aggregates/${ai}`, `聚合 · ${a.name}`, `/aggregates/${ai}`, `<h2>${esc(a.name)}</h2><div class="lead" data-doc-block="aggregate-responsibility" data-block-key="aggregates/${ai}/responsibility" data-block-label="聚合职责 · ${esc(a.name)}" data-pointer="/aggregates/${ai}/responsibility">${esc(a.responsibility || "")}</div><h3>业务规则</h3><div class="rules">${rules || `<p class="empty">暂无规则</p>`}</div>${states ? `<h3>状态语义</h3>${states}${notes}` : ""}<h3>领域事件</h3>${events}`, { className: "aggregate" });
        })
        .join("");
    const notes = doc.notes && doc.notes.length ? `<section class="section"><h2>边界</h2>${list(doc.notes, "notes", "/notes", "边界说明", (n) => inlineCode(n))}</section>` : "";
    return `${aggregates}${notes}${renderDiagrams(doc, opts)}`;
}

function renderDataModel(doc, opts) {
    const models = (doc.models || [])
        .map((m, mi) => {
            const assets = table(
                ["数据资产", "存储介质", "类型"],
                (m.assets || []).map((a) => [esc(a.asset), esc(a.storage), esc(a.type)]),
                `models/${mi}/assets`,
                `/models/${mi}/assets`,
                "数据资产",
            );
            const entities = table(
                ["存储介质", "存储实体", "表 / 文件", "归属模型", "用途", "数据构建方式"],
                (m.storageEntities || []).map((s) => [esc(s.medium), esc(s.entity), inlineCode(s.tableFile || ""), esc(s.ownerModel), esc(s.purpose), esc(s.build)]),
                `models/${mi}/storageEntities`,
                `/models/${mi}/storageEntities`,
                "存储实体",
            );
            const er = m.er ? `<h3>数据关系（ER）</h3>${renderGraph(m.er, `models/${mi}/er`, `/models/${mi}/er`, "ER")}` : "";
            const flows = m.flows ? `<h3>数据流转</h3>${renderGraph(m.flows, `models/${mi}/flows`, `/models/${mi}/flows`, "数据流转")}` : "";
            return `<section class="section model-section">${block("data-model", `models/${mi}`, `数据模型 · ${m.name}`, `/models/${mi}`, `<h2>${esc(m.name)}</h2><h3>数据资产</h3>${assets}<h3>存储实体</h3>${entities}${er}${flows}`, { className: "aggregate" })}</section>`;
        })
        .join("");
    return `${models}${renderDiagrams(doc, opts)}`;
}

const TYPE_BODY = {
    glossary: renderGlossary,
    business: renderBusiness,
    capability: renderCapability,
    role: renderRole,
    architecture: renderArchitecture,
    constraints: renderConstraints,
    contract: renderContract,
    "domain-map": renderDomainMap,
    "data-model-map": renderDataModelMap,
    domain: renderDomain,
    "data-model": renderDataModel,
};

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
.fn-list{display:grid;gap:6px;margin-top:8px}.fn-list .blk{margin:0;padding:8px 10px}.fn-name{font-weight:600;font-family:ui-monospace,monospace}.fn-signature{font-size:11px;margin-top:3px;overflow-x:auto}.file-path{font-family:ui-monospace,monospace;font-size:11px;color:var(--muted)}.contract-columns{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:720px){.contract-columns{grid-template-columns:1fr}}.calls{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}.call-chip{font-size:10px;background:var(--code);border-radius:4px;padding:1px 5px}
.diagram-title{font-weight:600;margin-bottom:6px}.diagram-frame-wrap{height:560px;border:1px solid var(--border);border-radius:6px;overflow:auto;background:#fff;position:relative}.diagram-svg{width:100%;min-height:100%}.diagram-svg svg{display:block;max-width:100%;height:auto}.diagram-loading{position:absolute;left:12px;top:12px;color:var(--muted);font-size:12px}.links{display:grid;gap:6px;margin:8px 0}.links .blk{margin:0;padding:7px 10px}
code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;background:var(--code);padding:1px 4px;border-radius:4px;font-size:11px}
.toast{position:fixed;right:18px;bottom:18px;background:var(--text);color:var(--bg);padding:8px 12px;border-radius:6px;font-size:12px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:99}.toast.show{opacity:.95}
.quote-bar{position:fixed;z-index:2147483646;display:none;align-items:center;gap:2px;padding:2px;border-radius:8px;background:var(--panel);box-shadow:0 0 0 1px var(--border),0 4px 14px rgba(15,23,42,.14)}.quote-bar.show{display:inline-flex}.quote-bar-btn{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border:0;border-radius:4px;background:transparent;color:var(--text);font-family:inherit;font-size:13px;font-weight:530;line-height:20px;letter-spacing:-.04px;cursor:pointer;white-space:nowrap}.quote-bar-btn:hover{background:var(--soft)}.quote-bar-btn:active{background:color-mix(in srgb,var(--accent) 12%,transparent)}.quote-bar-btn svg{width:16px;height:16px;display:block;flex-shrink:0}@media print{body{padding:0}.blk{break-inside:avoid}}
`;
}

function bridgeScript(docPath, docType) {
    return `
(function(){
  var DOC_PATH = ${safeJson(docPath || "")};
  var DOC_TYPE = ${safeJson(docType || "")};
  var toastTimer = null;
  var bar = null;
  var pending = null;
  function toast(text){
    var el = document.getElementById("toast");
    if(!el) return;
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ el.classList.remove("show"); }, 1600);
  }
  function closest(node, selector){
    var el = node && node.nodeType === 1 ? node : node && node.parentElement;
    return el && el.closest ? el.closest(selector) : null;
  }
  function post(payload){
    if (!(window.opencode && typeof window.opencode.postMessage === "function")) {
      toast("引用失败：宿主桥接未就绪");
      return false;
    }
    try {
      window.opencode.postMessage(payload);
      return true;
    } catch (_) {
      toast("引用失败：宿主桥接未就绪");
      return false;
    }
  }
  function sendQuote(payload, comment, focus){
    return post(Object.assign({}, payload, {
      type: "doc-quote",
      comment: String(comment || "").trim(),
      focus: focus !== false
    }));
  }
  function makePayload(attrs, text){
    var pointer = attrs.pointer || "/";
    return {
      type: "doc-quote",
      docPath: DOC_PATH,
      docType: DOC_TYPE,
      blockKey: attrs.blockKey || "",
      pointer: pointer,
      blockKind: attrs.kind || "block",
      label: attrs.label || "",
      text: String(text || "").trim().slice(0, 20000),
      nodeId: attrs.nodeId || "",
      edgeId: attrs.edgeId || "",
      source: DOC_PATH + "#" + pointer
    };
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
    } catch(_) {
      return { left: 8, right: 8, top: 8, bottom: 8, width: 0, height: 0 };
    }
  }
  function diagramAttrs(diagram, kind, label, keySuffix, pointerSuffix, nodeId, edgeId){
    var basePointer = diagram.getAttribute("data-pointer") || "/diagrams";
    var baseKey = diagram.getAttribute("data-block-key") || "";
    var baseLabel = diagram.getAttribute("data-diagram-title") || diagram.getAttribute("data-block-label") || "";
    return {
      pointer: basePointer + pointerSuffix,
      blockKey: baseKey + keySuffix,
      kind: kind,
      label: baseLabel + " · " + (label || kind),
      nodeId: nodeId || "",
      edgeId: edgeId || ""
    };
  }
  function payloadForSelection(selObj){
    var range = selObj.getRangeAt(0);
    var text = String(selObj).trim();
    if (!text) return null;
    var anchorEl = range.startContainer && range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer && range.startContainer.parentElement;
    var focusEl = range.endContainer && range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer && range.endContainer.parentElement;
    var diagram = closest(anchorEl, "[data-diagram-id][data-pointer]");
    if (diagram) {
      var node = closest(anchorEl, "[data-node-id]");
      var edge = closest(anchorEl, "[data-edge-id]");
      if (node) {
        var nid = node.getAttribute("data-node-id") || "";
        if (nid && nid.indexOf("+") < 0) {
          var nlabel = node.getAttribute("data-node-label") || (node.textContent || "").trim().slice(0, 80);
          return makePayload(diagramAttrs(diagram, "diagram-node", nlabel, "/node/" + nid, "/node/" + nid, nid, ""), text);
        }
      }
      if (edge) {
        var eid = edge.getAttribute("data-edge-id") || "";
        if (eid) {
          var elabel = edge.getAttribute("data-edge-label") || (edge.textContent || "").trim().slice(0, 120) || eid;
          return makePayload(diagramAttrs(diagram, "diagram-edge", elabel, "/edge/" + eid, "/edge/" + eid, "", eid), text);
        }
      }
      var dlabel = diagram.getAttribute("data-diagram-title") || diagram.getAttribute("data-block-label") || "";
      return makePayload(diagramAttrs(diagram, "diagram-text", dlabel, "/text", "/text", "", ""), text);
    }
    var el = closest(anchorEl, "[data-block-key],[data-pointer]");
    if (!el && focusEl) el = closest(focusEl, "[data-block-key],[data-pointer]");
    if (el) {
      return makePayload({
        pointer: el.getAttribute("data-pointer") || "/",
        blockKey: el.getAttribute("data-block-key") || "",
        kind: el.getAttribute("data-doc-block") || "block",
        label: el.getAttribute("data-block-label") || ""
      }, text);
    }
    var titleEl = document.querySelector("h1");
    return makePayload({
      pointer: "/",
      blockKey: "document",
      kind: "document",
      label: (titleEl && titleEl.textContent) || "文档内容"
    }, text);
  }
  function clampLeft(center, width){
    var max = Math.max(8, window.innerWidth - width - 8);
    return Math.min(Math.max(8, center - width / 2), max);
  }
  function placeBar(rect){
    var height = bar.offsetHeight || 0;
    var width = bar.offsetWidth || 0;
    var below = rect.bottom + 8;
    var top = below + height <= window.innerHeight - 8 ? below : Math.max(8, rect.top - 8 - height);
    bar.style.left = clampLeft((rect.left + rect.right) / 2, width) + "px";
    bar.style.top = top + "px";
  }
  function hideBar(){
    if (bar) bar.classList.remove("show");
    pending = null;
  }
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
      if (sendQuote(item.payload, "", true)) hideBar();
    });
    document.body.appendChild(bar);
    return bar;
  }
  function showBar(rect, payload){
    ensureBar();
    pending = { payload: payload, rect: rect };
    bar.classList.add("show");
    placeBar(rect);
  }
  function handleSelection(ev){
    if (closest(ev && ev.target, ".quote-bar,input,textarea,button,a,select")) return;
    var selObj = window.getSelection ? window.getSelection() : null;
    var text = selObj ? String(selObj).trim() : "";
    if (!text || !selObj || !selObj.rangeCount) {
      hideBar();
      return;
    }
    var payload = payloadForSelection(selObj);
    if (!payload) return;
    showBar(selectionRect(selObj), payload);
  }
  document.addEventListener("click", function(ev){
    var t = ev.target;
    if (!t || !t.closest) return;
    if (t.closest(".quote-bar,input,textarea,button,a,select")) return;
    try { if (String(window.getSelection ? window.getSelection() : "").trim()) return; } catch(_) {}
    var wrap = t.closest("[data-diagram-id][data-pointer]");
    if (!wrap) return;
    var node = t.closest("[data-node-id]");
    if (node) {
      var nid = node.getAttribute("data-node-id") || "";
      if (!nid || nid.indexOf("+") >= 0) return;
      var nlabel = node.getAttribute("data-node-label") || (node.textContent || "").trim().slice(0, 80);
      var pnode = makePayload(diagramAttrs(wrap, "diagram-node", nlabel, "/node/" + nid, "/node/" + nid, nid, ""), nlabel || nid);
      sendQuote(pnode, "", true);
      return;
    }
    var edge = t.closest("[data-edge-id]");
    if (edge) {
      var eid = edge.getAttribute("data-edge-id") || "";
      if (!eid) return;
      var elabel = edge.getAttribute("data-edge-label") || (edge.textContent || "").trim().slice(0, 120) || eid;
      var pedge = makePayload(diagramAttrs(wrap, "diagram-edge", elabel, "/edge/" + eid, "/edge/" + eid, "", eid), elabel);
      sendQuote(pedge, "", true);
    }
  }, true);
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
  document.addEventListener("keydown", function(ev){
    if (ev.key === "Escape") hideBar();
  }, true);
  window.addEventListener("resize", hideBar);
  document.addEventListener("selectionchange", function(){
    try { if (!String(window.getSelection ? window.getSelection() : "").trim()) hideBar(); } catch(_) {}
  });
  var bridgeAnnounced = false;
  var bridgeTries = 0;
  function hasBridge(){
    return !!(window.opencode && typeof window.opencode.postMessage === "function");
  }
  function announceBridge(){
    if (hasBridge()) {
      bridgeAnnounced = true;
      return true;
    }
    return false;
  }
  if (!announceBridge()) {
    var bridgeTimer = setInterval(function(){
      bridgeTries += 1;
      if (announceBridge() || bridgeTries > 20) {
        clearInterval(bridgeTimer);
        if (!bridgeAnnounced) {
          var warn = document.createElement("div");
          warn.style = "position:fixed;right:12px;bottom:12px;padding:6px 10px;background:#b45309;color:#fff;font-size:12px;border-radius:6px;z-index:2147483647";
          warn.textContent = "宿主桥接未就绪：引用功能无法使用";
          document.body.appendChild(warn);
        }
      }
    }, 250);
  }
  window.filterRows = function(q){
    var needle = String(q || "").toLowerCase();
    var rows = document.querySelectorAll("#terms-table tbody tr");
    for (var i=0;i<rows.length;i++) rows[i].style.display = (!needle || (rows[i].getAttribute("data-search")||"").toLowerCase().indexOf(needle) >= 0) ? "" : "none";
  };
  window.filterCaps = function(kind, btn){
    var caps = document.querySelectorAll(".cap");
    for (var i=0;i<caps.length;i++) {
      var show = kind === "all" || (kind === "planned" ? caps[i].classList.contains("planned") : caps[i].classList.contains(kind));
      caps[i].style.display = show ? "" : "none";
    }
    var btns = document.querySelectorAll(".filters button");
    for (var j=0;j<btns.length;j++) btns[j].classList.remove("active");
    if (btn) btn.classList.add("active");
  };
})();`;
}

function buildHtml(doc, opts) {
    const options = opts || {};
    const type = doc.type;
    const info = TYPES[type] || { label: type || "文档" };
    const renderer = TYPE_BODY[type];
    const body = renderer ? renderer(doc, options) : `<p class="empty">未知文档类型：${esc(type)}</p>`;
    const codeRefs = doc.codeRefs && doc.codeRefs.length
        ? `<section class="section"><h2>相关代码</h2>${list(doc.codeRefs, "codeRefs", "/codeRefs", "代码", (c) => `${esc(c.title)}：${(c.paths || []).map((p) => `<code>${esc(p)}</code>`).join(" ")}`)}</section>`
        : "";
    const desc = doc.description
        ? `<div class="desc" data-doc-block="description" data-block-key="description" data-block-label="文档描述" data-pointer="/description">${inlineCode(doc.description)}</div>`
        : "";
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(doc.title || info.label)}</title>
<style>${commonCss()}</style>
</head>
<body data-doc-type="${esc(type || "")}">
<div class="header"><div class="meta"><span class="badge">${esc(info.label)}</span><span>${esc(options.docPath || "")}</span></div><h1 data-doc-block="title" data-block-key="title" data-block-label="文档标题" data-pointer="/title">${esc(doc.title || info.label)}</h1>${desc}</div>
${body}
${codeRefs}
<div id="toast" class="toast"></div>
<script>${bridgeScript(options.docPath || "", type || "")}</script>
</body>
</html>`;
}

module.exports = {
    buildHtml,
    esc,
};
