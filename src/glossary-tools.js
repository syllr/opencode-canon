// Plugin-native glossary tool: read whole/single-term docs/GLOSSARY.md and validated writes.

import { readDocText, applyChanges } from './doc-files.js';
import { listGlossary, validateWorkspaceChanges, formatIssues } from './doc-indexes.js';

const GLOSSARY_PATH = 'docs/GLOSSARY.md';

function readExisting(root) {
    try {
        return readDocText(root, GLOSSARY_PATH, null);
    } catch {
        return null;
    }
}

function readGlossaryPayload(root, input) {
    const text = readExisting(root);
    if (text === null) throw new Error('文档不存在：' + GLOSSARY_PATH);
    const result = listGlossary(root);
    if (result.issues.length) throw new Error(formatIssues(result.issues, 'glossary 文档格式不合法，禁止读取'));
    const term = input && typeof input.term === 'string' ? input.term.trim() : '';
    if (!term) return text;
    const found = result.terms.find((item) => item.name === term);
    if (!found) throw new Error(`术语不存在：${term}`);
    return found.section;
}

function writeGlossaryPayload(root, input) {
    const content = input && typeof input.content === 'string' ? input.content : null;
    if (content === null) throw new Error('write 需要 content');
    const existing = readExisting(root);
    if (existing !== null) {
        const existingIssues = listGlossary(root).issues;
        if (existingIssues.length) {
            throw new Error(formatIssues(existingIssues, 'glossary 现有文档格式不合法，拒绝写入；请先用底层文件工具修复并校验'));
        }
    }
    const problems = validateWorkspaceChanges(root, [{ path: GLOSSARY_PATH, content }]);
    if (problems.length) {
        throw new Error(formatIssues(problems.map((item) => ({ path: item.path, message: item.message })), 'glossary 文档校验失败，未写入'));
    }
    applyChanges(root, [{ path: GLOSSARY_PATH, content }]);
    return GLOSSARY_PATH;
}

export function registerGlossaryTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'glossary',
            description: '当前工作区 docs/GLOSSARY.md 项目级术语表（扁平 KV：术语 → 别名 / 禁止混用、含义、关联领域、可选 UI）；get 读取原文或单个术语章节，write 校验后原子写回。',
        });

        editor.add({
            name: 'get',
            description: '读取 docs/GLOSSARY.md：不传 term 返回整篇原文 Markdown；传 term（术语名 / KV key）只返回该术语的 Markdown 章节；文档格式非法或术语不存在时抛错。',
            input: {
                type: 'object',
                properties: {
                    term: { type: 'string', description: '可选：术语名（KV key）；不传返回全部' },
                },
                additionalProperties: false,
            },
            options: { namespace: 'glossary', codemode: true },
            execute: async (input) => ({ content: readGlossaryPayload(root, input || {}) }),
        });

        editor.add({
            name: 'write',
            description:
                '把完整 Markdown 候选稿写入 docs/GLOSSARY.md：写入前校验 frontmatter、## 术语 / ### 术语 格式、术语重名、关联领域引用与 UI 字段（路径格式、图片存在）；现有文档或候选稿不合法时抛错且不落盘，通过后原子写回。',
            input: {
                type: 'object',
                properties: {
                    content: { type: 'string', description: '完整 docs/GLOSSARY.md Markdown 候选稿' },
                },
                required: ['content'],
                additionalProperties: false,
            },
            options: { namespace: 'glossary', codemode: true },
            execute: async (input) => {
                const target = writeGlossaryPayload(root, input || {});
                return { content: `已写入 ${target}` };
            },
        });
    });
}
