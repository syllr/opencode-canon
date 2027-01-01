// Plugin-native ADR tool: list docs/adr decision tree, references and consistency issues.

import { listAdrs as listAdrsIndex, renderIssuesSection } from './doc-indexes.js';
import { addReadWriteTools, addStructuredTools } from './doc-tool-kit.js';

function renderAdrList(result) {
    const lines = [`# ADR (${result.items.length})`];
    const byPath = new Map(result.items.map((item) => [item.path, item]));
    const visited = new Set();
    const render = (item, depth) => {
        if (!item || visited.has(item.path)) return;
        visited.add(item.path);
        lines.push(`${'  '.repeat(depth)}- ${item.title}（${item.path}）${item.description ? '：' + item.description : ''}`);
        for (const childPath of item.children) render(byPath.get(childPath), depth + 1);
    };
    for (const item of result.items) if (!item.parent || !byPath.has(item.parent)) render(item, 0);
    for (const item of result.items) render(item, 0);
    if (result.references.length) {
        lines.push('', `# 引用 (${result.references.length})`);
        for (const reference of result.references) {
            lines.push(`- ${reference.from} → ${reference.to}${reference.raw ? '：' + reference.raw : ''}`);
        }
    }
    const issues = renderIssuesSection(result.issues);
    if (issues) lines.push('', issues);
    return lines.join('\n');
}

export function listAdrs(root, overrides) {
    return listAdrsIndex(root, overrides);
}

export function registerAdrTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'adr',
            description: '当前工作区 docs/adr/** 决策树：目录父子关系、ADR 引用网络与结构校验问题。',
        });

        editor.add({
            name: 'list',
            description: '以 Markdown 决策树列出 docs/adr（标题/path/description 与父子缩进）、ADR 间引用与结构问题（frontmatter、目录/文件名、重复 slug、断链、缺少 H1/## 决策、缺少父决策等）。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            options: { namespace: 'adr', codemode: true },
            execute: async () => ({ content: renderAdrList(listAdrs(root)) }),
        });

        addReadWriteTools(editor, 'adr', root);
        addStructuredTools(editor, 'adr', root);
    });
}
