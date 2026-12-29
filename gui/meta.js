// Document metadata derived from path, content and optional frontmatter.

function stripQuotes(value) {
    const text = String(value || "").trim();
    if (
        (text.startsWith('"') && text.endsWith('"')) ||
        (text.startsWith("'") && text.endsWith("'"))
    ) {
        return text.slice(1, -1);
    }
    return text;
}

function parseFrontmatter(text) {
    const source = String(text || "");
    const result = { data: {}, body: source, lines: 0 };
    if (!/^---\s*(\r?\n)/.test(source)) return result;
    const lines = source.split(/\r?\n/);
    if (lines[0].trim() !== "---") return result;
    let end = -1;
    for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---") {
            end = i;
            break;
        }
    }
    if (end < 0) return result;
    const data = {};
    for (let i = 1; i < end; i++) {
        const raw = lines[i];
        if (!raw.trim() || raw.trim().startsWith("#")) continue;
        const index = raw.indexOf(":");
        if (index < 0) continue;
        const key = raw.slice(0, index).trim();
        const value = raw.slice(index + 1).trim();
        if (!key) continue;
        if (value.startsWith("[") && value.endsWith("]")) {
            data[key] = value
                .slice(1, -1)
                .split(",")
                .map((item) => stripQuotes(item))
                .filter(Boolean);
        } else {
            data[key] = stripQuotes(value);
        }
    }
    result.data = data;
    result.body = lines.slice(end + 1).join("\n");
    result.lines = end + 1;
    return result;
}

function firstHeading(text, level) {
    const lines = String(text || "").split(/\r?\n/);
    let fence = null;
    const prefix = level === 1 ? "# " : null;
    for (const raw of lines) {
        const trimmed = raw.trimStart();
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        if (prefix) {
            if (trimmed.startsWith(prefix) && !trimmed.startsWith("##")) {
                const value = trimmed.slice(2).replace(/\s+#+\s*$/, "").trim();
                if (value) return value;
            }
            continue;
        }
        const heading = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(trimmed);
        if (heading) return heading[2].trim();
    }
    return "";
}

function extractHeadings(text) {
    const out = [];
    const lines = String(text || "").split(/\r?\n/);
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
        const raw = lines[i];
        const trimmed = raw.replace(/^\s+/, "");
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const heading = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(trimmed);
        if (heading) out.push({ level: heading[1].length, text: heading[2].trim(), line: i + 1 });
    }
    return out;
}

function extractTodos(text) {
    const out = [];
    const lines = String(text || "").split(/\r?\n/);
    let fence = null;
    for (const raw of lines) {
        const trimmed = raw.trimStart();
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const todo = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(raw);
        if (todo) out.push({ done: todo[1].toLowerCase() === "x", text: todo[2].trim() });
    }
    return out;
}

function countTodos(text) {
    const items = extractTodos(text);
    return { done: items.filter((item) => item.done).length, total: items.length };
}

function parseDomainLabels(text) {
    const labels = {};
    for (const raw of String(text || "").split(/\r?\n/)) {
        const match = /^\|\s*([^|（(]+?)\s*[（(]([a-z0-9][a-z0-9-]*)[）)]\s*\|/.exec(raw);
        if (match) labels[match[2]] = match[1].trim();
    }
    return labels;
}

function classify(path) {
    const p = String(path || "").replace(/\\/g, "/");
    if (p.endsWith(".html")) return { kind: "图表", order: 8 };
    if (p === "docs/AGENTS.md" || p === "AGENTS.md") return { kind: "规范", order: 0 };
    if (p === "GLOSSARY.md" || p === "GLOSSARY-MAP.md" || p === "docs/GLOSSARY.json") return { kind: "术语", order: 5 };
    if (p.startsWith("docs/L1/roles/")) return { kind: "角色", order: 12 };
    if (p === "docs/L1/CAPABILITY.json") return { kind: "能力", order: 11 };
    if (p === "docs/L1/BUSINESS.md" || p === "docs/L1/BUSINESS.json" || p.startsWith("docs/L1/")) return { kind: "业务", order: 10 };
    const domainDoc = /^docs\/L2\/([^/]+)\/(DOMAIN|DATA-MODEL)\.(?:md|json)$/.exec(p);
    if (domainDoc) {
        return domainDoc[2] === "DOMAIN"
            ? { kind: "领域", order: 30, domain: domainDoc[1] }
            : { kind: "数据模型", order: 40, domain: domainDoc[1] };
    }
    if (p === "docs/L2/ARCHITECTURE.md" || p === "docs/L2/ARCHITECTURE.json") return { kind: "架构", order: 20 };
    if (p === "docs/L2/CONSTRAINTS.json") return { kind: "约束", order: 21 };
    if (p === "docs/L2/CONTRACT.json") return { kind: "契约", order: 22 };
    if (p === "docs/L2/DOMAIN-MAP.md" || p === "docs/L2/DOMAIN-MAP.json") return { kind: "领域", order: 24 };
    if (p === "docs/L2/DATA-MODEL-MAP.md" || p === "docs/L2/DATA-MODEL-MAP.json") return { kind: "数据模型", order: 42 };
    if (p.startsWith("docs/L2/")) return { kind: "架构", order: 25 };
    if (p.startsWith("docs/adr/")) return { kind: "ADR", order: 60 };
    if (p.startsWith("docs/")) return { kind: "文档", order: 90 };
    if (p.startsWith(".scratch/")) return { kind: "草稿", order: 100 };
    return { kind: "文档", order: 95 };
}

function meaningfulHeading(text) {
    const heading = firstHeading(text, 1);
    if (!heading) return "";
    if (/^\d+(\.\d+)*\.?\s*文档描述$/.test(heading)) return "";
    if (heading === "文档描述") return "";
    return heading;
}

function basename(path) {
    const parts = String(path || "").replace(/\\/g, "/").split("/");
    const name = parts[parts.length - 1] || "";
    return name.replace(/\.[^.]+$/, "");
}

function deriveDomainTitle(domain, suffix, labels) {
    const key = String(domain || "");
    const label = labels && labels[key] ? labels[key] : "";
    if (label && label !== key) return label + " · " + suffix + "（" + key + "）";
    return key + " · " + suffix;
}

function deriveTitle(path, text, frontmatter, labels) {
    const fm = frontmatter || {};
    if (typeof fm.title === "string" && fm.title.trim()) return fm.title.trim();
    const p = String(path || "").replace(/\\/g, "/");
    const info = classify(p);
    const base = basename(p);
    if (p.endsWith(".html")) return base;
    if (base === "ARCHITECTURE") return "架构设计";
    if (base === "CONSTRAINTS") return "非功能约束";
    if (base === "CONTRACT") return "接口与错误契约";
    if (base === "DOMAIN-MAP") return "业务域地图";
    if (base === "DATA-MODEL-MAP") return "数据模型地图";
    if (base === "BUSINESS") return "业务全景";
    if (base === "CAPABILITY") return "产品能力";
    if (base === "GLOSSARY") return "统一术语";
    if (base === "AGENTS") return "文档规范";
    if (base === "DOMAIN" && info.domain) return deriveDomainTitle(info.domain, "领域模型", labels);
    if (base === "DATA-MODEL" && info.domain) return deriveDomainTitle(info.domain, "数据模型", labels);
    if (p.startsWith("docs/L1/roles/")) return "角色 · " + base;
    const heading = meaningfulHeading(text);
    if (heading) return heading;
    return base;
}

module.exports = {
    parseFrontmatter,
    extractHeadings,
    extractTodos,
    countTodos,
    parseDomainLabels,
    classify,
    deriveTitle,
    basename,
};
