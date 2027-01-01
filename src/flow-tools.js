// Plugin-native flow tool: list docs/flows tree, subflow references and consistency issues.

import { listFlows as listFlowsIndex, renderIssuesSection } from './doc-indexes.js';
import { addReadWriteTools, addStructuredTools } from './doc-tool-kit.js';

function renderFlowList(result) {
    const lines = [`# FLOW (${result.items.length})`];
    const byPath = new Map(result.items.map((item) => [item.path, item]));
    const visited = new Set();
    const render = (item, depth) => {
        if (!item || visited.has(item.path)) return;
        visited.add(item.path);
        const label = item.label || item.title;
        const head = item.number && !label.startsWith(item.number) ? `${item.number} ${label}` : label;
        const title = label !== item.title ? ` · ${item.title}` : '';
        lines.push(`${'  '.repeat(depth)}- ${head}${title}（${item.path}）${item.description ? '：' + item.description : ''}`);
        for (const childPath of item.children) render(byPath.get(childPath), depth + 1);
    };
    for (const item of result.items) if (!item.parent || !byPath.has(item.parent)) render(item, 0);
    for (const item of result.items) render(item, 0);
    if (result.references.length) {
        lines.push('', `# 引用 (${result.references.length})`);
        for (const reference of result.references) {
            const detail = [reference.number, reference.title].filter(Boolean).join(' ');
            lines.push(`- ${reference.from} → ${reference.to}${detail ? '：' + detail : ''}`);
        }
    }
    const issues = renderIssuesSection(result.issues);
    if (issues) lines.push('', issues);
    return lines.join('\n');
}

export function listFlows(root, overrides) {
    return listFlowsIndex(root, overrides);
}

export function registerFlowTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'flow',
            description: '当前工作区 docs/flows/** 流程树：父子流程、子流程引用与结构校验问题。',
        });

        editor.add({
            name: 'list',
            description: '以 Markdown 流程树列出 docs/flows（编号/标签/标题/path/description 与父子缩进）、父流程子流程引用与结构问题（非 flow 文档、目录命名、缺少父流程文档、断链子流程引用等）。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            options: { namespace: 'flow', codemode: true },
            execute: async () => ({ content: renderFlowList(listFlows(root)) }),
        });

        addReadWriteTools(editor, 'flow', root);
        addStructuredTools(editor, 'flow', root);
    });
}
