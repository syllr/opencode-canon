// Workspace-local AI summary cache. Summaries live under `.opencode/scaffold/summaries/`
// (never in the document or git) and are regenerated manually by the user.
// Staleness compares the document's filesystem modified time and size recorded at generation.

const SUMMARY_DIR = ".opencode/scaffold/summaries";

function pathFor(docPath) {
    const raw = String(docPath || "").replace(/^\.\//, "");
    const safe = encodeURIComponent(raw).replace(/%/g, "~");
    return SUMMARY_DIR + "/" + safe + ".json";
}

function buildPrompt(doc) {
    const text = String((doc && doc.text) || "");
    const clipped = text.length > 120000 ? text.slice(0, 120000) + "\n\n[内容过长，已截断]" : text;
    return [
        "你是文档摘要助手。请用中文为下面这篇 Markdown 文档生成简洁摘要。",
        "要求：3-6 条要点，使用 Markdown 列表；只基于文档内容，不猜测；不要调用工具，不要修改任何文件。",
        "",
        "文档标题：" + String((doc && doc.title) || ""),
        "文档类型：" + String((doc && doc.kind) || "文档"),
        "文档路径：" + String((doc && doc.path) || ""),
        "",
        "文档内容：",
        clipped,
    ].join("\n");
}

function extractText(json) {
    if (typeof json === "string") return json.trim();
    if (!json || typeof json !== "object") return "";
    if (json.data && typeof json.data === "object" && typeof json.data.text === "string") {
        return json.data.text.trim();
    }
    if (typeof json.text === "string") return json.text.trim();
    if (typeof json.data === "string") return json.data.trim();
    return "";
}

function isStale(record, doc) {
    if (!record) return true;
    const modified = Number((doc && doc.modified) || 0);
    const size = Number((doc && doc.size) || 0);
    return Number(record.sourceModified || 0) !== modified || Number(record.sourceSize || 0) !== size;
}

module.exports = {
    SUMMARY_DIR,
    pathFor,
    buildPrompt,
    extractText,
    isStale,
};
