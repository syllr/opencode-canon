// Technical debt document schema: docs/TECH-DEBT.json is the single list of debt entries.

const DEBT_PATH = "docs/TECH-DEBT.json";

const KINDS = ["设计", "性能", "可靠性", "可维护性", "兼容性", "安全"];
const SEVERITIES = ["高", "中", "低"];

const FIELD_DEFS = [
    { key: "kind", label: "类型", required: true, values: KINDS },
    { key: "severity", label: "级别", required: true, values: SEVERITIES },
    { key: "title", label: "标题", required: true },
    { key: "defect", label: "缺陷", required: true },
    { key: "reason", label: "原因", required: false },
    { key: "consequence", label: "后果", required: true },
    { key: "trigger", label: "触发", required: false },
    { key: "plan", label: "方案", required: false },
];

const ALLOWED_ITEM_KEYS = new Set(["id", "codeRefs", ...FIELD_DEFS.map((field) => field.key)]);

function makeIssue(pointer, message) {
    return { pointer: pointer || "/", message: message };
}

function validateCodeRefs(value, base, issues) {
    if (value === undefined) return;
    if (!Array.isArray(value)) {
        issues.push(makeIssue(base, "必须是数组"));
        return;
    }
    value.forEach((ref, index) => {
        const pointer = base + "/" + index;
        if (!ref || typeof ref !== "object" || Array.isArray(ref)) {
            issues.push(makeIssue(pointer, "必须是对象"));
            return;
        }
        for (const key of Object.keys(ref)) {
            if (key !== "path" && key !== "line") issues.push(makeIssue(pointer + "/" + key, "未知字段：" + key));
        }
        if (typeof ref.path !== "string" || !ref.path.trim()) issues.push(makeIssue(pointer + "/path", "必须是非空字符串"));
        if (ref.line !== undefined && (!Number.isInteger(ref.line) || ref.line <= 0)) issues.push(makeIssue(pointer + "/line", "必须是正整数"));
    });
}

function validateItem(item, base, issues) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
        issues.push(makeIssue(base, "条目必须是对象"));
        return;
    }
    for (const key of Object.keys(item)) {
        if (!ALLOWED_ITEM_KEYS.has(key)) issues.push(makeIssue(base + "/" + key, "未知字段：" + key));
    }
    if (item.id !== undefined && (typeof item.id !== "string" || !item.id.trim())) issues.push(makeIssue(base + "/id", "必须是非空字符串"));
    for (const field of FIELD_DEFS) {
        const value = item[field.key];
        if (field.required && (typeof value !== "string" || !value.trim())) {
            issues.push(makeIssue(base + "/" + field.key, "缺少必选字段：" + field.label));
            continue;
        }
        if (value === undefined || value === "") continue;
        if (typeof value !== "string") {
            issues.push(makeIssue(base + "/" + field.key, "必须是字符串"));
            continue;
        }
        if (field.values && !field.values.includes(value)) {
            issues.push(makeIssue(base + "/" + field.key, field.label + "必须是：" + field.values.join(" / ")));
        }
    }
    validateCodeRefs(item.codeRefs, base + "/codeRefs", issues);
}

function validateDebtDoc(doc) {
    const issues = [];
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
        issues.push(makeIssue("/", "文档根必须是 JSON 对象"));
        return issues;
    }
    if (doc.title !== undefined && typeof doc.title !== "string") issues.push(makeIssue("/title", "必须是字符串"));
    if (!Array.isArray(doc.items)) {
        issues.push(makeIssue("/items", "items 必须是数组"));
        return issues;
    }
    const seenIds = new Map();
    doc.items.forEach((item, index) => {
        validateItem(item, "/items/" + index, issues);
        const id = item && typeof item === "object" && typeof item.id === "string" ? item.id.trim() : "";
        if (!id) return;
        if (seenIds.has(id)) issues.push(makeIssue("/items/" + index + "/id", "重复 id：" + id));
        else seenIds.set(id, index);
    });
    return issues;
}

function stringField(value) {
    return typeof value === "string" ? value.trim() : "";
}

function toEntry(item, index, docPath) {
    const value = item && typeof item === "object" && !Array.isArray(item) ? item : {};
    const issues = [];
    validateItem(item, "/items/" + index, issues);
    const codeRefs = Array.isArray(value.codeRefs)
        ? value.codeRefs
              .filter((ref) => ref && typeof ref === "object" && typeof ref.path === "string" && ref.path.trim())
              .map((ref) => ({
                  path: ref.path.trim(),
                  line: Number.isInteger(ref.line) && ref.line > 0 ? ref.line : 0,
              }))
        : [];
    const first = codeRefs[0] || null;
    return {
        id: stringField(value.id),
        key: stringField(value.id) || "item-" + String(index + 1),
        itemIndex: index,
        docPath: docPath,
        filePath: first ? first.path : "未关联代码",
        line: first ? first.line : 0,
        codeRefs: codeRefs,
        kind: stringField(value.kind),
        severity: stringField(value.severity),
        title: stringField(value.title),
        defect: stringField(value.defect),
        reason: stringField(value.reason),
        consequence: stringField(value.consequence),
        trigger: stringField(value.trigger),
        plan: stringField(value.plan),
        issues: issues.map((issue) => issue.message),
        context: [],
    };
}

function parseDebtText(text, docPath) {
    const pathLabel = docPath || DEBT_PATH;
    let doc;
    try {
        doc = JSON.parse(String(text || ""));
    } catch (error) {
        return {
            entries: [],
            issues: [pathLabel + " JSON 解析失败：" + (error && error.message ? error.message : String(error))],
        };
    }
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
        return { entries: [], issues: [pathLabel + " 根必须是 JSON 对象"] };
    }
    if (!Array.isArray(doc.items)) {
        return { entries: [], issues: [pathLabel + " items 必须是数组"] };
    }
    const entries = doc.items.map((item, index) => toEntry(item, index, pathLabel));
    const issues = validateDebtDoc(doc).map((issue) => pathLabel + "#" + issue.pointer + " " + issue.message);
    return { entries: entries, issues: issues };
}

module.exports = {
    DEBT_PATH,
    KINDS,
    SEVERITIES,
    FIELD_DEFS,
    validateDebtDoc,
    parseDebtText,
};
