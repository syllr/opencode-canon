// Structured docs: JSON schema validation and type metadata (shared by docs panel).

const TYPES = {
    glossary: { label: "术语", order: 5 },
    business: { label: "业务", order: 10 },
    capability: { label: "能力", order: 11 },
    role: { label: "角色", order: 12 },
    architecture: { label: "架构", order: 20 },
    constraints: { label: "约束", order: 21 },
    contract: { label: "契约", order: 22 },
    "domain-map": { label: "领域地图", order: 24 },
    "data-model-map": { label: "数据地图", order: 42 },
    domain: { label: "领域", order: 30 },
    "data-model": { label: "数据模型", order: 40 },
};

const REQUIRED_ARRAYS = {
    glossary: ["terms"],
    business: ["participants", "valueChain", "businessModels", "rules"],
    capability: ["domains"],
    role: ["journey", "stories"],
    architecture: ["applications", "modules", "techChoices", "versionCompatibility", "infrastructure"],
    constraints: ["items"],
    contract: ["components"],
    "domain-map": ["domains", "dependencies", "moduleRelations"],
    "data-model-map": ["models", "storages"],
    domain: ["aggregates"],
    "data-model": ["models"],
};

function typeInfo(type) {
    return TYPES[type] || null;
}

function isType(type) {
    return Object.prototype.hasOwnProperty.call(TYPES, type);
}

function createIssues() {
    const issues = [];
    return {
        issues,
        add(pointer, message) {
            issues.push({ pointer: pointer || "/", message: message });
        },
    };
}

function requireString(ctx, value, pointer) {
    if (typeof value !== "string" || !value.trim()) ctx.add(pointer, "必须是非空字符串");
}

function requireArray(ctx, value, pointer) {
    if (!Array.isArray(value)) {
        ctx.add(pointer, "必须是数组");
        return false;
    }
    return true;
}

function validateDoc(doc) {
    const ctx = createIssues();
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
        ctx.add("/", "文档根必须是 JSON 对象");
        return ctx.issues;
    }
    if (!isType(doc.type)) ctx.add("/type", "未知文档类型：" + String(doc.type || ""));
    requireString(ctx, doc.title, "/title");
    if (doc.description !== undefined && typeof doc.description !== "string") ctx.add("/description", "必须是字符串");
    for (const key of REQUIRED_ARRAYS[doc.type] || []) {
        requireArray(ctx, doc[key], "/" + key);
    }
    if (doc.codeRefs !== undefined) {
        if (requireArray(ctx, doc.codeRefs, "/codeRefs")) {
            doc.codeRefs.forEach((ref, i) => {
                if (!ref || typeof ref !== "object") return ctx.add("/codeRefs/" + i, "必须是对象");
                requireString(ctx, ref.title, "/codeRefs/" + i + "/title");
                requireArray(ctx, ref.paths, "/codeRefs/" + i + "/paths");
            });
        }
    }
    if (doc.diagrams !== undefined) {
        if (requireArray(ctx, doc.diagrams, "/diagrams")) {
            doc.diagrams.forEach((d, i) => {
                if (!d || typeof d !== "object") return ctx.add("/diagrams/" + i, "必须是对象");
                requireString(ctx, d.id, "/diagrams/" + i + "/id");
                requireString(ctx, d.title, "/diagrams/" + i + "/title");
                requireString(ctx, d.src, "/diagrams/" + i + "/src");
            });
        }
    }
    if (doc.type === "contract") {
        if (Array.isArray(doc.components)) {
            doc.components.forEach((c, ci) => {
                if (!c || typeof c !== "object") return ctx.add("/components/" + ci, "必须是对象");
                requireString(ctx, c.id, "/components/" + ci + "/id");
                for (const side of ["inbound", "outbound"]) {
                    const list = c[side] === undefined ? [] : c[side];
                    if (!requireArray(ctx, list, "/components/" + ci + "/" + side)) continue;
                    list.forEach((entry, ei) => {
                        const base = "/components/" + ci + "/" + side + "/" + ei;
                        if (!entry || typeof entry !== "object") return ctx.add(base, "必须是对象");
                        requireString(ctx, entry.id, base + "/id");
                        requireString(ctx, entry.file, base + "/file");
                        if (!requireArray(ctx, entry.functions, base + "/functions") || !entry.functions.length) {
                            ctx.add(base + "/functions", "至少列出一个入口函数");
                        } else {
                            entry.functions.forEach((fn, fi) => requireString(ctx, fn, base + "/functions/" + fi));
                        }
                    });
                }
            });
        }
    }
    return ctx.issues;
}

function parseDocText(text) {
    let value;
    try {
        value = JSON.parse(String(text || ""));
    } catch (error) {
        return { ok: false, value: null, issues: [{ pointer: "/", message: "JSON 解析失败：" + (error && error.message ? error.message : String(error)) }] };
    }
    const issues = validateDoc(value);
    return { ok: issues.length === 0, value: value, issues: issues };
}

module.exports = {
    TYPES,
    typeInfo,
    isType,
    validateDoc,
    parseDocText,
};
