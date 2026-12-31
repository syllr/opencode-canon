// Plugin-native CodeGraph tools: code exploration, lookup and project config.

import { execFile } from 'node:child_process';
import { existsSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { codegraphEnv, readCodeGraphStatus } from './codegraph.js';

const execFileAsync = promisify(execFile);
const CONFIG_FILE = 'codegraph.json';
const CONFIG_KEYS = ['extensions', 'includeIgnored', 'exclude', 'include'];
const CONFIG_PERMISSION = 'canon.codegraph.config';
const configGetOutput = {
    type: 'object',
    properties: {
        path: { type: 'string' },
        exists: { type: 'boolean' },
        config: { type: 'object' },
    },
    required: ['path', 'exists', 'config'],
};
const configUpdateOutput = {
    type: 'object',
    properties: {
        ok: { type: 'boolean' },
        path: { type: 'string' },
        config: { type: 'object' },
        indexed: { type: 'boolean' },
        note: { type: 'string' },
    },
    required: ['ok', 'path', 'config', 'indexed'],
};

function errorText(error) {
    if (!error) return '未知错误';
    return String(error).trim();
}

/**
 * @contract
 * kind: outbound
 * component: opencode-canon
 * module: codegraph
 * id: codegraph-cli
 * title: CodeGraph CLI 调用
 * target: codegraph
 * retry.error.retryable: 不自动重试；sync/index/查询失败返回错误文本或提示
 * retry.error.idempotency: sync/query/node/callers/callees/impact/explore 幂等；index 重跑幂等；config_update 仅在用户授权后执行一次
 * retry.error.branch: 按进程退出失败或超时分支返回错误，不匹配错误文本做业务分支
 */
async function runCodeGraph(binPath, root, args, timeout) {
    try {
        const result = await execFileAsync(binPath, args, {
            cwd: root,
            env: { ...process.env, ...codegraphEnv() },
            timeout,
            maxBuffer: 20 * 1024 * 1024,
        });
        return { ok: true, stdout: result.stdout || '', stderr: result.stderr || '' };
    } catch (error) {
        return {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
            stderr: error && typeof error.stderr === 'string' ? error.stderr : '',
        };
    }
}

function cliFailure(action, result) {
    return 'CodeGraph ' + action + ' 失败：' + errorText(result.error) + (result.stderr ? '\n' + result.stderr : '');
}

async function requireReady(root) {
    const status = await readCodeGraphStatus(root);
    if (!status) {
        return { message: 'CodeGraph 尚未就绪：当前项目可能未启用工程脚手架或索引正在初始化，请稍后重试。' };
    }
    if (status.status !== 'ready' || !status.binPath) {
        return {
            message:
                'CodeGraph 尚未就绪（' +
                (status.error || status.status || '未知状态') +
                '），请稍后重试；也可以先用 Read/Grep/Glob。',
        };
    }
    return { status };
}

async function syncBeforeRead(status, root) {
    const sync = await runCodeGraph(status.binPath, root, ['sync'], 10000);
    if (!sync.ok) return { message: cliFailure('sync', sync) };
    return null;
}

function compactQuery(text) {
    try {
        const hits = JSON.parse(text);
        if (!Array.isArray(hits)) return text;
        const lines = hits.map((hit) => {
            const node = hit.node || hit;
            const signature = node.signature ? ' ' + node.signature : '';
            return node.kind + ' ' + node.name + ' ' + node.filePath + ':' + node.startLine + signature;
        });
        return lines.length ? 'Results (' + lines.length + '):\n' + lines.join('\n') : text;
    } catch {
        return text;
    }
}

function compactEdges(text, key, label) {
    try {
        const data = JSON.parse(text);
        const list = (data[key] || []).filter((node) => node.kind !== 'file');
        const lines = [label + ' (' + list.length + '):'];
        for (const node of list) {
            lines.push(node.kind + ' ' + node.name + ' ' + node.filePath + ':' + node.startLine);
        }
        return lines.join('\n');
    } catch {
        return text;
    }
}

function compactImpact(text) {
    try {
        const data = JSON.parse(text);
        const list = (data.affected || []).filter((node) => node.kind !== 'file');
        const lines = ['Affected symbols (' + list.length + ', depth ' + data.depth + '):'];
        for (const node of list) {
            lines.push(node.kind + ' ' + node.name + ' ' + node.filePath + ':' + node.startLine);
        }
        return lines.join('\n');
    } catch {
        return text;
    }
}

function readProjectConfig(root) {
    const file = path.join(root, CONFIG_FILE);
    if (!existsSync(file)) return { exists: false, config: {} };
    let parsed;
    try {
        parsed = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
        throw new Error(CONFIG_FILE + ' 解析失败，未修改：' + errorText(error));
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(CONFIG_FILE + ' 必须是 JSON 对象，未修改');
    }
    return { exists: true, config: parsed };
}

function normalizeExtensionKey(raw) {
    if (typeof raw !== 'string') throw new Error('extensions 的扩展名必须是字符串');
    let ext = raw.trim().toLowerCase();
    if (!ext) throw new Error('extensions 的扩展名不能为空');
    if (!ext.startsWith('.')) ext = '.' + ext;
    const body = ext.slice(1);
    if (!body || body.includes('.') || body.includes('/') || body.includes('\\')) {
        throw new Error('非法扩展名：' + raw);
    }
    return ext;
}

function normalizeConfigPatch(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('patch 必须是对象');
    const keys = Object.keys(patch);
    if (keys.length === 0) throw new Error('patch 不能为空');
    for (const key of keys) {
        if (!CONFIG_KEYS.includes(key)) throw new Error('不支持的 codegraph.json 字段：' + key);
    }
    const out = {};
    for (const key of keys) {
        const value = patch[key];
        if (value === null) {
            out[key] = null;
            continue;
        }
        if (key === 'extensions') {
            if (typeof value !== 'object' || Array.isArray(value)) throw new Error('extensions 必须是对象');
            const extensions = {};
            for (const [rawKey, rawValue] of Object.entries(value)) {
                if (typeof rawValue !== 'string' || !rawValue.trim()) {
                    throw new Error('extensions 的语言必须是非空字符串：' + rawKey);
                }
                extensions[normalizeExtensionKey(rawKey)] = rawValue.trim();
            }
            out[key] = extensions;
            continue;
        }
        if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || !entry.trim())) {
            throw new Error(key + ' 必须是非空字符串数组');
        }
        out[key] = value.map((entry) => entry.trim());
    }
    return out;
}

function writeProjectConfig(root, config) {
    const file = path.join(root, CONFIG_FILE);
    const tmp = file + '.' + process.pid + '.' + Date.now() + '.tmp';
    try {
        writeFileSync(tmp, JSON.stringify(config, null, 2) + '\n');
        renameSync(tmp, file);
    } catch (error) {
        try {
            unlinkSync(tmp);
        } catch {
            // best effort
        }
        throw error;
    }
}

async function assertConfigPermission(ctx, context, patch) {
    if (!ctx.permission || typeof ctx.permission.assert !== 'function') {
        throw new Error('当前环境不支持权限确认，拒绝修改项目级 CodeGraph 配置');
    }
    await ctx.permission.assert({
        sessionID: context.sessionID,
        action: CONFIG_PERMISSION,
        resources: [CONFIG_FILE],
        metadata: { path: CONFIG_FILE, patch },
        source: { type: 'tool', messageID: context.messageID, id: context.id },
    });
}

async function updateConfig(ctx, root, input, context) {
    const patch = normalizeConfigPatch(input && input.patch);
    await assertConfigPermission(ctx, context, patch);
    const existing = readProjectConfig(root);
    const next = { ...existing.config };
    for (const [key, value] of Object.entries(patch)) {
        if (value === null) delete next[key];
        else next[key] = value;
    }
    writeProjectConfig(root, next);
    const ready = await requireReady(root);
    if (ready.message) {
        return {
            ok: true,
            path: CONFIG_FILE,
            config: next,
            indexed: false,
            note: '配置已写入；CodeGraph 尚未就绪，未重建索引',
        };
    }
    const indexed = await runCodeGraph(ready.status.binPath, root, ['index'], 120000);
    if (!indexed.ok) {
        return {
            ok: true,
            path: CONFIG_FILE,
            config: next,
            indexed: false,
            note: '配置已写入，但重建索引失败：' + errorText(indexed.error) + (indexed.stderr ? '\n' + indexed.stderr : ''),
        };
    }
    return { ok: true, path: CONFIG_FILE, config: next, indexed: true };
}

async function operate(root, action, input, ctx, context) {
    if (action === 'config_get') {
        return { path: CONFIG_FILE, ...readProjectConfig(root) };
    }
    if (action === 'config_update') {
        return updateConfig(ctx, root, input, context);
    }
    const ready = await requireReady(root);
    if (ready.message) return { message: ready.message };
    const syncFailure = await syncBeforeRead(ready.status, root);
    if (syncFailure) return syncFailure;
    const binPath = ready.status.binPath;
    let args;
    let timeout = 18000;
    if (action === 'explore') {
        const query = input && typeof input.query === 'string' ? input.query.trim() : '';
        if (!query) throw new Error('缺少 query');
        args = ['explore', query];
    } else if (action === 'query') {
        const query = input && typeof input.query === 'string' ? input.query.trim() : '';
        if (!query) throw new Error('缺少 query');
        args = ['query', query, '-l', String(input.limit || 20), '--json'];
        if (input.kind) args.push('-k', String(input.kind));
    } else if (action === 'node') {
        const symbol = input && typeof input.symbol === 'string' ? input.symbol.trim() : '';
        if (!symbol) throw new Error('缺少 symbol');
        args = ['node', symbol];
        if (input.file) args.push('-f', String(input.file));
    } else if (action === 'callers' || action === 'callees') {
        const symbol = input && typeof input.symbol === 'string' ? input.symbol.trim() : '';
        if (!symbol) throw new Error('缺少 symbol');
        args = [action, symbol, '-l', String(input.limit || 200), '--json'];
    } else if (action === 'impact') {
        const symbol = input && typeof input.symbol === 'string' ? input.symbol.trim() : '';
        if (!symbol) throw new Error('缺少 symbol');
        args = ['impact', symbol, '-d', String(input.depth || 2), '--json'];
    } else {
        throw new Error('未知 CodeGraph action：' + action);
    }
    const result = await runCodeGraph(binPath, root, args, timeout);
    if (!result.ok) return { message: cliFailure(action, result) };
    const raw = String(result.stdout || '').trim();
    if (!raw) return { content: 'CodeGraph 没有返回结果' };
    let content = raw;
    if (action === 'query') content = compactQuery(raw);
    else if (action === 'callers' || action === 'callees') {
        const label = (action === 'callers' ? 'Callers of ' : 'Callees of ') + String(input.symbol || '');
        content = compactEdges(raw, action, label);
    } else if (action === 'impact') content = compactImpact(raw);
    return { content };
}

function addTool(editor, def, root, ctx) {
    editor.add({
        name: def.name,
        description: def.description,
        input: def.input,
        ...(def.output ? { output: def.output } : {}),
        options: {
            namespace: 'codegraph',
            // pinned：常驻 Code Mode catalog，模型每次都能看到路径、签名与描述。
            codemode: { pinned: true },
            ...(def.action === 'config_update' ? { permission: CONFIG_PERMISSION } : {}),
        },
        execute: async (input, context) => {
            const result = await operate(root, def.action, input || {}, ctx, context);
            if (result.message) {
                return def.output ? { output: result.message, content: result.message } : { content: result.message };
            }
            if (typeof result.content === 'string') {
                return def.output ? { output: result.content, content: result.content } : { content: result.content };
            }
            const content = JSON.stringify(result, null, 2);
            return def.output ? { output: result, content } : { content };
        },
    });
}

/**
 * @contract
 * kind: inbound
 * component: opencode-canon
 * module: codegraph
 * id: codegraph-tools
 * title: CodeGraph 查询与配置工具
 * response.error.format: 未就绪/CLI 失败返回 { content: string } 提示；config_get/config_update 成功返回结构化 { output, content: string }；参数或配置校验失败抛出 Error；权限拒绝由宿主返回 Permission denied
 * response.error.branch: 按 status/CLI 失败/校验失败/权限拒绝分支处理，不匹配错误文本做业务分支
 */
export function registerCodeGraphTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: 'codegraph',
            description: 'CodeGraph 代码探索与项目配置：代码结构、调用路径、影响范围查询与 codegraph.json 配置。',
        });
        addTool(
            editor,
            {
                name: 'explore',
                action: 'explore',
                description:
                    '用 CodeGraph 探索代码库：传自然语言问题、符号名或文件路径，一次返回相关符号的逐行源码、调用路径与影响范围。代码结构、调用流程、修改前影响范围等问题优先调用；返回源码视为已读，不要再用 grep/Read 重复验证；配置、文档等非代码内容照常用普通工具。',
                input: {
                    type: 'object',
                    properties: {
                        query: { type: 'string', description: '自然语言问题、符号名或文件路径' },
                    },
                    required: ['query'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'query',
                action: 'query',
                description: '搜索代码符号（函数/类等），返回名称、文件与位置；可按 kind 过滤。',
                input: {
                    type: 'object',
                    properties: {
                        query: { type: 'string', description: '符号搜索内容' },
                        limit: { type: 'number', description: '返回上限，默认 20' },
                        kind: { type: 'string', description: '可选符号类型过滤，如 function / class' },
                    },
                    required: ['query'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'node',
                action: 'node',
                description: '查看单个符号的源码与调用链（caller/callee），可按 file 消歧。',
                input: {
                    type: 'object',
                    properties: {
                        symbol: { type: 'string', description: '符号名' },
                        file: { type: 'string', description: '可选文件路径，用于消歧同名符号' },
                    },
                    required: ['symbol'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'callers',
                action: 'callers',
                description: '查找调用指定符号的所有函数/方法（精确调用方优先用本工具）。',
                input: {
                    type: 'object',
                    properties: {
                        symbol: { type: 'string', description: '符号名' },
                        limit: { type: 'number', description: '返回上限，默认 200' },
                    },
                    required: ['symbol'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'callees',
                action: 'callees',
                description: '查找指定符号调用的所有函数/方法。',
                input: {
                    type: 'object',
                    properties: {
                        symbol: { type: 'string', description: '符号名' },
                        limit: { type: 'number', description: '返回上限，默认 200' },
                    },
                    required: ['symbol'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'impact',
                action: 'impact',
                description: '分析修改一个符号会影响哪些代码，可设 depth。',
                input: {
                    type: 'object',
                    properties: {
                        symbol: { type: 'string', description: '符号名' },
                        depth: { type: 'number', description: '遍历深度，默认 2' },
                    },
                    required: ['symbol'],
                    additionalProperties: false,
                },
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'config_get',
                action: 'config_get',
                description: '读取项目根 codegraph.json 配置。',
                input: {
                    type: 'object',
                    properties: {},
                    additionalProperties: false,
                },
                output: configGetOutput,
            },
            root,
            ctx,
        );
        addTool(
            editor,
            {
                name: 'config_update',
                action: 'config_update',
                description:
                    '修改项目根 codegraph.json 配置（extensions/includeIgnored/exclude/include）；需要用户授权，写入后重建索引。patch 中字段值为 null 表示删除该字段。',
                input: {
                    type: 'object',
                    properties: {
                        patch: {
                            type: 'object',
                            description: '要修改或删除的配置字段：extensions/includeIgnored/exclude/include，null 删除字段',
                        },
                    },
                    required: ['patch'],
                    additionalProperties: false,
                },
                output: configUpdateOutput,
            },
            root,
            ctx,
        );
    });
}
