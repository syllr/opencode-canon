// Markdown content docs: type metadata and frontmatter validation (shared by docs panel).

const meta = require("./meta");

const TYPES = {
    glossary: { label: "术语", order: 5 },
    business: { label: "业务", order: 10 },
    role: { label: "角色", order: 12 },
    architecture: { label: "架构", order: 20 },
    domain: { label: "领域", order: 30 },
    flow: { label: "流程", order: 35 },
    data: { label: "DATA", order: 40 },
    adr: { label: "ADR", order: 60 },
};

function typeInfo(type) {
    return TYPES[type] || null;
}

function isType(type) {
    return Object.prototype.hasOwnProperty.call(TYPES, type);
}

function parseMarkdownDoc(text) {
    const parsed = meta.parseFrontmatter(text);
    const type = typeof parsed.data.type === "string" ? parsed.data.type.trim() : "";
    const title = typeof parsed.data.title === "string" ? parsed.data.title.trim() : "";
    const description = typeof parsed.data.description === "string" ? parsed.data.description.trim() : "";
    const issues = [];
    if (!isType(type)) issues.push({ pointer: "type", message: "未知文档类型：" + type });
    if (!title) issues.push({ pointer: "title", message: "frontmatter 缺少非空 title" });
    if (!description) issues.push({ pointer: "description", message: "frontmatter 缺少非空 description" });
    return {
        ok: issues.length === 0,
        issues,
        type,
        title,
        description,
        frontmatter: parsed.data || {},
        body: parsed.body || "",
        bodyStart: parsed.lines || 0,
    };
}

module.exports = {
    TYPES,
    typeInfo,
    isType,
    parseMarkdownDoc,
};
