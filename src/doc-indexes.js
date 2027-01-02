// Shared parsers/validators for DOMAIN, DATA, ADR and FLOW documents.

import { existsSync } from 'node:fs';
import path from 'node:path';
import { walkMarkdown, readDocText, normalizeRel } from './doc-files.js';
import { requireGui } from './gui-require.js';

const docSchema = requireGui('doc-schema.js');
const domainGraph = requireGui('domain-graph.js');
const dataGraph = requireGui('data-graph.js');
const flowTree = requireGui('flow-tree.js');
const glossary = requireGui('glossary.js');
const { dirname, normalizeRelative, decodeUrlPath, stripLinkSuffix } = requireGui('path-utils.js');

const DOMAIN_ROOT = 'docs/DOMAIN';
const ADR_ROOT = 'docs/adr';
const FLOW_ROOT = 'docs/flows';
const GLOSSARY_PATH = 'docs/GLOSSARY.md';
const LINK_RE = /\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;

function sortIssues(issues) {
    issues.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.message < b.message ? -1 : a.message > b.message ? 1 : 0));
    return issues;
}

function scanLines(text) {
    const lines = String(text || '').split(/\r?\n/);
    const out = [];
    let fence = null;
    for (const line of lines) {
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (!fence) out.push(line);
    }
    return out;
}

function headingOf(text, level) {
    const prefix = '#'.repeat(level);
    const re = new RegExp(`^${prefix}\\s+(.+?)\\s*#*\\s*$`);
    for (const line of scanLines(text)) {
        const match = re.exec(line.trim());
        if (match) return match[1].trim();
    }
    return '';
}

function hasDecisionHeading(text) {
    for (const line of scanLines(text)) {
        const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line.trim());
        if (match && match[1].trim() === '决策') return true;
    }
    return false;
}

function parseAdrPath(rel) {
    const prefix = `${ADR_ROOT}/`;
    if (!rel.startsWith(prefix)) return { valid: false, chain: [], slug: '', file: '' };
    const parts = rel.slice(prefix.length).split('/');
    const file = parts.pop() || '';
    const stem = file.replace(/\.md$/i, '');
    const dirs = parts;
    const chain = [];
    let valid = dirs.length > 0 && dirs.length % 2 === 1;
    for (let index = 0; index < dirs.length; index += 1) {
        if (index % 2 === 0) chain.push(dirs[index]);
        else if (dirs[index] !== 'children') valid = false;
    }
    if (!chain.length || chain[chain.length - 1] !== stem) valid = false;
    if (!/\.md$/i.test(file)) valid = false;
    return { valid, chain, slug: chain[chain.length - 1] || stem, file };
}

function adrPathForChain(chain) {
    if (!chain.length) return '';
    let out = `${ADR_ROOT}/${chain[0]}`;
    for (let index = 1; index < chain.length; index += 1) out += `/children/${chain[index]}`;
    return `${out}/${chain[chain.length - 1]}.md`;
}

function stripInlineCode(line) {
    return String(line || '')
        .replace(/<!--.*?-->/g, '')
        .replace(/(`+)(.*?)\1/g, '');
}

function extractReferences(text, rel, allFiles) {
    const refs = [];
    const issues = [];
    for (const line of scanLines(text)) {
        const visible = stripInlineCode(line);
        LINK_RE.lastIndex = 0;
        let match;
        while ((match = LINK_RE.exec(visible))) {
            const raw = match[2];
            const clean = stripLinkSuffix(decodeUrlPath(raw));
            if (!clean || /^(https?:|mailto:|tel:|data:|#)/i.test(clean)) continue;
            const target = normalizeRelative(dirname(rel), clean);
            if (!target || !target.startsWith(`${ADR_ROOT}/`) || !/\.md$/i.test(target)) continue;
            refs.push({ from: rel, to: target, raw });
            if (!allFiles.has(target)) issues.push({ path: rel, message: `引用不存在：${raw}` });
        }
    }
    return { refs, issues };
}

export function listAdrs(root, overrides) {
    const files = walkMarkdown(root, ADR_ROOT, overrides);
    const allFiles = new Set(files);
    const issues = [];
    const docs = [];
    const texts = new Map();
    for (const rel of files) {
        let text = '';
        try {
            text = readDocText(root, rel, overrides);
        } catch {
            issues.push({ path: rel, message: '无法读取文件' });
            continue;
        }
        texts.set(rel, text);
        const parsed = parseAdrPath(rel);
        if (!parsed.valid) {
            issues.push({ path: rel, message: 'ADR 目录结构不符合 docs/adr/<slug>/<slug>.md（子决策放在 children/<child-slug>/<child-slug>.md）' });
            continue;
        }
        const docInfo = docSchema.parseMarkdownDoc(text);
        if (!docInfo.ok || docInfo.type !== 'adr') {
            issues.push({ path: rel, message: 'frontmatter 必须为 type: adr 且 title、description 非空' });
        }
        const title = headingOf(text, 1);
        if (!title) issues.push({ path: rel, message: '缺少 H1 决策标题' });
        if (!hasDecisionHeading(text)) issues.push({ path: rel, message: '缺少 ## 决策 段' });
        docs.push({
            path: rel,
            slug: parsed.slug,
            chain: parsed.chain,
            title: title || docInfo.title || parsed.slug,
            description: docInfo.description || '',
        });
    }

    const bySlug = new Map();
    for (const doc of docs) {
        if (!bySlug.has(doc.slug)) bySlug.set(doc.slug, []);
        bySlug.get(doc.slug).push(doc.path);
    }
    for (const [slug, paths] of bySlug) {
        if (paths.length < 2) continue;
        for (const docPath of paths.slice(1)) {
            issues.push({ path: docPath, message: `slug 重复：${slug}（另见 ${paths[0]}）` });
        }
    }

    const itemsByPath = new Map();
    for (const doc of docs) {
        const parent = doc.chain.length > 1 ? adrPathForChain(doc.chain.slice(0, -1)) : '';
        const item = {
            slug: doc.slug,
            path: doc.path,
            title: doc.title,
            description: doc.description,
            parent,
            children: [],
        };
        itemsByPath.set(doc.path, item);
        if (parent && !docs.some((other) => other.path === parent)) {
            issues.push({ path: doc.path, message: `缺少父决策：${parent}` });
        }
    }
    for (const item of itemsByPath.values()) {
        if (!item.parent) continue;
        const parentItem = itemsByPath.get(item.parent);
        if (parentItem) parentItem.children.push(item.path);
    }
    for (const item of itemsByPath.values()) item.children.sort();

    const references = [];
    for (const doc of docs) {
        const extracted = extractReferences(texts.get(doc.path) || '', doc.path, allFiles);
        references.push(...extracted.refs);
        issues.push(...extracted.issues);
    }
    references.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0));

    const items = [];
    const visited = new Set();
    const visit = (item) => {
        if (!item || visited.has(item.path)) return;
        visited.add(item.path);
        items.push(item);
        for (const childPath of item.children) visit(itemsByPath.get(childPath));
    };
    const roots = Array.from(itemsByPath.values())
        .filter((item) => !item.parent)
        .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    for (const rootItem of roots) visit(rootItem);
    for (const item of Array.from(itemsByPath.values()).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) visit(item);
    sortIssues(issues);
    return { root: ADR_ROOT, items, references, issues };
}

export function listFlows(root, overrides) {
    const files = walkMarkdown(root, FLOW_ROOT, overrides);
    const issues = [];
    const flows = [];
    for (const rel of files) {
        let text = '';
        try {
            text = readDocText(root, rel, overrides);
        } catch {
            issues.push({ path: rel, message: '无法读取文件' });
            continue;
        }
        const parsed = docSchema.parseMarkdownDoc(text);
        if (!parsed.ok || parsed.type !== 'flow') {
            issues.push({ path: rel, message: '不是合法的 type: flow 内容文档（frontmatter type/title/description 需合法）' });
            continue;
        }
        flows.push({ path: rel, title: parsed.title, description: parsed.description, type: parsed.type, text });
    }

    const flowPaths = new Set(flows.map((doc) => doc.path));
    for (const doc of flows) {
        if (!flowTree.flowFolderPath(doc.path)) {
            issues.push({ path: doc.path, message: '流程文档不符合目录规范：docs/flows/<流程名>/<流程名>.md' });
        }
        const parentPath = flowTree.flowParentPath(doc.path);
        if (parentPath && !flowPaths.has(parentPath)) {
            issues.push({ path: doc.path, message: `缺少父流程文档：${parentPath}` });
        }
    }

    const references = [];
    for (const doc of flows) {
        for (const ref of flowTree.extractSubflowRefs(doc.text, doc.path)) {
            references.push({
                from: doc.path,
                to: ref.path,
                number: ref.number || '',
                title: ref.title || ref.display || '',
            });
            if (!flowPaths.has(ref.path)) {
                issues.push({ path: doc.path, message: `子流程引用不存在：${ref.path}` });
            }
        }
    }
    references.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0));

    const tree = flowTree.buildFlowTree(flows);
    const items = [];
    const itemsByPath = new Map();
    const walk = (node, parentPath) => {
        for (const child of node.children || []) {
            const itemPath = child.doc ? child.doc.path : child.path;
            const title = child.doc ? child.doc.title : child.name;
            const item = {
                key: child.key,
                path: itemPath,
                title,
                description: child.doc ? child.doc.description : '',
                label: child.label || title,
                number: child.number || '',
                parent: parentPath,
                children: [],
            };
            if (parentPath) {
                const parentItem = itemsByPath.get(parentPath);
                if (parentItem) parentItem.children.push(itemPath);
            }
            itemsByPath.set(itemPath, item);
            items.push(item);
            walk(child, itemPath);
        }
    };
    walk(tree, '');
    sortIssues(issues);
    return { root: FLOW_ROOT, items, references, issues };
}

export function listDomains(root, overrides) {
    const files = walkMarkdown(root, DOMAIN_ROOT, overrides).filter((rel) => {
        const parsedDomain = domainGraph.parseDomainPath(rel);
        const parsedData = domainGraph.parseDataPath(rel);
        return parsedDomain.valid || parsedData.valid;
    });
    const docs = [];
    const issues = [];
    for (const rel of files) {
        let text = '';
        try {
            text = readDocText(root, rel, overrides);
        } catch {
            issues.push({ path: rel, message: '无法读取文件' });
            continue;
        }
        const docInfo = docSchema.parseMarkdownDoc(text);
        const parsedDomain = domainGraph.parseDomainPath(rel);
        const parsedData = domainGraph.parseDataPath(rel);
        if (!docInfo.ok) {
            issues.push({ path: rel, message: `frontmatter 不合法：${docInfo.issues.map((issue) => issue.message).join('；')}` });
            continue;
        }
        if (parsedDomain.valid && docInfo.type !== 'domain') {
            issues.push({ path: rel, message: 'DOMAIN.md 的 frontmatter type 必须为 domain' });
            continue;
        }
        if (parsedData.valid && docInfo.type !== 'data') {
            issues.push({ path: rel, message: 'data/ 下文档的 frontmatter type 必须为 data' });
            continue;
        }
        docs.push({
            path: rel,
            type: docInfo.type,
            title: docInfo.title,
            description: docInfo.description,
            text,
        });
    }
    const graph = domainGraph.buildGraph(docs);
    const domains = graph.domains.map((domain) => ({
        key: domain.key,
        path: domain.path,
        title: domain.title,
        description: domain.description,
        relations: domain.relations.map((relation) => ({
            type: relation.type,
            target: relation.to,
            targetPath: relation.toPath,
            description: relation.description,
        })),
        entities: domain.entities.map((entity) => ({
            name: entity.name,
            entityType: entity.entityType,
            aggregateRoot: entity.aggregateRoot,
            aggregateRootRef: entity.aggregateRootRef ? `${entity.aggregateRootRef.targetPath}#${entity.aggregateRootRef.anchor}` : '',
            instanceKey: entity.instanceKey,
            physicalSources: entity.physicalSources.map((source) => ({ label: source.label, path: source.path })),
            description: entity.description,
            properties: entity.properties,
            links: entity.links.map((link) => ({
                name: link.name,
                cardinality: link.cardinality,
                target: link.targetLabel,
                targetPath: link.targetPath,
                targetAnchor: link.targetAnchor,
                description: link.description,
            })),
            rules: entity.rules,
            actions: entity.actions,
            functions: entity.functions,
            events: entity.events,
        })),
    }));
    const relations = graph.relations.map((relation) => ({
        from: relation.from,
        to: relation.to,
        type: relation.type,
        description: relation.description,
    }));
    issues.push(...graph.issues);
    sortIssues(issues);
    return { domains, relations, issues };
}

export function listData(root, overrides) {
    const files = walkMarkdown(root, DOMAIN_ROOT, overrides).filter((rel) => /^docs\/DOMAIN\/[^/]+\/data\/[^/]+\.md$/i.test(rel));
    const issues = [];
    const docs = [];
    const fieldsByPath = new Map();
    for (const rel of files) {
        let text = '';
        try {
            text = readDocText(root, rel, overrides);
        } catch {
            issues.push({ path: rel, message: '无法读取文件' });
            continue;
        }
        const parsed = dataGraph.parseDataPath(rel);
        if (!parsed.valid) {
            issues.push({ path: rel, message: 'Data 文档不符合 docs/DOMAIN/<域>/data/<实体>.md' });
            continue;
        }
        const docInfo = docSchema.parseMarkdownDoc(text);
        if (!docInfo.ok || docInfo.type !== 'data') {
            issues.push({ path: rel, message: 'frontmatter 必须为 type: data 且 title、description 非空' });
            continue;
        }
        if (!/^## 物理源\s*$/m.test(text)) {
            issues.push({ path: rel, message: 'Data 文档缺少 ## 物理源' });
        }
        const parsedFields = dataGraph.parseFields(text, rel);
        issues.push(...parsedFields.issues);
        fieldsByPath.set(rel, parsedFields.fields);
        docs.push({ path: rel, title: docInfo.title || parsed.slug, description: docInfo.description || '', type: 'data', text });
    }
    const knownPaths = new Set(docs.map((doc) => doc.path));
    const relations = [];
    for (const doc of docs) {
        const parsed = dataGraph.parseRelations(doc.text, doc.path, knownPaths, fieldsByPath.get(doc.path));
        relations.push(...parsed.relations);
        issues.push(...parsed.issues);
    }
    const items = docs.map((doc) => ({ path: doc.path, title: doc.title, description: doc.description, parent: '', children: [] }));
    items.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    relations.sort((a, b) =>
        a.from < b.from ? -1 : a.from > b.from ? 1 : a.type < b.type ? -1 : a.type > b.type ? 1 : a.field < b.field ? -1 : a.field > b.field ? 1 : a.to < b.to ? -1 : a.to > b.to ? 1 : 0
    );
    sortIssues(issues);
    return { items, relations, issues };
}

export function listGlossary(root, overrides) {
    let text = null;
    try {
        text = readDocText(root, GLOSSARY_PATH, overrides);
    } catch {
        text = null;
    }
    if (text === null) {
        return { path: GLOSSARY_PATH, exists: false, title: '', description: '', terms: [], issues: [] };
    }
    const domainKeys = new Set();
    for (const rel of walkMarkdown(root, DOMAIN_ROOT, overrides)) {
        const parsed = domainGraph.parseDomainPath(rel);
        if (parsed.valid) domainKeys.add(parsed.domain);
    }
    const rootAbs = path.resolve(root);
    return {
        exists: true,
        ...glossary.parseGlossary(text, {
            domains: domainKeys,
            fileExists: (rel) => existsSync(path.join(rootAbs, rel)),
        }),
    };
}

export const docKinds = {
    glossary: {
        validPath: (rel) => normalizeRel(rel) === GLOSSARY_PATH,
        listForValidation: (root, overrides) => listGlossary(root, overrides),
    },
    domain: {
        validPath: (rel) => domainGraph.parseDomainPath(rel).valid,
        listForValidation: (root, overrides) => listDomains(root, overrides),
    },
    data: {
        validPath: (rel) => dataGraph.parseDataPath(rel).valid,
        listForValidation: (root, overrides) => listData(root, overrides),
    },
    adr: {
        validPath: (rel) => parseAdrPath(rel).valid,
        listForValidation: (root, overrides) => listAdrs(root, overrides),
    },
    flow: {
        validPath: (rel) => Boolean(flowTree.flowFolderPath(rel)),
        listForValidation: (root, overrides) => listFlows(root, overrides),
    },
};

export function validateWorkspaceChanges(root, changes) {
    const overrides = new Map();
    for (const change of changes) {
        const rel = normalizeRel(change.path);
        overrides.set(rel, change.content === null || change.content === undefined ? null : change.content);
    }
    const baselineOverrides = new Map();
    for (const change of changes) {
        const rel = normalizeRel(change.path);
        let existing = null;
        try {
            existing = readDocText(root, rel, null);
        } catch {
            existing = null;
        }
        baselineOverrides.set(rel, existing);
    }
    const baseline = collectAllIssues(root, baselineOverrides);
    const candidate = collectAllIssues(root, overrides);
    const changed = new Set(changes.map((change) => normalizeRel(change.path)));
    const baselineCounts = new Map();
    for (const issue of baseline) {
        const key = `${issue.path}\0${issue.issue.message}`;
        baselineCounts.set(key, (baselineCounts.get(key) || 0) + 1);
    }
    const problems = [];
    const seen = new Set();
    for (const item of candidate) {
        const key = `${item.path}\0${item.issue.message}`;
        if (changed.has(item.path)) {
            if (!seen.has(key)) {
                seen.add(key);
                problems.push(item);
            }
            continue;
        }
        const remaining = baselineCounts.get(key) || 0;
        if (remaining > 0) {
            baselineCounts.set(key, remaining - 1);
            continue;
        }
        if (!seen.has(key)) {
            seen.add(key);
            problems.push(item);
        }
    }
    return problems;
}

function collectAllIssues(root, overrides) {
    const out = [];
    for (const [kind, name] of [
        ['glossary', 'GLOSSARY'],
        ['domain', 'DOMAIN'],
        ['data', 'DATA'],
        ['adr', 'ADR'],
        ['flow', 'FLOW'],
    ]) {
        const result = docKinds[kind].listForValidation(root, overrides);
        for (const issue of result.issues || []) {
            if (kind === 'domain' && !/\/DOMAIN\.md$/.test(issue.path)) continue;
            out.push({ kind, path: issue.path, issue, message: `${name}: ${issue.message}` });
        }
    }
    // dedupe identical path/message pairs produced by both domain and data validators
    const seen = new Set();
    const deduped = [];
    for (const item of out) {
        const key = `${item.path}\0${item.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push(item);
    }
    return deduped;
}

export function issuesForPath(root, kind, rel) {
    const norm = normalizeRel(rel);
    const result = docKinds[kind].listForValidation(root, null);
    return (result.issues || []).filter((issue) => issue.path === norm);
}

export function formatIssues(issues, prefix = '文档格式不合法') {
    const lines = issues.map((issue) => `- ${issue.path}: ${issue.message}`);
    return `${prefix}：\n${lines.join('\n')}`;
}

export function renderIssuesSection(issues) {
    if (!issues.length) return '';
    return [`# ISSUES (${issues.length})`, ...issues.map((issue) => `- ${issue.path}: ${issue.message}`)].join('\n');
}

export { parseAdrPath, adrPathForChain };
