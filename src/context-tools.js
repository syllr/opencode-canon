// Plugin-native context index: compact DOMAIN + DATA + ADR + FLOW navigation index and validation.

import { listAdrs, listFlows, listDomains, listData, renderIssuesSection } from './doc-indexes.js';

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

function buildContextIndex(root) {
    const domainResult = listDomains(root);
    const adrResult = listAdrs(root);
    const flowResult = listFlows(root);
    const dataResult = listData(root);
    const domain = domainResult.domains.map((item) => makeItem(item));
    const adr = adrResult.items.map((item) => makeItem(item));
    const flow = flowResult.items.map((item) => makeItem(item, 'label'));
    const data = dataResult.items.map((item) => makeItem(item));
    const issues = [
        ...domainResult.issues
            .filter((issue) => /\/DOMAIN\.md$/.test(issue.path))
            .map((issue) => ({ path: issue.path, message: `DOMAIN: ${issue.message}` })),
        ...adrResult.issues.map((issue) => ({ path: issue.path, message: `ADR: ${issue.message}` })),
        ...flowResult.issues.map((issue) => ({ path: issue.path, message: `FLOW: ${issue.message}` })),
        ...dataResult.issues.map((issue) => ({ path: issue.path, message: `DATA: ${issue.message}` })),
    ];
    const sections = [renderTree('DOMAIN', domain), renderTree('ADR', adr), renderTree('FLOW', flow), renderData(data)];
    const issuesSection = renderIssuesSection(issues);
    if (issuesSection) sections.push(issuesSection);
    return sections.join('\n\n');
}

export function registerContextTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'context',
            description: '当前工作区上下文索引：DOMAIN、DATA、ADR、FLOW 紧凑导航索引与结构校验问题；先读索引，再用对应类型 get 读取文档。',
        });

        editor.add({
            name: 'index',
            description:
                '返回 DOMAIN、DATA、ADR、FLOW 紧凑导航索引（每条仅标题与 path，FLOW 保留父子缩进）与结构校验 issues；每次执行同时校验全仓。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            options: { namespace: 'context', codemode: { pinned: true } },
            execute: async () => ({ content: buildContextIndex(root) }),
        });
    });
}
