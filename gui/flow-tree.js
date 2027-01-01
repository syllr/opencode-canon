// Flow directory tree: builds parent-child hierarchy and orders children by parent subflow links.

const { normalizePath, dirname, normalizeRelative, decodeUrlPath, stripLinkSuffix } = require("./path-utils");

const FLOW_ROOT = "docs/flows/";

function parseHeading(line) {
    const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(String(line || "").trim());
    if (!match) return null;
    const text = match[1].trim();
    const numbered = /^(\d+(?:\.\d+)*)\.?\s+(.+)$/.exec(text);
    if (!numbered) return { number: "", title: text };
    return { number: numbered[1], title: numbered[2].trim() };
}

function extractSubflowRefs(text, docPath) {
    const out = [];
    const seen = new Set();
    let heading = null;
    const re = /\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
    let fence = null;
    for (const line of String(text || "").split(/\r?\n/)) {
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const nextHeading = parseHeading(line);
        if (nextHeading) {
            heading = nextHeading;
            continue;
        }
        if (!/^\s*子流程[：:]/.test(line)) continue;
        re.lastIndex = 0;
        let match;
        while ((match = re.exec(line))) {
            const clean = stripLinkSuffix(decodeUrlPath(match[2]));
            if (!clean || !/\.md$/i.test(clean)) continue;
            const rel = normalizeRelative(dirname(docPath), clean);
            if (!rel || seen.has(rel)) continue;
            seen.add(rel);
            const linkTitle = String(match[1] || "").trim();
            const number = heading ? heading.number : "";
            const title = linkTitle || (heading ? heading.title : "");
            out.push({
                path: rel,
                number,
                title,
                display: number && title ? `${number} ${title}` : title || number || rel,
            });
        }
    }
    return out;
}

function flowNodePath(doc) {
    const rel = normalizePath(doc.path).replace(/^\/+/, "");
    const parts = rel.slice(FLOW_ROOT.length).split("/").filter(Boolean);
    const file = parts.pop() || "";
    const stem = file.replace(/\.md$/i, "");
    const dirs = parts.filter((segment) => segment !== "children");
    if (dirs.length && dirs[dirs.length - 1] === stem) return dirs;
    return [...dirs, stem];
}

function compareKeys(a, b) {
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

function numberParts(value) {
    if (!value) return null;
    const parts = String(value)
        .split(".")
        .map((part) => Number(part));
    return parts.every((part) => Number.isFinite(part)) ? parts : null;
}

function compareNumbers(a, b) {
    const left = numberParts(a);
    const right = numberParts(b);
    if (!left && !right) return 0;
    if (!left) return 1;
    if (!right) return -1;
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
        const l = left[index] === undefined ? 0 : left[index];
        const r = right[index] === undefined ? 0 : right[index];
        if (l !== r) return l - r;
    }
    return 0;
}

function buildFlowTree(flows) {
    const root = { key: "", name: "", path: "", doc: null, children: [], label: "" };
    const byKey = new Map();
    byKey.set("", root);

    function ensureNode(segments) {
        let node = root;
        for (let index = 0; index < segments.length; index += 1) {
            const key = segments.slice(0, index + 1).join("/");
            let child = byKey.get(key);
            if (!child) {
                child = {
                    key,
                    name: segments[index],
                    path: "docs/flows/" + key,
                    doc: null,
                    children: [],
                    label: "",
                    number: "",
                    linkIndex: Infinity,
                };
                byKey.set(key, child);
                node.children.push(child);
            }
            node = child;
        }
        return node;
    }

    function addDuplicateNode(parent, segments, doc, existing) {
        const key = `${existing.key}::${doc.path}`;
        const name = segments[segments.length - 1] || doc.path;
        const child = {
            key,
            name,
            path: doc.path,
            doc,
            children: [],
            label: doc.title || name,
            number: "",
            linkIndex: Infinity,
        };
        byKey.set(key, child);
        parent.children.push(child);
        return child;
    }

    for (const doc of flows) {
        const segments = flowNodePath(doc);
        if (!segments.length) continue;
        const parent = segments.length > 1 ? ensureNode(segments.slice(0, -1)) : root;
        const node = ensureNode(segments);
        if (node.doc && node.doc !== doc) addDuplicateNode(parent, segments, doc, node);
        else if (!node.doc) node.doc = doc;
    }

    for (const node of byKey.values()) {
        if (node.doc) node.label = node.doc.title || node.name;
        else if (node.key) node.label = node.name;
    }

    for (const node of byKey.values()) {
        if (!node.children.length) continue;
        const ranks = new Map();
        if (node.doc) {
            const refs = extractSubflowRefs(node.doc.text, node.doc.path);
            refs.forEach((ref, index) => {
                if (!ranks.has(ref.path)) ranks.set(ref.path, { ref, index });
            });
        }
        for (const child of node.children) {
            const match = child.doc ? ranks.get(child.doc.path) : null;
            if (match) {
                child.label = match.ref.display;
                child.number = match.ref.number;
                child.linkIndex = match.index;
            }
        }
        node.children.sort((a, b) => {
            const numeric = compareNumbers(a.number, b.number);
            if (numeric !== 0) return numeric;
            if (a.linkIndex !== b.linkIndex) return a.linkIndex - b.linkIndex;
            return compareKeys(a, b);
        });
    }

    root.children.sort(compareKeys);
    return root;
}

function flowFolderPath(docPath) {
    const rel = normalizePath(docPath);
    const parts = rel.split("/");
    const file = parts.pop() || "";
    const dir = parts.join("/");
    const name = parts[parts.length - 1] || "";
    const stem = file.replace(/\.md$/i, "");
    if (!dir || dir === "docs/flows" || !dir.startsWith(FLOW_ROOT)) return "";
    return name && stem === name ? dir : "";
}

function flowParentPath(docPath) {
    const dir = dirname(normalizePath(docPath));
    const marker = "/children/";
    const index = dir.lastIndexOf(marker);
    if (index < 0) return "";
    const parentDir = dir.slice(0, index);
    const parentName = parentDir.split("/").pop() || "";
    if (!parentDir.startsWith(FLOW_ROOT) || !parentName) return "";
    return `${parentDir}/${parentName}.md`;
}

module.exports = {
    buildFlowTree,
    extractSubflowRefs,
    flowNodePath,
    flowFolderPath,
    flowParentPath,
};
