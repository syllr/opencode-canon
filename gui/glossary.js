// Shared parser/validator for docs/GLOSSARY.md (flat term glossary + related domains).

const docSchema = require("./doc-schema");
const meta = require("./meta");

const GLOSSARY_PATH = "docs/GLOSSARY.md";
const ALL_DOMAINS_LABEL = "全部领域";
const UI_DIR = "docs/assets/ui/glossary/";
const UI_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];

function isValidUiPath(value) {
    const rel = String(value || "");
    if (!rel.startsWith(UI_DIR) || rel.includes("\\")) return false;
    const rest = rel.slice(UI_DIR.length);
    if (!rest || rest.startsWith("/") || rest.endsWith("/")) return false;
    if (rest.split("/").some((segment) => !segment || segment === "." || segment === "..")) return false;
    const lower = rest.toLowerCase();
    return UI_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

function termNameHash(termName) {
    const value = String(termName || "");
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < value.length; i += 1) {
        const code = value.charCodeAt(i);
        h1 = Math.imul(h1 ^ code, 0x01000193) >>> 0;
        h2 = Math.imul(h2 ^ code, 0x85ebca6b) >>> 0;
        h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

function uiAssetPath(termName, ext) {
    const normalizedExt = String(ext || "")
        .toLowerCase()
        .replace(/^\./, "");
    if (!UI_EXTENSIONS.includes("." + normalizedExt)) throw new Error("不支持的 UI 截图格式：" + ext);
    const slug = String(termName || "")
        .trim()
        .toLowerCase()
        .replace(/[\\/:*?"<>|\s]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48);
    return UI_DIR + (slug || "term") + "-" + termNameHash(termName) + "." + normalizedExt;
}

function updateTermUi(text, termName, value) {
    const uiPath = String(value || "").trim();
    if (uiPath && !isValidUiPath(uiPath)) throw new Error("UI 路径不合法：" + uiPath);
    const source = String(text || "");
    const eol = source.includes("\r\n") ? "\r\n" : "\n";
    const lines = source.split(/\r?\n/);
    let inTerms = false;
    let headingIndex = -1;
    let endIndex = lines.length;
    for (let i = 0; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (headingIndex < 0) {
            const h2 = /^##\s+(.+?)\s*#*\s*$/.exec(trimmed);
            if (h2) {
                inTerms = h2[1].trim() === "术语";
                continue;
            }
            const h3 = /^###\s+(.+?)\s*#*\s*$/.exec(trimmed);
            if (inTerms && h3 && h3[1].trim() === termName) headingIndex = i;
            continue;
        }
        if (/^#{1,6}\s+/.test(trimmed)) {
            endIndex = i;
            break;
        }
    }
    if (headingIndex < 0) throw new Error("术语不存在：" + termName);
    const uiIndexes = [];
    for (let i = headingIndex + 1; i < endIndex; i += 1) {
        if (/^- UI：/.test(lines[i].trim())) uiIndexes.push(i);
    }
    if (uiIndexes.length !== 1) throw new Error("术语缺少唯一的 UI 字段：" + termName);
    lines[uiIndexes[0]] = lines[uiIndexes[0]].replace(/^(\s*)- UI：.*$/, `$1- UI：${uiPath}`);
    return lines.join(eol);
}

function scanSectionBounds(lines, startLine, sourceLineCount) {
    for (let i = startLine + 1; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        const heading = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(trimmed);
        if (heading) return i;
    }
    return lines.length;
}

function parseGlossary(text, options = {}) {
    const source = String(text || "");
    const path = options.path || GLOSSARY_PATH;
    const knownDomains = options.domains instanceof Set
        ? options.domains
        : Array.isArray(options.domains)
          ? new Set(options.domains)
          : null;
    const fileExists = typeof options.fileExists === "function" ? options.fileExists : null;
    const issues = [];
    const docInfo = docSchema.parseMarkdownDoc(source);
    if (!docInfo.ok || docInfo.type !== "glossary") {
        issues.push({ path, message: "frontmatter 必须为 type: glossary 且 title、description 非空" });
    }
    const lines = source.split(/\r?\n/);
    const parsedFm = meta.parseFrontmatter(source);
    const start = parsedFm.lines || 0;
    const terms = [];
    const seen = new Map();
    let foundTermsSection = false;
    let inTerms = false;
    let current = null;

    const addIssue = (message) => issues.push({ path, message });

    const finishTerm = () => {
        if (!current) return;
        if (!current.hasAliases) addIssue(`${current.name} 缺少 别名 / 禁止混用（第 ${current.line} 行）`);
        if (!current.hasMeaning) addIssue(`${current.name} 缺少 含义（第 ${current.line} 行）`);
        if (!current.hasDomains) {
            current.allDomains = true;
            current.domains = [];
        }
        if (!current.allDomains && knownDomains) {
            for (const domain of current.domains) {
                if (!knownDomains.has(domain)) addIssue(`${current.name} 关联领域不存在：${domain}`);
            }
        }
        if (current.ui && !isValidUiPath(current.ui)) {
            addIssue(`${current.name} UI 路径不合法（第 ${current.line} 行）：需位于 ${UI_DIR} 且为 png/jpg/jpeg/webp`);
        } else if (current.ui && fileExists && !fileExists(current.ui)) {
            addIssue(`${current.name} UI 截图不存在：${current.ui}`);
        }
        const end = scanSectionBounds(lines, current.startIndex, lines.length);
        current.section = lines.slice(current.startIndex, end).join("\n").replace(/\s+$/, "");
        delete current.startIndex;
        delete current.hasAliases;
        delete current.hasMeaning;
        delete current.hasDomains;
        delete current.hasUi;
        current = null;
    };

    for (let i = start; i < lines.length; i += 1) {
        const raw = lines[i];
        const trimmed = raw.trim();
        const lineNo = i + 1;
        if (!trimmed) continue;
        if (/^<!--.*-->$/.test(trimmed)) continue;
        const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(trimmed);
        if (heading) {
            const level = heading[1].length;
            const title = heading[2].trim();
            if (level === 2) {
                finishTerm();
                inTerms = title === "术语";
                if (inTerms) {
                    foundTermsSection = true;
                } else {
                    addIssue(`未知二级标题：${title}（第 ${lineNo} 行）`);
                }
                continue;
            }
            if (level === 3) {
                finishTerm();
                if (!inTerms) {
                    addIssue(`术语小节不在 ## 术语 下（第 ${lineNo} 行）：${title}`);
                    continue;
                }
                if (seen.has(title)) addIssue(`术语名称重复：${title}（第 ${lineNo} 行）`);
                else seen.set(title, lineNo);
                current = {
                    name: title,
                    line: lineNo,
                    startIndex: i,
                    aliases: "",
                    meaning: "",
                    domains: [],
                    allDomains: true,
                    ui: null,
                    hasAliases: false,
                    hasMeaning: false,
                    hasDomains: false,
                    hasUi: false,
                };
                terms.push(current);
                continue;
            }
            if (level === 1) {
                if (inTerms) addIssue(`## 术语 内不能再出现一级标题（第 ${lineNo} 行）`);
                continue;
            }
            if (inTerms) {
                addIssue(current
                    ? `${current.name} 含不支持的小节：${title}（第 ${lineNo} 行）`
                    : `## 术语 下存在非术语内容（第 ${lineNo} 行）`);
            }
            continue;
        }
        if (!inTerms) continue;
        if (!current) {
            addIssue(`## 术语 下首个术语前存在多余内容（第 ${lineNo} 行）`);
            continue;
        }
        const alias = /^- 别名 \/ 禁止混用：\s*(.*)$/.exec(trimmed);
        if (alias) {
            if (current.hasAliases) addIssue(`${current.name} 重复的 别名 / 禁止混用（第 ${lineNo} 行）`);
            current.hasAliases = true;
            current.aliases = alias[1].trim();
            if (!current.aliases) addIssue(`${current.name} 别名 / 禁止混用不能为空（第 ${lineNo} 行）`);
            continue;
        }
        const meaning = /^- 含义：\s*(.*)$/.exec(trimmed);
        if (meaning) {
            if (current.hasMeaning) addIssue(`${current.name} 重复的 含义（第 ${lineNo} 行）`);
            current.hasMeaning = true;
            current.meaning = meaning[1].trim();
            if (!current.meaning) addIssue(`${current.name} 含义不能为空（第 ${lineNo} 行）`);
            continue;
        }
        const domains = /^- 关联领域：\s*(.*)$/.exec(trimmed);
        if (domains) {
            if (current.hasDomains) addIssue(`${current.name} 重复的 关联领域（第 ${lineNo} 行）`);
            current.hasDomains = true;
            const value = domains[1].trim();
            if (!value) {
                addIssue(`${current.name} 关联领域不能为空（第 ${lineNo} 行）`);
            } else if (value === "全部" || value === ALL_DOMAINS_LABEL) {
                current.allDomains = true;
                current.domains = [];
            } else {
                const list = value.split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
                if (!list.length) {
                    addIssue(`${current.name} 关联领域格式不合法（第 ${lineNo} 行）`);
                } else {
                    current.allDomains = false;
                    current.domains = Array.from(new Set(list));
                }
            }
            continue;
        }
        const ui = /^- UI：\s*(.*)$/.exec(trimmed);
        if (ui) {
            if (current.hasUi) addIssue(`${current.name} 重复的 UI（第 ${lineNo} 行）`);
            current.hasUi = true;
            current.ui = ui[1].trim();
            continue;
        }
        addIssue(`${current.name} 行格式不合法（第 ${lineNo} 行）：${trimmed.slice(0, 40)}`);
    }
    finishTerm();
    if (!foundTermsSection) addIssue("缺少 ## 术语");

    return {
        path,
        title: docInfo.title || "GLOSSARY",
        description: docInfo.description || "",
        terms,
        issues,
    };
}

module.exports = {
    GLOSSARY_PATH,
    ALL_DOMAINS_LABEL,
    UI_DIR,
    UI_EXTENSIONS,
    isValidUiPath,
    uiAssetPath,
    updateTermUi,
    parseGlossary,
};
