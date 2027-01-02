// Plugin-native context index: compact GLOSSARY + DOMAIN + ADR + FLOW + DATA summaries and validation.

import { listAdrs, listFlows, listDomains, listData, listGlossary, renderIssuesSection } from './doc-indexes.js';

const TYPES = ['glossary', 'domain', 'adr', 'flow', 'data'];

function makeItem(item, titleKey) {
    return {
        path: item.path,
        title: (titleKey && item[titleKey]) || item.title,
        parent: item.parent || '',
        children: item.children || [],
    };
}

function renderTree(name, items) {
    const lines = [`# ${name} (${items.length})`];
    if (!items.length) return lines.join('\n');
    const byPath = new Map(items.map((item) => [item.path, item]));
    const visited = new Set();
    const render = (item, depth) => {
        if (!item || visited.has(item.path)) return;
        visited.add(item.path);
        lines.push(`${'  '.repeat(depth)}- ${item.title}（${item.path}）`);
        for (const childPath of item.children) render(byPath.get(childPath), depth + 1);
    };
    for (const item of items) if (!item.parent || !byPath.has(item.parent)) render(item, 0);
    for (const item of items) render(item, 0);
    return lines.join('\n');
}

function renderData(items) {
    const lines = [`# DATA (${items.length})`];
    const groups = new Map();
    for (const item of items.slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
        const match = /^docs\/DOMAIN\/([^/]+)\/data\//.exec(item.path);
        const domain = match ? match[1] : '';
        if (!groups.has(domain)) groups.set(domain, []);
        groups.get(domain).push(item);
    }
    for (const domain of Array.from(groups.keys()).sort()) {
        lines.push('', `## ${domain}`);
        for (const item of groups.get(domain)) lines.push(`- ${item.title}（${item.path}）`);
    }
    return lines.join('\n');
}

function renderGlossary(terms) {
    const lines = [`# GLOSSARY (${terms.length})`];
    for (const term of terms) {
        const domains = term.allDomains ? '全部领域' : term.domains.join('、');
        lines.push(`- ${term.name}（${domains || '全部领域'}）`);
    }
    return lines.join('\n');
}

function buildContextIndex(root, requestedType) {
    const type = requestedType === undefined || requestedType === null || requestedType === '' ? 'all' : String(requestedType);
    if (type !== 'all' && !TYPES.includes(type)) {
        throw new Error(`未知索引类型：${type}（可选 all / ${TYPES.join(' / ')}）`);
    }
    const glossaryResult = listGlossary(root);
    const domainResult = listDomains(root);
    const adrResult = listAdrs(root);
    const flowResult = listFlows(root);
    const dataResult = listData(root);
    const domain = domainResult.domains.map((item) => makeItem(item));
    const adr = adrResult.items.map((item) => makeItem(item));
    const flow = flowResult.items.map((item) => makeItem(item, 'label'));
    const data = dataResult.items.map((item) => makeItem(item));
    const issues = [
        ...glossaryResult.issues.map((issue) => ({ path: issue.path, message: `GLOSSARY: ${issue.message}` })),
        ...domainResult.issues
            .filter((issue) => /\/DOMAIN\.md$/.test(issue.path))
            .map((issue) => ({ path: issue.path, message: `DOMAIN: ${issue.message}` })),
        ...adrResult.issues.map((issue) => ({ path: issue.path, message: `ADR: ${issue.message}` })),
        ...flowResult.issues.map((issue) => ({ path: issue.path, message: `FLOW: ${issue.message}` })),
        ...dataResult.issues.map((issue) => ({ path: issue.path, message: `DATA: ${issue.message}` })),
    ];
    const sectionsByType = {
        glossary: renderGlossary(glossaryResult.terms),
        domain: renderTree('DOMAIN', domain),
        adr: renderTree('ADR', adr),
        flow: renderTree('FLOW', flow),
        data: renderData(data),
    };
    const sections = type === 'all' ? TYPES.map((name) => sectionsByType[name]) : [sectionsByType[type]];
    const issuesSection = renderIssuesSection(issues);
    if (issuesSection) sections.push(issuesSection);
    return sections.join('\n\n');
}

export function registerContextTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'context',
            description: '当前工作区上下文索引：GLOSSARY、DOMAIN、DATA、ADR、FLOW 紧凑摘要索引与结构校验问题；先读索引，再用对应类型 get 读取文档。',
        });

        editor.add({
            name: 'index',
            description:
                '按 type 返回 GLOSSARY、DOMAIN、DATA、ADR、FLOW 紧凑摘要索引（每条仅标题/术语与 path/关联领域，FLOW 保留父子缩进，不返回正文细节）与结构校验 issues；不传 type 返回全部，每次执行同时校验全仓。',
            input: {
                type: 'object',
                properties: {
                    type: {
                        type: 'string',
                        enum: ['all', ...TYPES],
                        description: '可选：只返回指定类型的摘要 section；不传或 all 返回全部',
                    },
                },
                additionalProperties: false,
            },
            options: { namespace: 'context', codemode: { pinned: true } },
            execute: async (input) => ({ content: buildContextIndex(root, input && input.type) }),
        });
    });
}
