// Contract annotations live in declaration doc comments and are indexed by CodeGraph docstring.

const KEY_RE = /^([A-Za-z][A-Za-z0-9_.-]*)\s*:\s*(.*)$/;

function contractKey(entry) {
    return `${entry.kind}:${entry.component}:${entry.module}:${entry.id}`;
}

function setNested(target, parts, value) {
    let node = target;
    for (let i = 0; i < parts.length - 1; i += 1) {
        const part = parts[i];
        if (!node[part] || typeof node[part] !== "object" || Array.isArray(node[part])) node[part] = {};
        node = node[part];
    }
    node[parts[parts.length - 1]] = value;
}

function parseContractDoc(docstring) {
    const lines = String(docstring || "").split(/\r?\n/);
    const start = lines.findIndex((line) => line.trim() === "@contract");
    if (start < 0) return { entry: null, issues: [] };
    const issues = [];
    const fields = [];
    for (let i = start + 1; i < lines.length; i += 1) {
        const trimmed = lines[i].trim();
        if (!trimmed) break;
        const match = KEY_RE.exec(trimmed);
        if (!match) break;
        fields.push({ key: match[1], value: match[2].trim(), line: i + 1 });
    }
    if (!fields.length) {
        return { entry: null, issues: [{ pointer: "docstring", message: "@contract 后没有可解析的 key: value 字段" }] };
    }
    const entry = {
        kind: "",
        component: "",
        module: "",
        id: "",
        title: "",
        target: "",
        response: null,
        retry: null,
    };
    const response = {};
    const retry = {};
    for (const field of fields) {
        const { key, value } = field;
        if (key === "kind" || key === "component" || key === "module" || key === "id" || key === "title" || key === "target") {
            entry[key] = value;
            continue;
        }
        if (key.startsWith("response.error.")) {
            const child = key.slice("response.error.".length);
            if (!child) {
                issues.push({ pointer: key, message: "response.error.* 缺少子字段名" });
                continue;
            }
            setNested(response, ["error", ...child.split(".")], value);
            continue;
        }
        if (key.startsWith("retry.error.")) {
            const child = key.slice("retry.error.".length);
            if (!child) {
                issues.push({ pointer: key, message: "retry.error.* 缺少子字段名" });
                continue;
            }
            setNested(retry, ["error", ...child.split(".")], value);
            continue;
        }
        issues.push({ pointer: key, message: "未知 @contract 字段：" + key });
    }
    if (entry.kind !== "inbound" && entry.kind !== "outbound" && entry.kind !== "job") {
        issues.push({ pointer: "kind", message: "kind 必须是 inbound、outbound 或 job" });
    }
    for (const key of ["component", "module", "id", "title"]) {
        if (!entry[key]) issues.push({ pointer: key, message: key + " 不能为空" });
    }
    if (entry.kind === "inbound" || entry.kind === "job") {
        if (entry.target) issues.push({ pointer: "target", message: entry.kind + " 不支持 target" });
        if (Object.keys(retry).length) issues.push({ pointer: "retry.error.*", message: entry.kind + " 只能使用 response.error.*" });
        if (Object.keys(response).length) entry.response = response;
    } else if (entry.kind === "outbound") {
        if (Object.keys(response).length) issues.push({ pointer: "response.error.*", message: "outbound 只能使用 retry.error.*" });
        if (Object.keys(retry).length) entry.retry = retry;
    }
    return { entry: issues.length ? null : entry, issues };
}


// Split CodeGraph's raw signature into its raw parameter text and raw return text without parsing params.
function splitSignature(signature, returnType) {
    const text = String(signature || "").trim();
    const fallbackReturn = String(returnType || "").trim();
    if (!text) return { params: "", returns: fallbackReturn };
    const open = text.indexOf("(");
    if (open < 0) return { params: text, returns: fallbackReturn };
    let depth = 0;
    let close = -1;
    let quote = "";
    for (let i = open; i < text.length; i += 1) {
        const ch = text[i];
        if (quote) {
            if (ch === quote && text[i - 1] !== "\\") quote = "";
            continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") {
            quote = ch;
            continue;
        }
        if (ch === "(") depth += 1;
        else if (ch === ")") {
            depth -= 1;
            if (depth === 0) {
                close = i;
                break;
            }
        }
    }
    if (close < 0) return { params: text, returns: fallbackReturn };
    const before = text.slice(0, open).trim();
    const params = text.slice(open + 1, close).trim();
    const after = text.slice(close + 1).trim();
    let returns = "";
    if (before) returns = before;
    else if (after) returns = after.replace(/^(?::|->)\s*/, "").trim();
    if (!returns) returns = fallbackReturn;
    return { params, returns };
}

function detectContractKind(docstring) {
    const parsed = parseContractDoc(docstring);
    return parsed.entry ? parsed.entry.kind : "";
}

module.exports = {
    parseContractDoc,
    detectContractKind,
    contractKey,
    splitSignature,
};
