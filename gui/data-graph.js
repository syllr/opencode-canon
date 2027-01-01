// DATA model docs: flat path parsing and field-reference relation links.

const { normalizePath, dirname, normalizeRelative, decodeUrlPath, stripLinkSuffix } = require("./path-utils");

const DATA_ROOT = "docs/DOMAIN/";
const RELATION_TYPES = ["归属", "引用", "派生"];
const RELATION_HEADING_RE = /^物理关联$/;
const FIELDS_HEADING_RE = /^字段$/;
const FIELD_LINE_RE = /^-\s*`([^`]+)`（([^，,]+)[，,]\s*(必填|可选)）：(.+)$/;
const LINK_RE = /\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;

function parseDataPath(rel) {
    const p = normalizePath(rel);
    const match = /^docs\/DOMAIN\/([^/]+)\/data\/([^/]+)\.md$/i.exec(p);
    if (!match) return { valid: false, domain: "", slug: "" };
    const domain = match[1];
    const slug = match[2];
    if (!domain || !slug) return { valid: false, domain: "", slug: "" };
    return { valid: true, domain, slug };
}

function scanLines(text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    let fence = null;
    for (const line of lines) {
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            out.push("");
            continue;
        }
        out.push(fence ? "" : line);
    }
    return out;
}

function parseFields(text, docPath) {
    const fields = [];
    const issues = [];
    const lines = scanLines(text);
    let inSection = false;
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line.trim());
        if (heading) {
            const level = heading[1].length;
            if (level === 2 && FIELDS_HEADING_RE.test(heading[2].trim())) {
                inSection = true;
                continue;
            }
            if (inSection && level <= 2) inSection = false;
            continue;
        }
        if (!inSection) continue;
        const trimmed = line.trim();
        if (!trimmed) continue;
        const match = FIELD_LINE_RE.exec(trimmed);
        if (!match) {
            issues.push({ path: docPath, message: `字段行格式不合法（第 ${index + 1} 行）` });
            continue;
        }
        const name = match[1].trim();
        const type = match[2].trim();
        const requirement = match[3];
        const description = match[4].trim();
        if (!name || !type || !description) {
            issues.push({ path: docPath, message: `字段行缺少字段名、类型或说明（第 ${index + 1} 行）` });
            continue;
        }
        fields.push({ name, type, required: requirement === "必填", requirement, description });
    }
    return { fields, issues };
}

function parseRelations(text, docPath, knownPaths, fields) {
    const relations = [];
    const issues = [];
    const fieldNames = Array.isArray(fields) ? new Set(fields.map((field) => field.name)) : null;
    const lines = scanLines(text);
    let inSection = false;
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line.trim());
        if (heading) {
            const level = heading[1].length;
            if (level === 2 && RELATION_HEADING_RE.test(heading[2].trim())) {
                inSection = true;
                continue;
            }
            if (inSection && level <= 2) inSection = false;
            continue;
        }
        if (!inSection) continue;
        const trimmed = line.trim();
        if (!trimmed) continue;
        if (!trimmed.startsWith("- ")) {
            issues.push({ path: docPath, message: `物理关联行格式不合法（第 ${index + 1} 行）` });
            continue;
        }
        LINK_RE.lastIndex = 0;
        const linkMatch = LINK_RE.exec(trimmed);
        if (!linkMatch) {
            issues.push({ path: docPath, message: `物理关联行缺少目标链接（第 ${index + 1} 行）` });
            continue;
        }
        const raw = linkMatch[2];
        const clean = stripLinkSuffix(decodeUrlPath(raw));
        if (!clean || /^(https?:|mailto:|tel:|data:|#)/i.test(clean) || !/\.md$/i.test(clean)) {
            issues.push({ path: docPath, message: `物理关联目标链接不合法：${raw}` });
            continue;
        }
        const target = normalizeRelative(dirname(docPath), clean);
        if (!target) {
            issues.push({ path: docPath, message: `物理关联目标链接不合法：${raw}` });
            continue;
        }
        if (target === docPath) {
            issues.push({ path: docPath, message: `物理关联目标不能是自身：${raw}` });
            continue;
        }
        if (!knownPaths.has(target)) {
            issues.push({ path: docPath, message: `物理关联目标文档不存在：${raw}` });
            continue;
        }
        const sourceParsed = parseDataPath(docPath);
        const targetParsed = parseDataPath(target);
        if (!sourceParsed.valid || !targetParsed.valid || sourceParsed.domain !== targetParsed.domain) {
            issues.push({ path: docPath, message: `物理关联只能指向同域 Data：${raw}` });
            continue;
        }
        const typeMatch = /^-\s*(归属|引用|派生)\s*→\s*/.exec(trimmed);
        if (!typeMatch) {
            issues.push({ path: docPath, message: `物理关联行缺少关系类型（归属 / 引用 / 派生，第 ${index + 1} 行）` });
            continue;
        }
        const before = trimmed.slice(0, linkMatch.index);
        const fieldMatch = /`([^`]+)`/.exec(before);
        if (!fieldMatch) {
            issues.push({ path: docPath, message: `物理关联行缺少字段名（第 ${index + 1} 行）` });
            continue;
        }
        const field = fieldMatch[1].trim();
        const after = trimmed.slice(linkMatch.index + linkMatch[0].length).trim();
        if (!/^：/.test(after)) {
            issues.push({ path: docPath, message: `物理关联行说明缺少全角冒号（第 ${index + 1} 行）` });
            continue;
        }
        const description = after.replace(/^：\s*/, "").trim();
        if (!description) {
            issues.push({ path: docPath, message: `物理关联行缺少说明（第 ${index + 1} 行）` });
            continue;
        }
        if (fieldNames && !fieldNames.has(field)) {
            issues.push({ path: docPath, message: `物理关联字段未在 ## 字段 中列出：${field}（第 ${index + 1} 行）` });
        }
        relations.push({ from: docPath, type: typeMatch[1], field, to: target, description });
    }
    return { relations, issues };
}

function buildGraph(docs) {
    const models = [];
    const validDocs = [];
    const knownPaths = new Set();
    const issues = [];
    for (const doc of docs || []) {
        if (!doc || doc.type !== "data") continue;
        const parsed = parseDataPath(doc.path);
        if (!parsed.valid) {
            issues.push({ path: String(doc.path || ""), message: "DATA 文档不符合 docs/DOMAIN/<域>/data/<模型>.md" });
            continue;
        }
        const title = String(doc.title || parsed.slug).trim();
        const description = String(
            doc.description !== undefined ? doc.description : doc.frontmatter && doc.frontmatter.description
        )
            .trim()
            .replace(/\s+/g, " ");
        const parsedFields = parseFields(doc.text || "", doc.path);
        issues.push(...parsedFields.issues);
        models.push({ path: doc.path, domain: parsed.domain, slug: parsed.slug, title, description, fields: parsedFields.fields });
        validDocs.push(doc);
        knownPaths.add(doc.path);
    }
    const relations = [];
    for (const doc of validDocs) {
        const model = models.find((item) => item.path === doc.path);
        const parsed = parseRelations(doc.text || "", doc.path, knownPaths, model ? model.fields : undefined);
        relations.push(...parsed.relations);
        issues.push(...parsed.issues);
    }
    models.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    relations.sort((a, b) =>
        a.from < b.from
            ? -1
            : a.from > b.from
              ? 1
              : a.type < b.type
                ? -1
                : a.type > b.type
                  ? 1
                  : a.field < b.field
                    ? -1
                    : a.field > b.field
                      ? 1
                      : a.to < b.to
                        ? -1
                        : a.to > b.to
                          ? 1
                          : 0
    );
    issues.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.message < b.message ? -1 : a.message > b.message ? 1 : 0));
    return { models, relations, issues };
}

module.exports = {
    DATA_ROOT,
    RELATION_TYPES,
    RELATION_HEADING_RE,
    parseDataPath,
    parseFields,
    parseRelations,
    buildGraph,
};
