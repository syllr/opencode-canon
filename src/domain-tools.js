// Plugin-native domain tool: list docs/DOMAIN summary and issues.

import { listDomains as listDomainsIndex, renderIssuesSection } from './doc-indexes.js';
import { addReadWriteTools, addStructuredTools } from './doc-tool-kit.js';

function renderDomainList(result) {
    const lines = [`# DOMAIN (${result.domains.length})`];
    for (const domain of result.domains) {
        lines.push('', `## ${domain.title}（${domain.path}）`);
        const names = (list) => list.map((entity) => entity.name).join('、');
        const roots = domain.entities.filter((entity) => entity.aggregateRoot);
        const views = domain.entities.filter((entity) => !entity.aggregateRoot && entity.entityType === '只读视图');
        const others = domain.entities.filter((entity) => !entity.aggregateRoot && entity.entityType !== '只读视图');
        if (roots.length) lines.push(`- 聚合根：${names(roots)}`);
        if (others.length) lines.push(`- 实体：${names(others)}`);
        if (views.length) lines.push(`- 只读视图：${names(views)}`);
        for (const relation of domain.relations) {
            lines.push(`- 跨域：${relation.type} → ${relation.target}（${relation.targetPath}）${relation.description ? '：' + relation.description : ''}`);
        }
    }
    const issues = renderIssuesSection(result.issues);
    if (issues) lines.push('', issues);
    return lines.join('\n');
}

export function listDomains(root, overrides) {
    return listDomainsIndex(root, overrides);
}

export function registerDomainTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'domain',
            description: '当前工作区 DOMAIN 文档：解析 docs/DOMAIN/<域>/DOMAIN.md 的聚合根/只读视图清单、实体、属性、关系、Action/Function/事件、物理源链接、跨域关系与结构问题。',
        });

        editor.add({
            name: 'list',
            description: '以 Markdown 概要列出 docs/DOMAIN：领域标题/path、聚合根/实体/只读视图名、跨域关系与结构问题；实体属性/Action/Function/事件明细用 get 读取。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            options: { namespace: 'domain', codemode: true },
            execute: async () => ({ content: renderDomainList(listDomains(root)) }),
        });

        addReadWriteTools(editor, 'domain', root);
        addStructuredTools(editor, 'domain', root);
    });
}
