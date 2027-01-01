// DOMAIN docs: entity ontology parsing, validation and graph building.

const { normalizePath, dirname, normalizeRelative, decodeUrlPath } = require("./path-utils");

const DOMAIN_ROOT = "docs/DOMAIN/";
const ENTITY_TYPES = ["业务对象", "只读视图"];
const LINK_CARDINALITIES = ["1:1", "1:N", "N:1", "N:M"];
const PROPERTY_FLAGS = ["必填", "可选", "派生"];
const SUBSECTIONS = ["属性", "关系", "规则", "Action", "Function", "事件"];
const LINK_RE = /\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;

function parseDomainPath(rel) {
    const p = normalizePath(rel);
    const match = /^docs\/DOMAIN\/([^/]+)\/DOMAIN\.md$/.exec(p);
    if (!match) return { valid: false, domain: "" };
    return { valid: true, domain: match[1] };
}

function parseDataPath(rel) {
    const p = normalizePath(rel);
    const match = /^docs\/DOMAIN\/([^/]+)\/data\/([^/]+)\.md$/.exec(p);
    if (!match) return { valid: false, domain: "", slug: "" };
    return { valid: true, domain: match[1], slug: match[2] };
}

function parseBullet(text) {
    const match = /^- ([^：:]+)：(.+)$/.exec(text);
    if (!match) return null;
    return { name: match[1].trim(), description: match[2].trim() };
}

function scanLines(text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    let fence = null;
    for (const line of lines) {
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            out.push("");
            continue;
        }
        out.push(fence ? "" : line);
    }
    return out;
}

function parseMarkdownLink(raw) {
    const clean = decodeUrlPath(raw).trim();
    const hashIndex = clean.indexOf("#");
    const pathPart = hashIndex >= 0 ? clean.slice(0, hashIndex) : clean;
    const anchor = hashIndex >= 0 ? clean.slice(hashIndex + 1) : "";
    return { pathPart: pathPart.trim(), anchor: anchor.trim() };
}

function parseLocalLink(raw) {
    const match = /^\[([^\]]+)\]\(#([^)]+)\)$/.exec(raw.trim());
    if (!match) return null;
    let anchor = match[2].trim();
    try {
        anchor = decodeURIComponent(anchor);
    } catch {
        // keep raw anchor
    }
    return { label: match[1].trim(), anchor };
}

function newEntity(name) {
    return {
        name,
        entityType: "",
        aggregateRoot: false,
        aggregateRootRef: null,
        instanceKey: "",
        physicalSources: [],
        descriptionParts: [],
        description: "",
        properties: [],
        links: [],
        rules: [],
        actions: [],
        functions: [],
        events: [],
    };
}

function parseEntityLine(entity, trimmed, path, issues, lineNo) {
    if (trimmed.startsWith("实体类型：")) {
        const value = trimmed.slice("实体类型：".length).trim();
        if (!ENTITY_TYPES.includes(value)) {
            issues.push({ path, message: `${entity.name} 实体类型只能是 ${ENTITY_TYPES.join(" / ")}（第 ${lineNo} 行）` });
        }
        entity.entityType = value;
        return true;
    }
    if (trimmed.startsWith("聚合根：") || trimmed.startsWith("所属聚合根：")) {
        issues.push({ path, message: `${entity.name} 实体头部不再写 聚合根： / 所属聚合根：，改由 ## 聚合根 声明（第 ${lineNo} 行）` });
        return true;
    }
    if (trimmed.startsWith("实例标识：")) {
        entity.instanceKey = trimmed.slice("实例标识：".length).trim();
        return true;
    }
    if (trimmed.startsWith("物理源：")) {
        const sourceText = trimmed.slice("物理源：".length);
        LINK_RE.lastIndex = 0;
        const match = LINK_RE.exec(sourceText);
        if (!match) {
            issues.push({ path, message: `${entity.name} 物理源必须是 Markdown 链接（第 ${lineNo} 行）` });
            return true;
        }
        const linkCount = (sourceText.match(LINK_RE) || []).length;
        if (linkCount > 1) {
            issues.push({ path, message: `${entity.name} 只能有一个物理源文档链接（第 ${lineNo} 行）` });
        }
        const parsed = parseMarkdownLink(match[2]);
        const targetPath = normalizeRelative(dirname(path), parsed.pathPart);
        if (!targetPath) {
            issues.push({ path, message: `${entity.name} 物理源链接不合法（第 ${lineNo} 行）` });
            return true;
        }
        entity.physicalSources.push({ label: match[1].trim(), path: targetPath });
        return true;
    }
    return false;
}

function parseDomainDoc(doc) {
    const path = normalizePath(doc.path);
    const parsedPath = parseDomainPath(path);
    const result = {
        path,
        key: parsedPath.domain,
        title: String(doc.title || parsedPath.domain || "").trim(),
        description: String(doc.description || "").trim(),
        relations: [],
        entities: [],
    };
    const issues = [];
    const lines = scanLines(doc.text || "");
    let section = null;
    let entity = null;
    let subsection = null;
    const entityNames = new Set();
    const rootEntries = [];
    const viewEntries = [];
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const trimmed = line.trim();
        const lineNo = index + 1;
        const heading = /^(#{2,4})\s+(.+?)\s*$/.exec(trimmed);
        if (heading) {
            const level = heading[1].length;
            const title = heading[2].trim();
            if (level === 2) {
                section = title;
                entity = null;
                subsection = null;
                if (title === "领域关系") {
                    issues.push({ path, message: "DOMAIN 文档不再使用 ## 领域关系；跨域关系写在实体 #### 关系 / #### 事件，无实体关系的依赖写 ## 边界说明" });
                }
                continue;
            }
            if (level === 3) {
                if (section !== "实体") {
                    entity = null;
                    subsection = null;
                    continue;
                }
                if (title.endsWith("聚合")) {
                    issues.push({ path, message: `实体标题不再使用「聚合」后缀（第 ${lineNo} 行）：${title}` });
                }
                if (entityNames.has(title)) {
                    issues.push({ path, message: `实体名称重复：${title}` });
                }
                entityNames.add(title);
                entity = newEntity(title);
                result.entities.push(entity);
                subsection = null;
                continue;
            }
            if (level === 4) {
                if (!entity) {
                    subsection = null;
                    continue;
                }
                if (!SUBSECTIONS.includes(title)) {
                    issues.push({ path, message: `${entity.name} 未知小节：${title}（第 ${lineNo} 行）` });
                    subsection = null;
                    continue;
                }
                subsection = title;
                continue;
            }
        }
        if (!trimmed) continue;
        if (section === "领域关系") continue;
        if (section === "聚合根") {
            const rootMatch = /^- \[([^\]]+)\]\(([^)]+)\)(?:：(.+))?$/.exec(trimmed);
            if (!rootMatch) {
                issues.push({ path, message: `聚合根行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}` });
                continue;
            }
            const link = parseLocalLink(rootMatch[1] ? `[${rootMatch[1]}](${rootMatch[2]})` : "");
            if (!link || link.anchor !== link.label) {
                issues.push({ path, message: `聚合根必须是本实体链接 [名称](#名称)（第 ${lineNo} 行）` });
                continue;
            }
            const internals = [];
            const rawInternals = (rootMatch[3] || "").trim();
            if (rawInternals && rawInternals !== "无内部实体") {
                for (const part of rawInternals.split("、")) {
                    const internalMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part.trim());
                    if (!internalMatch) {
                        issues.push({ path, message: `${link.label} 内部实体列表格式不合法（第 ${lineNo} 行）：${part.trim().slice(0, 40)}` });
                        continue;
                    }
                    const internalLink = parseLocalLink(part.trim());
                    if (!internalLink || internalLink.anchor !== internalLink.label) {
                        issues.push({ path, message: `${link.label} 内部实体必须是本实体链接 [名称](#名称)（第 ${lineNo} 行）` });
                        continue;
                    }
                    internals.push({ label: internalLink.label, name: internalLink.anchor });
                }
            }
            rootEntries.push({ label: link.label, name: link.anchor, internals });
            continue;
        }
        if (section === "只读视图") {
            const viewMatch = /^- \[([^\]]+)\]\(([^)]+)\)(?:：.+)?$/.exec(trimmed);
            if (!viewMatch) {
                issues.push({ path, message: `只读视图行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}` });
                continue;
            }
            const link = parseLocalLink(`[${viewMatch[1]}](${viewMatch[2]})`);
            if (!link || link.anchor !== link.label) {
                issues.push({ path, message: `只读视图必须是本实体链接 [名称](#名称)（第 ${lineNo} 行）` });
                continue;
            }
            viewEntries.push({ label: link.label, name: link.anchor });
            continue;
        }
        if (section !== "实体" || !entity) continue;
        if (!subsection) {
            if (parseEntityLine(entity, trimmed, path, issues, lineNo)) continue;
            entity.descriptionParts.push(trimmed);
            continue;
        }
        if (subsection === "属性") {
            const match = /^- `([^`]+)`（([^）]+)）：(.+)$/.exec(trimmed);
            if (!match) {
                issues.push({ path, message: `${entity.name} 属性行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}` });
                continue;
            }
            const name = match[1].trim();
            const parts = match[2].split(/[，,]/).map((item) => item.trim()).filter(Boolean);
            const type = parts.shift() || "";
            const flags = parts;
            if (!type) issues.push({ path, message: `${entity.name} 属性缺少类型：${name}` });
            if (!flags.length || flags.some((flag) => !PROPERTY_FLAGS.includes(flag))) {
                issues.push({ path, message: `${entity.name} 属性约束只能是 ${PROPERTY_FLAGS.join(" / ")}：${name}` });
            }
            if (new Set(flags).size !== flags.length) {
                issues.push({ path, message: `${entity.name} 属性约束重复：${name}` });
            }
            if (flags.includes("派生") && flags.includes("必填")) {
                issues.push({ path, message: `${entity.name} 派生属性不能再标必填：${name}` });
            }
            entity.properties.push({ name, type, flags, description: match[3].trim() });
            continue;
        }
        if (subsection === "关系") {
            const match = /^- ([^（(：:]+)（([^）]+)）→ \[([^\]]+)\]\(([^)]+)\)：(.+)$/.exec(trimmed);
            if (!match) {
                issues.push({ path, message: `${entity.name} 关系行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}` });
                continue;
            }
            const name = match[1].trim();
            const cardinality = match[2].trim();
            if (!name || /[：:]/.test(name)) {
                issues.push({ path, message: `${entity.name} 关系名不合法：${name}` });
            }
            if (!LINK_CARDINALITIES.includes(cardinality)) {
                issues.push({ path, message: `${entity.name} 关系基数只能是 ${LINK_CARDINALITIES.join(" / ")}：${name}` });
            }
            const parsedLink = parseMarkdownLink(match[4]);
            if (!parsedLink.anchor) {
                issues.push({ path, message: `${entity.name} 关系目标缺少实体锚点：${name}` });
                continue;
            }
            const targetPath = parsedLink.pathPart
                ? normalizeRelative(dirname(path), parsedLink.pathPart)
                : path;
            if (!targetPath) {
                issues.push({ path, message: `${entity.name} 关系目标链接不合法：${name}` });
                continue;
            }
            entity.links.push({
                name,
                cardinality,
                targetLabel: match[3].trim(),
                targetPath,
                targetAnchor: parsedLink.anchor,
                description: match[5].trim(),
            });
            continue;
        }
        if (subsection === "规则") {
            if (!/^\d+\.\s+.+/.test(trimmed)) {
                issues.push({ path, message: `${entity.name} 规则行不合法（第 ${lineNo} 行）` });
            } else {
                entity.rules.push(trimmed);
            }
            continue;
        }
        if (subsection === "Action" || subsection === "Function") {
            const bullet = parseBullet(trimmed);
            if (!bullet) {
                issues.push({ path, message: `${entity.name} ${subsection} 行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}` });
                continue;
            }
            if (/[：:]/.test(bullet.name)) {
                issues.push({ path, message: `${entity.name} ${subsection} 名称不能含冒号：${bullet.name}` });
            }
            if (subsection === "Function" && !bullet.description.includes("→")) {
                issues.push({ path, message: `${entity.name} Function 缺少 →：${bullet.name}` });
            }
            (subsection === "Action" ? entity.actions : entity.functions).push(bullet);
            continue;
        }
        if (subsection === "事件") {
            const bullet = parseBullet(trimmed);
            if (!bullet) {
                issues.push({ path, message: `${entity.name} 事件行不合法（第 ${lineNo} 行）` });
                continue;
            }
            entity.events.push(bullet);
        }
    }
    for (const item of result.entities) {
        item.description = item.descriptionParts.join("\n");
        delete item.descriptionParts;
        if (!item.entityType) issues.push({ path, message: `${item.name} 缺少实体类型` });
        if (!item.instanceKey) issues.push({ path, message: `${item.name} 缺少实例标识` });
        if (!item.physicalSources.length) issues.push({ path, message: `${item.name} 缺少物理源链接` });
        if (item.physicalSources.length > 1) issues.push({ path, message: `${item.name} 只能有一个物理源文档链接` });
        const ownActions = new Set(item.actions.map((action) => action.name));
        const ownEvents = new Set(item.events.map((event) => event.name));
        for (const action of item.actions) {
            if (/(?<!不)产生(?!「)/.test(action.description)) {
                issues.push({ path, message: `${item.name} Action 事件名需用「事件名」：${action.name}` });
            }
            const produced = [];
            for (const match of action.description.matchAll(/「([^」]+)」/g)) {
                if (!ownEvents.has(match[1])) {
                    issues.push({ path, message: `${item.name} Action 引用了未在本实体声明的事件：${match[1]}` });
                } else if (!produced.includes(match[1])) {
                    produced.push(match[1]);
                }
            }
            action.producedEvents = produced;
        }
        for (const event of item.events) {
            const triggered = [];
            for (const match of event.description.matchAll(/触发\s*Action((?:\s*「[^」]+」)+)/g)) {
                for (const ref of match[1].matchAll(/「([^」]+)」/g)) {
                    if (!ownActions.has(ref[1])) {
                        issues.push({ path, message: `${item.name} 事件引用了未在本实体声明的 Action：${ref[1]}` });
                    } else if (!triggered.includes(ref[1])) {
                        triggered.push(ref[1]);
                    }
                }
            }
            event.triggeredActions = triggered;
        }
    }
    const entityByName = new Map(result.entities.map((item) => [item.name, item]));
    const rootSeen = new Set();
    const internalOwner = new Map();
    for (const entry of rootEntries) {
        if (rootSeen.has(entry.name)) {
            issues.push({ path, message: `聚合根重复声明：${entry.name}` });
        }
        rootSeen.add(entry.name);
        const rootEntity = entityByName.get(entry.name);
        if (!rootEntity) {
            issues.push({ path, message: `聚合根实体不存在：${entry.name}` });
        } else if (rootEntity.entityType !== "业务对象") {
            issues.push({ path, message: `${entry.name} 聚合根必须是业务对象` });
        } else {
            rootEntity.aggregateRoot = true;
            if (internalOwner.has(entry.name)) {
                issues.push({ path, message: `${entry.name} 不能同时是聚合根和内部实体` });
            }
        }
        for (const internal of entry.internals) {
            if (internal.name === entry.name) {
                issues.push({ path, message: `${entry.name} 不能把自己列为内部实体` });
                continue;
            }
            const child = entityByName.get(internal.name);
            if (!child) {
                issues.push({ path, message: `${entry.name} 的内部实体不存在：${internal.name}` });
                continue;
            }
            if (child.entityType !== "业务对象") {
                issues.push({ path, message: `${entry.name} 的内部实体必须是业务对象：${internal.name}` });
                continue;
            }
            if (rootSeen.has(internal.name) || internalOwner.has(internal.name)) {
                issues.push({ path, message: `实体只能属于一个聚合根：${internal.name}` });
                continue;
            }
            internalOwner.set(internal.name, entry.name);
            child.aggregateRootRef = { label: entry.label, targetPath: path, anchor: entry.name };
        }
    }
    const viewListed = new Set();
    for (const entry of viewEntries) {
        if (viewListed.has(entry.name)) {
            issues.push({ path, message: `只读视图重复声明：${entry.name}` });
        }
        viewListed.add(entry.name);
        const viewEntity = entityByName.get(entry.name);
        if (!viewEntity) {
            issues.push({ path, message: `只读视图实体不存在：${entry.name}` });
        } else if (viewEntity.entityType !== "只读视图") {
            issues.push({ path, message: `${entry.name} 只读视图清单只能列 只读视图 实体` });
        }
    }
    for (const item of result.entities) {
        if (item.entityType === "只读视图") {
            if (!viewListed.has(item.name)) {
                issues.push({ path, message: `${item.name} 只读视图需在 ## 只读视图 中列出` });
            }
            if (item.actions.length) {
                issues.push({ path, message: `${item.name} 只读视图不能声明 Action` });
            }
            if (item.events.length) {
                issues.push({ path, message: `${item.name} 只读视图不能声明 事件` });
            }
        } else if (item.entityType === "业务对象") {
            if (!item.aggregateRoot && !item.aggregateRootRef) {
                issues.push({ path, message: `${item.name} 业务对象需在 ## 聚合根 中声明为聚合根或内部实体` });
            }
            if (item.aggregateRoot && item.aggregateRootRef) {
                issues.push({ path, message: `${item.name} 不能同时是聚合根和内部实体` });
            }
        }
    }
    if (!result.entities.length) issues.push({ path, message: "缺少 ## 实体 下的实体小节" });
    return { domain: result, issues };
}

function buildGraph(docs) {
    const allDocs = Array.isArray(docs) ? docs : [];
    const knownPaths = new Set(allDocs.map((doc) => normalizePath(doc.path)));
    const domainFiles = [];
    const issues = [];
    for (const doc of allDocs) {
        if (!doc || doc.type !== "domain") continue;
        const parsedPath = parseDomainPath(doc.path);
        if (!parsedPath.valid) {
            issues.push({ path: String(doc.path || ""), message: "DOMAIN 文档不符合 docs/DOMAIN/<域>/DOMAIN.md" });
            continue;
        }
        domainFiles.push(doc);
    }
    const parsedDocs = new Map();
    for (const doc of domainFiles) {
        const parsed = parseDomainDoc(doc);
        parsedDocs.set(normalizePath(doc.path), parsed.domain);
        issues.push(...parsed.issues);
    }
    const domainKeys = new Map();
    const domains = [];
    const relations = [];
    const relationMap = new Map();
    function addDomainRelation(fromDomain, sourceEntity, link, targetDomain) {
        const key = `${fromDomain.key}|${targetDomain.key}|${link.name}`;
        const description = `${sourceEntity.name} → ${link.targetLabel}：${link.description}`;
        let entry = relationMap.get(key);
        if (!entry) {
            entry = {
                from: fromDomain.key,
                fromPath: fromDomain.path,
                to: targetDomain.key,
                toPath: targetDomain.path,
                type: link.name,
                targetLabel: link.targetLabel,
                descriptions: [],
            };
            relationMap.set(key, entry);
        }
        if (!entry.descriptions.includes(description)) entry.descriptions.push(description);
    }
    for (const file of domainFiles) {
        const path = normalizePath(file.path);
        const domain = parsedDocs.get(path);
        if (domainKeys.has(domain.key)) {
            issues.push({ path, message: `领域 key 重复：${domain.key}` });
            continue;
        }
        domainKeys.set(domain.key, domain);
        domains.push(domain);
        if (!domain.description) issues.push({ path, message: "frontmatter 缺少非空 description" });
        if (!domain.title) issues.push({ path, message: "frontmatter 缺少非空 title" });
        for (const entity of domain.entities) {
            for (const source of entity.physicalSources) {
                const parsedData = parseDataPath(source.path);
                if (!parsedData.valid) {
                    issues.push({ path, message: `${entity.name} 物理源必须指向 docs/DOMAIN/<域>/data/<模型>.md：${source.path}` });
                } else if (parsedData.domain !== domain.key) {
                    issues.push({ path, message: `${entity.name} 物理源必须指向同域 Data：${source.path}` });
                } else if (!knownPaths.has(source.path)) {
                    issues.push({ path, message: `${entity.name} 物理源文档不存在：${source.path}` });
                }
            }
            for (const link of entity.links) {
                const targetDomain = parsedDocs.get(link.targetPath);
                if (!targetDomain) {
                    issues.push({ path, message: `${entity.name} 关系目标文档不存在：${link.targetLabel}` });
                    continue;
                }
                if (!targetDomain.entities.some((target) => target.name === link.targetAnchor)) {
                    issues.push({ path, message: `${entity.name} 关系目标实体不存在：${link.targetAnchor}` });
                    continue;
                }
                if (targetDomain.key !== domain.key) {
                    addDomainRelation(domain, entity, link, targetDomain);
                }
            }
        }
    }
    for (const entry of relationMap.values()) {
        const relation = {
            from: entry.from,
            fromPath: entry.fromPath,
            to: entry.to,
            toPath: entry.toPath,
            type: entry.type,
            targetLabel: entry.targetLabel,
            description: entry.descriptions.join("；"),
        };
        relations.push(relation);
    }
    for (const domain of domains) {
        domain.relations = relations
            .filter((relation) => relation.from === domain.key)
            .map((relation) => ({
                from: relation.from,
                fromPath: relation.fromPath,
                to: relation.to,
                toPath: relation.toPath,
                type: relation.type,
                targetLabel: relation.targetLabel,
                description: relation.description,
            }));
    }
    domains.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    relations.sort((a, b) =>
        a.from < b.from
            ? -1
            : a.from > b.from
              ? 1
              : a.type < b.type
                ? -1
                : a.type > b.type
                  ? 1
                  : a.to < b.to
                    ? -1
                    : a.to > b.to
                      ? 1
                      : 0
    );
    issues.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.message < b.message ? -1 : a.message > b.message ? 1 : 0));
    return { domains, relations, issues };
}

module.exports = {
    DOMAIN_ROOT,
    ENTITY_TYPES,
    LINK_CARDINALITIES,
    PROPERTY_FLAGS,
    parseDomainPath,
    parseDataPath,
    parseDomainDoc,
    buildGraph,
};
