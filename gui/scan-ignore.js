// Shared path ignore rules for source scanning (contracts).
// Defaults mirror CodeGraph's built-in ignore dirs plus Python package dirs.

const DEFAULT_IGNORE_DIRS = new Set([
    // JS / TS dependencies & caches
    "node_modules",
    "bower_components",
    "jspm_packages",
    "web_modules",
    ".yarn",
    ".pnpm-store",
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".turbo",
    ".vite",
    ".parcel-cache",
    ".angular",
    ".docusaurus",
    "storybook-static",
    ".vinxi",
    ".nitro",
    "out-tsc",
    ".vercel",
    ".netlify",
    ".wrangler",
    // Build / output
    "dist",
    "build",
    "out",
    ".output",
    "coverage",
    ".nyc_output",
    // Python environments & caches
    ".venv",
    "venv",
    ".virtualenv",
    "virtualenv",
    "__pypackages__",
    "__pycache__",
    ".pixi",
    ".pdm-build",
    ".mypy_cache",
    ".pytest_cache",
    ".ruff_cache",
    ".tox",
    ".nox",
    ".hypothesis",
    ".ipynb_checkpoints",
    ".eggs",
    "site-packages",
    "dist-packages",
    // Rust / JVM / .NET
    "target",
    ".gradle",
    "obj",
    // Vendored deps
    "vendor",
    // Swift / iOS
    ".build",
    "Pods",
    "Carthage",
    "DerivedData",
    ".swiftpm",
    // Dart / Native / misc
    ".dart_tool",
    ".pub-cache",
    ".cxx",
    ".externalNativeBuild",
    "vcpkg_installed",
    ".bloop",
    ".metals",
    "lua_modules",
    ".luarocks",
    "__history",
    "__recovery",
    ".cache",
    ".git",
    ".codegraph",
]);

const DEFAULT_IGNORE_SEGMENT_RES = [/\.egg-info$/, /^cmake-build-/, /^bazel-/];

function normalizePath(value) {
    return String(value || "")
        .replace(/\\/g, "/")
        .replace(/^\.\//, "")
        .replace(/^\/+/, "");
}

function hasDefaultIgnoreSegment(segments) {
    for (const segment of segments) {
        if (!segment) continue;
        if (DEFAULT_IGNORE_DIRS.has(segment)) return true;
        if (DEFAULT_IGNORE_SEGMENT_RES.some((re) => re.test(segment))) return true;
    }
    return false;
}

function globToRegexBody(glob) {
    let out = "";
    for (let i = 0; i < glob.length; i += 1) {
        const ch = glob[i];
        if (ch === "\\") {
            const next = glob[i + 1];
            if (next === undefined) {
                out += "\\\\";
                continue;
            }
            i += 1;
            out += "\\^$.*+?()[]{}|/".includes(next) ? "\\" + next : next;
            continue;
        }
        if (ch === "*") {
            if (glob[i + 1] === "*") {
                if (glob[i + 2] === "/") {
                    out += "(?:.*/)?";
                    i += 2;
                } else {
                    out += ".*";
                    i += 1;
                }
            } else {
                out += "[^/]*";
            }
            continue;
        }
        if (ch === "?") {
            out += "[^/]";
            continue;
        }
        if ("\\^$+?.()|{}[]".includes(ch)) out += "\\" + ch;
        else out += ch;
    }
    return out;
}

function compilePattern(raw) {
    let pattern = String(raw || "").trim();
    if (!pattern || pattern.startsWith("#")) return null;
    let negated = false;
    if (pattern.startsWith("!")) {
        negated = true;
        pattern = pattern.slice(1).trim();
        if (!pattern) return null;
    }
    const dirOnly = pattern.endsWith("/");
    if (dirOnly) pattern = pattern.replace(/\/+$/, "");
    if (!pattern) return null;
    const anchored = pattern.startsWith("/");
    if (anchored) pattern = pattern.slice(1);
    const hasSlash = pattern.includes("/");
    const body = globToRegexBody(pattern);
    if (!hasSlash && !anchored) {
        return { negated, anywhereSegment: new RegExp("^" + body + "$") };
    }
    return { negated, path: new RegExp("^(?:" + body + ")(?:/.*)?$") };
}

const COMPILE_CACHE = new Map();

function compileCached(raw) {
    const key = String(raw || "");
    if (!COMPILE_CACHE.has(key)) COMPILE_CACHE.set(key, compilePattern(key));
    return COMPILE_CACHE.get(key);
}

function parseGitignore(text) {
    const out = [];
    for (const rawLine of String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/)) {
        const line = rawLine.replace(/\s+$/, "");
        if (!line || line.startsWith("#")) continue;
        out.push(line);
    }
    return out;
}

function scopePatterns(patterns, baseDir) {
    const base = normalizePath(baseDir).replace(/\/+$/, "");
    if (!base) return (patterns || []).slice();
    const out = [];
    for (const raw of patterns || []) {
        const text = String(raw || "").trim();
        if (!text) continue;
        let prefix = "";
        let pattern = text;
        if (pattern.startsWith("!")) {
            prefix = "!";
            pattern = pattern.slice(1);
        }
        if (pattern.startsWith("/")) {
            out.push(prefix + base + "/" + pattern.slice(1));
            continue;
        }
        const withoutTrailingSlash = pattern.replace(/\/+$/, "");
        if (withoutTrailingSlash.includes("/")) out.push(prefix + base + "/" + pattern);
        else out.push(prefix + base + "/**/" + pattern);
    }
    return out;
}

function parseExcludePatterns(text) {
    try {
        const parsed = JSON.parse(String(text || "").replace(/^\uFEFF/, ""));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
        if (!Array.isArray(parsed.exclude)) return [];
        return parsed.exclude
            .filter((item) => typeof item === "string" && item.trim())
            .map((item) => item.trim());
    } catch {
        return [];
    }
}

function isIgnored(filePath, patterns) {
    const normalized = normalizePath(filePath);
    if (!normalized) return false;
    const segments = normalized.split("/").filter(Boolean);
    if (hasDefaultIgnoreSegment(segments)) return true;
    const list = Array.isArray(patterns) ? patterns : [];
    let ignored = false;
    for (const raw of list) {
        const compiled = compileCached(raw);
        if (!compiled) continue;
        let matched = false;
        if (compiled.anywhereSegment) {
            matched = segments.some((segment) => compiled.anywhereSegment.test(segment));
        } else {
            matched = compiled.path.test(normalized);
        }
        if (matched) ignored = !compiled.negated;
    }
    return ignored;
}

module.exports = {
    DEFAULT_IGNORE_DIRS,
    normalizePath,
    parseExcludePatterns,
    parseGitignore,
    scopePatterns,
    isIgnored,
};
