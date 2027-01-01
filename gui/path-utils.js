// Shared path and Markdown link parsing helpers.

function normalizePath(value) {
    return String(value || "").replace(/\\/g, "/");
}

function dirname(path) {
    const parts = normalizePath(path).split("/");
    parts.pop();
    return parts.join("/");
}

function normalizeRelative(baseDir, target) {
    const clean = normalizePath(target);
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
    const joined = out.join("/");
    return String(baseDir || "").startsWith("/") ? "/" + joined : joined;
}

function decodeUrlPath(raw) {
    let value = String(raw || "").trim();
    if (/^file:\/\//i.test(value)) {
        value = value.slice("file://".length);
        // file:///abs -> /abs, file://C:/x -> C:/x
        if (/^\/[A-Za-z]:\//.test(value)) value = value.slice(1);
    }
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

function stripLinkSuffix(raw) {
    let value = String(raw || "").trim();
    const hashIndex = value.indexOf("#");
    if (hashIndex >= 0) value = value.slice(0, hashIndex);
    // file.md:12, file.md:12:3, file.md:12-20
    value = value.replace(/:\d+(?::\d+)?(?:-\d+)?$/, "");
    return value;
}

module.exports = {
    normalizePath,
    dirname,
    normalizeRelative,
    decodeUrlPath,
    stripLinkSuffix,
};
