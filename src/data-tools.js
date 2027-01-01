// Plugin-native DATA tool: list/read/write docs/DOMAIN/<domain>/data/*.md.

import { listData as listDataIndex, renderIssuesSection } from './doc-indexes.js';
import { addReadWriteTools, addStructuredTools } from './doc-tool-kit.js';

function renderDataList(result) {
    const lines = [`# DATA (${result.items.length})`];
    const groups = new Map();
    for (const item of result.items) {
        const match = /^docs\/DOMAIN\/([^/]+)\/data\//.exec(item.path);
        const domain = match ? match[1] : '';
        if (!groups.has(domain)) groups.set(domain, []);
        groups.get(domain).push(item);
    }
    for (const domain of Array.from(groups.keys()).sort()) {
        lines.push('', `## ${domain}`);
        for (const item of groups.get(domain)) {
            lines.push(`- ${item.title}（${item.path}）${item.description ? '：' + item.description : ''}`);
        }
    }
    if (result.relations.length) {
        lines.push('', `# 物理关联 (${result.relations.length})`);
        for (const relation of result.relations) {
            lines.push(
                `- ${relation.from} → ${relation.type} 字段 ${relation.field} → ${relation.to}${relation.description ? '：' + relation.description : ''}`,
            );
        }
    }
    const issues = renderIssuesSection(result.issues);
    if (issues) lines.push('', issues);
    return lines.join('\n');
}

export function listData(root, overrides) {
    return listDataIndex(root, overrides);
}

export function registerDataTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'data',
            description: '当前工作区 DATA 实体物理源文档（docs/DOMAIN/<域>/data/<实体>.md）：字段、物理关联与结构校验。',
        });

        editor.add({
            name: 'list',
            description: '以 Markdown 清单列出 DATA 文档（按域分组，标题/path/description）、同域物理关联边与结构校验问题。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            options: { namespace: 'data', codemode: true },
            execute: async () => ({ content: renderDataList(listData(root)) }),
        });

        addReadWriteTools(editor, 'data', root);
        addStructuredTools(editor, 'data', root);
    });
}
