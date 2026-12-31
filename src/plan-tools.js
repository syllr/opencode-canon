// Plugin-native plan tools: list, read, write and remove Markdown ~/.opencode/plan files.

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const meta = require('../gui/meta.js');

function planDirectory() {
    return path.join(homedir(), '.opencode', 'plan');
}

const planListOutput = {
    type: 'array',
    items: {
        type: 'object',
        properties: {
            name: { type: 'string' },
            path: { type: 'string' },
            title: { type: 'string' },
            project: { type: 'string' },
            modified: { type: 'number' },
            size: { type: 'number' },
            tasks: {
                type: 'object',
                properties: {
                    todo: { type: 'number' },
                    doing: { type: 'number' },
                    done: { type: 'number' },
                    skipped: { type: 'number' },
                    total: { type: 'number' },
                },
                required: ['todo', 'doing', 'done', 'skipped', 'total'],
            },
        },
        required: ['name', 'path', 'title', 'project', 'modified', 'size', 'tasks'],
    },
};

function formatJson(value) {
    return JSON.stringify(value, null, 2);
}

function normalizeProject(value) {
    return path.resolve(String(value || '').trim());
}

function sameProject(value, root) {
    return normalizeProject(value) === normalizeProject(root);
}

function resolvePlanName(raw) {
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('缺少 plan 文件名');
    const input = raw.trim();
    const dir = path.resolve(planDirectory());
    let abs;
    if (input.startsWith('~/.opencode/plan/')) {
        abs = path.resolve(dir, input.slice('~/.opencode/plan/'.length));
    } else if (path.isAbsolute(input)) {
        abs = path.resolve(input);
    } else if (input.includes('/') || input.includes('\\') || input === '.' || input === '..' || input.includes('..')) {
        throw new Error('plan 文件名不能包含路径：' + raw);
    } else {
        abs = path.resolve(dir, input);
    }
    if (path.dirname(abs) !== dir) throw new Error('plan 必须位于 ~/.opencode/plan 下：' + raw);
    const name = path.basename(abs);
    if (!name.toLowerCase().endsWith('.md')) throw new Error('plan 必须是 .md 文件：' + raw);
    return name;
}

function planPath(name) {
    return path.join(planDirectory(), name);
}

function readPlanText(name) {
    const abs = planPath(name);
    if (!existsSync(abs)) throw new Error('找不到 plan：' + name);
    return readFileSync(abs, 'utf8');
}

function parseOwnedPlan(name, text) {
    const parsed = meta.parseFrontmatter(text);
    const data = parsed.data || {};
    return { frontmatter: parsed, data: data, project: data.project };
}

function assertOwned(name, parsed, root) {
    if (!parsed.project || !sameProject(parsed.project, root)) {
        throw new Error('计划不属于当前工作区：' + name);
    }
}

function taskCounts(plan) {
    const counts = { todo: 0, doing: 0, done: 0, skipped: 0, total: 0 };
    const body = plan.frontmatter.body || '';
    for (const task of meta.extractPlanTasks(body)) {
        if (task.status === 'todo') counts.todo += 1;
        else if (task.status === 'doing') counts.doing += 1;
        else if (task.status === 'done') counts.done += 1;
        else counts.skipped += 1;
        counts.total += 1;
    }
    return counts;
}

function planTitle(name, plan) {
    const body = String(plan.frontmatter.body || '');
    const heading = meta.extractHeadings(body).find((item) => item.level === 1);
    if (heading) return heading.text;
    return name.replace(/\.md$/i, '');
}

function listPlans(root) {
    const dir = planDirectory();
    if (!existsSync(dir)) return [];
    const out = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const name = entry.name;
        if (!name.toLowerCase().endsWith('.md')) continue;
        let text;
        let parsed;
        try {
            text = readFileSync(path.join(dir, name), 'utf8');
            parsed = parseOwnedPlan(name, text);
        } catch {
            continue;
        }
        if (!parsed.project || !sameProject(parsed.project, root)) continue;
        let modified = 0;
        try {
            modified = Math.round(statSync(path.join(dir, name)).mtimeMs);
        } catch {
            modified = 0;
        }
        out.push({
            name: name,
            path: path.join(dir, name),
            title: planTitle(name, parsed),
            project: parsed.project,
            modified: modified,
            size: Buffer.byteLength(text, 'utf8'),
            tasks: taskCounts(parsed),
        });
    }
    out.sort((a, b) => b.modified - a.modified || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    return out;
}

/**
 * @contract
 * kind: inbound
 * component: opencode-canon
 * module: plan
 * id: plan-tools
 * title: Plan 读写工具
 * response.error.format: 文件名/归属/frontmatter 校验失败抛出含文件名或字段的 Error；成功返回 { output, content: string }（list 的 output 为 Plan[]）
 * response.error.branch: 按文件边界/项目归属/frontmatter 校验分支处理，不匹配错误文本做业务分支
 */
export function registerPlanTools(ctx, root) {
    const workspace = normalizeProject(root);
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: "plan",
            description: "当前项目 ~/.opencode/plan Markdown 计划工具：列出、读取、整篇写入与删除；按项目归属过滤与校验。",
        });

        editor.add({
            name: "list",
            description: "列出 ~/.opencode/plan 下 project 归属当前工作区的 Markdown 计划（name/path/title/project/modified/size/tasks），不列其他项目。",
            input: { type: "object", properties: {}, additionalProperties: false },
            output: planListOutput,
            options: { namespace: "plan", codemode: { pinned: true } },
            execute: async () => {
                const plans = listPlans(workspace);
                return { output: plans, content: formatJson(plans) };
            },
        });

        editor.add({
            name: "read",
            description: "读取当前项目归属的 ~/.opencode/plan Markdown 计划原文。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "~/.opencode/plan 下的 .md 文件名，如 login-refactor.md" },
                },
                required: ["path"],
                additionalProperties: false,
            },
            options: { namespace: "plan", codemode: { pinned: true } },
            execute: async (input) => {
                const name = resolvePlanName(input && input.path);
                const text = readPlanText(name);
                const parsed = parseOwnedPlan(name, text);
                assertOwned(name, parsed, workspace);
                return { content: text };
            },
        });

        editor.add({
            name: "write",
            description: "创建或替换当前项目的 ~/.opencode/plan Markdown 计划；校验 frontmatter template 与 project。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "~/.opencode/plan 下的 .md 文件名，如 login-refactor.md" },
                    text: { type: "string", description: "完整 Markdown 计划文本（含 template/project frontmatter）" },
                },
                required: ["path", "text"],
                additionalProperties: false,
            },
            options: { namespace: "plan", codemode: { pinned: true } },
            execute: async (input) => {
                const name = resolvePlanName(input && input.path);
                const text = input && input.text;
                if (typeof text !== "string" || !text.trim()) throw new Error("Markdown 计划缺少 text");
                const parsed = meta.parseFrontmatter(text).data || {};
                if (parsed.template !== "opencode-canon/plan") throw new Error("Markdown 计划 frontmatter 缺少 template: opencode-canon/plan");
                if (!parsed.project || !sameProject(parsed.project, workspace)) throw new Error("计划 project 必须是当前工作区：" + workspace);
                if (existsSync(planPath(name))) {
                    const existing = parseOwnedPlan(name, readPlanText(name));
                    if (!existing.project || !sameProject(existing.project, workspace)) {
                        throw new Error("目标计划不属于当前工作区，不能覆盖：" + name);
                    }
                }
                mkdirSync(planDirectory(), { recursive: true });
                writeFileSync(planPath(name), text.endsWith("\n") ? text : text + "\n", "utf8");
                return { content: "已写入 " + name };
            },
        });

        editor.add({
            name: "remove",
            description: "删除当前项目归属的 ~/.opencode/plan Markdown 计划；校验 frontmatter project 归属后删除。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "~/.opencode/plan 下的 .md 文件名，如 login-refactor.md" },
                },
                required: ["path"],
                additionalProperties: false,
            },
            options: { namespace: "plan", codemode: { pinned: true } },
            execute: async (input) => {
                const name = resolvePlanName(input && input.path);
                const text = readPlanText(name);
                const parsed = parseOwnedPlan(name, text);
                assertOwned(name, parsed, workspace);
                unlinkSync(planPath(name));
                return { content: "已删除 " + name };
            },
        });
    });
}
