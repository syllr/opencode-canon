// Read-only CodeGraph queries through the sqlite3 CLI + lightweight source enrichment.

const CODE_EXT_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|java|go)$/;
const CODE_EXT_SQL =
    "(path LIKE '%.ts' OR path LIKE '%.tsx' OR path LIKE '%.js' OR path LIKE '%.jsx' OR path LIKE '%.mjs' OR path LIKE '%.cjs' OR path LIKE '%.java' OR path LIKE '%.go')";

function normalizePath(value) {
    return String(value || "").replace(/\\/g, "/").replace(/^\.\//, "");
}

function sqlQuote(value) {
    return "'" + String(value || "").replace(/'/g, "''") + "'";
}

async function runSql(Process, dbPath, sql) {
    const result = await Process.RunAsync({
        program: "sqlite3",
        args: ["-json", dbPath, sql],
        timeout: 15,
    });
    if (!result || !result.ok) {
        throw new Error((result && (result.error || result.stderr)) || "sqlite3 查询失败");
    }
    const text = String(result.stdout || "").trim();
    if (!text) return [];
    return JSON.parse(text);
}

async function listCodeFolder(Process, dbPath, folder) {
    const clean = normalizePath(folder).replace(/\/+$/, "");
    const prefix = clean ? clean + "/" : "";
    const rest = "substr(path, " + (prefix.length + 1) + ")";
    const slash = "instr(" + rest + ", '/')";
    const entry =
        "CASE WHEN " +
        slash +
        " > 0 THEN " +
        (prefix ? sqlQuote(prefix) + " || " : "") +
        "substr(" +
        rest +
        ", 1, " +
        slash +
        " - 1) ELSE path END";
    const where = CODE_EXT_SQL + (prefix ? " AND substr(path, 1, " + prefix.length + ") = " + sqlQuote(prefix) : "");
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT " +
            entry +
            " AS entry, " +
            slash +
            " > 0 AS is_dir, count(*) AS c, sum(coalesce(node_count, 0)) AS nodes, min(language) AS language FROM files WHERE " +
            where +
            " GROUP BY entry ORDER BY is_dir DESC, entry",
    );
    const dirs = [];
    const files = [];
    for (const row of rows) {
        const path = normalizePath(row.entry);
        if (Number(row.is_dir)) {
            dirs.push({ path: path, name: path.split("/").pop() || path, count: Number(row.c || 0) });
        } else {
            files.push({
                path: path,
                name: path.split("/").pop() || path,
                language: row.language || "",
                nodeCount: Number(row.nodes || 0),
            });
        }
    }
    return { dirs: dirs, files: files };
}

async function queryFileNodes(Process, dbPath, filePath) {
    const path = sqlQuote(normalizePath(filePath));
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT id, kind, name, qualified_name, language, signature, visibility, is_exported, is_static, is_async, is_abstract, docstring, start_line, end_line, return_type, decorators " +
            "FROM nodes WHERE file_path=" +
            path +
            " AND kind NOT IN ('import') ORDER BY start_line, start_column",
    );
    return rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        name: row.name,
        qualifiedName: row.qualified_name,
        language: row.language || "",
        signature: row.signature || "",
        visibility: row.visibility || "",
        isExported: !!row.is_exported,
        isStatic: !!row.is_static,
        isAsync: !!row.is_async,
        isAbstract: !!row.is_abstract,
        docstring: row.docstring || "",
        startLine: Number(row.start_line || 0),
        endLine: Number(row.end_line || 0),
        returnType: row.return_type || "",
        decorators: row.decorators || "",
    }));
}

function splitTopLevel(text) {
    const parts = [];
    let cur = "";
    let depth = 0;
    let quote = "";
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quote) {
            cur += ch;
            if (ch === quote && text[i - 1] !== "\\") quote = "";
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            cur += ch;
            continue;
        }
        if ("<([{".includes(ch)) depth++;
        else if (">)]}".includes(ch)) depth = Math.max(0, depth - 1);
        if (ch === "," && depth === 0) {
            parts.push(cur);
            cur = "";
        } else {
            cur += ch;
        }
    }
    if (cur.trim()) parts.push(cur);
    return parts.map((part) => part.trim()).filter(Boolean);
}

function parseParams(signature, language) {
    const text = String(signature || "").trim();
    const open = text.indexOf("(");
    if (open < 0) return [];
    let depth = 0;
    let close = -1;
    for (let i = open; i < text.length; i++) {
        if (text[i] === "(") depth++;
        else if (text[i] === ")") {
            depth--;
            if (depth === 0) {
                close = i;
                break;
            }
        }
    }
    if (close < 0) return [];
    const inner = text.slice(open + 1, close);
    const lang = String(language || "").toLowerCase();
    return splitTopLevel(inner).map((raw) => {
        let name = "";
        let type = "";
        if (lang === "go") {
            const match = /^([A-Za-z_][\w]*)(?:\s+([\s\S]+))?$/.exec(raw);
            name = match ? match[1] : raw;
            type = match && match[2] ? match[2].trim() : "";
        } else {
            const colon = /^([\s\S]+?)\s*:\s*([\s\S]+)$/.exec(raw);
            if (colon) {
                const before = colon[1].replace(/^\.\.\./, "").trim();
                const words = before.split(/\s+/);
                name = words[words.length - 1] || before;
                type = colon[2].trim();
            } else {
                const cleaned = raw.replace(/@[\w.]+(?:\([^)]*\))?\s*/g, "").trim();
                const words = cleaned.split(/\s+/);
                if (words.length > 1) {
                    name = words[words.length - 1].replace(/^\.\.\./, "").replace(/[?!=]+$/, "");
                    type = words.slice(0, -1).join(" ");
                } else {
                    name = cleaned.replace(/^\.\.\./, "").replace(/[?!=]+$/, "");
                }
            }
        }
        return { name: name || raw, type: type, raw: raw };
    });
}

function extractLocals(sourceLines, startLine, endLine, language) {
    const from = Math.max(1, startLine + 1);
    const to = Math.max(from, endLine);
    const text = sourceLines.slice(from - 1, to).join("\n");
    const vars = [];
    const seen = new Set();
    function add(name, type) {
        const clean = String(name || "").trim();
        if (!clean || seen.has(clean)) return;
        if (
            [
                "if",
                "for",
                "while",
                "switch",
                "catch",
                "return",
                "const",
                "let",
                "var",
                "func",
                "new",
                "this",
                "super",
                "range",
            ].includes(clean)
        )
            return;
        seen.add(clean);
        vars.push({ name: clean, type: type || "" });
    }
    if (language === "java") {
        const re = /\b(?:final\s+)?([A-Z][\w.$<>\[\], ?]*|int|long|double|float|boolean|char|byte|short|void)\s+([a-zA-Z_$][\w$]*)\s*(?:=|;|:)/g;
        let m;
        while ((m = re.exec(text))) add(m[2], m[1].trim());
    } else if (language === "go") {
        let m;
        const re1 = /\b([a-zA-Z_][\w]*(?:\s*,\s*[a-zA-Z_][\w]*)*)\s*:=\s*[^=\s]/g;
        while ((m = re1.exec(text))) {
            for (const part of m[1].split(",")) add(part, "");
        }
        const re2 = /\bvar\s+([a-zA-Z_][\w]*(?:\s*,\s*[a-zA-Z_][\w]*)*)(?:\s+([^\s=]+))?/g;
        while ((m = re2.exec(text))) {
            for (const part of m[1].split(",")) add(part, m[2] || "");
        }
    } else {
        const re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::\s*([^=;\n]+))?/g;
        let m;
        while ((m = re.exec(text))) add(m[1], (m[2] || "").trim());
        const re2 = /\bfor\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g;
        while ((m = re2.exec(text))) add(m[1], "");
    }
    return vars;
}

function extractInterfaceMembers(sourceLines, startLine, endLine) {
    const bodyLines = sourceLines.slice(startLine, endLine);
    const members = [];
    const skipWords = new Set(["if", "for", "while", "switch", "function", "return", "new"]);
    let i = 0;
    while (i < bodyLines.length) {
        const lineNo = startLine + 1 + i;
        let line = bodyLines[i];
        i++;
        let trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("/*") || trimmed.startsWith("*")) continue;
        const commentAt = trimmed.indexOf("//");
        if (commentAt >= 0) trimmed = trimmed.slice(0, commentAt).trim();
        if (!trimmed) continue;
        const methodStart = /^(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*(<[^>]*>)?\s*\(/.exec(trimmed);
        if (methodStart && !skipWords.has(methodStart[1])) {
            const name = methodStart[1];
            let collected = trimmed.slice(methodStart[1].length + (methodStart[2] ? methodStart[2].length : 0)).trim();
            let parenDepth = 0;
            let braceDepth = 0;
            let angleDepth = 0;
            const step = (chunk) => {
                for (const ch of chunk) {
                    if (ch === "(") parenDepth++;
                    else if (ch === ")") parenDepth--;
                    else if (ch === "{") braceDepth++;
                    else if (ch === "}") braceDepth--;
                    else if (ch === "<") angleDepth++;
                    else if (ch === ">") angleDepth = Math.max(0, angleDepth - 1);
                }
            };
            step(collected);
            while ((parenDepth > 0 || braceDepth > 0) && i < bodyLines.length) {
                const next = bodyLines[i].trim();
                collected += "\n" + next;
                step(next);
                i++;
            }
            let close = collected.lastIndexOf(";");
            let signature = collected;
            if (parenDepth === 0) {
                const closeParen = findMatchingParen(signature);
                if (closeParen >= 0) {
                    const paramsPart = signature.slice(0, closeParen + 1).trim();
                    let rest = signature.slice(closeParen + 1).trim();
                    if (rest.endsWith(";")) rest = rest.slice(0, -1).trim();
                    if (rest.startsWith(":")) rest = rest.slice(1).trim();
                    signature = paramsPart + (rest ? ": " + rest.replace(/\s+/g, " ") : "");
                }
            } else if (close >= 0) {
                signature = signature.slice(0, close).trim();
            }
            members.push({
                name: name,
                kind: "method",
                signature: signature.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim(),
                visibility: "",
                startLine: lineNo,
                endLine: lineNo + Math.max(0, i - 1),
                lineCount: i,
            });
            continue;
        }
        const field = /^(?:readonly\s+)?([A-Za-z_$][\w$]*)(\?)?\s*:\s*([^;(\n]+);?\s*$/.exec(trimmed);
        if (field) {
            members.push({
                name: field[1],
                kind: "field",
                signature: (field[2] || "") + ": " + field[3].replace(/\s+/g, " ").trim(),
                visibility: "",
                startLine: lineNo,
                endLine: lineNo,
                lineCount: 1,
            });
        }
    }
    return members;
}

function findMatchingParen(text) {
    let depth = 0;
    for (let i = 0; i < text.length; i++) {
        if (text[i] === "(") depth++;
        else if (text[i] === ")") {
            depth--;
            if (depth === 0) return i;
        }
    }
    return -1;
}

function braceDelta(line) {
    const code = String(line || "")
        .replace(/\/\/.*$/, "")
        .replace(/\/\*.*?\*\//g, "")
        .replace(/'(?:\\.|[^'])*'/g, "''")
        .replace(/"(?:\\.|[^"])*"/g, '""')
        .replace(/`(?:\\.|[^`])*`/g, "``");
    let delta = 0;
    for (const ch of code) {
        if (ch === "{") delta++;
        else if (ch === "}") delta--;
    }
    return delta;
}

function extractAmbientModules(sourceLines) {
    const modules = [];
    for (let i = 0; i < sourceLines.length; i++) {
        const match = /^\s*declare\s+module\s+(['"])(.*?)\1\s*\{/.exec(sourceLines[i]);
        if (!match) continue;
        let depth = 0;
        let end = -1;
        for (let j = i; j < sourceLines.length; j++) {
            depth += braceDelta(sourceLines[j]);
            if (depth === 0) {
                end = j;
                break;
            }
        }
        if (end < 0) continue;
        modules.push({ pattern: match[2], startLine: i + 1, endLine: end + 1 });
    }
    return modules;
}

function sourceDeclaration(sourceLines, node) {
    const from = Math.max(1, Number(node.startLine) || 1);
    const to = Math.max(from, Number(node.endLine) || from);
    return sourceLines
        .slice(from - 1, to)
        .map((line) => line.trim())
        .filter(Boolean)
        .join(" ");
}

function enrichFileNodes(nodes, sourceText, language) {
    const sourceLines = String(sourceText || "").split(/\r?\n/);
    const containerKinds = new Set(["class", "interface", "struct", "enum", "namespace", "component", "module"]);
    const fileNode = nodes.find((n) => n.kind === "file");
    const totalLines = sourceLines.length;
    const symbols = nodes.filter((n) => n.kind !== "file" && n.id);
    const containers = symbols
        .filter((n) => containerKinds.has(n.kind))
        .map((n) => ({ ...n, children: [] }));
    for (const module of extractAmbientModules(sourceLines)) {
        containers.push({
            id: "ambient-module:" + module.pattern + ":" + module.startLine,
            kind: "module",
            name: "module '" + module.pattern + "'",
            qualifiedName: module.pattern,
            language: language || "",
            signature: "declare module '" + module.pattern + "'",
            visibility: "",
            docstring: "",
            startLine: module.startLine,
            endLine: module.endLine,
            isExported: false,
            isStatic: false,
            isAsync: false,
            isAbstract: false,
            fromSource: true,
            children: [],
        });
    }
    const topContainers = [];
    for (const container of containers) {
        let parent = null;
        for (const other of containers) {
            if (other === container) continue;
            if (container.startLine > other.startLine && container.endLine <= other.endLine) {
                if (!parent || other.endLine - other.startLine < parent.endLine - parent.startLine) parent = other;
            }
        }
        if (parent) parent.children.push(container);
        else topContainers.push(container);
    }
    const topLevel = [];
    for (const node of symbols) {
        if (containerKinds.has(node.kind)) continue;
        let parent = null;
        for (const container of containers) {
            if (node.startLine > container.startLine && node.endLine <= container.endLine) {
                if (!parent || container.endLine - container.startLine < parent.endLine - parent.startLine) parent = container;
            }
        }
        const enriched = { ...node };
        if ((node.kind === "constant" || node.kind === "variable") && !node.signature) {
            enriched.signature = sourceDeclaration(sourceLines, node);
        }
        if (node.kind === "method" || node.kind === "function") {
            enriched.params = parseParams(node.signature, language);
            enriched.locals = extractLocals(sourceLines, node.startLine, node.endLine, language);
        }
        if (parent) parent.children.push(enriched);
        else topLevel.push(enriched);
    }
    for (const container of containers) {
        if (container.kind === "interface") {
            const members = extractInterfaceMembers(sourceLines, container.startLine, container.endLine).map((m) => ({
                ...m,
                fromSource: true,
            }));
            container.children = container.children.concat(members);
        }
        container.children.sort((a, b) => (a.startLine || 0) - (b.startLine || 0));
    }
    // top-level constants/variables/types after functions
    return {
        path: "",
        language: language || "",
        totalLines: totalLines || (fileNode ? fileNode.endLine : 0),
        containers: topContainers,
        topLevel: topLevel,
    };
}

async function queryCallEdges(Process, dbPath, nodeIds, limit) {
    const ids = (nodeIds || []).filter(Boolean).slice(0, 120);
    if (!ids.length) return [];
    const quoted = ids.map((id) => sqlQuote(id)).join(",");
    const rows = await runSql(
        Process,
        dbPath,
        "SELECT e.source, e.target, e.kind, sn.name AS source_name, tn.name AS target_name " +
            "FROM edges e LEFT JOIN nodes sn ON sn.id = e.source LEFT JOIN nodes tn ON tn.id = e.target " +
            "WHERE e.kind = 'calls' AND (e.source IN (" +
            quoted +
            ") OR e.target IN (" +
            quoted +
            ")) ORDER BY e.source, e.target LIMIT " +
            Math.max(1, Number(limit) || 160),
    );
    return rows.map((row) => ({
        source: row.source,
        target: row.target,
        kind: row.kind,
        sourceName: row.source_name || "",
        targetName: row.target_name || "",
    }));
}

module.exports = {
    CODE_EXT_RE,
    listCodeFolder,
    queryFileNodes,
    queryCallEdges,
    enrichFileNodes,
    parseParams,
};
