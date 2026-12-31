// Plugin-native contract tools: scan candidates, inspect symbols, set or remove @contract annotations.

import { execFile, execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { promisify } from 'node:util';
import { codegraphEnv, readCodeGraphStatus } from './codegraph.js';
import { assertWritableTargetInside, writeFileAtomicallyInside } from './safe-file.js';

const require = createRequire(import.meta.url);
const contractSchema = require('../gui/contract-schema.js');
const execFileAsync = promisify(execFile);

const KEY_RE = /^([A-Za-z][A-Za-z0-9_.-]*)\s*:\s*(.*)$/;
const NODE_KINDS = "'function','method','class','interface','struct'";
const BLOCK_COMMENT_EXTS = new Set([
    '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs',
    '.java', '.kt', '.kts', '.cs', '.c', '.h', '.cc', '.cpp', '.hpp',
    '.swift', '.scala', '.php', '.dart',
]);

const candidateOutput = {
    type: 'object',
    properties: {
        name: { type: 'string' },
        qualifiedName: { type: 'string' },
        kind: { type: 'string' },
        signature: { type: 'string' },
        file: { type: 'string' },
        line: { type: 'number' },
        exported: { type: 'boolean' },
        visibility: { type: 'string' },
    },
};
const edgeSummaryOutput = {
    type: 'object',
    properties: {
        total: { type: 'number' },
        crossFile: { type: 'number' },
        samples: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    name: { type: 'string' },
                    file: { type: 'string' },
                    line: { type: 'number' },
                },
            },
        },
    },
};
const inspectSymbolOutput = {
    type: 'object',
    properties: {
        name: { type: 'string' },
        qualifiedName: { type: 'string' },
        kind: { type: 'string' },
        signature: { type: 'string' },
        file: { type: 'string' },
        line: { type: 'number' },
        endLine: { type: 'number' },
        exported: { type: 'boolean' },
        visibility: { type: 'string' },
        status: { type: 'string' },
        contract: {
            type: 'object',
            properties: {
                found: { type: 'boolean' },
                valid: { type: 'boolean' },
                entry: {},
                issues: { type: 'array', items: { type: 'string' } },
            },
        },
        callers: edgeSummaryOutput,
        callees: edgeSummaryOutput,
    },
};
const scanOutput = {
    anyOf: [
        { type: 'string' },
        {
            type: 'object',
            properties: {
                path: { type: 'string' },
                count: { type: 'number' },
                truncated: { type: 'boolean' },
                candidates: { type: 'array', items: candidateOutput },
            },
            required: ['path', 'count', 'truncated', 'candidates'],
        },
    ],
};
const inspectOutput = {
    anyOf: [
        { type: 'string' },
        {
            type: 'object',
            properties: {
                path: { type: 'string' },
                count: { type: 'number' },
                truncated: { type: 'boolean' },
                symbols: { type: 'array', items: inspectSymbolOutput },
            },
            required: ['path', 'count', 'truncated', 'symbols'],
        },
    ],
};

function sqlQuote(value) {
    return "'" + String(value || "").replace(/'/g, "''") + "'";
}

function errorText(error) {
    if (!error) return "未知错误";
    if (typeof error === "string") return error;
    return error.message || String(error);
}

function normalizeRel(root, raw) {
    if (typeof raw !== "string" || !raw.trim()) throw new Error("缺少 path");
    const clean = String(raw).trim().replaceAll("\\", "/");
    const abs = path.isAbsolute(clean) ? path.resolve(clean) : path.resolve(root, clean);
    const rel = path.relative(root, abs).replaceAll("\\", "/");
    if (rel === "") return "";
    if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("path 必须在当前工作区内：" + raw);
    return rel;
}

function sqliteQuery(dbPath, sql) {
    const text = execFileSync("sqlite3", ["-json", dbPath, sql], { encoding: "utf8", timeout: 15000 }).trim();
    return text ? JSON.parse(text) : [];
}

function normalizeNode(row) {
    return {
        id: row.id,
        name: row.name || "",
        qualifiedName: row.qualified_name || "",
        kind: row.kind || "",
        language: row.language || "",
        signature: row.signature || "",
        returnType: row.return_type || "",
        visibility: row.visibility || "",
        exported: !!row.is_exported,
        startLine: Number(row.start_line || 0),
        endLine: Number(row.end_line || 0),
        filePath: row.file_path || "",
        docstring: row.docstring || "",
    };
}

async function syncCodeGraph(status, root) {
    try {
        await execFileAsync(status.binPath, ["sync"], {
            cwd: root,
            env: { ...process.env, ...codegraphEnv() },
            timeout: 60000,
            maxBuffer: 4 * 1024 * 1024,
        });
        return { ok: true };
    } catch (error) {
        return { ok: false, error: errorText(error) };
    }
}

async function prepareCodeGraph(root) {
    const status = await readCodeGraphStatus(root);
    if (!status || status.status !== "ready" || !status.dbPath || !status.binPath) {
        return { message: "CodeGraph 尚未就绪，请先启用工程脚手架并等待索引完成。" };
    }
    const sync = await syncCodeGraph(status, root);
    if (!sync.ok) return { message: "CodeGraph 同步失败：" + sync.error };
    return { status };
}

function queryNodes(dbPath, rel, isDir, kinds) {
    const scope = !rel
        ? "1=1"
        : isDir
          ? `(n.file_path = ${sqlQuote(rel)} OR instr(n.file_path, ${sqlQuote(rel + "/")}) = 1)`
          : `n.file_path = ${sqlQuote(rel)}`;
    const sql =
        "SELECT n.id, n.name, n.qualified_name, n.kind, n.language, n.signature, n.return_type, n.visibility, n.is_exported, n.start_line, n.end_line, n.file_path, coalesce(n.docstring,'') AS docstring " +
        `FROM nodes n WHERE ${scope} AND n.kind IN (${kinds}) ORDER BY n.file_path, n.start_line, n.name LIMIT 501`;
    return sqliteQuery(dbPath, sql).map(normalizeNode);
}

function nodeSummary(node) {
    return `${node.kind} ${node.name} (${node.filePath}:${node.startLine})`;
}

function resolveTargetNode(nodes, input) {
    if (!nodes.length) throw new Error("目标位置没有可识别函数/方法/类声明");
    const symbol = input && typeof input.symbol === "string" ? input.symbol.trim() : "";
    const line = input && Number.isInteger(input.line) ? input.line : 0;
    if (symbol) {
        let matches = nodes.filter((node) => node.name === symbol || node.qualifiedName === symbol);
        if (!matches.length) {
            matches = nodes.filter(
                (node) => node.qualifiedName.endsWith("." + symbol) || node.qualifiedName.endsWith("::" + symbol),
            );
        }
        if (!matches.length) {
            throw new Error("找不到符号：" + symbol + "；候选：" + nodes.map(nodeSummary).join("、"));
        }
        if (matches.length > 1) {
            throw new Error("匹配到多个符号：" + matches.map(nodeSummary).join("、") + "；请用 qualifiedName 或 line 指定");
        }
        return matches[0];
    }
    if (line > 0) {
        const matches = nodes
            .filter((node) => node.startLine <= line && line <= node.endLine)
            .sort((a, b) => a.endLine - a.startLine - (b.endLine - b.startLine));
        if (!matches.length) throw new Error("行号 " + line + " 没有落在可识别声明内");
        if (matches.length > 1 && matches[1].endLine - matches[1].startLine === matches[0].endLine - matches[0].startLine) {
            throw new Error("行号 " + line + " 匹配到多个声明：" + matches.map(nodeSummary).join("、"));
        }
        return matches[0];
    }
    if (nodes.length === 1) return nodes[0];
    throw new Error("请提供 symbol 或 line 指定目标符号；候选：" + nodes.map(nodeSummary).join("、"));
}

function normalizeFieldMap(raw, label) {
    if (raw === undefined) return {};
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error(label + " 必须是对象");
    const out = {};
    for (const [key, value] of Object.entries(raw)) {
        if (!/^[A-Za-z0-9_.-]+$/.test(key) || key.startsWith(".") || key.endsWith(".")) {
            throw new Error(label + " 字段名非法：" + key);
        }
        if (typeof value !== "string" || !value.trim() || /[\r\n]/.test(value)) {
            throw new Error(label + "." + key + " 必须是非空单行字符串");
        }
        out[key] = value.trim();
    }
    return out;
}

function buildContractDoc(input) {
    const kind = String((input && input.kind) || "").trim();
    const component = String((input && input.component) || "").trim();
    const moduleName = String((input && input.module) || "").trim();
    const id = String((input && input.id) || "").trim();
    const title = String((input && input.title) || "").trim();
    const target = String((input && input.target) || "").trim();
    const lines = ["@contract", "kind: " + kind, "component: " + component, "module: " + moduleName, "id: " + id, "title: " + title];
    if (target) lines.push("target: " + target);
    const responseError = normalizeFieldMap(input && input.responseError, "responseError");
    const retryError = normalizeFieldMap(input && input.retryError, "retryError");
    for (const [key, value] of Object.entries(responseError)) lines.push(`response.error.${key}: ${value}`);
    for (const [key, value] of Object.entries(retryError)) lines.push(`retry.error.${key}: ${value}`);
    const doc = lines.join("\n");
    const parsed = contractSchema.parseContractDoc(doc);
    if (!parsed.entry || parsed.issues.length) {
        throw new Error("契约内容校验失败：" + parsed.issues.map((issue) => `${issue.pointer}: ${issue.message}`).join("；"));
    }
    return lines;
}

function commentStyleFor(rel) {
    const ext = path.extname(rel).toLowerCase();
    if (ext === ".py") throw new Error("暂不支持自动编辑 Python docstring 的 @contract，请手动编辑后使用 contract.inspect 校验");
    if (ext === ".go") return "line";
    if (BLOCK_COMMENT_EXTS.has(ext)) return "block";
    throw new Error("暂不支持自动编辑该文件类型的 @contract：" + rel);
}

function declarationIndex(lines, node) {
    let index = Math.max(0, node.startLine - 1);
    while (index > 0) {
        const prev = lines[index - 1].trim();
        if (prev && (prev.startsWith("@") || prev.startsWith("#["))) {
            index -= 1;
            continue;
        }
        break;
    }
    return index;
}

function findAttachedComment(lines, declaration) {
    if (declaration > 0 && lines[declaration - 1].includes("*/")) {
        let start = declaration - 1;
        while (start >= 0 && !lines[start].includes("/*")) start -= 1;
        if (start >= 0 && lines[start].trim().startsWith("/**")) {
            return { style: "block", start: start, end: declaration - 1 };
        }
    }
    if (declaration > 0 && lines[declaration - 1].trim().startsWith("//")) {
        let start = declaration - 1;
        while (start > 0 && lines[start - 1].trim().startsWith("//")) start -= 1;
        return { style: "line", start: start, end: declaration - 1 };
    }
    return null;
}

function stripBlockLine(line) {
    const match = /^(\s*\*\s?)(.*)$/.exec(line);
    if (match) return { prefix: match[1], content: match[2] };
    return { prefix: "", content: line };
}

function stripLineComment(line) {
    const match = /^(\s*\/\/\s?)(.*)$/.exec(line);
    if (match) return { prefix: match[1], content: match[2] };
    return { prefix: "", content: line };
}

function findBlockContractSegment(lines, comment) {
    for (let index = comment.start + 1; index < comment.end; index += 1) {
        const content = stripBlockLine(lines[index]).content.trim();
        if (content !== "@contract") continue;
        let end = index;
        for (let next = index + 1; next < comment.end; next += 1) {
            const nextContent = stripBlockLine(lines[next]).content.trim();
            if (KEY_RE.test(nextContent)) end = next;
            else break;
        }
        return { start: index, end: end };
    }
    return null;
}

function findLineContractSegment(lines, comment) {
    for (let index = comment.start; index <= comment.end; index += 1) {
        const content = stripLineComment(lines[index]).content.trim();
        if (content !== "@contract") continue;
        let end = index;
        for (let next = index + 1; next <= comment.end; next += 1) {
            const nextContent = stripLineComment(lines[next]).content.trim();
            if (KEY_RE.test(nextContent)) end = next;
            else break;
        }
        return { start: index, end: end };
    }
    return null;
}

function applyContractToSource(text, node, contractLines, rel) {
    const style = commentStyleFor(rel);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = text.split(/\r?\n/);
    const declaration = declarationIndex(lines, node);
    const existing = findAttachedComment(lines, declaration);
    if (style === "block") {
        if (existing && existing.style === "block") {
            const baseIndent = (lines[existing.start].match(/^\s*/) || [""])[0];
            const prefix = baseIndent + " * ";
            if (existing.start === existing.end) {
                const raw = lines[existing.start];
                const inner = raw.slice(raw.indexOf("/**") + 3, raw.lastIndexOf("*/")).trim();
                const blockLines = [baseIndent + "/**"];
                if (inner) blockLines.push(baseIndent + " * " + inner);
                for (const line of contractLines) blockLines.push(prefix + line);
                blockLines.push(baseIndent + " */");
                lines.splice(existing.start, 1, ...blockLines);
            } else {
                const segment = findBlockContractSegment(lines, existing);
                const newLines = contractLines.map((line) => prefix + line);
                if (segment) lines.splice(segment.start, segment.end - segment.start + 1, ...newLines);
                else lines.splice(existing.end, 0, ...newLines);
            }
        } else {
            const baseIndent = (lines[declaration].match(/^\s*/) || [""])[0];
            const blockLines = [baseIndent + "/**"];
            for (const line of contractLines) blockLines.push(baseIndent + " * " + line);
            blockLines.push(baseIndent + " */");
            lines.splice(declaration, 0, ...blockLines);
        }
    } else {
        const prefix = existing
            ? (lines[existing.start].match(/^\s*\/\/\s?/) || [null])[0] || "// "
            : (lines[declaration].match(/^\s*/) || [""])[0] + "// ";
        const newLines = contractLines.map((line) => prefix + line);
        if (existing) {
            const segment = findLineContractSegment(lines, existing);
            if (segment) lines.splice(segment.start, segment.end - segment.start + 1, ...newLines);
            else lines.splice(existing.end + 1, 0, ...newLines);
        } else {
            lines.splice(declaration, 0, ...newLines);
        }
    }
    return lines.join(eol);
}

function commentHasContent(lines, start, end, style) {
    for (let index = start; index <= end; index += 1) {
        if (style === "block") {
            let line = lines[index];
            if (index === start) {
                const open = line.indexOf("/*");
                if (open >= 0) {
                    line = line.slice(open + 2);
                    if (line.startsWith("*")) line = line.slice(1);
                }
            }
            if (index === end) {
                const close = line.lastIndexOf("*/");
                if (close >= 0) line = line.slice(0, close);
            }
            const content = stripBlockLine(line).content.trim();
            if (content) return true;
        } else {
            const content = stripLineComment(lines[index]).content.trim();
            if (content) return true;
        }
    }
    return false;
}

function removeContractFromSource(text, node, rel) {
    const style = commentStyleFor(rel);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = text.split(/\r?\n/);
    const declaration = declarationIndex(lines, node);
    const existing = findAttachedComment(lines, declaration);
    if (!existing) return { text: text, removed: false };
    if (existing.style === "block") {
        if (existing.start === existing.end) {
            const raw = lines[existing.start];
            if (!raw.includes("@contract")) return { text: text, removed: false };
            const indent = (raw.match(/^\s*/) || [""])[0];
            const open = raw.indexOf("/*");
            const close = raw.lastIndexOf("*/");
            const inner = open >= 0 && close > open ? raw.slice(open + 2, close) : raw;
            const kept = inner
                .replace(/@contract[\s\S]*$/, "")
                .replace(/^\*\s?/, "")
                .trim();
            if (kept) lines[existing.start] = `${indent}/** ${kept} */`;
            else lines.splice(existing.start, 1);
            return { text: lines.join(eol), removed: true };
        }
        const segment = findBlockContractSegment(lines, existing);
        if (!segment) return { text: text, removed: false };
        const blockLength = existing.end - existing.start + 1;
        const removedCount = segment.end - segment.start + 1;
        lines.splice(segment.start, removedCount);
        const remaining = blockLength - removedCount;
        if (!commentHasContent(lines, existing.start, existing.start + remaining - 1, "block")) {
            lines.splice(existing.start, remaining);
        }
        return { text: lines.join(eol), removed: true };
    }
    const segment = findLineContractSegment(lines, existing);
    if (!segment) return { text: text, removed: false };
    const blockLength = existing.end - existing.start + 1;
    const removedCount = segment.end - segment.start + 1;
    lines.splice(segment.start, removedCount);
    const remaining = blockLength - removedCount;
    if (!commentHasContent(lines, existing.start, existing.start + remaining - 1, "line")) {
        lines.splice(existing.start, remaining);
    }
    return { text: lines.join(eol), removed: true };
}

function contractState(node) {
    const doc = node.docstring || "";
    const parsed = contractSchema.parseContractDoc(doc);
    const found = /(^|\n)\s*@contract\s*(?:\n|$)/m.test(doc);
    const issues = parsed.issues.map((issue) => `${issue.pointer}: ${issue.message}`);
    const valid = !!(found && parsed.entry && !issues.length);
    const exported = !!(node.exported || String(node.visibility || "").toLowerCase() === "public");
    let status = "internal";
    if (found) status = valid ? "contract" : "contract-invalid";
    else if (exported) status = "candidate";
    const entry = parsed.entry
        ? {
              kind: parsed.entry.kind,
              component: parsed.entry.component,
              module: parsed.entry.module,
              id: parsed.entry.id,
              title: parsed.entry.title,
              target: parsed.entry.target || "",
              response: parsed.entry.response || null,
              retry: parsed.entry.retry || null,
          }
        : null;
    return {
        status: status,
        contract: { found: found, valid: valid, entry: entry, issues: issues },
        exported: exported,
    };
}

function callEdgeMap(dbPath, nodes) {
    const byId = new Map();
    for (const node of nodes) byId.set(node.id, node);
    const callers = new Map();
    const callees = new Map();
    for (const node of nodes) {
        callers.set(node.id, { total: 0, crossFile: 0, samples: [] });
        callees.set(node.id, { total: 0, crossFile: 0, samples: [] });
    }
    if (!nodes.length) return { callers: callers, callees: callees };
    const ids = nodes.map((node) => sqlQuote(node.id)).join(",");
    const sql =
        "SELECT e.source AS source_id, s.name AS source_name, s.file_path AS source_file, s.start_line AS source_line, " +
        "e.target AS target_id, t.name AS target_name, t.file_path AS target_file, t.start_line AS target_line " +
        "FROM edges e JOIN nodes s ON s.id = e.source JOIN nodes t ON t.id = e.target " +
        `WHERE e.kind = 'calls' AND (e.source IN (${ids}) OR e.target IN (${ids})) LIMIT 2000`;
    let rows = [];
    try {
        rows = sqliteQuery(dbPath, sql);
    } catch {
        rows = [];
    }
    for (const row of rows) {
        const self = byId.get(row.source_id);
        if (self && callees.has(row.source_id)) {
            const stat = callees.get(row.source_id);
            stat.total += 1;
            if (row.target_file !== self.filePath) stat.crossFile += 1;
            if (stat.samples.length < 5) stat.samples.push({ name: row.target_name || "", file: row.target_file || "", line: Number(row.target_line || 0) });
        }
        const targetSelf = byId.get(row.target_id);
        if (targetSelf && callers.has(row.target_id)) {
            const stat = callers.get(row.target_id);
            stat.total += 1;
            if (row.source_file !== targetSelf.filePath) stat.crossFile += 1;
            if (stat.samples.length < 5) stat.samples.push({ name: row.source_name || "", file: row.source_file || "", line: Number(row.source_line || 0) });
        }
    }
    return { callers: callers, callees: callees };
}

/**
 * @contract
 * kind: inbound
 * component: opencode-canon
 * module: contract
 * id: contract-tools
 * title: 契约扫描、检查与标记工具
 * response.error.format: scan/inspect 的 CodeGraph 未就绪返回 { output: string, content: string } 提示，成功返回结构化 { output, content: string }；set/remove 返回 { content: string }；path 越界/符号不存在/字段校验失败抛出含路径、符号或问题文本的 Error
 * response.error.branch: 按 CodeGraph 状态/path 边界/符号匹配/字段校验分支处理，不匹配错误文本做业务分支
 */
export function registerContractTools(ctx, root) {
    return ctx.tool.transform((editor) => {
        editor.namespace({
            name: "contract",
            description: "基于 CodeGraph 的契约工具：扫描缺口、检查符号契约状态、给声明打上或删除 @contract 标记。",
        });

        editor.add({
            name: "scan",
            description:
                "基于 CodeGraph 列出当前工作区内 public/exported 但文档注释缺少 @contract 标记的函数/方法候选（名称、签名、file:line），用于按需查漏；可传 path 限定目录或文件。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "可选，工作区内相对路径（目录或文件）用于限定扫描范围" },
                },
                additionalProperties: false,
            },
            output: scanOutput,
            options: { namespace: "contract", codemode: { pinned: true } },
            execute: async (input) => {
                const prepared = await prepareCodeGraph(root);
                if (prepared.message) return { output: prepared.message, content: prepared.message };
                const status = prepared.status;
                const rel = input && input.path ? normalizeRel(root, input.path) : "";
                const filter = rel ? ` AND (n.file_path = ${sqlQuote(rel)} OR instr(n.file_path, ${sqlQuote(rel + "/")}) = 1)` : "";
                const sql =
                    "SELECT n.name, n.qualified_name, n.kind, n.signature, n.file_path, n.start_line, n.is_exported, n.visibility " +
                    "FROM nodes n WHERE n.kind IN ('function','method') " +
                    "AND (n.is_exported = 1 OR lower(coalesce(n.visibility,'')) = 'public') " +
                    "AND coalesce(n.docstring,'') NOT LIKE '%@contract%'" +
                    filter +
                    " ORDER BY n.file_path, n.start_line LIMIT 201";
                let rows = [];
                try {
                    rows = sqliteQuery(status.dbPath, sql);
                } catch (error) {
                    throw new Error("CodeGraph 查询失败：" + errorText(error));
                }
                const truncated = rows.length > 200;
                const candidates = rows.slice(0, 200).map((row) => ({
                    name: row.name || "",
                    qualifiedName: row.qualified_name || "",
                    kind: row.kind || "",
                    signature: row.signature || "",
                    file: row.file_path || "",
                    line: Number(row.start_line || 0),
                    exported: !!row.is_exported,
                    visibility: row.visibility || "",
                }));
                const result = { path: rel, count: candidates.length, truncated, candidates };
                return { output: result, content: JSON.stringify(result, null, 2) };
            },
        });

        editor.add({
            name: "inspect",
            description:
                "检查当前工作区某个文件/目录（可按 symbol 或 line 定位）内声明的 @contract 状态、字段解析问题与跨文件调用线索；返回 contract / contract-invalid / candidate / internal 状态。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "工作区内相对文件或目录" },
                    symbol: { type: "string", description: "可选，函数/方法/类名或 qualifiedName" },
                    line: { type: "integer", description: "可选，行号（1-based），定位包含该行的声明" },
                },
                required: ["path"],
                additionalProperties: false,
            },
            output: inspectOutput,
            options: { namespace: "contract", codemode: { pinned: true } },
            execute: async (input) => {
                const rel = normalizeRel(root, input && input.path);
                const abs = path.join(root, rel);
                if (!existsSync(abs)) throw new Error("文件或目录不存在：" + rel);
                const isDir = statSync(abs).isDirectory();
                const prepared = await prepareCodeGraph(root);
                if (prepared.message) return { output: prepared.message, content: prepared.message };
                let nodes = [];
                try {
                    nodes = queryNodes(prepared.status.dbPath, rel, isDir, NODE_KINDS);
                } catch (error) {
                    throw new Error("CodeGraph 查询失败：" + errorText(error));
                }
                const symbol = input && typeof input.symbol === "string" ? input.symbol.trim() : "";
                const line = input && Number.isInteger(input.line) ? input.line : 0;
                if (!isDir && (symbol || line)) nodes = [resolveTargetNode(nodes, input)];
                else if (symbol || line) {
                    if (symbol) nodes = nodes.filter((node) => node.name === symbol || node.qualifiedName === symbol || node.qualifiedName.endsWith("." + symbol));
                    if (line) nodes = nodes.filter((node) => node.startLine <= line && line <= node.endLine);
                }
                const truncated = nodes.length > 200;
                const selected = nodes.slice(0, 200);
                const edges = callEdgeMap(prepared.status.dbPath, selected);
                const symbols = selected.map((node) => {
                    const state = contractState(node);
                    return {
                        name: node.name,
                        qualifiedName: node.qualifiedName,
                        kind: node.kind,
                        signature: node.signature,
                        file: node.filePath,
                        line: node.startLine,
                        endLine: node.endLine,
                        exported: state.exported,
                        visibility: node.visibility,
                        status: state.status,
                        contract: state.contract,
                        callers: edges.callers.get(node.id),
                        callees: edges.callees.get(node.id),
                    };
                });
                const result = { path: rel, count: symbols.length, truncated, symbols };
                return { output: result, content: JSON.stringify(result, null, 2) };
            },
        });

        editor.add({
            name: "set",
            description:
                "为目标声明写入或更新 @contract 文档注释：按 path + symbol/line 定位；kind 为 inbound/outbound/job；inbound/job 用 responseError（写 response.error.*），outbound 用 retryError（写 retry.error.*）且可带 target；写后同步 CodeGraph。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "工作区内相对文件路径" },
                    symbol: { type: "string", description: "可选，函数/方法/类名或 qualifiedName" },
                    line: { type: "integer", description: "可选，行号（1-based），定位包含该行的声明" },
                    kind: { type: "string", enum: ["inbound", "outbound", "job"] },
                    component: { type: "string" },
                    module: { type: "string" },
                    id: { type: "string" },
                    title: { type: "string" },
                    target: { type: "string", description: "仅 outbound 可选" },
                    responseError: {
                        type: "object",
                        description: "inbound/job 的 response.error.* 子字段映射，如 { format, branch }",
                        additionalProperties: { type: "string" },
                    },
                    retryError: {
                        type: "object",
                        description: "outbound 的 retry.error.* 子字段映射，如 { retryable, idempotency, backoff, branch }",
                        additionalProperties: { type: "string" },
                    },
                },
                required: ["path", "kind", "component", "module", "id", "title"],
                additionalProperties: false,
            },
            options: { namespace: "contract", codemode: { pinned: true } },
            execute: async (input) => {
                const rel = normalizeRel(root, input && input.path);
                const abs = path.join(root, rel);
                if (!existsSync(abs) || statSync(abs).isDirectory()) throw new Error("目标必须是已存在的源文件：" + rel);
                assertWritableTargetInside(root, abs);
                const contractLines = buildContractDoc(input);
                const prepared = await prepareCodeGraph(root);
                if (prepared.message) return { content: prepared.message };
                let nodes = [];
                try {
                    nodes = queryNodes(prepared.status.dbPath, rel, false, NODE_KINDS);
                } catch (error) {
                    throw new Error("CodeGraph 查询失败：" + errorText(error));
                }
                const node = resolveTargetNode(nodes, input);
                const text = readFileSync(abs, "utf8");
                const next = applyContractToSource(text, node, contractLines, rel);
                writeFileAtomicallyInside(root, abs, next);
                const afterSync = await syncCodeGraph(prepared.status, root);
                const note = afterSync.ok ? "" : "（CodeGraph 同步失败：" + afterSync.error + "）";
                return {
                    content:
                        "已为 " + rel + ":" + node.startLine + " " + node.name + " 写入 @contract（" +
                        [input.kind, input.component, input.module, input.id].join(":") + "）" + note,
                };
            },
        });

        editor.add({
            name: "remove",
            description: "删除目标声明文档注释里的 @contract 段，保留同注释的其他说明；没有 @contract 时提示且不改文件；写后同步 CodeGraph。",
            input: {
                type: "object",
                properties: {
                    path: { type: "string", description: "工作区内相对文件路径" },
                    symbol: { type: "string", description: "可选，函数/方法/类名或 qualifiedName" },
                    line: { type: "integer", description: "可选，行号（1-based），定位包含该行的声明" },
                },
                required: ["path"],
                additionalProperties: false,
            },
            options: { namespace: "contract", codemode: { pinned: true } },
            execute: async (input) => {
                const rel = normalizeRel(root, input && input.path);
                const abs = path.join(root, rel);
                if (!existsSync(abs) || statSync(abs).isDirectory()) throw new Error("目标必须是已存在的源文件：" + rel);
                assertWritableTargetInside(root, abs);
                const prepared = await prepareCodeGraph(root);
                if (prepared.message) return { content: prepared.message };
                let nodes = [];
                try {
                    nodes = queryNodes(prepared.status.dbPath, rel, false, NODE_KINDS);
                } catch (error) {
                    throw new Error("CodeGraph 查询失败：" + errorText(error));
                }
                const node = resolveTargetNode(nodes, input);
                const text = readFileSync(abs, "utf8");
                const result = removeContractFromSource(text, node, rel);
                if (!result.removed) {
                    return { content: rel + ":" + node.startLine + " " + node.name + " 没有 @contract 标记，未修改" };
                }
                writeFileAtomicallyInside(root, abs, result.text);
                const afterSync = await syncCodeGraph(prepared.status, root);
                const note = afterSync.ok ? "" : "（CodeGraph 同步失败：" + afterSync.error + "）";
                return { content: "已删除 " + rel + ":" + node.startLine + " " + node.name + " 的 @contract 标记" + note };
            },
        });
    });
}
