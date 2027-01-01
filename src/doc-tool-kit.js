// Shared get/write tool behavior and structured operations for DOMAIN, DATA, ADR and FLOW.

import { readDocText, normalizeRel, applyChanges, hasInvalidSegments } from './doc-files.js';
import { docKinds, issuesForPath, validateWorkspaceChanges, formatIssues } from './doc-indexes.js';
import { applyStructured } from './doc-structured.js';

function getDocForRead(root, kind, rel) {
    const path = normalizeRel(rel);
    if (hasInvalidSegments(path) || !docKinds[kind].validPath(path)) {
        throw new Error(`文档路径不符合 ${kind} 规范：${rel}`);
    }
    let text;
    try {
        text = readDocText(root, path, null);
    } catch {
        throw new Error('文档不存在：' + path);
    }
    const issues = issuesForPath(root, kind, path);
    if (issues.length) throw new Error(formatIssues(issues, `${kind} 文档格式不合法，禁止读取`));
    return { path, text };
}

export function readDocPayload(root, kind, input) {
    const { text } = getDocForRead(root, kind, input && input.path);
    return text;
}

export function writeDocPayload(root, kind, input) {
    const path = normalizeRel(input && input.path);
    const content = input && typeof input.content === 'string' ? input.content : null;
    if (!path || content === null) throw new Error('write 需要 path 与 content');
    if (hasInvalidSegments(path) || !docKinds[kind].validPath(path)) {
        throw new Error(`文档路径不符合 ${kind} 规范：${path}`);
    }
    let existing = null;
    try {
        existing = readDocText(root, path, null);
    } catch {
        existing = null;
    }
    if (existing !== null) {
        const existingIssues = issuesForPath(root, kind, path);
        if (existingIssues.length) {
            throw new Error(formatIssues(existingIssues, `${kind} 现有文档格式不合法，拒绝写入；请先用底层文件工具修复并校验`));
        }
    }
    const problems = validateWorkspaceChanges(root, [{ path, content }]);
    if (problems.length) {
        throw new Error(formatIssues(problems.map((item) => ({ path: item.path, message: item.message })), `${kind} 文档校验失败，未写入`));
    }
    applyChanges(root, [{ path, content }]);
    return { path, ok: true };
}

export function structuredApply(root, changes) {
    if (!Array.isArray(changes) || !changes.length) throw new Error('结构化操作没有产生任何修改');
    const problems = validateWorkspaceChanges(root, changes);
    if (problems.length) {
        throw new Error(formatIssues(problems.map((item) => ({ path: item.path, message: item.message })), '结构化操作校验失败，未写入'));
    }
    applyChanges(root, changes);
    return { ok: true, changed: changes.filter((change) => change.content !== null).map((change) => change.path) };
}

export function addReadWriteTools(editor, kind, root) {
    editor.add({
        name: 'get',
        description: `读取 ${kind} 文档整篇 Markdown 纯文本；文档格式不合法时抛错。`,
        input: {
            type: 'object',
            properties: { path: { type: 'string', description: '文档相对路径' } },
            required: ['path'],
            additionalProperties: false,
        },
        options: { namespace: kind, codemode: true },
        execute: async (input) => ({ content: readDocPayload(root, kind, input || {}) }),
    });
    editor.add({
        name: 'write',
        description: `把完整 Markdown 候选稿写入 ${kind} 文档：写入前校验现有文档与当前工作区（含跨文档引用）；现有文档或候选稿不合法时抛错且不落盘，通过后原子写回。`,
        input: {
            type: 'object',
            properties: {
                path: { type: 'string' },
                content: { type: 'string' },
            },
            required: ['path', 'content'],
            additionalProperties: false,
        },
        options: { namespace: kind, codemode: true },
        execute: async (input) => {
            const output = writeDocPayload(root, kind, input || {});
            return { content: `已写入 ${output.path}` };
        },
    });
}

function addStructuredTool(editor, kind, root, name, description, properties, action) {
    const inputProps = {};
    const required = [];
    for (const [rawKey, desc] of Object.entries(properties)) {
        const optional = rawKey.startsWith('optional:');
        const key = optional ? rawKey.slice('optional:'.length) : rawKey;
        inputProps[key] = { type: 'string', description: desc };
        if (!optional) required.push(key);
    }
    editor.add({
        name,
        description,
        input: { type: 'object', properties: inputProps, required, additionalProperties: false },
        options: { namespace: kind, codemode: true },
        execute: async (input) => {
            const changes = applyStructured(kind, root, action || name, input || {});
            const output = structuredApply(root, changes);
            return { content: `已更新 ${output.changed.join(', ')}` };
        },
    });
}

export function addStructuredTools(editor, kind, root) {
    if (kind === 'data') {
        addStructuredTool(editor, kind, root, 'add_field', '向 DATA 文档的 ## 字段 追加字段行并校验写入。', {
            path: 'DATA 文档路径',
            name: '字段名',
            type: '字段类型',
            requirement: '必填 或 可选',
            description: '字段说明',
        });
        addStructuredTool(editor, kind, root, 'add_relation', '向 DATA 文档的 ## 物理关联 追加同域字段引用行并校验写入。', {
            path: 'DATA 文档路径',
            type: '归属 / 引用 / 派生',
            field: '源文档字段名',
            targetPath: '同域目标 DATA 文档路径',
            description: '关联说明',
            label: 'optional:目标链接显示名',
        });
        addStructuredTool(editor, kind, root, 'rename', '重命名 DATA 文档 slug（可带 newTitle），同步更新 DOMAIN 与 DATA 文档中指向它的链接。', {
            path: '当前 DATA 文档路径',
            newSlug: '新文件名（不含 .md）',
            newTitle: 'optional:新 title/H1',
        });
    } else if (kind === 'domain') {
        addStructuredTool(editor, kind, root, 'add_entity', '在 DOMAIN 文档新增实体小节，并挂到聚合根（或只读视图清单），物理源指向同域 DATA 文档。', {
            path: 'DOMAIN 文档路径',
            name: '实体名',
            entityType: '业务对象 或 只读视图',
            instanceKey: '实例标识',
            dataPath: '同域 DATA 文档路径',
            description: '实体说明',
            aggregateRoot: 'optional:所属聚合根名；业务对象默认自身为聚合根',
        });
        addStructuredTool(editor, kind, root, 'add_relation', '向 DOMAIN 文档实体的 #### 关系 追加关系行并校验写入。', {
            path: 'DOMAIN 文档路径',
            entity: '源实体名',
            name: '关系名',
            cardinality: '1:1 / 1:N / N:1 / N:M',
            targetEntity: '目标实体名',
            description: '关系说明',
            targetDomain: 'optional:目标领域 key，默认当前域',
            targetPath: 'optional:目标 DOMAIN 文档路径',
        });
        addStructuredTool(editor, kind, root, 'rename_entity', '重命名 DOMAIN 实体，并更新该 DOMAIN 文档内与跨域实体链接的标题和锚点。', {
            path: 'DOMAIN 文档路径',
            from: '旧实体名',
            to: '新实体名',
        });
    } else if (kind === 'adr') {
        addStructuredTool(editor, kind, root, 'create', '新建 ADR（可指定父 ADR 与子决策），自动按目录规范落盘并在父决策追加链接。', {
            slug: 'ADR slug',
            title: '决策标题',
            description: 'frontmatter description',
            decision: '## 决策 正文',
            parent: 'optional:父 ADR 文档路径',
        });
        addStructuredTool(editor, kind, root, 'move', '移动 ADR（可换父决策）或重命名 slug，递归移动子决策并更新 ADR 间链接。', {
            path: 'ADR 文档路径',
            newSlug: 'optional:新 slug',
            newParent: 'optional:新父 ADR 文档路径（空字符串表示移到顶层）',
        });
        addStructuredTool(editor, kind, root, 'rename', '重命名 ADR slug，同步移动子决策并更新引用链接。', {
            path: 'ADR 文档路径',
            newSlug: '新 slug',
        });
    } else if (kind === 'flow') {
        addStructuredTool(editor, kind, root, 'create_subflow', '在父流程指定步骤下新建子流程文档，并插入「子流程：」引用行。', {
            parentPath: '父流程文档路径',
            slug: '子流程 slug',
            title: '子流程标题（frontmatter/H1）',
            description: 'frontmatter description',
            step: '父流程步骤编号，如 1.1',
            stepTitle: '子流程引用短标题',
            body: 'optional:正文',
        });
        addStructuredTool(editor, kind, root, 'move', '移动流程（可换父流程）或重命名 slug，递归移动子流程并更新链接。', {
            path: '流程文档路径',
            newSlug: 'optional:新 slug',
            newParent: 'optional:新父流程文档路径（空字符串表示移到顶层）',
            step: 'optional:新父流程步骤编号',
            stepTitle: 'optional:新父流程引用短标题',
        });
        addStructuredTool(editor, kind, root, 'rename', '重命名流程 slug，递归移动子流程并更新流程引用链接。', {
            path: '流程文档路径',
            newSlug: '新 slug',
        });
    }
}
