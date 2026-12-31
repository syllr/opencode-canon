// Plugin-native documentation tool: list docs/**/*.md content documents.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const docSchema = require('../gui/doc-schema.js');

const docsListOutput = {
    type: 'array',
    items: {
        type: 'object',
        properties: {
            path: { type: 'string' },
            type: { type: 'string' },
            title: { type: 'string' },
        },
        required: ['path', 'type', 'title'],
    },
};

function listDocFiles(root) {
    const docsRoot = path.join(root, 'docs');
    const out = [];
    if (!existsSync(docsRoot)) return out;
    const walk = (dir) => {
        let entries;
        try {
            entries = readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            if (entry.name === 'node_modules' || entry.name === '.git') continue;
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (path.relative(root, full).replaceAll('\\', '/') === 'docs/L2/assets') continue;
                walk(full);
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
                out.push(path.relative(root, full).replaceAll('\\', '/'));
            }
        }
    };
    walk(docsRoot);
    return out.sort();
}

/**
 * @contract
 * kind: inbound
 * component: opencode-canon
 * module: docs
 * id: docs-tools
 * title: docs 文档清单工具
 * response.error.format: 单个文件读取失败跳过该文件；成功返回 { output: Doc[], content: string }
 * response.error.branch: 按路径边界与文件读取失败分支处理，不匹配错误文本做业务分支
 */
export function registerDocsTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'docs',
            description: '当前项目 docs/**/*.md 内容文档清单：列出 frontmatter type/title；文档内容直接用普通文本文件读写。',
        });

        editor.add({
            name: 'list',
            description: '列出当前工作区 docs/**/*.md 内容文档的路径、type 与 title，可按 type 过滤。',
            input: {
                type: 'object',
                properties: {
                    type: { type: 'string', description: '可选，按文档类型过滤，如 business / flow / domain / data-model' },
                },
                additionalProperties: false,
            },
            output: docsListOutput,
            options: { namespace: 'docs', codemode: { pinned: true } },
            execute: async (input) => {
                const wanted = input && typeof input.type === 'string' ? input.type.trim() : '';
                const docs = [];
                for (const rel of listDocFiles(root)) {
                    let text = '';
                    try {
                        text = readFileSync(path.join(root, rel), 'utf8');
                    } catch {
                        continue;
                    }
                    const parsed = docSchema.parseMarkdownDoc(text);
                    if (!parsed.ok) continue;
                    if (wanted && parsed.type !== wanted) continue;
                    docs.push({ path: rel, type: parsed.type, title: parsed.title });
                }
                return { output: docs, content: JSON.stringify(docs, null, 2) };
            },
        });
    });
}
