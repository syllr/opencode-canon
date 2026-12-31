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
        const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(trimmed);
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
        const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(trimmed);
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

function extractPlanTasks(text) {
    const out = [];
    const lines = String(text || "").split(/\r?\n/);
    let fence = null;
    for (let i = 0; i < lines.length; i += 1) {
        const raw = lines[i];
        const trimmed = raw.trimStart();
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const match = /^(\s*[-*+]\s+)\[([ ~xX\-])\](?:\s+(.*))?$/.exec(raw);
        if (!match) continue;
        const ch = match[2];
        const status = ch === " " ? "todo" : ch === "~" ? "doing" : ch === "-" ? "skipped" : "done";
        out.push({ line: i, status, marker: ch, prefix: match[1], text: (match[3] || "").trim() });
    }
    return out;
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
    if (p === "docs/AGENTS.md" || p === "AGENTS.md") return { kind: "规范", order: 0 };
    if (p === "docs/GLOSSARY.md") return { kind: "术语", order: 5 };
    if (p.startsWith("docs/L1/roles/")) return { kind: "角色", order: 12 };
    if (p.startsWith("docs/L1/business/")) return { kind: "业务", order: 10 };
    if (p.startsWith("docs/L1/")) return { kind: "业务", order: 10 };
    if (p.startsWith("docs/L2/flows/")) return { kind: "流程", order: 35 };
    if (p.startsWith("docs/L2/architecture/")) return { kind: "架构", order: 20 };
    const domainDoc = /^docs\/L2\/([^/]+)\/(DOMAIN|DATA-MODEL)\.md$/.exec(p);
    if (domainDoc) {
        return domainDoc[2] === "DOMAIN"
            ? { kind: "领域", order: 30, domain: domainDoc[1] }
            : { kind: "数据模型", order: 40, domain: domainDoc[1] };
    }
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
    extractPlanTasks,
    countTodos,
    parseDomainLabels,
    classify,
    deriveTitle,
    basename,
};
