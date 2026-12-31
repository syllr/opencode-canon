// Plugin-native technical debt tools: list/add/update/remove entries in docs/TECH-DEBT.json.

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { writeFileAtomicallyInside } from './safe-file.js';

const require = createRequire(import.meta.url);
const debtSchema = require('../gui/debt-schema.js');

const EDITABLE_FIELDS = debtSchema.FIELD_DEFS.map((field) => field.key);

const debtListOutput = {
    type: 'object',
    properties: {
        path: { type: 'string' },
        exists: { type: 'boolean' },
        title: { type: 'string' },
        items: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    id: { type: 'string' },
                    kind: { type: 'string' },
                    severity: { type: 'string' },
                    title: { type: 'string' },
                    defect: { type: 'string' },
                    reason: { type: 'string' },
                    consequence: { type: 'string' },
                    trigger: { type: 'string' },
                    plan: { type: 'string' },
                    codeRefs: {
                        type: 'array',
                        items: {
                            type: 'object',
                            properties: {
                                path: { type: 'string' },
                                line: { type: 'number' },
                            },
                            required: ['path'],
                        },
                    },
                },
            },
        },
        issues: { type: 'array', items: { type: 'string' } },
    },
    required: ['path', 'exists', 'title', 'items', 'issues'],
};

function debtFile(root) {
    return path.join(root, debtSchema.DEBT_PATH);
}

function formatJson(value) {
    return JSON.stringify(value, null, 2);
}

function formatIssues(issues) {
    return issues.map((issue) => `${issue.pointer}: ${issue.message}`).join('\n');
}

function emptyDoc() {
    return { title: '技术债清单', items: [] };
}

function readDoc(root) {
    const abs = debtFile(root);
    if (!existsSync(abs)) return null;
    let doc;
    try {
        doc = JSON.parse(readFileSync(abs, 'utf8'));
    } catch (error) {
        throw new Error('技术债清单 JSON 解析失败：' + (error && error.message ? error.message : String(error)));
    }
    if (doc === null) throw new Error('技术债清单根必须是 JSON 对象');
    return doc;
}

function validateOrThrow(doc) {
    const issues = debtSchema.validateDebtDoc(doc);
    if (issues.length) throw new Error('技术债 schema 校验失败，未写入：\n' + formatIssues(issues));
}

function writeDoc(root, doc) {
    validateOrThrow(doc);
    writeFileAtomicallyInside(root, debtFile(root), formatJson(doc) + '\n');
}

function ensureItems(doc) {
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('技术债清单根必须是 JSON 对象');
    if (!Array.isArray(doc.items)) throw new Error('技术债清单 items 必须是数组');
    return doc;
}

function nextId(items) {
    const used = new Set(items.map((item) => (item && typeof item.id === 'string' ? item.id.trim() : '')).filter(Boolean));
    for (let index = 1; ; index += 1) {
        const id = 'debt-' + String(index);
        if (!used.has(id)) return id;
    }
}

function findIndexById(items, id) {
    const wanted = String(id || '').trim();
    if (!wanted) throw new Error('缺少技术债 id');
    const index = items.findIndex((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim() === wanted);
    if (index < 0) throw new Error('找不到技术债：' + wanted);
    return index;
}

function safeItem(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return {};
    const out = {};
    for (const key of ['id', ...EDITABLE_FIELDS]) {
        if (typeof item[key] === 'string') out[key] = item[key];
    }
    if (Array.isArray(item.codeRefs)) {
        out.codeRefs = item.codeRefs
            .filter((ref) => ref && typeof ref === 'object' && !Array.isArray(ref) && typeof ref.path === 'string')
            .map((ref) => {
                const next = { path: ref.path };
                if (typeof ref.line === 'number') next.line = ref.line;
                return next;
            });
    }
    return out;
}

function codeRefsInput() {
    return {
        type: 'array',
        items: {
            type: 'object',
            properties: {
                path: { type: 'string', description: '工作区相对路径' },
                line: { type: 'integer', description: '可选行号' },
            },
            required: ['path'],
            additionalProperties: false,
        },
    };
}

function fieldsInputProperties() {
    return {
        kind: { type: 'string', description: '类型：设计/性能/可靠性/可维护性/兼容性/安全' },
        severity: { type: 'string', description: '级别：高/中/低' },
        title: { type: 'string' },
        defect: { type: 'string' },
        reason: { type: 'string' },
        consequence: { type: 'string' },
        trigger: { type: 'string' },
        plan: { type: 'string' },
        codeRefs: codeRefsInput(),
    };
}

export function registerDebtTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'debt',
            description: '当前工作区 docs/TECH-DEBT.json 技术债清单工具：列出、新增、修改、删除条目；写前按技术债 schema 校验。',
        });

        editor.add({
            name: 'list',
            description: '读取当前工作区 docs/TECH-DEBT.json，返回条目与校验问题；文件不存在时返回空列表。',
            input: { type: 'object', properties: {}, additionalProperties: false },
            output: debtListOutput,
            options: { namespace: 'debt', codemode: true },
            execute: async () => {
                const exists = existsSync(debtFile(root));
                let doc = null;
                let parseIssue = '';
                if (exists) {
                    try {
                        doc = readDoc(root);
                    } catch (error) {
                        parseIssue = error && error.message ? error.message : String(error);
                    }
                }
                const items = doc && Array.isArray(doc.items) ? doc.items.map(safeItem) : [];
                const issues = [];
                if (parseIssue) issues.push(parseIssue);
                else if (exists) {
                    for (const issue of debtSchema.validateDebtDoc(doc)) issues.push(`${issue.pointer}: ${issue.message}`);
                }
                const result = {
                    path: debtSchema.DEBT_PATH,
                    exists: exists,
                    title: doc && typeof doc.title === 'string' && doc.title.trim() ? doc.title : '技术债清单',
                    items: items,
                    issues: issues,
                };
                return { output: result, content: formatJson(result) };
            },
        });

        editor.add({
            name: 'add',
            description: '在 docs/TECH-DEBT.json 新增一条技术债；必填 kind/severity/title/defect/consequence，可选 id/reason/trigger/plan/codeRefs；未传 id 自动生成 debt-N。',
            input: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: '可选条目 id；省略时自动生成不重复的 debt-N' },
                    ...fieldsInputProperties(),
                },
                required: ['kind', 'severity', 'title', 'defect', 'consequence'],
                additionalProperties: false,
            },
            options: { namespace: 'debt', codemode: true },
            execute: async (input) => {
                const existing = readDoc(root);
                const doc = existing === null ? emptyDoc() : existing;
                ensureItems(doc);
                const item = {};
                if (input && input.id !== undefined) item.id = input.id;
                else item.id = nextId(doc.items);
                for (const field of EDITABLE_FIELDS) {
                    if (input && input[field] !== undefined) item[field] = input[field];
                }
                doc.items.push(item);
                writeDoc(root, doc);
                return { content: '已新增技术债 ' + item.id + (item.title ? '：' + item.title : '') };
            },
        });

        editor.add({
            name: 'update',
            description: '按 id 修改 docs/TECH-DEBT.json 中一条技术债的字段（changes 不允许改 id），整体校验通过才写回。',
            input: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: '要修改的技术债 id' },
                    changes: {
                        type: 'object',
                        description: '要修改的字段（kind/severity/title/defect/reason/consequence/trigger/plan/codeRefs）',
                        properties: fieldsInputProperties(),
                        additionalProperties: false,
                    },
                },
                required: ['id', 'changes'],
                additionalProperties: false,
            },
            options: { namespace: 'debt', codemode: true },
            execute: async (input) => {
                const doc = readDoc(root);
                if (doc === null) throw new Error('找不到 docs/TECH-DEBT.json');
                ensureItems(doc);
                const id = String((input && input.id) || '').trim();
                const index = findIndexById(doc.items, id);
                const changes = input && input.changes;
                if (!changes || typeof changes !== 'object' || Array.isArray(changes)) throw new Error('changes 必须是对象');
                if (Object.prototype.hasOwnProperty.call(changes, 'id')) throw new Error('不能修改技术债 id');
                doc.items[index] = { ...doc.items[index], ...changes };
                writeDoc(root, doc);
                return { content: '已修改技术债 ' + id };
            },
        });

        editor.add({
            name: 'remove',
            description: '按 id 删除 docs/TECH-DEBT.json 中一条技术债，整体校验通过才写回。',
            input: {
                type: 'object',
                properties: {
                    id: { type: 'string', description: '要删除的技术债 id' },
                },
                required: ['id'],
                additionalProperties: false,
            },
            options: { namespace: 'debt', codemode: true },
            execute: async (input) => {
                const doc = readDoc(root);
                if (doc === null) throw new Error('找不到 docs/TECH-DEBT.json');
                ensureItems(doc);
                const id = String((input && input.id) || '').trim();
                const index = findIndexById(doc.items, id);
                doc.items.splice(index, 1);
                writeDoc(root, doc);
                return { content: '已删除技术债 ' + id };
            },
        });
    });
}
