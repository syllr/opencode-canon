// Deterministic docs checks over the Workspace service (desktop GUI half).
// Mirrors the server checker's low-noise rules without Node fs access.

const docSchema = require("./doc-schema");

const DEFAULT_CONFIG = {
    docs: ["docs/**/*.json", "docs/**/*.md", "GLOSSARY.json", "GLOSSARY.md", "GLOSSARY-MAP.md"],
    pathPrefixes: ["docs/"],
    required: [],
    ownership: {},
    ignore: ["docs/**/assets/**"],
};

function globToRegExp(pattern) {
    const norm = String(pattern || "")
        .replace(/\\/g, "/")
        .replace(/^\.\//, "");
    let re = "";
    for (let i = 0; i < norm.length; i++) {
        const ch = norm[i];
        if (ch === "*") {
            if (norm[i + 1] === "*") {
                if (norm[i + 2] === "/") {
                    re += "(?:.*/)?";
                    i += 2;
                } else {
                    re += ".*";
                    i += 1;
                }
            } else {
                re += "[^/]*";
            }
        } else if (ch === "?") {
            re += "[^/]";
        } else {
            re += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
        }
    }
    return new RegExp("^" + re + "$");
}

function matchGlob(rel, pattern) {
    return globToRegExp(pattern).test(String(rel || "").replace(/\\/g, "/").replace(/^\.\//, ""));
}

function matchAny(rel, patterns) {
    for (const pattern of patterns || []) {
        if (matchGlob(rel, pattern)) return true;
    }
    return false;
}

function slugifyHeading(text) {
    const cleaned = String(text || "")
        .trim()
        .toLowerCase()
        .replace(/`([^`]*)`/g, "$1")
        .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
        .replace(/[*_~]/g, "");
    let out = "";
    for (const ch of cleaned) {
        if (/\s/.test(ch)) {
            out += " ";
            continue;
        }
        if (ch === "_" || ch === "-") {
            out += ch;
            continue;
        }
        const code = ch.charCodeAt(0);
        const keep =
            (code >= 48 && code <= 57) ||
            (code >= 97 && code <= 122) ||
            (code >= 0x4e00 && code <= 0x9fff) ||
            (code >= 0x3400 && code <= 0x4dbf) ||
            (code >= 0x3040 && code <= 0x30ff) ||
            (code >= 0xac00 && code <= 0xd7af) ||
            ch.toLowerCase() !== ch.toUpperCase();
        if (keep) out += ch;
    }
    return out.replace(/\s+/g, "-");
}

function collectAnchors(text) {
    const anchors = new Set();
    let fence = null;
    for (const line of String(text || "").split(/\r?\n/)) {
        const trimmed = line.replace(/^\s+/, "");
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(trimmed);
        if (heading) anchors.add(slugifyHeading(heading[2]));
    }
    return anchors;
}

const DEBT_PATTERN = "(#|//|/[*]) ?(shortcut|ponytail):";
const DEBT_COMMENT = /(?:#|\/\/|\/\*)\s?(shortcut|ponytail):\s*(.*)$/;
const DEBT_TRIGGER = /(?:若|如果|当|后续|将来|以后|出现|until|when|if|once|revisit|upgrade)/i;

function parseDebtComment(raw) {
    const match = DEBT_COMMENT.exec(String(raw || "").trim());
    if (!match) return null;
    const body = match[2].trim();
    if (!body) return null;
    const parts = body.split(/\s*[,，;；]\s*/).filter(Boolean);
    const ceiling = parts[0] || body;
    const rest = parts.slice(1).join("，");
    const noTrigger = !rest || !DEBT_TRIGGER.test(rest);
    return {
        marker: match[1],
        text: body,
        ceiling,
        upgrade: noTrigger ? "" : rest,
        noTrigger,
    };
}

async function scanTechDebt(Workspace, allFiles, readText, options) {
    const opts = options || {};
    let hits = null;
    if (opts.Process && typeof opts.Process.RunAsync === "function") {
        try {
            const result = await opts.Process.RunAsync({
                program: "git",
                args: ["grep", "--no-index", "--exclude-standard", "-nE", DEBT_PATTERN],
                cwd: opts.directory || undefined,
                timeout: 10,
            });
            if (result && (result.ok || result.code === 1)) {
                hits = [];
                for (const line of String(result.stdout || "").split(/\r?\n/)) {
                    const match = /^(.*?):(\d+):(.*)$/.exec(line);
                    if (match) hits.push({ file: match[1], line: Number(match[2]), raw: match[3] });
                }
            }
        } catch {
            hits = null;
        }
    }
    if (hits === null) {
        hits = [];
        const textExt = /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|kts|swift|rb|php|sh|zsh|bash|css|scss|less|vue|svelte)$/i;
        for (const entry of allFiles) {
            if (!textExt.test(entry.path)) continue;
            if (/(^|\/)(dist|build|target|coverage|\.next|out)\//.test(entry.path)) continue;
            const text = await readText(entry.path);
            const lines = text.split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                if (DEBT_COMMENT.test(lines[i].trim())) {
                    hits.push({ file: entry.path, line: i + 1, raw: lines[i] });
                }
            }
        }
    }
    const items = [];
    const seen = new Set();
    for (const hit of hits) {
        const file = String(hit.file || "").replace(/^\.\//, "");
        if (!file || file.startsWith(".git/")) continue;
        const key = file + ":" + hit.line;
        if (seen.has(key)) continue;
        const parsed = parseDebtComment(hit.raw);
        if (!parsed) continue;
        seen.add(key);
        items.push({ file, line: hit.line, ...parsed });
    }
    items.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : a.line - b.line));
    return items;
}

function findMissingSections(text, sections) {
    const headings = [];
    let fence = null;
    for (const line of String(text || "").split(/\r?\n/)) {
        const trimmed = line.replace(/^\s+/, "");
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const heading = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(trimmed);
        if (heading) headings.push(heading[1]);
    }
    return sections.filter((section) => !headings.some((heading) => heading.includes(section)));
}

function normalizePath(baseDir, target) {
    const clean = String(target || "").replace(/\\/g, "/");
    if (clean.startsWith("/") || /^[A-Za-z]:\//.test(clean) || clean.startsWith("~")) return null;
    const parts = (baseDir ? String(baseDir).split("/") : []).concat(clean.split("/"));
    const out = [];
    for (const part of parts) {
        if (!part || part === ".") continue;
        if (part === "..") {
            if (out.length === 0) return null;
            out.pop();
            continue;
        }
        out.push(part);
    }
    return out.join("/");
}

function dirname(path) {
    const parts = String(path || "").replace(/\\/g, "/").split("/");
    parts.pop();
    return parts.join("/");
}

function decodeTarget(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function messageOf(error) {
    if (!error) return "未知错误";
    if (typeof error === "string") return error;
    return error.message || String(error);
}

async function loadConfig(Workspace) {
    for (const candidate of [".opencode/scaffold.json", ".opencode/docs-guard.json"]) {
        try {
            const result = await Workspace.ReadFileAsync(candidate);
            if (!result || result.error || typeof result.text !== "string") continue;
            const parsed = JSON.parse(result.text);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
            return {
                config: {
                    docs: Array.isArray(parsed.docs) ? parsed.docs : DEFAULT_CONFIG.docs,
                    pathPrefixes: Array.isArray(parsed.pathPrefixes)
                        ? parsed.pathPrefixes
                        : DEFAULT_CONFIG.pathPrefixes,
                    required: Array.isArray(parsed.required) ? parsed.required : [],
                    ownership:
                        parsed.ownership && typeof parsed.ownership === "object" && !Array.isArray(parsed.ownership)
                            ? parsed.ownership
                            : {},
                    ignore: (Array.isArray(parsed.ignore) ? parsed.ignore : []).concat(DEFAULT_CONFIG.ignore),
                },
                configPath: candidate,
            };
        } catch {
            // try the next config location
        }
    }
    return { config: DEFAULT_CONFIG, configPath: "" };
}

async function listDirSafe(Workspace, path) {
    try {
        return path === undefined ? await Workspace.ListDirAsync() : await Workspace.ListDirAsync(path);
    } catch {
        return [];
    }
}

function patternRoot(pattern) {
    const norm = String(pattern || "").replace(/\\/g, "/").replace(/^\.\//, "");
    const index = norm.search(/[*?]/);
    if (index === -1) return dirname(norm);
    const prefix = norm.slice(0, index);
    const slash = prefix.lastIndexOf("/");
    return slash === -1 ? "" : prefix.slice(0, slash);
}

async function statFile(Workspace, path) {
    try {
        const result = await Workspace.StatAsync(path);
        if (result && result.exists && !result.isDir) {
            return { path: path, modified: result.modified || 0, size: result.size || 0 };
        }
    } catch {
        // missing or inaccessible
    }
    return null;
}

async function listFilesUnderRoot(Workspace, root) {
    const files = [];
    async function walk(dir) {
        const entries = await listDirSafe(Workspace, dir === "" ? undefined : dir);
        for (const entry of entries) {
            if (!entry) continue;
            const path = String(entry.path || "").replace(/\\/g, "/");
            if (!path) continue;
            if (entry.isDir) {
                if (entry.name === "node_modules" || entry.name === ".git") continue;
                await walk(path);
            } else {
                files.push({ path: path, modified: entry.modified || 0, size: entry.size || 0 });
            }
        }
    }
    if (root === "") {
        await walk("");
    } else {
        try {
            const st = await Workspace.StatAsync(root);
            if (st && st.exists && st.isDir) await walk(root);
        } catch {
            // missing root
        }
    }
    return files;
}

async function listDocsFiles(Workspace, config) {
    const byPath = new Map();
    const rootCache = new Map();
    async function addFile(entry) {
        const path = String((entry && entry.path) || "").replace(/\\/g, "/").replace(/^\.\//, "");
        if (!path || byPath.has(path)) return;
        if (matchAny(path, config.ignore) || !matchAny(path, config.docs)) return;
        byPath.set(path, { ...entry, path });
    }
    for (const pattern of config.docs || []) {
        const norm = String(pattern || "").replace(/\\/g, "/").replace(/^\.\//, "");
        if (!norm) continue;
        if (!/[*?]/.test(norm)) {
            const entry = await statFile(Workspace, norm);
            if (entry) await addFile(entry);
            continue;
        }
        const root = patternRoot(norm);
        let files = rootCache.get(root);
        if (!files) {
            files = await listFilesUnderRoot(Workspace, root);
            rootCache.set(root, files);
        }
        for (const entry of files) await addFile(entry);
    }
    const docs = Array.from(byPath.values());
    docs.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { docs, rootCache };
}

async function listPlanEntries(Workspace, Process) {
    const plans = [];
    const seen = new Set();
    function add(path, absolute) {
        const key = String(path || "").replace(/\\/g, "/");
        if (!key || seen.has(key)) return;
        seen.add(key);
        plans.push({ path: key, absolute: !!absolute });
    }
    if (Process && typeof Process.RunAsync === "function") {
        try {
            const listed = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'for f in "$HOME"/.opencode/plan/*.md; do [ -f "$f" ] && printf "%s\\n" "$f"; done | sort',
                ],
                timeout: 8,
            });
            if (listed && listed.ok) {
                for (const line of String(listed.stdout || "").split(/\r?\n/)) {
                    if (line.trim()) add(line.trim(), true);
                }
            }
        } catch {
            // external plans are optional
        }
    }
    try {
        const scratchDir = await Workspace.StatAsync(".scratch");
        if (scratchDir && scratchDir.exists && scratchDir.isDir) {
            async function walk(dir) {
                let children;
                try {
                    children = await Workspace.ListDirAsync(dir);
                } catch {
                    return;
                }
                for (const child of children) {
                    if (child.isDir) {
                        if (
                            child.name === "node_modules" ||
                            child.name === ".git" ||
                            String(child.name || "").startsWith(".")
                        ) {
                            continue;
                        }
                        await walk(child.path);
                    } else if (String(child.path || "").endsWith(".md")) {
                        add(child.path, false);
                    }
                }
            }
            await walk(".scratch");
        }
    } catch {
        // no .scratch in this workspace
    }
    return plans;
}

function resolveTarget(baseFile, rawPath) {
    const clean = String(rawPath || "").replace(/\\/g, "/");
    if (!clean || clean.startsWith("/") || clean.startsWith("~") || /^[A-Za-z]:\//.test(clean)) return null;
    const baseDir = dirname(baseFile);
    const absolute = baseDir.startsWith("/");
    const parts = (baseDir ? baseDir.split("/") : []).concat(clean.split("/"));
    const out = [];
    for (const part of parts) {
        if (!part || part === ".") continue;
        if (part === "..") {
            if (out.length === 0) return null;
            out.pop();
            continue;
        }
        out.push(part);
    }
    const joined = out.join("/");
    return absolute ? "/" + joined : joined;
}

async function checkWorkspace(Workspace, options) {
    const startedAt = Date.now();
    const opts = options || {};
    const loaded = await loadConfig(Workspace);
    const config = loaded.config;
    const listed = await listDocsFiles(Workspace, config);
    const docs = listed.docs;
    const rootCache = listed.rootCache;
    const docPaths = new Set(docs.map((entry) => entry.path));
    const planEntries = await listPlanEntries(Workspace, opts.Process);
    const planPaths = new Set(planEntries.map((entry) => entry.path));

    const texts = new Map();
    const anchors = new Map();
    const existsCache = new Map();

    async function readText(path) {
        if (texts.has(path)) return texts.get(path);
        let text = "";
        try {
            if (path.startsWith("/") && opts.Process && typeof opts.Process.RunAsync === "function") {
                const result = await opts.Process.RunAsync({ program: "cat", args: [path], timeout: 8 });
                if (result && result.ok) text = result.stdout || "";
            } else {
                const result = await Workspace.ReadFileAsync(path);
                if (result && typeof result.text === "string") text = result.text;
            }
        } catch {
            text = "";
        }
        texts.set(path, text);
        return text;
    }

    async function exists(path) {
        const key = String(path || "").replace(/\\/g, "/");
        if (!key) return false;
        if (docPaths.has(key) || planPaths.has(key)) return true;
        if (existsCache.has(key)) return existsCache.get(key);
        let present = false;
        try {
            if (key.startsWith("/") && opts.Process && typeof opts.Process.RunAsync === "function") {
                const result = await opts.Process.RunAsync({
                    program: "sh",
                    args: ["-c", 'test -e "$1"', "sh", key],
                    timeout: 6,
                });
                present = !!(result && result.ok);
            } else {
                const result = await Workspace.StatAsync(key);
                present = !!(result && result.exists);
            }
        } catch {
            present = false;
        }
        existsCache.set(key, present);
        return present;
    }

    async function anchorsOf(path) {
        if (anchors.has(path)) return anchors.get(path);
        const text = await readText(path);
        const set = collectAnchors(text);
        anchors.set(path, set);
        return set;
    }

    const findings = [];
    function addFinding(file, line, message, category) {
        findings.push({ file, line, message, category: category || "links" });
    }

    const PLACEHOLDER = /(<!--\s*生成提示|\{(?:聚合根|域|占位|名称|说明)\}|TODO\b|TBD\b|待补[:：]|待填[:：])/;

    async function scanJsonDoc(rel) {
        const text = await readText(rel);
        const parsed = docSchema.parseDocText(text);
        for (const issue of parsed.issues) {
            addFinding(rel, 1, "文档结构：" + issue.pointer + " " + issue.message, "structure");
        }
        const doc = parsed.value;
        if (!doc || typeof doc !== "object") return;
        for (const [i, diagram] of (doc.diagrams || []).entries()) {
            if (!diagram || typeof diagram.src !== "string") continue;
            const dest = resolveTarget(rel, diagram.src);
            if (!dest || !(await exists(dest))) {
                addFinding(rel, 1, "图资产不存在：" + diagram.src + "（diagrams/" + i + "）", "paths");
            }
        }
        const rootPath = (value) => {
            const clean = String(value || "").replace(/\\/g, "/").replace(/^\.\//, "");
            if (!clean || clean.startsWith("/") || clean.startsWith("~") || /^[A-Za-z]:\//.test(clean)) return null;
            if (clean.split("/").includes("..")) return null;
            return clean.replace(/\/+$/, "");
        };
        for (const [i, ref] of (doc.codeRefs || []).entries()) {
            for (const path of (ref && ref.paths) || []) {
                const dest = rootPath(path);
                if (!dest || !(await exists(dest))) {
                    addFinding(rel, 1, "codeRefs 路径不存在：" + path + "（codeRefs/" + i + "）", "paths");
                }
            }
        }
        if (doc.type === "contract") {
            const componentIds = new Set((doc.components || []).map((c) => c && c.id).filter(Boolean));
            for (const [ci, component] of (doc.components || []).entries()) {
                for (const side of ["inbound", "outbound"]) {
                    for (const [ei, entry] of ((component && component[side]) || []).entries()) {
                        const path = entry && entry.file;
                        if (typeof path === "string") {
                            const dest = rootPath(path);
                            if (!dest || !(await exists(dest))) {
                                addFinding(rel, 1, "契约入口文件不存在：" + path + "（components/" + ci + "/" + side + "/" + ei + "）", "paths");
                            }
                        }
                        if (side === "outbound" && entry && entry.target && !componentIds.has(entry.target)) {
                            addFinding(rel, 1, "契约 target 指向未知组件：" + entry.target + "（components/" + ci + "/outbound/" + ei + "）", "structure");
                        }
                    }
                }
            }
        }
    }

    async function scanFile(rel, isPlan) {
        const text = await readText(rel);
        const lines = text.split(/\r?\n/);
        let fence = null;

        for (let i = 0; i < lines.length; i++) {
            const raw = lines[i];
            const lineNo = i + 1;
            const trimmed = raw.replace(/^\s+/, "");
            const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
            if (fenceMatch) {
                const marker = fenceMatch[1][0];
                if (!fence) fence = marker;
                else if (fence === marker) fence = null;
                continue;
            }
            if (fence) continue;

            if (!(rel === "docs/AGENTS.md" || rel.endsWith(".html"))) {
                const placeholder = PLACEHOLDER.exec(raw);
                if (placeholder) {
                    addFinding(
                        rel,
                        lineNo,
                        "模板占位残留：" + placeholder[1] + "（" + raw.trim().slice(0, 60) + "）",
                        "structure",
                    );
                }
            }

            const withoutInline = raw.replace(/`[^`]*`/g, (match) => " ".repeat(match.length));
            const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
            let match;
            while ((match = linkRe.exec(withoutInline))) {
                const rawTarget = match[1].trim().replace(/^<|>$/g, "");
                if (!rawTarget || /^(https?:|mailto:|tel:|data:)/i.test(rawTarget)) continue;

                const decoded = decodeTarget(rawTarget);
                const hashIndex = decoded.indexOf("#");
                const rawPath = hashIndex >= 0 ? decoded.slice(0, hashIndex) : decoded;
                const anchor = hashIndex >= 0 ? decoded.slice(hashIndex + 1) : "";
                let dest = rel;
                if (rawPath) {
                    dest = resolveTarget(rel, rawPath);
                    if (dest === null) {
                        addFinding(rel, lineNo, "链接目标跑到仓库外：" + rawTarget, "links");
                        continue;
                    }
                    if (!(await exists(dest))) {
                        addFinding(rel, lineNo, "链接目标不存在：" + rawTarget, "links");
                        continue;
                    }
                }
                if (anchor && dest.endsWith(".md")) {
                    const set = await anchorsOf(dest);
                    if (!set.has(anchor.toLowerCase())) {
                        addFinding(rel, lineNo, "锚点不存在：" + rawTarget, "links");
                    }
                }
            }

            const codeRe = /`([^`]+)`/g;
            while ((match = codeRe.exec(raw))) {
                let token = match[1].trim();
                token = token.replace(/[。，,.;:：)）]+$/g, "");
                if (!token || /\s/.test(token)) continue;
                if (/[<>{}*?]|:\/\/|^\//.test(token)) continue;
                if (!config.pathPrefixes.some((prefix) => token.startsWith(prefix))) continue;
                const clean = token.split("#")[0];
                if (!clean || clean.endsWith("/")) continue;
                if (!(await exists(clean))) {
                    addFinding(rel, lineNo, "引用的路径不存在：" + token, "paths");
                }
            }
        }
    }

    for (const entry of docs) {
        if (entry.path.endsWith(".json")) await scanJsonDoc(entry.path);
        else await scanFile(entry.path, false);
    }
    for (const entry of planEntries) await scanFile(entry.path, true);

    async function hasTarget(pattern) {
        const value = String(pattern || "").replace(/\\/g, "/").replace(/^\.\//, "");
        if (!value) return true;
        if (value.includes("*") || value.includes("?")) {
            const root = patternRoot(value);
            let files = rootCache.get(root);
            if (!files) {
                files = await listFilesUnderRoot(Workspace, root);
                rootCache.set(root, files);
            }
            if (files.some((entry) => matchGlob(entry.path, value))) return true;
            return exists(value);
        }
        return exists(value);
    }

    for (const required of config.required || []) {
        if (!(await hasTarget(required))) {
            addFinding(loaded.configPath, 1, "required 文档不存在：" + required, "config");
        }
    }

    for (const codePattern of Object.keys(config.ownership || {})) {
        const raw = config.ownership[codePattern];
        const patterns = Array.isArray(raw) ? raw : [raw];
        for (const pattern of patterns) {
            if (!(await hasTarget(pattern))) {
                addFinding(
                    loaded.configPath,
                    1,
                    "ownership（" + codePattern + "）指向的文档不存在：" + pattern,
                    "config",
                );
            }
        }
    }

    // ---- structure checks ----
    const docByPath = new Map(docs.map((entry) => [entry.path, entry]));

    const domainMapJson = docByPath.get("docs/L2/DOMAIN-MAP.json");
    const domainMap = docByPath.get("docs/L2/DOMAIN-MAP.md");
    const docExt = domainMapJson ? ".json" : ".md";
    const domainJsonDoc = domainMapJson
        ? docSchema.parseDocText(await readText(domainMapJson.path)).value
        : null;
    const domainEntries = [];
    if (domainJsonDoc && domainJsonDoc.type === "domain-map") {
        for (const [i, d] of (domainJsonDoc.domains || []).entries()) {
            if (!d || typeof d !== "object") continue;
            if (!d.key || typeof d.key !== "string") {
                addFinding(domainMapJson.path, 1, "业务域缺少 key：domains/" + i, "structure");
                continue;
            }
            domainEntries.push({ id: d.key, name: d.name || d.key, line: 1 });
        }
    }
    if (domainMapJson) {
        const listedIds = new Set(domainEntries.map((item) => item.id));
        for (const item of domainEntries) {
            const domainDoc = "docs/L2/" + item.id + "/DOMAIN" + docExt;
            const dataModel = "docs/L2/" + item.id + "/DATA-MODEL" + docExt;
            if (!(await exists(domainDoc))) {
                addFinding(domainMapJson.path, item.line, "DOMAIN-MAP 领域 " + item.id + " 缺少 " + domainDoc, "structure");
            }
            if (!(await exists(dataModel))) {
                addFinding(domainMapJson.path, item.line, "DOMAIN-MAP 领域 " + item.id + " 缺少 " + dataModel, "structure");
            }
        }
        for (const entry of docs) {
            const match = /^docs\/L2\/([^/]+)\/DOMAIN\.json$/.exec(entry.path);
            if (match && !listedIds.has(match[1])) {
                addFinding(entry.path, 1, "领域目录 " + match[1] + " 未列入 DOMAIN-MAP.json", "structure");
            }
        }
        const labelMap = {};
        for (const item of domainEntries) labelMap[item.id] = item.name;
        function resolveDomain(value) {
            const token = String(value || "").trim();
            if (!token) return "";
            if (labelMap[token]) return token;
            for (const id of Object.keys(labelMap)) {
                if (labelMap[id] === token) return id;
            }
            return "";
        }
        const allowed = ["dependency", "share", "export", "contract", "依赖", "导出", "契约", "共享", "共享内核"];
        for (const [i, row] of (domainJsonDoc ? domainJsonDoc.moduleRelations || [] : []).entries()) {
            if (!row || typeof row !== "object") continue;
            const relation = String(row.relation || row.type || "");
            if (!allowed.includes(relation)) {
                addFinding(domainMapJson.path, 1, "模块关系类型不在允许枚举：" + relation + "（moduleRelations/" + i + "）", "structure");
            }
            if (!resolveDomain(row.from)) {
                addFinding(domainMapJson.path, 1, "模块关系源无法解析：" + String(row.from || "") + "（moduleRelations/" + i + "）", "structure");
            }
            if (!resolveDomain(row.to)) {
                addFinding(domainMapJson.path, 1, "模块关系目标无法解析：" + String(row.to || "") + "（moduleRelations/" + i + "）", "structure");
            }
        }
    }

    if (domainMap) {
        const text = await readText(domainMap.path);
        const lines = text.split(/\r?\n/);
        const listed = [];
        for (let i = 0; i < lines.length; i++) {
            const match = /^\|\s*[^|]+\s*[（(]([a-z0-9][a-z0-9-]*)[）)]\s*\|/.exec(lines[i]);
            if (match) listed.push({ id: match[1], line: i + 1 });
        }
        const listedIds = new Set(listed.map((item) => item.id));
        for (const item of listed) {
            const domainDoc = "docs/L2/" + item.id + "/DOMAIN.md";
            const dataModel = "docs/L2/" + item.id + "/DATA-MODEL.md";
            if (!(await exists(domainDoc))) {
                addFinding(domainMap.path, item.line, "DOMAIN-MAP 领域 " + item.id + " 缺少 " + domainDoc, "structure");
            }
            if (!(await exists(dataModel))) {
                addFinding(domainMap.path, item.line, "DOMAIN-MAP 领域 " + item.id + " 缺少 " + dataModel, "structure");
            }
        }
        for (const entry of docs) {
            const match = /^docs\/L2\/([^/]+)\/DOMAIN\.md$/.exec(entry.path);
            if (match && !listedIds.has(match[1])) {
                addFinding(entry.path, 1, "领域目录 " + match[1] + " 未列入 DOMAIN-MAP.md", "structure");
            }
        }
    }

    const templateSections = [
        { path: "docs/L1/BUSINESS.md", sections: ["文档描述", "业务全景", "产品能力"] },
        {
            path: "docs/L2/ARCHITECTURE.md",
            sections: ["文档描述", "架构图", "应用划分", "基础设施与外部依赖", "非功能约束"],
        },
        { path: "docs/L2/DATA-MODEL-MAP.md", sections: ["文档描述", "数据模型清单"] },
    ];
    for (const spec of templateSections) {
        const entry = docByPath.get(spec.path);
        if (!entry) continue;
        const missing = findMissingSections(await readText(spec.path), spec.sections);
        for (const section of missing) {
            addFinding(spec.path, 1, "缺少模板章节：" + section, "structure");
        }
    }
    for (const entry of docs) {
        if (/^docs\/L2\/[^/]+\/(DOMAIN|DATA-MODEL)\.md$/.test(entry.path)) {
            const missing = findMissingSections(await readText(entry.path), ["文档描述"]);
            for (const section of missing) {
                addFinding(entry.path, 1, "缺少模板章节：" + section, "structure");
            }
        }
    }

    // ---- tech debt ledger ----
    const debtItems = await scanTechDebt(Workspace, docs, readText, opts);

    const byCategory = (category) => findings.filter((item) => item.category === category);
    const noTrigger = debtItems.filter((item) => item.noTrigger).length;
    return {
        directory: opts.directory || "",
        generatedAt: Date.now(),
        durationMs: Math.max(0, Date.now() - startedAt),
        checked: docs.length,
        checkedPlans: planEntries.length,
        planPaths: Array.from(planPaths),
        configPath: loaded.configPath,
        findings,
        categories: {
            links: byCategory("links"),
            paths: byCategory("paths"),
            config: byCategory("config"),
            structure: byCategory("structure"),
            debt: debtItems,
        },
        debt: { items: debtItems, count: debtItems.length, noTrigger },
        summary: {
            total: findings.length + debtItems.length,
            findings: findings.length,
            debt: debtItems.length,
            noTrigger,
        },
    };
}

module.exports = {
    checkWorkspace,
    globToRegExp,
    matchGlob,
    slugifyHeading,
    collectAnchors,
    messageOf,
};
