// opencode-scaffold GUI plugin: Documents / Plans / Checks side panel for OpenCode Desktop.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const meta = require("./meta");
const docsCheck = require("./check");
const docSpecs = require("./doc-specs");
const docSchema = require("./doc-schema");
const docRender = require("./doc-render");
const summaryStore = require("./summary");
const codegraph = require("./codegraph");

const PANEL = "docs";
const TAB_DOCS = "docs";
const TAB_CONTRACTS = "contracts";
const TAB_PLANS = "plans";
const TAB_CHECKS = "checks";
const CONFIG_PATH = ".opencode/scaffold.json";

const TITLE_STYLE = Object.freeze({
    size: 13,
    weight: "medium",
    color: "text-strong",
    truncate: true,
    shrink: true,
});
const MUTED_STYLE = Object.freeze({ size: 11, color: "text-weak" });
const MONO_MUTED_STYLE = Object.freeze({ size: 11, color: "text-weak", mono: true, truncate: true, shrink: true });

function messageOf(error) {
    if (!error) return "未知错误";
    if (typeof error === "string") return error;
    return error.message || String(error);
}

function dirname(path) {
    const parts = String(path || "").replace(/\\/g, "/").split("/");
    parts.pop();
    return parts.join("/");
}

function normalizeRelative(baseDir, target) {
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

module.exports = plugin.defineWindow((ctx) => {
    const Sessions = ctx.GetService("Sessions");
    const Workspace = ctx.GetService("Workspace");
    const Layout = ctx.GetService("Layout");
    const Process = ctx.GetService("Process");
    const Store = ctx.GetService("Store");
    const I18n = ctx.GetService("I18n");
    const Theme = ctx.GetService("Theme");
    const Toast = ctx.GetService("Toast");
    const Links = ctx.GetService("Links");
    const Menu = ctx.GetService("Menu");
    const Server = ctx.GetService("Server");
    let Embeds = null;
    let Composer = null;
    try {
        Embeds = ctx.GetService("Embeds");
    } catch {
        Embeds = null;
    }
    try {
        Composer = ctx.GetService("Composer");
    } catch {
        Composer = null;
    }

    const changed = ctx.CreateSignal();
    const filter = ctx.CreateEditor("");
    let disposed = false;
    let refreshTimer = null;
    let checkTimer = null;
    let contractSyncTimer = null;
    let codegraphPollTimer = null;
    let checkGeneration = 0;

    const state = {
        tab: TAB_DOCS,
        directory: "",
        docs: [],
        docByPath: {},
        docsLoading: false,
        docsError: "",
        docsLoadedFor: null,
        plans: [],
        planByPath: {},
        plansLoading: false,
        plansError: "",
        plansLoadedFor: null,
        selectedDoc: null,
        docPreview: { docPath: null, docRef: null, embedId: null, loading: false, error: "", diagramAssets: {}, diagramMissing: [] },
        selectedPlan: null,
        selectedCheck: null,
        docsGraph: null,
        docTreeCollapsed: {},
        plansGraph: null,
        splitSize: 280,
        checkReport: null,
        checkLoading: false,
        checkError: "",
        checkRunning: false,
        summaryByPath: {},
        summaryLoaded: {},
        summaryReady: {},
        summaryDocRef: {},
        summaryBusy: {},
        summaryError: {},
        specCache: {},
        specLoading: {},
        checkPending: false,
        sessionId: "",
        pending: { query: "", docPath: "", planPath: "" },
        projectDir: "",
        projectStatus: "unknown",
        projectLoading: false,
        projectBusy: false,
        projectError: "",
        ruleMode: "full",
        relationFilter: {
            dependency: true,
            share: true,
            export: true,
            contract: true,
            link: false,
        },
        codegraphStatus: null,
        codegraphStatusLoading: false,
        codegraphStatusError: "",
        codegraphPollCount: 0,
        contractFilesKey: "",
        contractTreeEntries: {},
        contractTreeExpanded: {},
        contractTreeLoading: {},
        contractTreeError: {},
        contractSelectedPath: null,
        contractOutline: null,
        contractCollapsed: {},
        contractOutlineKey: "",
        contractLoading: false,
        contractError: "",
        contractSyncing: false,
        contractSyncedFor: null,
    };

    function fire() {
        if (!disposed) changed.Fire();
    }

    function previewableDoc(doc) {
        return !!(doc && doc.isJson && doc.json && docSchema.isType(doc.json.type));
    }

    function closeDocPreview() {
        const current = state.docPreview;
        if (current && current.embedId && Embeds && typeof Embeds.Close === "function") {
            try {
                Embeds.Close(current.embedId);
            } catch {
                // ignore
            }
        }
        state.docPreview = { docPath: null, docRef: null, embedId: null, loading: false, error: "", diagramAssets: {}, diagramMissing: [] };
    }

    async function loadContractCodeData(docJson) {
        const status = await readCodegraphStatusFor(state.directory);
        if (!status || status.status !== "ready" || !status.dbPath) return { ready: false, files: {} };
        const files = {};
        const paths = new Set();
        for (const component of docJson.components || []) {
            for (const side of ["inbound", "outbound"]) {
                for (const entry of component[side] || []) {
                    if (entry && entry.file) paths.add(entry.file);
                }
            }
        }
        for (const file of paths) {
            try {
                const nodes = await codegraph.queryFileNodes(Process, status.dbPath, file);
                const ids = nodes.map((node) => node.id).filter(Boolean);
                const calls = await codegraph.queryCallEdges(Process, status.dbPath, ids, 120);
                files[file] = { nodes: nodes, calls: calls };
            } catch {
                files[file] = { nodes: [], calls: [] };
            }
        }
        return { ready: true, files: files };
    }

    function handleEmbedMessage(embedId, payload) {
        if (!payload || typeof payload !== "object") return;
        if (payload.type === "doc-debug") return;
        handleDocQuote(embedId, payload);
    }

    function getComposerService() {
        let composer = Composer;
        try {
            composer = ctx.GetService("Composer") || composer;
        } catch {
            // fall back to the service captured at setup
        }
        return composer;
    }

    function handleDocQuote(embedId, payload) {
        if (!payload || payload.type !== "doc-quote") return;
        if (!state.docPreview || embedId !== state.docPreview.embedId) return;
        const doc = state.docPreview.docRef;
        const docPath = String(payload.docPath || (doc && doc.path) || "");
        const pointer = String(payload.pointer || "/");
        const source = String(payload.source || docPath + "#" + pointer);
        const text = String(payload.text || "").trim();
        if (!text) return;
        const composer = getComposerService();
        if (!composer || typeof composer.AttachQuote !== "function") {
            Toast.Info("当前没有可用的对话输入框，无法引用");
            return;
        }
        const label = meta.basename(docPath.replace(/#.*$/, "")) || docPath || "文档";
        try {
            composer.AttachQuote({ text: text, label: label, source: source, focus: true });
        } catch (error) {
            Toast.Info("引用失败：" + messageOf(error));
        }
    }

    if (Embeds && Embeds.Message && typeof Embeds.Message.Connect === "function") {
        Embeds.Message.Connect((embedId, payload) => handleEmbedMessage(embedId, payload));
    }

    async function ensureDocPreview(doc) {
        if (!previewableDoc(doc)) return;
        if (state.docPreview.docRef === doc && (state.docPreview.embedId || state.docPreview.loading)) return;
        closeDocPreview();
        state.docPreview = { docPath: doc.path, docRef: doc, embedId: null, loading: true, error: "", diagramAssets: {}, diagramMissing: [] };
        fire();
        if (!Embeds || typeof Embeds.CreateAsync !== "function" || (typeof Embeds.Available === "function" && !Embeds.Available())) {
            state.docPreview = { docPath: doc.path, docRef: doc, embedId: null, loading: false, error: "当前环境不支持内嵌文档预览（需要 embeds 能力）", diagramAssets: {}, diagramMissing: [] };
            fire();
            return;
        }
        try {
            const diagramAssets = {};
            const diagramMissing = [];
            const dir = dirname(doc.path);
            for (const diagram of doc.json.diagrams || []) {
                const rel = normalizeRelative(dir, diagram.src);
                if (!rel) {
                    diagramMissing.push(diagram.src);
                    continue;
                }
                let loaded = false;
                try {
                    const packed = await Workspace.ReadFileAsync(rel + ".svg.gz.b64");
                    if (packed && typeof packed.text === "string" && packed.text.trim()) {
                        diagramAssets[diagram.src] = { svgGzBase64: packed.text.replace(/\s+/g, "") };
                        loaded = true;
                    }
                } catch {
                    // no svg sidecar
                }
                if (!loaded) diagramMissing.push(diagram.src);
            }
            let codeData = null;
            if (doc.json.type === "contract") codeData = await loadContractCodeData(doc.json);
            const html = docRender.buildHtml(doc.json, {
                docPath: doc.path,
                codeData: codeData,
                diagramAssets: diagramAssets,
            });
            if (disposed || state.selectedDoc !== doc.path || state.docPreview.docRef !== doc) return;
            const embedId = await Embeds.CreateAsync({ html: html, title: doc.title });
            if (disposed || state.docPreview.docRef !== doc) {
                try {
                    Embeds.Close(embedId);
                } catch {
                    // ignore
                }
                return;
            }
            state.docPreview = {
                docPath: doc.path,
                docRef: doc,
                embedId: embedId,
                loading: false,
                error: "",
                diagramAssets: diagramAssets,
                diagramMissing: diagramMissing,
            };
            fire();
        } catch (error) {
            if (state.docPreview.docRef === doc) {
                state.docPreview = { docPath: doc.path, docRef: doc, embedId: null, loading: false, error: "渲染预览失败：" + messageOf(error), diagramAssets: {}, diagramMissing: [] };
                fire();
            }
        }
    }

    // ---- persisted check job ----------------------------------------------

    function checkStoreKey(directory) {
        return "check-report:" + encodeURIComponent(String(directory || ""));
    }

    function readPersistedReport(directory) {
        if (!Store || typeof Store.Value !== "function") return null;
        try {
            const value = Store.Value(checkStoreKey(directory), null).Get();
            if (value && typeof value === "object" && value.directory === directory && value.categories) return value;
        } catch {
            // store unavailable
        }
        return null;
    }

    function persistReport(report) {
        if (!Store || typeof Store.Value !== "function" || !report) return;
        try {
            const copy = Object.assign({}, report);
            delete copy.config;
            Store.Value(checkStoreKey(report.directory), null).Set(copy);
        } catch {
            // persistence is best effort
        }
    }

    function stopCheckTimer() {
        if (checkTimer != null) {
            try {
                task.cancel(checkTimer);
            } catch {
                // ignore
            }
            checkTimer = null;
        }
    }

    function stopCheckJob() {
        stopCheckTimer();
        checkGeneration += 1;
        state.checkRunning = false;
        state.checkPending = false;
        state.checkLoading = false;
    }

    function scheduleCheckTimer() {
        stopCheckTimer();
        if (disposed || state.projectStatus !== "enabled") return;
        checkTimer = task.delay(60, () => {
            checkTimer = null;
            requestCheck("timer");
        });
    }

    function requestCheck(reason) {
        if (disposed || state.projectStatus !== "enabled") return;
        const directory = state.projectDir || state.directory;
        if (!directory) return;
        if (state.checkRunning) {
            state.checkPending = true;
            return;
        }
        state.checkRunning = true;
        state.checkLoading = true;
        state.checkError = "";
        stopCheckTimer();
        const generation = ++checkGeneration;
        fire();
        task.spawn(
            (async function () {
                try {
                    const report = await docsCheck.checkWorkspace(Workspace, { Process, directory });
                    if (
                        disposed ||
                        generation !== checkGeneration ||
                        state.projectDir !== directory ||
                        state.projectStatus !== "enabled"
                    ) {
                        return;
                    }
                    state.checkReport = report;
                    state.checkError = "";
                    persistReport(report);
                } catch (error) {
                    if (
                        disposed ||
                        generation !== checkGeneration ||
                        state.projectDir !== directory ||
                        state.projectStatus !== "enabled"
                    ) {
                        return;
                    }
                    state.checkError = "文档检查失败：" + messageOf(error);
                } finally {
                    if (
                        !disposed &&
                        generation === checkGeneration &&
                        state.projectDir === directory &&
                        state.projectStatus === "enabled"
                    ) {
                        state.checkRunning = false;
                        state.checkLoading = false;
                        const again = state.checkPending;
                        state.checkPending = false;
                        fire();
                        if (again) requestCheck("pending");
                        else scheduleCheckTimer();
                    }
                }
            })(),
        );
    }

    function resetForDirectory(directory) {
        closeDocPreview();
        state.directory = directory;
        state.summaryByPath = {};
        state.summaryLoaded = {};
        state.summaryReady = {};
        state.summaryDocRef = {};
        state.summaryBusy = {};
        state.summaryError = {};
        state.specCache = {};
        state.specLoading = {};
        state.codegraphStatus = null;
        state.codegraphStatusError = "";
        state.codegraphPollCount = 0;
        state.contractFilesKey = "";
        state.contractTreeEntries = {};
        state.contractTreeExpanded = {};
        state.contractTreeLoading = {};
        state.contractTreeError = {};
        state.contractSelectedPath = null;
        state.contractOutline = null;
        state.contractCollapsed = {};
        state.contractOutlineKey = "";
        state.contractError = "";
        state.contractSyncing = false;
        state.contractSyncedFor = null;
        state.selectedDoc = null;
        state.selectedPlan = null;
        state.selectedCheck = null;
        state.docsGraph = null;
        state.docTreeCollapsed = {};
        state.plansGraph = null;
        state.docs = [];
        state.docByPath = {};
        state.docsLoading = false;
        state.docsError = "";
        state.docsLoadedFor = null;
        state.plans = [];
        state.planByPath = {};
        state.plansLoading = false;
        state.plansError = "";
        state.plansLoadedFor = null;
        state.pending = { query: "", docPath: "", planPath: "" };
    }

    // ---- project enable/disable -------------------------------------------

    async function readRuleMode() {
        try {
            const result = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'd="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"; if [ -f "$d/.scaffold-mode" ]; then cat "$d/.scaffold-mode"; else printf full; fi',
                ],
                timeout: 5,
            });
            if (!result || !result.ok) return "full";
            const value = String(result.stdout || "").trim().toLowerCase();
            if (value === "ultra") return "grill";
            return ["lite", "full", "grill", "off"].includes(value) ? value : "full";
        } catch {
            return "full";
        }
    }

    async function refreshRuleMode() {
        if (disposed) return;
        const mode = await readRuleMode();
        if (disposed || mode === state.ruleMode) return;
        state.ruleMode = mode;
        fire();
    }

    async function setRuleMode(mode) {
        if (!["lite", "full", "grill"].includes(mode) || state.projectBusy) return;
        state.projectBusy = true;
        state.projectError = "";
        fire();
        try {
            const result = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'd="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"; mkdir -p "$d" && printf "%s" "$1" > "$d/.scaffold-mode"',
                    "sh",
                    mode,
                ],
                timeout: 5,
            });
            if (!result || !result.ok) {
                throw new Error((result && (result.error || result.stderr)) || "写入规则档位失败");
            }
            state.ruleMode = mode;
            Toast.Info("规则强度：" + mode);
        } catch (error) {
            state.projectError = "设置规则强度失败：" + messageOf(error);
        } finally {
            state.projectBusy = false;
            fire();
        }
    }

    async function loadProjectState(directory, force) {
        const dir = String(directory || "");
        if (!dir) return;
        if (!force && state.projectDir === dir && state.projectStatus !== "unknown") return;
        state.projectDir = dir;
        state.projectStatus = "unknown";
        state.projectError = "";
        state.projectLoading = true;
        let status = "disabled";
        try {
            const result = await Workspace.ReadFileAsync(CONFIG_PATH);
            if (result && typeof result.text === "string") {
                try {
                    const parsed = JSON.parse(result.text);
                    status =
                        parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.enabled === true
                            ? "enabled"
                            : "disabled";
                } catch {
                    status = "disabled";
                }
            }
        } catch {
            status = "disabled";
        }
        if (disposed || state.projectDir !== dir) return;
        state.ruleMode = await readRuleMode();
        if (disposed || state.projectDir !== dir) return;
        state.projectStatus = status;
        state.projectLoading = false;
        if (status === "enabled") {
            const saved = readPersistedReport(dir);
            state.checkReport = saved;
            ensureLoaded(dir);
            requestCheck("load");
            if (state.tab === TAB_CONTRACTS && !state.codegraphStatus) startCodegraphLoad();
        } else {
            stopCheckJob();
            state.checkReport = null;
        }
        fire();
    }

    async function setProjectEnabled(enabled) {
        const directory = state.projectDir || state.directory;
        if (!directory || state.projectBusy) return;
        state.projectBusy = true;
        state.projectError = "";
        fire();
        try {
            let config = {};
            let existing = null;
            try {
                const result = await Workspace.ReadFileAsync(CONFIG_PATH);
                if (result && typeof result.text === "string") existing = result.text;
            } catch {
                existing = null;
            }
            if (existing !== null && existing.trim()) {
                let parsed;
                try {
                    parsed = JSON.parse(existing);
                } catch {
                    throw new Error(".opencode/scaffold.json 不是有效 JSON，请先修复");
                }
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
                    throw new Error(".opencode/scaffold.json 必须是 JSON 对象");
                }
                config = parsed;
            }
            config.enabled = !!enabled;
            const result = await Workspace.WriteFileAsync(
                CONFIG_PATH,
                JSON.stringify(config, null, 2) + "\n",
                { createDirs: true },
            );
            if (!result || !result.ok) {
                throw new Error((result && result.error) || "写入 .opencode/scaffold.json 失败");
            }
            if (disposed || state.projectDir !== directory) return;
            state.projectStatus = enabled ? "enabled" : "disabled";
            if (enabled) {
                state.checkReport = readPersistedReport(directory);
                ensureLoaded(directory);
                requestCheck("enable");
            } else {
                stopCheckJob();
                state.checkReport = null;
            }
        } catch (error) {
            state.projectError = messageOf(error);
        } finally {
            state.projectBusy = false;
            fire();
        }
    }

    function formatDate(ms) {
        if (!ms || typeof ms !== "number") return "";
        try {
            return I18n.Date(ms, "monthDayYear");
        } catch {
            return "";
        }
    }

    // ---- loading -----------------------------------------------------------

    function extractDocLinks(text, docPath) {
        const out = [];
        const seen = {};
        const source = String(text || "");
        const re = /\[[^\]]*\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;
        let match;
        while ((match = re.exec(source))) {
            const raw = match[1];
            if (!raw || /^(https?:|mailto:|tel:|data:|#)/i.test(raw)) continue;
            const clean = stripLinkSuffix(decodeUrlPath(raw));
            if (!clean || clean.startsWith("/") || /^[A-Za-z]:\//.test(clean)) continue;
            const rel = normalizeRelative(dirname(docPath), clean);
            if (!rel || seen[rel]) continue;
            seen[rel] = true;
            out.push(rel);
        }
        return out;
    }

    const GRAPH_NODE_W = 150;
    const GRAPH_NODE_H = 34;
    const GRAPH_GAP_X = 12;
    const GRAPH_PAD = 10;
    const GRAPH_LAYER_LABEL_H = 20;
    const GRAPH_LAYER_GAP = 24;
    const GRAPH_ROW_GAP = 10;

    const GRAPH_LAYERS = [
        { id: "meta", label: "规范" },
        { id: "l1", label: "L1 业务" },
        { id: "l2", label: "L2 架构与地图" },
        { id: "app", label: "应用" },
        { id: "module", label: "模块" },
        { id: "domain", label: "领域模型" },
        { id: "data", label: "数据模型" },
        { id: "other", label: "其他 / 缺失" },
    ];

    function splitTableRow(line) {
        const text = String(line || "").trim();
        if (!text.startsWith("|")) return [];
        return text
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map((cell) => cell.trim());
    }

    function isTableSeparator(cells) {
        return cells.length > 0 && cells.every((cell) => /^:?-{2,}:?$/.test(cell.replace(/\s/g, "")));
    }

    function sectionLines(text, keyword) {
        const lines = String(text || "").split(/\r?\n/);
        let level = 0;
        const out = [];
        for (const line of lines) {
            const heading = /^(#{1,6})\s+(.*)$/.exec(line);
            if (heading) {
                if (level > 0) {
                    if (heading[1].length <= level) break;
                } else if (heading[2].includes(keyword)) {
                    level = heading[1].length;
                    continue;
                }
            }
            if (level > 0) out.push(line);
        }
        return out;
    }

    function parseDomainMeta(input) {
        const labels = {};
        const categoryById = {};
        if (input && typeof input === "object") {
            for (const d of input.domains || []) {
                const id = d.key || String(d.name || "").replace(/[（(].*$/, "").trim();
                if (!id) continue;
                labels[id] = d.name || id;
                if (d.type) categoryById[id] = d.type;
            }
            return { labels: labels, categoryById: categoryById };
        }
        const text = String(input || "");
        Object.assign(labels, meta.parseDomainLabels(text));
        for (const line of text.split(/\r?\n/)) {
            const cells = splitTableRow(line);
            if (cells.length < 3) continue;
            const match = /^([^（(]+?)\s*[（(]([a-z0-9][a-z0-9-]*)[）)]$/.exec(cells[0]);
            if (!match) continue;
            const id = match[2];
            if (!labels[id]) labels[id] = match[1].trim();
            const category = cells[1].trim();
            if (/^(核心|支撑|通用)$/.test(category)) categoryById[id] = category;
        }
        return { labels: labels, categoryById: categoryById };
    }

    function resolveDomainId(token, domainMeta) {
        const key = String(token || "")
            .trim()
            .replace(/[（(].*$/, "")
            .trim();
        if (!key) return "";
        if (domainMeta.labels[key]) return key;
        for (const id of Object.keys(domainMeta.labels)) {
            if (domainMeta.labels[id] === key) return id;
        }
        const lower = key.toLowerCase();
        for (const id of Object.keys(domainMeta.labels)) {
            if (String(domainMeta.labels[id]).toLowerCase() === lower || id === lower) return id;
        }
        return "";
    }

    function parseDomainDependencies(input, domainMeta) {
        const out = [];
        if (input && typeof input === "object") {
            for (const dep of input.dependencies || []) {
                const fromId = dep.fromKey || resolveDomainId(dep.from, domainMeta);
                const toId = dep.toKey || resolveDomainId(dep.to, domainMeta);
                if (fromId && toId && fromId !== toId) out.push({ from: fromId, to: toId });
            }
            return out;
        }
        const text = String(input || "");
        const lines = sectionLines(text, "依赖关系");
        for (const line of lines) {
            const cells = splitTableRow(line);
            if (cells.length < 3 || isTableSeparator(cells) || cells[0] === "域") continue;
            const fromId = resolveDomainId(cells[0], domainMeta);
            const toId = resolveDomainId(cells[1], domainMeta);
            if (!fromId || !toId || fromId === toId) continue;
            const direction = cells[2] || "";
            if (direction.includes("双向")) {
                out.push({ from: fromId, to: toId });
                out.push({ from: toId, to: fromId });
            } else {
                out.push({ from: fromId, to: toId });
            }
        }
        return out;
    }

    function parseArchitectureModules(input, domainMeta) {
        const out = [];
        if (input && typeof input === "object") {
            for (const mod of input.modules || []) {
                const apps = mod.apps || [];
                const domainIds = [];
                for (const part of String(mod.domain || "").split(/[、,，]/)) {
                    const id = resolveDomainId(part, domainMeta);
                    if (id && !domainIds.includes(id)) domainIds.push(id);
                }
                if (!domainIds.length && mod.domain) {
                    const match = /[（(]([a-z0-9-]+)[）)]/.exec(mod.domain);
                    if (match) domainIds.push(match[1]);
                }
                for (const app of apps) out.push({ module: mod.name || mod.key, app: app, domains: domainIds.slice() });
                if (!apps.length) out.push({ module: mod.name || mod.key, app: "", domains: domainIds });
            }
            return out;
        }
        const text = String(input || "");
        const lines = sectionLines(text, "模块划分");
        for (const line of lines) {
            const cells = splitTableRow(line);
            if (cells.length < 3 || isTableSeparator(cells) || cells[0] === "模块") continue;
            const moduleName = cells[0].trim();
            const appName = cells[1].trim();
            if (!moduleName || !appName) continue;
            const domains = [];
            for (const part of String(cells[2] || "").split(/[、,，]/)) {
                const id = resolveDomainId(part, domainMeta);
                if (id && !domains.includes(id)) domains.push(id);
            }
            out.push({ module: moduleName, app: appName, domains: domains });
        }
        return out;
    }

    function parseModuleRelations(input, domainMeta) {
        const relationType = (raw) => {
            const value = String(raw || "").trim().toLowerCase();
            if (value === "依赖" || value === "dependency" || value === "depends") return "dependency";
            if (value === "share" || value === "共享" || value === "共享内核") return "share";
            if (value === "export" || value === "导出") return "export";
            if (value === "contract" || value === "契约") return "contract";
            return "";
        };
        if (input && typeof input === "object") {
            const rows = [];
            for (const row of input.moduleRelations || []) {
                const type = relationType(row.relation || row.type);
                if (!type) continue;
                const fromId = row.fromKey || resolveDomainId(row.from, domainMeta);
                const toId = row.toKey || resolveDomainId(row.to, domainMeta);
                if (!fromId || !toId || fromId === toId) continue;
                rows.push({ fromId: fromId, toId: toId, type: type, evidence: row.evidence || "" });
            }
            return { hasSection: true, rows: rows };
        }
        const text = String(input || "");
        const headingRe = /^#{1,6}\s+.*模块关系/;
        const hasSection = text.split(/\r?\n/).some((line) => headingRe.test(line));
        const rows = [];
        const lines = sectionLines(text, "模块关系");
        for (const line of lines) {
            const cells = splitTableRow(line);
            if (cells.length < 4 || isTableSeparator(cells) || cells[0] === "源") continue;
            const type = relationType(cells[1]);
            if (!type) continue;
            const fromId = resolveDomainId(cells[0], domainMeta);
            const toId = resolveDomainId(cells[2], domainMeta);
            if (!fromId || !toId || fromId === toId) continue;
            rows.push({ fromId: fromId, toId: toId, type: type, evidence: cells[3] || "" });
        }
        return { hasSection: hasSection, rows: rows };
    }

    function parseModuleList(text, domainMeta) {
        const rows = [];
        const lines = sectionLines(text, "模块清单");
        for (const line of lines) {
            const cells = splitTableRow(line);
            if (cells.length < 3 || isTableSeparator(cells) || cells[0] === "模块 id" || cells[0] === "模块") continue;
            const id = cells[0].trim();
            const name = (cells[1] || "").trim();
            if (!id || !name) continue;
            const domainCell = (cells[2] || "").trim();
            const domainId = resolveDomainId(domainCell, domainMeta) || (domainMeta.labels[id] ? id : "");
            const apps = String(cells[4] || "")
                .split(/[、,，/]/)
                .map((item) => item.trim())
                .filter(Boolean);
            rows.push({
                id: id,
                label: name,
                domainId: domainId,
                apps: apps,
                codeDir: (cells[3] || "").trim(),
            });
        }
        return rows;
    }

    function parseDataModelMap(input, domainMeta) {
        const modelToDomain = {};
        if (input && typeof input === "object") {
            for (const m of input.models || []) {
                const domainId = resolveDomainId(m.domain, domainMeta);
                if (domainId && m.model) modelToDomain[m.model] = domainId;
            }
            return modelToDomain;
        }
        const text = String(input || "");
        for (const line of text.split(/\r?\n/)) {
            const cells = splitTableRow(line);
            if (cells.length < 2 || isTableSeparator(cells) || cells[0] === "数据模型") continue;
            const domainId = resolveDomainId(cells[1], domainMeta);
            if (!domainId) continue;
            const model = cells[0].trim();
            if (model) modelToDomain[model] = domainId;
        }
        return modelToDomain;
    }

    function parseDataModelRelations(input, domainMeta, modelToDomain) {
        const rows = [];
        if (input && typeof input === "object") {
            for (const rel of input.relations || []) {
                const fromId = rel.fromKey || modelToDomain[rel.from] || resolveDomainId(rel.from, domainMeta);
                const toId = rel.toKey || modelToDomain[rel.to] || resolveDomainId(rel.to, domainMeta);
                if (fromId && toId && fromId !== toId) rows.push({ fromId: fromId, toId: toId, evidence: rel.evidence || "" });
            }
            return rows;
        }
        const text = String(input || "");
        const lines = sectionLines(text, "数据模型关系");
        function resolveEndpoint(token) {
            const raw = String(token || "").trim();
            if (!raw) return "";
            const direct = resolveDomainId(raw, domainMeta);
            if (direct) return direct;
            const base = raw.replace(/[（(].*$/, "").trim();
            if (modelToDomain[raw]) return modelToDomain[raw];
            if (modelToDomain[base]) return modelToDomain[base];
            return "";
        }
        for (const line of lines) {
            const cells = splitTableRow(line);
            if (cells.length < 4 || isTableSeparator(cells) || cells[0] === "源" || cells[0] === "源模型") continue;
            const relationRaw = cells[1].trim().toLowerCase();
            if (!["依赖", "引用", "dependency", "reference", "depends"].includes(relationRaw)) continue;
            const fromId = resolveEndpoint(cells[0]);
            const toId = resolveEndpoint(cells[2]);
            if (!fromId || !toId || fromId === toId) continue;
            rows.push({ fromId: fromId, toId: toId, evidence: cells[3] || "" });
        }
        return rows;
    }

    function layoutTopology(nodeDefs, edgeDefs, layerDefs) {
        const layers = layerDefs && layerDefs.length ? layerDefs : GRAPH_LAYERS;
        const byLayer = {};
        for (const layer of layers) byLayer[layer.id] = [];
        for (const node of nodeDefs) {
            const layerId = node.layer || "other";
            if (!byLayer[layerId]) byLayer[layerId] = [];
            byLayer[layerId].push(node);
        }
        const specs = [];
        let maxCols = 1;
        for (const layer of layers) {
            const defs = byLayer[layer.id] || [];
            if (defs.length === 0) continue;
            let nextCol = 0;
            let maxCol = 0;
            let maxRow = 0;
            const assigned = defs.map((def) => {
                let col;
                if (typeof def.col === "number") {
                    col = def.col;
                    nextCol = Math.max(nextCol, Math.floor(col) + 1);
                } else {
                    col = nextCol++;
                }
                const row = typeof def.row === "number" ? def.row : 0;
                if (col > maxCol) maxCol = col;
                if (row > maxRow) maxRow = row;
                return Object.assign({}, def, { _col: col, _row: row });
            });
            const colCount = Math.max(1, Math.floor(maxCol) + 1);
            specs.push({ layer: layer, assigned: assigned, colCount: colCount, rows: maxRow + 1 });
            if (colCount > maxCols) maxCols = colCount;
        }
        const nodes = [];
        const positionedLayers = [];
        let y = GRAPH_PAD;
        for (const spec of specs) {
            const sharedGrid = spec.layer.id === "domain" || spec.layer.id === "data";
            const offsetCol = sharedGrid ? 0 : (maxCols - spec.colCount) / 2;
            const rowY = y + GRAPH_LAYER_LABEL_H;
            for (const def of spec.assigned) {
                nodes.push(
                    Object.assign({}, def, {
                        x: GRAPH_PAD + (offsetCol + def._col) * (GRAPH_NODE_W + GRAPH_GAP_X),
                        y: rowY + def._row * (GRAPH_NODE_H + GRAPH_ROW_GAP),
                    }),
                );
            }
            positionedLayers.push({
                id: spec.layer.id,
                label: spec.layer.label,
                y: y,
                rowY: rowY,
            });
            const layerHeight = spec.rows * GRAPH_NODE_H + (spec.rows - 1) * GRAPH_ROW_GAP;
            y = rowY + layerHeight + GRAPH_LAYER_GAP;
        }
        const neighbors = {};
        for (const node of nodes) neighbors[node.id] = [];
        const seenEdges = {};
        const edges = [];
        for (const edge of edgeDefs) {
            const key = edge.from + "\u0000" + edge.to + "\u0000" + edge.type;
            if (seenEdges[key]) continue;
            seenEdges[key] = true;
            edges.push(edge);
            if (neighbors[edge.from] && !neighbors[edge.from].includes(edge.to)) neighbors[edge.from].push(edge.to);
            if (neighbors[edge.to] && !neighbors[edge.to].includes(edge.from)) neighbors[edge.to].push(edge.from);
        }
        const width = nodes.length ? GRAPH_PAD * 2 + maxCols * GRAPH_NODE_W + (maxCols - 1) * GRAPH_GAP_X : 200;
        const height = nodes.length ? y - GRAPH_LAYER_GAP + GRAPH_PAD : 80;
        return {
            nodes: nodes,
            edges: edges,
            layers: positionedLayers,
            neighbors: neighbors,
            nodeW: GRAPH_NODE_W,
            nodeH: GRAPH_NODE_H,
            width: width,
            height: height,
            byId: nodes.reduce((acc, node) => {
                acc[node.id] = node;
                return acc;
            }, {}),
        };
    }

    function docLayer(path) {
        const p = String(path || "");
        if (p === "docs/AGENTS.md" || p === "docs/AGENTS.md") return "meta";
        if (p === "docs/L1/BUSINESS.md" || p === "docs/L1/BUSINESS.json" || p === "docs/L1/CAPABILITY.json" || p.startsWith("docs/L1/roles/")) return "l1";
        if (
            p === "docs/L2/ARCHITECTURE.md" ||
            p === "docs/L2/ARCHITECTURE.json" ||
            p === "docs/L2/CONSTRAINTS.json" ||
            p === "docs/L2/CONTRACT.json" ||
            p === "docs/L2/DOMAIN-MAP.md" ||
            p === "docs/L2/DOMAIN-MAP.json" ||
            p === "docs/L2/DATA-MODEL-MAP.md" ||
            p === "docs/L2/DATA-MODEL-MAP.json"
        ) {
            return "l2";
        }
        if (/^docs\/L2\/[^/]+\/DOMAIN\.(?:md|json)$/.test(p)) return "domain";
        if (/^docs\/L2\/[^/]+\/DATA-MODEL\.(?:md|json)$/.test(p)) return "data";
        return "other";
    }

    function buildDocsGraph() {
        const domainMapDoc = state.docByPath["docs/L2/DOMAIN-MAP.json"] || state.docByPath["docs/L2/DOMAIN-MAP.md"];
        const domainMapInput = domainMapDoc ? (domainMapDoc.json || domainMapDoc.text || "") : "";
        const dataModelMapDoc = state.docByPath["docs/L2/DATA-MODEL-MAP.json"] || state.docByPath["docs/L2/DATA-MODEL-MAP.md"];
        const dataModelMapInput = dataModelMapDoc ? (dataModelMapDoc.json || dataModelMapDoc.text || "") : "";
        const architectureDoc = state.docByPath["docs/L2/ARCHITECTURE.json"] || state.docByPath["docs/L2/ARCHITECTURE.md"];
        const domainMeta = parseDomainMeta(domainMapInput);
        const moduleRelations = parseModuleRelations(domainMapInput, domainMeta);
        const moduleList = typeof domainMapInput === "string" ? parseModuleList(domainMapInput, domainMeta) : [];
        const modelToDomain = parseDataModelMap(dataModelMapInput, domainMeta);
        const dataModelRelations = parseDataModelRelations(dataModelMapInput, domainMeta, modelToDomain);

        const categoryRank = { 核心: 0, 支撑: 1, 通用: 2 };
        const domainDocs = state.docs
            .filter((doc) => /^docs\/L2\/[^/]+\/DOMAIN\.(?:md|json)$/.test(doc.path))
            .slice()
            .sort((a, b) => {
                const rankA = categoryRank[domainMeta.categoryById[a.domain]] ?? 9;
                const rankB = categoryRank[domainMeta.categoryById[b.domain]] ?? 9;
                if (rankA !== rankB) return rankA - rankB;
                return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
            });
        const domainCol = {};
        domainDocs.forEach((doc, index) => {
            domainCol[doc.domain] = index;
        });
        let nextDataCol = domainDocs.length;
        const dataColByDomain = {};

        const nodes = state.docs.map((doc) => {
            const layer = docLayer(doc.path);
            const node = {
                id: doc.path,
                path: doc.path,
                label: doc.title,
                kind: doc.kind,
                layer: layer,
                missing: false,
            };
            if (layer === "domain" && doc.domain in domainCol) node.col = domainCol[doc.domain];
            if (layer === "data") {
                if (doc.domain in domainCol) {
                    node.col = domainCol[doc.domain];
                } else {
                    if (!(doc.domain in dataColByDomain)) dataColByDomain[doc.domain] = nextDataCol++;
                    node.col = dataColByDomain[doc.domain];
                }
            }
            return node;
        });

        const edges = [];
        function addEdge(from, to, type) {
            if (!from || !to || from === to) return;
            edges.push({ from: from, to: to, type: type });
        }

        // Default-hidden markdown links between existing docs.
        for (const doc of state.docs) {
            for (const target of doc.linksOut || []) {
                if (state.docByPath[target]) addEdge(doc.path, target, "link");
            }
        }

        const domainExt = state.docByPath["docs/L2/" + (domainDocs[0] ? domainDocs[0].domain : "") + "/DOMAIN.json"] ? ".json" : ".md";
        const dataExt = state.docByPath["docs/L2/" + (domainDocs[0] ? domainDocs[0].domain : "") + "/DATA-MODEL.json"] ? ".json" : ".md";

        // Domain -> same-domain data model vertical hierarchy.
        for (const doc of state.docs) {
            if (!/^docs\/L2\/[^/]+\/DATA-MODEL\.(?:md|json)$/.test(doc.path)) continue;
            const domainDocPath = doc.path.replace(/DATA-MODEL\.(md|json)$/, "DOMAIN.$1");
            if (state.docByPath[domainDocPath]) addEdge(domainDocPath, doc.path, "hierarchy");
        }

        // Same-layer domain dependencies from DOMAIN-MAP 依赖关系.
        if (domainMapDoc) {
            for (const dep of parseDomainDependencies(domainMapInput, domainMeta)) {
                const from = "docs/L2/" + dep.from + "/DOMAIN" + domainExt;
                const to = "docs/L2/" + dep.to + "/DOMAIN" + domainExt;
                if (state.docByPath[from] && state.docByPath[to]) addEdge(from, to, "dependency");
            }
        }

        // Same-layer data model relations from DATA-MODEL-MAP 数据模型关系.
        if (dataModelMapDoc) {
            for (const rel of dataModelRelations) {
                const from = "docs/L2/" + rel.fromId + "/DATA-MODEL" + dataExt;
                const to = "docs/L2/" + rel.toId + "/DATA-MODEL" + dataExt;
                if (state.docByPath[from] && state.docByPath[to]) addEdge(from, to, "dependency");
            }
        }

        // Canonical modules: DOMAIN-MAP 模块清单 if present, else one module per business domain.
        const architectureModules = architectureDoc
            ? parseArchitectureModules(architectureDoc.json || architectureDoc.text || "", domainMeta)
            : [];
        const appsByDomain = {};
        const appSet = {};
        for (const entry of architectureModules) {
            appSet[entry.app] = true;
            for (const domainId of entry.domains) {
                if (!appsByDomain[domainId]) appsByDomain[domainId] = [];
                if (!appsByDomain[domainId].includes(entry.app)) appsByDomain[domainId].push(entry.app);
            }
        }
        let canonicalModules;
        if (moduleList.length > 0) {
            canonicalModules = moduleList.map((item) => ({
                id: item.id,
                label: item.label,
                domainId: item.domainId,
                apps: item.apps.slice(),
            }));
            for (const item of canonicalModules) {
                for (const app of item.apps) appSet[app] = true;
            }
        } else {
            canonicalModules = domainDocs.map((doc) => ({
                id: doc.domain,
                label: domainMeta.labels[doc.domain] || doc.title,
                domainId: doc.domain,
                apps: (appsByDomain[doc.domain] || []).slice(),
            }));
        }
        const moduleByDomain = {};
        const moduleById = {};
        const moduleNodes = [];
        const moduleCols = {};
        for (const item of canonicalModules) {
            if (item.domainId in moduleCols) continue;
            let col;
            if (item.domainId && item.domainId in domainCol) col = domainCol[item.domainId];
            else col = nextDataCol++;
            moduleCols[item.domainId || item.id] = col;
            const moduleNodeId = "module:" + item.id;
            moduleById[item.id] = moduleNodeId;
            if (item.domainId) moduleByDomain[item.domainId] = moduleNodeId;
            moduleNodes.push({
                id: moduleNodeId,
                path: "",
                label: item.label,
                kind: "模块",
                layer: "module",
                missing: false,
                col: col,
                row: 0,
                apps: item.apps,
                domainId: item.domainId,
            });
        }
        const appNames = Object.keys(appSet);
        const appNodes = appNames.map((app, index) => ({
            id: "app:" + app,
            path: "",
            label: app,
            kind: "应用",
            layer: "app",
            missing: false,
            col: index,
            row: 0,
            apps: [],
        }));
        for (const node of appNodes) nodes.push(node);
        for (const node of moduleNodes) {
            nodes.push(node);
            for (const app of node.apps || []) addEdge("app:" + app, node.id, "hierarchy");
            const docPath = node.domainId ? "docs/L2/" + node.domainId + "/DOMAIN" + domainExt : "";
            if (docPath && state.docByPath[docPath]) addEdge(node.id, docPath, "hierarchy");
        }

        // Same-layer module relations from DOMAIN-MAP 模块关系表.
        for (const row of moduleRelations.rows) {
            const from = moduleByDomain[row.fromId] || moduleById[row.fromId];
            const to = moduleByDomain[row.toId] || moduleById[row.toId];
            if (from && to && from !== to) addEdge(from, to, row.type);
        }

        const graph = layoutTopology(nodes, edges, GRAPH_LAYERS);
        graph.relationsInitialized = moduleRelations.rows.length > 0;
        graph.moduleRelationRows = moduleRelations.rows.length;
        return graph;
    }

    function buildPlansGraph() {
        const planEdges = [];
        const indegree = {};
        for (const plan of state.plans) indegree[plan.path] = 0;
        for (const plan of state.plans) {
            for (const target of plan.linksOut || []) {
                if (target !== plan.path && state.planByPath[target]) {
                    planEdges.push({ from: plan.path, to: target, type: "link" });
                    indegree[target] = (indegree[target] || 0) + 1;
                }
            }
        }
        const depth = {};
        const queue = [];
        for (const plan of state.plans) {
            if (!indegree[plan.path]) {
                depth[plan.path] = 0;
                queue.push(plan.path);
            }
        }
        const remaining = Object.assign({}, indegree);
        while (queue.length) {
            const current = queue.shift();
            for (const edge of planEdges) {
                if (edge.from !== current) continue;
                remaining[edge.to] = (remaining[edge.to] || 0) - 1;
                const nextDepth = (depth[current] || 0) + 1;
                if (!(edge.to in depth) || nextDepth > depth[edge.to]) depth[edge.to] = nextDepth;
                if (remaining[edge.to] <= 0) queue.push(edge.to);
            }
        }
        for (const plan of state.plans) {
            if (!(plan.path in depth)) depth[plan.path] = 0;
        }
        const maxDepth = state.plans.reduce((max, plan) => Math.max(max, depth[plan.path] || 0), 0);
        const layerDefs = [];
        for (let d = 0; d <= maxDepth; d++) {
            layerDefs.push({ id: "depth-" + d, label: d === 0 ? "计划" : "子计划（" + d + " 层）" });
        }
        layerDefs.push({ id: "missing", label: "缺失目标" });

        const nodes = state.plans.map((plan) => ({
            id: plan.path,
            path: plan.path,
            label: plan.title,
            kind: plan.kind,
            layer: "depth-" + (depth[plan.path] || 0),
            missing: false,
        }));
        const seenMissing = {};
        const edges = planEdges.slice();
        for (const plan of state.plans) {
            for (const target of plan.missingLinks || []) {
                const id = "missing:" + target;
                if (!seenMissing[id]) {
                    seenMissing[id] = true;
                    nodes.push({
                        id: id,
                        path: target,
                        label: meta.basename(target),
                        kind: "缺失",
                        layer: "missing",
                        missing: true,
                    });
                }
                edges.push({ from: plan.path, to: id, type: "missing" });
            }
        }
        return layoutTopology(nodes, edges, layerDefs);
    }

    async function pathExists(path) {
        const target = String(path || "").replace(/\\/g, "/");
        if (!target) return false;
        try {
            if (target.startsWith("/") && typeof Process.RunAsync === "function") {
                const result = await Process.RunAsync({
                    program: "sh",
                    args: ["-c", 'test -e "$1"', "sh", target],
                    timeout: 6,
                });
                return !!(result && result.ok);
            }
            const result = await Workspace.StatAsync(target);
            return !!(result && result.exists);
        } catch {
            return false;
        }
    }

    async function runDocsLoad(directory) {
        try {
            const rootEntries = await Workspace.ListDirAsync();
            const entries = [];
            const seen = {};

            function add(entry) {
                const path = String(entry.path || "").replace(/\\/g, "/");
                if (!path || seen[path]) return;
                if (path.includes("/assets/") || path.startsWith(".scratch/")) return;
                if (!path.endsWith(".md") && !path.endsWith(".json") && !path.endsWith(".html")) return;
                seen[path] = true;
                entries.push({ path, modified: entry.modified || 0, size: entry.size || 0 });
            }

            for (const entry of rootEntries) {
                if (entry.isDir) continue;
                if (entry.path === "GLOSSARY.md" || entry.path === "GLOSSARY-MAP.md" || entry.path === "GLOSSARY.json") add(entry);
            }

            const docsDir = rootEntries.find((entry) => entry.isDir && entry.path === "docs");
            if (docsDir) {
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
                        } else {
                            add(child);
                        }
                    }
                }
                await walk("docs");
            }

            const raw = [];
            for (const entry of entries) {
                let text = "";
                try {
                    const result = await Workspace.ReadFileAsync(entry.path);
                    if (result && typeof result.text === "string") text = result.text;
                } catch {
                    text = "";
                }
                raw.push({ entry, text });
            }

            const domainMap = raw.find((item) => item.entry.path === "docs/L2/DOMAIN-MAP.md");
            const labels = meta.parseDomainLabels(domainMap ? domainMap.text : "");

            const docs = [];
            for (const item of raw) {
                const path = item.entry.path;
                const isHtml = path.endsWith(".html");
                const isJson = path.endsWith(".json");
                let json = null;
                let jsonIssues = [];
                if (isJson) {
                    const parsedJson = docSchema.parseDocText(item.text);
                    json = parsedJson.value;
                    jsonIssues = parsedJson.issues || [];
                }
                const parsed = isHtml || isJson
                    ? { data: {}, body: item.text, lines: 0 }
                    : meta.parseFrontmatter(item.text);
                const info = meta.classify(path);
                const body = parsed.body || item.text;
                const title =
                    json && typeof json.title === "string" && json.title.trim()
                        ? json.title.trim()
                        : meta.deriveTitle(path, body, parsed.data, labels);
                const todosList = isHtml || isJson ? [] : meta.extractTodos(body);
                const linksOut = isHtml || isJson ? [] : extractDocLinks(body, path);
                docs.push({
                    id: path,
                    path,
                    absolute: false,
                    isHtml,
                    isJson,
                    json,
                    jsonIssues,
                    title,
                    kind: json && docSchema.typeInfo(json.type) ? docSchema.typeInfo(json.type).label : info.kind,
                    order: info.order,
                    domain: info.domain || "",
                    text: item.text,
                    modified: item.entry.modified || 0,
                    size: item.entry.size || 0,
                    lines: item.text ? item.text.split(/\r?\n/).length : 0,
                    chars: item.text ? item.text.length : 0,
                    frontmatter: parsed.data || {},
                    headings: isHtml || isJson ? [] : meta.extractHeadings(body),
                    todos: { done: todosList.filter((todo) => todo.done).length, total: todosList.length },
                    todosList,
                    linksOut,
                    backlinks: [],
                });
            }

            docs.sort((a, b) => {
                if (a.order !== b.order) return a.order - b.order;
                return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
            });

            const byPath = {};
            for (const doc of docs) byPath[doc.path] = doc;
            const incoming = {};
            for (const doc of docs) {
                for (const target of doc.linksOut || []) {
                    if (!byPath[target]) continue;
                    if (!incoming[target]) incoming[target] = [];
                    if (!incoming[target].includes(doc.path)) incoming[target].push(doc.path);
                }
            }
            for (const doc of docs) doc.backlinks = incoming[doc.path] || [];

            const missingChecked = {};
            for (const doc of docs) {
                const missing = [];
                for (const target of doc.linksOut || []) {
                    if (byPath[target]) continue;
                    if (!(target in missingChecked)) missingChecked[target] = await pathExists(target);
                    if (!missingChecked[target] && !missing.includes(target)) missing.push(target);
                }
                doc.missingLinks = missing;
            }

            if (state.directory !== directory) return;
            state.docs = docs;
            state.docByPath = byPath;
            state.docsGraph = null;
            state.docsError = "";
            state.docsLoadedFor = directory;
        } catch (error) {
            if (state.directory !== directory) return;
            state.docsError = "加载文档失败：" + messageOf(error);
            state.docsLoadedFor = directory;
        } finally {
            if (state.directory === directory) {
                state.docsLoading = false;
                tryPending();
                fire();
            }
        }
    }

    async function readExternalPlan(absPath) {
        const result = await Process.RunAsync({ program: "cat", args: [absPath], timeout: 8 });
        if (!result || !result.ok) return "";
        return result.stdout || "";
    }

    async function runPlansLoad(directory) {
        const plans = [];
        let externalError = "";

        try {
            const listed = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'for f in "$HOME"/.opencode/plan/*.md; do [ -f "$f" ] || continue; m=$(stat -f %m "$f" 2>/dev/null || stat -c %Y "$f" 2>/dev/null || echo 0); printf "%s\\t%s\\n" "$m" "$f"; done | sort -rn',
                ],
                timeout: 8,
            });
            if (listed && listed.ok) {
                const lines = String(listed.stdout || "").split(/\r?\n/);
                for (const line of lines) {
                    if (!line.trim()) continue;
                    const tab = line.indexOf("\t");
                    if (tab <= 0) continue;
                    const mtime = Number(line.slice(0, tab)) * 1000;
                    const absPath = line.slice(tab + 1).trim();
                    if (!absPath) continue;
                    let text = "";
                    try {
                        text = await readExternalPlan(absPath);
                    } catch (error) {
                        externalError = messageOf(error);
                        continue;
                    }
                    const parsed = meta.parseFrontmatter(text);
                    const body = parsed.body || text;
                    const title = meta.deriveTitle(absPath, body, parsed.data, {});
                    const todosList = meta.extractTodos(body);
                    plans.push({
                        id: absPath,
                        path: absPath,
                        absolute: true,
                        isHtml: false,
                        title,
                        kind: "Plan",
                        order: 0,
                        text,
                        modified: mtime || 0,
                        size: text.length,
                        lines: text ? text.split(/\r?\n/).length : 0,
                        chars: text.length,
                        frontmatter: parsed.data || {},
                        headings: meta.extractHeadings(body),
                        todos: { done: todosList.filter((todo) => todo.done).length, total: todosList.length },
                        todosList,
                        linksOut: extractDocLinks(body, absPath),
                    });
                }
            } else if (listed && !listed.ok) {
                externalError = (listed.error || listed.stderr || "无法列出计划目录").toString().trim();
            }
        } catch (error) {
            externalError = messageOf(error);
        }

        // Workspace scratch docs share the plan view; they live inside the workspace.
        try {
            const scratchDir = await Workspace.StatAsync(".scratch");
            if (scratchDir && scratchDir.exists && scratchDir.isDir) {
                async function walkScratch(dir) {
                    let children;
                    try {
                        children = await Workspace.ListDirAsync(dir);
                    } catch {
                        return;
                    }
                    for (const child of children) {
                        if (child.isDir) {
                            if (child.name === "node_modules" || child.name === ".git" || String(child.name || "").startsWith(".")) continue;
                            await walkScratch(child.path);
                        } else if (String(child.path || "").endsWith(".md")) {
                            let text = "";
                            try {
                                const result = await Workspace.ReadFileAsync(child.path);
                                if (result && typeof result.text === "string") text = result.text;
                            } catch {
                                text = "";
                            }
                            const parsed = meta.parseFrontmatter(text);
                            const body = parsed.body || text;
                            const todosList = meta.extractTodos(body);
                            plans.push({
                                id: child.path,
                                path: child.path,
                                absolute: false,
                                isHtml: false,
                                title: meta.deriveTitle(child.path, body, parsed.data, {}),
                                kind: "草稿",
                                order: 1,
                                text,
                                modified: child.modified || 0,
                                size: child.size || 0,
                                lines: text ? text.split(/\r?\n/).length : 0,
                                chars: text.length,
                                frontmatter: parsed.data || {},
                                headings: meta.extractHeadings(body),
                                todos: { done: todosList.filter((todo) => todo.done).length, total: todosList.length },
                                todosList,
                                linksOut: extractDocLinks(body, child.path),
                            });
                        }
                    }
                }
                await walkScratch(".scratch");
            }
        } catch {
            // no .scratch in this workspace
        }

        plans.sort((a, b) => (b.modified || 0) - (a.modified || 0));

        const byPath = {};
        for (const plan of plans) byPath[plan.path] = plan;
        const missingChecked = {};
        for (const plan of plans) {
            const missing = [];
            for (const target of plan.linksOut || []) {
                if (byPath[target]) continue;
                if (!(target in missingChecked)) missingChecked[target] = await pathExists(target);
                if (!missingChecked[target] && !missing.includes(target)) missing.push(target);
            }
            plan.missingLinks = missing;
        }

        if (state.directory !== directory) return;
        state.plans = plans;
        state.planByPath = byPath;
        state.plansGraph = buildPlansGraph();
        state.plansError = externalError
            ? "读取 ~/.opencode/plan 失败：" + externalError + "（需要插件 capabilities 中的 process）"
            : "";
        state.plansLoadedFor = directory;
        state.plansLoading = false;
        tryPending();
        fire();
    }

    function ensureLoaded(directory) {
        const dir = String(directory || "");
        if (!dir || state.projectStatus !== "enabled") return;
        if (state.directory !== dir) resetForDirectory(dir);

        if (state.docsLoadedFor !== dir && !state.docsLoading) {
            state.docsLoading = true;
            state.docsError = "";
            task.spawn(runDocsLoad(dir));
        }
        if (state.plansLoadedFor !== dir && !state.plansLoading) {
            state.plansLoading = true;
            state.plansError = "";
            task.spawn(runPlansLoad(dir));
        }
    }

    function refreshAll() {
        if (!state.directory || state.projectStatus !== "enabled") return;
        state.summaryByPath = {};
        state.summaryLoaded = {};
        state.summaryReady = {};
        state.summaryDocRef = {};
        state.summaryError = {};
        state.specCache = {};
        state.specLoading = {};
        state.docsLoadedFor = null;
        state.plansLoadedFor = null;
        state.docsLoading = false;
        state.plansLoading = false;
        ensureLoaded(state.directory);
        requestCheck("manual");
        if (state.tab === TAB_CONTRACTS) {
            if (state.codegraphStatus && state.codegraphStatus.status === "ready") task.spawn(runCodegraphSync());
            else startCodegraphLoad();
        }
        fire();
    }

    // ---- selection and opening --------------------------------------------

    function tryPending() {
        if (state.pending.docPath && state.docsLoadedFor === state.directory) {
            const wanted = String(state.pending.docPath).replace(/\\/g, "/").replace(/^\.\//, "");
            let found = state.docByPath[wanted];
            if (!found) {
                found = state.docs.find(
                    (doc) => doc.path === wanted || doc.path.endsWith("/" + wanted),
                );
            }
            if (found) {
                state.tab = TAB_DOCS;
                openFileInTab(found.path, state.sessionId);
            }
            state.pending.docPath = "";
        }
        if (state.pending.planPath && state.plansLoadedFor === state.directory) {
            const wanted = state.pending.planPath;
            const baseName = wanted.replace(/^~/, "").split("/").filter(Boolean).pop() || wanted;
            let found = state.planByPath[wanted];
            if (!found) {
                found = state.plans.find(
                    (plan) =>
                        plan.path === wanted ||
                        plan.path.endsWith("/" + wanted) ||
                        plan.path.endsWith("/" + baseName) ||
                        plan.title === wanted,
                );
            }
            if (found) {
                state.tab = TAB_PLANS;
                openFileInTab(found.path, state.sessionId);
            }
            state.pending.planPath = "";
        }
        if (state.pending.query) {
            const query = String(state.pending.query).trim();
            if (!query) {
                state.pending.query = "";
                return;
            }
            const needle = query.toLowerCase();
            if (state.docsLoadedFor === state.directory) {
                let found = state.docByPath[query];
                if (!found) {
                    found = state.docs.find(
                        (doc) =>
                            doc.path.toLowerCase() === needle ||
                            doc.path.toLowerCase().endsWith("/" + needle) ||
                            doc.title.toLowerCase().includes(needle),
                    );
                }
                if (found) {
                    state.tab = TAB_DOCS;
                    openFileInTab(found.path, state.sessionId);
                    state.pending.query = "";
                    return;
                }
            }
            if (state.plansLoadedFor === state.directory) {
                const found = state.plans.find(
                    (plan) =>
                        plan.path === query ||
                        plan.path.toLowerCase().endsWith("/" + needle) ||
                        plan.title.toLowerCase().includes(needle),
                );
                if (found) {
                    state.tab = TAB_PLANS;
                    openFileInTab(found.path, state.sessionId);
                    state.pending.query = "";
                    return;
                }
            }
            if (state.docsLoadedFor === state.directory && state.plansLoadedFor === state.directory) {
                Toast.Info("未找到匹配的文档或计划：" + query);
                state.pending.query = "";
            }
        }
    }

    function openPanel(target) {
        const request = target || {};
        const session = request.sessionId ? Sessions.Get(request.sessionId) : Sessions.Routed();
        if (!session) {
            Toast.Info("请先打开一个会话");
            return;
        }
        state.sessionId = session.id;
        Layout.OpenPanel(PANEL, { sessionId: session.id });
        if (state.projectDir !== session.directory) {
            task.spawn(loadProjectState(session.directory));
        } else if (state.projectStatus === "enabled") {
            ensureLoaded(session.directory);
        }
        state.pending.query = "";
        state.pending.docPath = "";
        state.pending.planPath = "";
        if (request.docPath) state.pending.docPath = request.docPath;
        if (request.planPath) state.pending.planPath = request.planPath;
        if (request.query) state.pending.query = request.query;
        tryPending();
        fire();
    }

    function resolveOpenTarget(raw, session) {
        const decoded = stripLinkSuffix(decodeUrlPath(raw));
        if (!decoded) return null;
        const clean = decoded.replace(/\\/g, "/");

        if (clean.includes("/.opencode/plan/") || clean.startsWith("~/.opencode/plan/") || clean.startsWith(".opencode/plan/")) {
            const normalized = clean.startsWith("~") ? clean : clean;
            return { planPath: normalized };
        }
        if (clean.startsWith("/") || /^[A-Za-z]:\//.test(clean)) {
            if (session && session.directory && Workspace && typeof Workspace.Relative === "function") {
                const rel = Workspace.Relative(clean, session.directory);
                if (rel) return { docPath: rel };
            }
            return { planPath: clean };
        }
        const rel = clean.replace(/^\.\//, "");
        if (rel.startsWith("docs/") || rel === "GLOSSARY.md" || rel === "GLOSSARY-MAP.md") {
            return { docPath: rel };
        }
        if (rel.startsWith(".scratch/")) return { planPath: rel };
        return { query: clean };
    }

    function isDocLink(href) {
        const raw = stripLinkSuffix(String(href || ""));
        if (!raw) return false;
        if (/^(https?:|mailto:|tel:|data:|skill:)/i.test(raw)) return false;
        const path = decodeUrlPath(raw).replace(/\\/g, "/");
        if (!path.endsWith(".md") && !path.endsWith(".html")) return false;
        return (
            path.includes("/.opencode/plan/") ||
            path.startsWith("~/.opencode/plan/") ||
            /(^|\/)docs\//.test(path) ||
            /(^|\/)\.scratch\//.test(path) ||
            path === "GLOSSARY.md" ||
            path === "GLOSSARY-MAP.md"
        );
    }

    // ---- commands / menus / links / tools ---------------------------------

    ctx.AddCommand({
        id: "open",
        title: "文档：打开文档与计划",
        description: "查看项目文档、Plan 与文档检查结果",
        keywords: "docs 文档 计划 plan 架构 检查 图",
        group: "视图",
        section: "session",
        slash: { name: "docs", arguments: true },
        requiresSession: true,
        run(input) {
            const query = typeof input === "string" ? input.trim() : "";
            openPanel({ query });
        },
    });

    ctx.AddPanel({
        id: PANEL,
        title: "文档",
        description: "文档、Plan 与文档检查",
        icon: "file-document",
        order: 40,
        wide: true,
        width: 640,
        mobile: { title: "文档", order: 40, kind: "tab", icon: "file-document" },
        render(view, props) {
            const directory = String(props.directory || "");
            if (props.sessionId) state.sessionId = props.sessionId;
            if (directory && state.projectDir !== directory) {
                task.spawn(loadProjectState(directory));
            } else if (directory && state.projectStatus === "enabled") {
                ensureLoaded(directory);
            }
            const version = [
                changed.Version(),
                filter.Version(),
                props.sessionId || "",
                directory,
                state.projectDir,
                state.projectStatus,
                state.projectLoading ? "1" : "0",
                state.projectBusy ? "1" : "0",
                state.projectError,
                state.ruleMode,
                state.tab,
                state.selectedDoc || "",
                state.selectedPlan || "",
                state.selectedCheck || "",
                String(state.splitSize),
                state.docsLoading ? "1" : "0",
                state.plansLoading ? "1" : "0",
                state.checkLoading ? "1" : "0",
                state.checkRunning ? "1" : "0",
                state.checkError,
                state.checkReport ? String(state.checkReport.generatedAt || "") : "",
                state.docsLoadedFor || "",
                state.plansLoadedFor || "",
                Theme && typeof Theme.Current === "function" ? Theme.Current().id : "",
            ].join(":");
            return view.Memo("scaffold-panel", version, () => renderPanel(view, props));
        },
        onFocus(props) {
            const directory = String(props.directory || "");
            if (!directory) return;
            if (state.projectDir !== directory) task.spawn(loadProjectState(directory));
            else if (state.projectStatus === "enabled") {
                ensureLoaded(directory);
                task.spawn(refreshRuleMode());
            }
        },
    });

    ctx.AddLinkHandler({
        id: "doc-links",
        priority: 2,
        match(link) {
            return state.projectStatus === "enabled" && isDocLink(link.href);
        },
        exists(link) {
            return state.projectStatus === "enabled" && isDocLink(link.href);
        },
        open(link) {
            const session = link.sessionId ? Sessions.Get(link.sessionId) : Sessions.Routed();
            if (!session) return;
            const target = resolveOpenTarget(link.href, session);
            if (!target) {
                Links.Open({ href: link.href, base: link.base, sessionId: link.sessionId });
                return;
            }
            openPanel({ sessionId: session.id, docPath: target.docPath, planPath: target.planPath, query: target.query });
        },
    });

    ctx.AddMcpTool({
        name: "scaffold_open_doc",
        description: "在 OpenCode 侧栏的文档面板中打开项目文档、Plan 或 HTML 架构图。",
        inputSchema: {
            type: "object",
            properties: {
                path: {
                    type: "string",
                    description: "工作区相对路径（如 docs/L2/ARCHITECTURE.md），或 ~/.opencode/plan 下的绝对路径",
                },
            },
            required: ["path"],
            additionalProperties: false,
        },
        call(args, context) {
            const sid = context.targetSessionId || context.sessionId;
            const session = sid ? Sessions.Get(sid) : Sessions.Routed();
            const raw = typeof args.path === "string" ? args.path.trim() : "";
            if (!raw) throw new Error("缺少 path");
            const target = resolveOpenTarget(raw, session);
            if (!target) throw new Error("无法解析路径：" + raw);
            openPanel({
                sessionId: session && session.id,
                docPath: target.docPath,
                planPath: target.planPath,
                query: target.query,
            });
            return { path: raw };
        },
    });

    ctx.AddMcpTool({
        name: "codegraph_explore",
        description:
            "用 CodeGraph 探索代码库：传自然语言问题、符号名或文件路径，一次返回相关符号的逐行源码、调用路径与影响范围。代码结构、调用流程、修改前影响范围等问题优先调用；返回源码视为已读，不要再用 grep/Read 重复验证；配置、文档等非代码内容照常用普通工具。",
        inputSchema: {
            type: "object",
            properties: {
                query: {
                    type: "string",
                    description: "自然语言问题、符号名或文件路径",
                },
            },
            required: ["query"],
            additionalProperties: false,
        },
        async call(args, context) {
            const query = args && typeof args.query === "string" ? args.query.trim() : "";
            if (!query) throw new Error("缺少 query");
            const directory = String((context && context.directory) || state.directory || "");
            const status = await readCodegraphStatusFor(directory);
            if (!status) {
                return "CodeGraph 尚未就绪：当前项目可能未启用工程脚手架或索引正在初始化，请稍后重试。";
            }
            if (status.status !== "ready" || !status.binPath) {
                return "CodeGraph 尚未就绪（" + (status.error || status.status || "未知状态") + "），请稍后重试。";
            }
            const env = codegraphEnv(status.binPath);
            const sync = await Process.RunAsync({
                program: status.binPath,
                args: ["sync"],
                cwd: directory,
                env: env,
                timeout: 10,
            });
            if (!sync || !sync.ok) {
                return "CodeGraph 同步失败：" + ((sync && (sync.error || sync.stderr)) || "未知错误");
            }
            const explore = await Process.RunAsync({
                program: status.binPath,
                args: ["explore", query],
                cwd: directory,
                env: env,
                timeout: 18,
            });
            if (!explore || !explore.ok) {
                return "CodeGraph explore 失败：" + ((explore && (explore.error || explore.stderr)) || "未知错误");
            }
            const text = String(explore.stdout || "").trim();
            return text || "CodeGraph 没有返回结果";
        },
    });

    // Live refresh when docs/plans change on disk (debounced).
    function scheduleRefresh(path) {
        if (disposed) return;
        if (refreshTimer != null) {
            try {
                task.cancel(refreshTimer);
            } catch {
                // ignore
            }
        }
        const changed = String(path || "");
        refreshTimer = task.delay(1, () => {
            refreshTimer = null;
            if (disposed || !state.directory || state.projectStatus !== "enabled") return;
            if (changed.startsWith(".scratch/")) {
                state.plansLoadedFor = null;
            } else {
                state.docsLoadedFor = null;
                requestCheck("watch");
            }
            ensureLoaded(state.directory);
            fire();
        });
    }

    try {
        Workspace.FileChanged.Connect((path) => {
            const p = String(path || "").replace(/\\/g, "/");
            if (p === CONFIG_PATH) {
                if (state.projectDir) task.spawn(loadProjectState(state.projectDir, true));
                return;
            }
            if (state.projectStatus !== "enabled") return;
            if (
                p.startsWith("docs/") ||
                p.startsWith(".scratch/") ||
                p === "GLOSSARY.json" ||
                p === "GLOSSARY.md" ||
                p === "GLOSSARY-MAP.md"
            ) {
                scheduleRefresh(p);
                return;
            }
            if (codegraph.CODE_EXT_RE.test(p) && !p.startsWith(".codegraph/") && !p.includes("/node_modules/")) {
                scheduleCodegraphSync();
            }
        });
    } catch {
        // FileChanged is optional on older hosts
    }

    try {
        const routed = Sessions.Routed();
        if (routed && routed.directory) task.spawn(loadProjectState(routed.directory));
    } catch {
        // Routed is optional on older hosts
    }
    try {
        Sessions.RoutedChanged.Connect((session) => {
            if (session && session.directory && !disposed) task.spawn(loadProjectState(session.directory));
        });
    } catch {
        // RoutedChanged is optional on older hosts
    }

    ctx.Disposing.Connect(() => {
        disposed = true;
        if (refreshTimer != null) {
            try {
                task.cancel(refreshTimer);
            } catch {
                // ignore
            }
            refreshTimer = null;
        }
        if (contractSyncTimer != null) {
            try {
                task.cancel(contractSyncTimer);
            } catch {
                // ignore
            }
            contractSyncTimer = null;
        }
        if (codegraphPollTimer != null) {
            try {
                task.cancel(codegraphPollTimer);
            } catch {
                // ignore
            }
            codegraphPollTimer = null;
        }
        stopCheckJob();
    });

    // ---- rendering ---------------------------------------------------------

    function emptyState(text) {
        return ui.col({ w: "full", h: "full", center: true, pad: 24 }, [
            ui.text(text, { size: 13, color: "text-weak", wrap: true, textAlign: "center" }),
        ]);
    }

    function loadingState(text) {
        return ui.col({ w: "full", h: "full", center: true, gap: 10, pad: 24 }, [
            ui.loader({ key: "loader", size: 18 }),
            ui.text(text || "加载中…", { size: 12, color: "text-weak" }),
        ]);
    }

    function formatClock(ms) {
        if (!ms || typeof ms !== "number") return "";
        try {
            const d = new Date(ms);
            const pad = (n) => (n < 10 ? "0" + n : String(n));
            return pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
        } catch {
            return formatDate(ms);
        }
    }

    function formatDateTime(ms) {
        if (!ms) return "";
        try {
            return I18n.Date(ms, "dateTime");
        } catch {
            return formatDate(ms);
        }
    }

    function openFileInTab(file, sessionId, line) {
        const path = String(file || "");
        if (!path) return;
        const sid = sessionId || state.sessionId || undefined;
        try {
            if (path.startsWith("/") || /^[A-Za-z]:\//.test(path)) {
                Layout.OpenPanel("file:main", { sessionId: sid, instance: "//" + path.replace(/\\/g, "/") });
            } else if (line && line > 0) {
                Workspace.OpenFile(sid, path, { startLine: line, endLine: line });
            } else {
                Workspace.OpenFile(sid, path);
            }
        } catch (error) {
            Toast.Info("打开失败：" + messageOf(error));
        }
    }

    function jumpToDoc(path, line) {
        const target = String(path || "").replace(/\\/g, "/");
        if (!target) return;
        if (state.docByPath[target]) {
            state.selectedDoc = target;
            state.tab = TAB_DOCS;
        } else if (state.planByPath[target]) {
            state.selectedPlan = target;
            state.tab = TAB_PLANS;
        } else {
            return;
        }
        fire();
        openFileInTab(target, state.sessionId, line);
    }

    // ---- CodeGraph-backed contracts tab ------------------------------------

    function codegraphInstallDir(binPath) {
        return dirname(dirname(String(binPath || "")));
    }

    function codegraphEnv(binPath) {
        return {
            CODEGRAPH_INSTALL_DIR: codegraphInstallDir(binPath),
            CODEGRAPH_NO_DOWNLOAD: "1",
            CODEGRAPH_TELEMETRY: "0",
            DO_NOT_TRACK: "1",
            CODEGRAPH_NO_DAEMON: "1",
        };
    }

    async function readCodegraphStatusFor(directory) {
        if (!directory) return null;
        try {
            const script =
                'root=$(cd "$1" 2>/dev/null && pwd -P) || exit 1; ' +
                'base=$(basename "$root"); ' +
                "safe=$(printf %s \"$base\" | sed 's/[^A-Za-z0-9._-]/-/g;s/--*/-/g'); " +
                '[ -n "$safe" ] || safe=workspace; ' +
                'hash=$( (printf %s "$root" | shasum -a 256 2>/dev/null || printf %s "$root" | sha256sum 2>/dev/null) | cut -d" " -f1 | cut -c1-16); ' +
                'cat "$HOME/.opencode/scaffold/codegraph/projects/${safe}-${hash}/status.json" 2>/dev/null';
            const result = await Process.RunAsync({
                program: "sh",
                args: ["-c", script, "sh", directory],
                timeout: 6,
            });
            if (!result || !result.ok) return null;
            const text = String(result.stdout || "").trim();
            if (!text) return null;
            const parsed = JSON.parse(text);
            return parsed && typeof parsed === "object" ? parsed : null;
        } catch {
            return null;
        }
    }

    function readCodegraphStatusFile() {
        return readCodegraphStatusFor(state.directory);
    }

    function stopCodegraphPoll() {
        if (codegraphPollTimer != null) {
            try {
                task.cancel(codegraphPollTimer);
            } catch {
                // ignore
            }
            codegraphPollTimer = null;
        }
    }

    function scheduleCodegraphPoll() {
        stopCodegraphPoll();
        if (disposed || state.tab !== TAB_CONTRACTS) return;
        if (state.codegraphPollCount > 180) return;
        codegraphPollTimer = task.delay(1, () => {
            codegraphPollTimer = null;
            state.codegraphPollCount += 1;
            if (disposed || state.tab !== TAB_CONTRACTS) return;
            startCodegraphLoad();
        });
    }

    function startCodegraphLoad() {
        if (disposed || state.codegraphStatusLoading) return;
        stopCodegraphPoll();
        state.codegraphStatusLoading = true;
        state.codegraphStatusError = "";
        fire();
        task.spawn(
            (async function () {
                try {
                    const directory = state.directory;
                    const status = await readCodegraphStatusFile();
                    if (disposed || state.directory !== directory) return;
                    state.codegraphStatus = status;
                    if (!status) {
                        state.codegraphStatusError =
                            "CodeGraph 尚未初始化。请确认已启用工程脚手架并重载插件，插件会在后台下载并初始化索引。";
                        scheduleCodegraphPoll();
                        return;
                    }
                    if (status.error) state.codegraphStatusError = status.error;
                    if (status.status === "ready" && status.dbPath) {
                        const key = status.dbPath + ":" + String(status.updatedAt || 0);
                        if (state.contractFilesKey !== key) {
                            await reloadContractTree();
                        }
                        if (state.contractSelectedPath) await loadContractOutline(state.contractSelectedPath);
                        if (state.contractSyncedFor !== directory) {
                            state.contractSyncedFor = directory;
                            task.spawn(runCodegraphSync());
                        }
                    } else if (status.status === "provisioning" || status.status === "preparing" || status.status === "initializing") {
                        scheduleCodegraphPoll();
                    }
                } catch (error) {
                    if (!disposed) {
                        state.codegraphStatusError = "读取 CodeGraph 状态失败：" + messageOf(error);
                    }
                } finally {
                    if (!disposed) {
                        state.codegraphStatusLoading = false;
                        fire();
                    }
                }
            })(),
        );
        scheduleCodegraphPollUnlessReady();
    }

    function scheduleCodegraphPollUnlessReady() {
        const status = state.codegraphStatus;
        if (!status) {
            scheduleCodegraphPoll();
            return;
        }
        if (status.status !== "ready") scheduleCodegraphPoll();
    }

    function scheduleCodegraphSync() {
        if (contractSyncTimer != null) {
            try {
                task.cancel(contractSyncTimer);
            } catch {
                // ignore
            }
        }
        contractSyncTimer = task.delay(1.5, () => {
            contractSyncTimer = null;
            if (disposed || state.projectStatus !== "enabled") return;
            task.spawn(runCodegraphSync());
        });
    }

    async function runCodegraphSync() {
        if (state.contractSyncing) return;
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready" || !status.binPath) return;
        state.contractSyncing = true;
        fire();
        try {
            const result = await Process.RunAsync({
                program: status.binPath,
                args: ["sync"],
                cwd: state.directory,
                env: codegraphEnv(status.binPath),
                timeout: 60,
            });
            if (!result || !result.ok) {
                state.contractSyncedFor = null;
                state.contractError = "CodeGraph 同步失败：" + ((result && (result.error || result.stderr)) || "未知错误");
            } else {
                state.contractError = "";
                state.contractFilesKey = "";
                const selected = state.contractSelectedPath;
                await reloadContractTree();
                if (selected) await loadContractOutline(selected, true);
            }
        } catch (error) {
            state.contractSyncedFor = null;
            state.contractError = "CodeGraph 同步失败：" + messageOf(error);
        } finally {
            state.contractSyncing = false;
            fire();
        }
    }

    async function loadContractTreeFolder(folder) {
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready" || !status.dbPath) return;
        if (state.contractTreeEntries[folder] && !state.contractTreeError[folder]) return;
        state.contractTreeLoading = { ...state.contractTreeLoading, [folder]: true };
        fire();
        try {
            const entries = await codegraph.listCodeFolder(Process, status.dbPath, folder);
            if (state.codegraphStatus !== status) return;
            state.contractTreeEntries = { ...state.contractTreeEntries, [folder]: entries };
            const nextError = { ...state.contractTreeError };
            delete nextError[folder];
            state.contractTreeError = nextError;
        } catch (error) {
            if (state.codegraphStatus === status) {
                state.contractTreeError = { ...state.contractTreeError, [folder]: messageOf(error) };
            }
        } finally {
            if (state.codegraphStatus === status) {
                const nextLoading = { ...state.contractTreeLoading };
                delete nextLoading[folder];
                state.contractTreeLoading = nextLoading;
                fire();
            }
        }
    }

    async function reloadContractTree() {
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready" || !status.dbPath) return;
        const expanded = Object.keys(state.contractTreeExpanded).filter(Boolean);
        state.contractTreeEntries = {};
        state.contractTreeError = {};
        try {
            const rootEntries = await codegraph.listCodeFolder(Process, status.dbPath, "");
            if (state.codegraphStatus !== status) return;
            state.contractTreeEntries = { "": rootEntries };
            state.contractFilesKey = status.dbPath + ":" + String(status.updatedAt || 0);
            state.codegraphStatusError = "";
            fire();
        } catch (error) {
            if (state.codegraphStatus === status) {
                state.contractTreeError = { "": "读取目录失败：" + messageOf(error) };
            }
            return;
        }
        for (const folder of expanded) {
            try {
                const entries = await codegraph.listCodeFolder(Process, status.dbPath, folder);
                if (state.codegraphStatus !== status) return;
                state.contractTreeEntries = { ...state.contractTreeEntries, [folder]: entries };
            } catch (error) {
                if (state.codegraphStatus !== status) return;
                state.contractTreeError = { ...state.contractTreeError, [folder]: messageOf(error) };
            }
        }
        if (state.codegraphStatus === status) fire();
    }

    function toggleContractCollapsed(key) {
        const next = { ...state.contractCollapsed };
        if (next[key]) delete next[key];
        else next[key] = true;
        state.contractCollapsed = next;
        fire();
    }

    function toggleContractFolder(folder) {
        if (!folder) return;
        const expanded = !!state.contractTreeExpanded[folder];
        if (expanded) {
            const next = { ...state.contractTreeExpanded };
            delete next[folder];
            state.contractTreeExpanded = next;
            fire();
            return;
        }
        state.contractTreeExpanded = { ...state.contractTreeExpanded, [folder]: true };
        fire();
        task.spawn(loadContractTreeFolder(folder));
    }

    async function loadContractOutline(filePath, force) {
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready" || !status.dbPath || !filePath) return;
        let stat = null;
        try {
            stat = await Workspace.StatAsync(filePath);
        } catch {
            stat = null;
        }
        const key = filePath + ":" + String(stat && stat.modified ? stat.modified : 0) + ":" + String(stat && stat.size ? stat.size : 0);
        if (!force && state.contractOutlineKey === key && state.contractOutline) return;
        state.contractLoading = true;
        state.contractError = "";
        fire();
        try {
            const nodes = await codegraph.queryFileNodes(Process, status.dbPath, filePath);
            let text = "";
            try {
                const result = await Workspace.ReadFileAsync(filePath);
                if (result && typeof result.text === "string") text = result.text;
            } catch {
                text = "";
            }
            const language = (nodes.find((n) => n.kind === "file") || {}).language || filePath.split(".").pop() || "";
            const enriched = codegraph.enrichFileNodes(nodes, text, language);
            enriched.path = filePath;
            if (state.contractSelectedPath === filePath) {
                state.contractOutline = enriched;
                state.contractOutlineKey = key;
            }
        } catch (error) {
            if (state.contractSelectedPath === filePath) {
                state.contractError = "读取文件结构失败：" + messageOf(error);
                state.contractOutline = null;
                state.contractOutlineKey = "";
            }
        } finally {
            state.contractLoading = false;
            fire();
        }
    }

    function selectContractFile(filePath) {
        if (!filePath) return;
        state.contractSelectedPath = filePath;
        state.contractOutline = null;
        state.contractOutlineKey = "";
        state.contractCollapsed = {};
        state.contractError = "";
        fire();
        task.spawn(loadContractOutline(filePath));
    }

    function renderContractSymbol(view, node, keyPrefix, depth) {
        const badges = [];
        if (node.kind) badges.push(ui.badge({ text: node.kind, variant: "neutral", shrink: false }));
        if (node.isExported) badges.push(ui.badge({ text: "exported", variant: "accent", shrink: false }));
        if (node.visibility) badges.push(ui.text(node.visibility, { size: 10, color: "text-weak", shrink: false }));
        if (node.isStatic) badges.push(ui.text("static", { size: 10, color: "text-weak", shrink: false }));
        if (node.isAsync) badges.push(ui.text("async", { size: 10, color: "text-weak", shrink: false }));
        const lines = node.startLine ? "第 " + node.startLine + "-" + node.endLine + " 行 · " + Math.max(0, node.endLine - node.startLine + 1) + " 行" : "";
        const openSource = node.startLine
            ? () => openFileInTab(state.contractSelectedPath, state.sessionId, node.startLine)
            : null;
        const bodyChildren = [
            ui.row({ w: "full", gap: 6, align: "center", wrap: true }, [
                ui.text(node.name || "(匿名)", { size: 12, weight: "semibold", color: "text-strong", truncate: true, shrink: true }),
                ...badges,
            ]),
            node.signature
                ? ui.text(node.signature, { key: keyPrefix + "-sig", size: 11, mono: true, color: "text-base", wrap: true })
                : null,
            node.docstring
                ? ui.text(node.docstring, { key: keyPrefix + "-doc", size: 11, color: "text-weak", wrap: true })
                : null,
            lines ? infoLine(lines, keyPrefix + "-lines") : null,
            node.params && node.params.length
                ? infoLine("参数：" + node.params.map((p) => p.raw || p.name).join("；"), keyPrefix + "-params")
                : null,
            node.locals && node.locals.length
                ? infoLine("局部变量：" + node.locals.map((v) => v.name + (v.type ? ": " + v.type : "")).join("、"), keyPrefix + "-locals")
                : null,
            node.startLine
                ? infoLine("来源：" + (state.contractSelectedPath || "") + ":" + node.startLine, keyPrefix + "-src")
                : null,
        ].filter(Boolean);
        const cardProps = {
            key: keyPrefix,
            minW: 0,
            px: 12,
            py: 5,
            gap: 2,
            radius: 4,
        };
        if (openSource) {
            cardProps.role = "button";
            cardProps.hover = "surface-hover";
            cardProps.press = "surface-press";
            cardProps.onPress = view.Handler(openSource);
        }
        const hasChildren = !!(node.children && node.children.length);
        const collapseKey = node.id || keyPrefix;
        const collapsed = hasChildren && !!state.contractCollapsed[collapseKey];
        const out = [];
        const gutter = hasChildren
            ? ui.col(
                  {
                      key: keyPrefix + "-toggle",
                      w: 20,
                      pt: 5,
                      radius: 4,
                      align: "center",
                      role: "button",
                      label: collapsed ? "展开子项" : "收起子项",
                      hover: "surface-hover",
                      press: "surface-press",
                      onPress: view.Handler(() => toggleContractCollapsed(collapseKey)),
                  },
                  [ui.text(collapsed ? "▸" : "▾", { key: keyPrefix + "-toggle-icon", size: 12, color: "text-weak" })],
              )
            : ui.col({ key: keyPrefix + "-gutter", w: 20 });
        out.push(
            ui.row({ key: keyPrefix + "-row", w: "full", minW: 0, gap: 2, align: "start" }, [
                gutter,
                ui.col({ ...cardProps, grow: 1 }, bodyChildren),
            ]),
        );
        if (hasChildren && !collapsed) {
            const maxChild = depth === 0 ? 120 : 60;
            node.children.slice(0, maxChild).forEach((child, index) => {
                out.push(renderContractSymbol(view, child, keyPrefix + "-c" + index, depth + 1));
            });
            if (node.children.length > maxChild) {
                out.push(infoLine("… 还有 " + (node.children.length - maxChild) + " 个成员（见原生文件）", keyPrefix + "-more"));
            }
        }
        return ui.col({ key: keyPrefix + "-wrap", w: "full", pl: depth > 0 ? 16 : 0, gap: 1 }, out);
    }

    function renderContractOutline(view) {
        if (!state.contractSelectedPath) {
            return ui.col({ key: "contract-empty", w: "full", h: "full", grow: 1, center: true, pad: 20 }, [
                ui.text("从左侧选择文件查看方法、类型与变量索引", {
                    size: 12,
                    color: "text-weak",
                    wrap: true,
                    textAlign: "center",
                }),
            ]);
        }
        const children = [
            ui.row({ key: "contract-detail-head", w: "full", px: 12, pt: 10, pb: 4, gap: 8, align: "center" }, [
                ui.text(state.contractSelectedPath, { size: 12, weight: "semibold", mono: true, color: "text-strong", truncate: true, shrink: true }),
                ui.spacer(),
                ui.button({
                    key: "contract-open-file",
                    text: "打开",
                    size: "small",
                    variant: "ghost",
                    onPress: view.Handler(() => openFileInTab(state.contractSelectedPath, state.sessionId)),
                }),
            ]),
        ];
        if (state.contractError) children.push(infoLine(state.contractError, "contract-error"));
        if (state.contractSyncing) children.push(infoLine("CodeGraph 同步中…", "contract-syncing"));
        if (state.contractLoading && !state.contractOutline) {
            children.push(infoLine("读取文件结构…", "contract-loading"));
        }
        const outline = state.contractOutline;
        if (!outline) {
            if (!state.contractLoading) children.push(infoLine("没有可显示的符号", "contract-no-outline"));
        } else {
            children.push(
                infoLine(
                    (outline.language || "") + " · " + outline.totalLines + " 行 · 类型 " + outline.containers.length + " · 顶层符号 " + outline.topLevel.length,
                    "contract-file-meta",
                ),
            );
            if (outline.containers.length === 0 && outline.topLevel.length === 0) {
                children.push(infoLine("CodeGraph 未索引到该文件的符号", "contract-no-symbols"));
            }
            outline.containers.forEach((node, index) => {
                children.push(renderContractSymbol(view, node, "contract-container-" + index, 0));
            });
            outline.topLevel.slice(0, 120).forEach((node, index) => {
                children.push(renderContractSymbol(view, node, "contract-top-" + index, 0));
            });
            if (outline.topLevel.length > 120) {
                children.push(infoLine("… 还有 " + (outline.topLevel.length - 120) + " 个顶层符号（见原生文件）", "contract-top-more"));
            }
        }
        return ui.col(
            { key: "contract-detail", w: "full", h: "full", minH: 0, grow: 1, scrollY: true, pb: 12, gap: 2 },
            children.filter(Boolean),
        );
    }

    function renderContractTreeRows(view, out, folder, depth) {
        const entries = state.contractTreeEntries[folder];
        const loading = !!state.contractTreeLoading[folder];
        const error = state.contractTreeError[folder] || "";
        const indent = 6 + depth * 14;
        if (error) {
            out.push(
                ui.text("读取目录失败：" + error, {
                    key: "contract-tree-error-" + (folder || "root"),
                    size: 11,
                    color: "text-weak",
                    wrap: true,
                    pl: indent + 6,
                    pr: 6,
                    py: 3,
                }),
            );
        }
        if (!entries) {
            if (loading || !error) {
                out.push(
                    ui.text("加载中…", {
                        key: "contract-tree-loading-" + (folder || "root"),
                        size: 11,
                        color: "text-weak",
                        pl: indent + 6,
                        py: 2,
                    }),
                );
            }
            return;
        }
        for (const dir of entries.dirs) {
            const expanded = !!state.contractTreeExpanded[dir.path];
            out.push(
                ui.row(
                    {
                        key: "contract-dir-" + dir.path,
                        w: "full",
                        minW: 0,
                        gap: 6,
                        align: "center",
                        pl: indent,
                        pr: 6,
                        py: 4,
                        radius: 4,
                        role: "button",
                        hover: "surface-hover",
                        press: "surface-press",
                        onPress: view.Handler(() => toggleContractFolder(dir.path)),
                    },
                    [
                        ui.text((expanded ? "▾ " : "▸ ") + dir.name + "/", { size: 13, color: "text-strong", truncate: true, shrink: true }),
                        ui.spacer(),
                        ui.text(String(dir.count), { size: 11, color: "text-weak", shrink: false }),
                    ],
                ),
            );
            if (expanded) renderContractTreeRows(view, out, dir.path, depth + 1);
        }
        for (const file of entries.files) {
            const name = file.name || file.path.split("/").pop();
            const selected = state.contractSelectedPath === file.path;
            out.push(
                ui.col(
                    {
                        key: "contract-file-" + file.path,
                        w: "full",
                        minW: 0,
                        gap: 1,
                        pl: indent,
                        pr: 6,
                        py: 4,
                        radius: 4,
                        selected: selected,
                        role: "button",
                        hover: "surface-hover",
                        press: "surface-press",
                        onPress: view.Handler(() => selectContractFile(file.path)),
                    },
                    [
                        ui.text(name, { size: 13, color: "text-strong", truncate: true, shrink: true }),
                        ui.text(file.language + " · " + file.nodeCount + " 符号", { size: 11, color: "text-weak", truncate: true, shrink: true }),
                    ],
                ),
            );
        }
    }

    function renderContractsPane(view, props) {
        const status = state.codegraphStatus;
        const ready = !!(status && status.status === "ready");
        const leftChildren = [];
        if (!ready) {
            leftChildren.push(
                ui.text(
                    state.codegraphStatusError ||
                        (status && status.status
                            ? "CodeGraph " + status.status + "…"
                            : state.codegraphStatusLoading
                              ? "读取 CodeGraph 状态…"
                              : "CodeGraph 尚未初始化"),
                    { key: "contract-left-status", size: 12, color: "text-weak", wrap: true, px: 8, py: 8 },
                ),
            );
        } else {
            leftChildren.push(
                ui.text("工作区目录", {
                    key: "contract-root-label",
                    size: 13,
                    color: "text-weak",
                    px: 12,
                    py: 2,
                }),
            );
            renderContractTreeRows(view, leftChildren, "", 0);
            const rootEntries = state.contractTreeEntries[""];
            if (rootEntries && rootEntries.dirs.length === 0 && rootEntries.files.length === 0) {
                leftChildren.push(ui.text("该目录没有可索引的源码", { key: "contract-root-empty", size: 12, color: "text-weak", px: 8, py: 8 }));
            }
        }
        const sidebar = ui.col(
            { key: "contracts-sidebar", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 1 },
            leftChildren,
        );
        const detail = ui.col({ key: "contracts-detail", w: "full", h: "full", minH: 0, grow: 1 }, [
            ready ? renderContractOutline(view) : emptyState(state.codegraphStatusError || "CodeGraph 正在准备中…"),
        ]);
        return renderSplitLayout(view, sidebar, detail);
    }

    // ---- workspace summary cache (manual AI generation) --------------------

    async function yieldFrame() {
        try {
            if (typeof task.wait === "function") await task.wait(0);
            else await Promise.resolve();
        } catch {
            // ignore yield failures
        }
    }

    async function loadSummary(doc) {
        const directory = state.directory;
        const path = doc.path;
        const docRef = doc;
        let record = null;
        try {
            const result = await Workspace.ReadFileAsync(summaryStore.pathFor(path));
            if (result && !result.error && typeof result.text === "string" && result.text.trim()) {
                const parsed = JSON.parse(result.text);
                if (parsed && parsed.path === path && typeof parsed.summary === "string") {
                    record = parsed;
                }
            }
        } catch {
            record = null;
        }
        if (state.directory !== directory || state.summaryDocRef[path] !== docRef) return;
        state.summaryReady[path] = true;
        if (record) state.summaryByPath[path] = record;
        else delete state.summaryByPath[path];
        fire();
    }

    async function generateSummary(doc) {
        if (!doc || !doc.path || state.summaryBusy[doc.path]) return;
        const directory = state.directory;
        const path = doc.path;
        state.summaryBusy[path] = true;
        state.summaryError[path] = "";
        fire();
        try {
            await yieldFrame();
            const existing = state.summaryByPath[path];
            if (existing && !summaryStore.isStale(existing, doc)) {
                Toast.Info("摘要已是最新");
                return;
            }
            if (!Server || typeof Server.RequestAsync !== "function") {
                throw new Error("当前环境不支持 AI 摘要");
            }
            let session = null;
            try {
                session = (state.sessionId && Sessions.Get(state.sessionId)) || Sessions.Routed();
            } catch {
                session = null;
            }
            if (!session || !session.id) {
                throw new Error("请先打开一个会话");
            }
            const prompt = summaryStore.buildPrompt(doc);
            const encodedId = typeof Server.EncodeUri === "function" ? Server.EncodeUri(session.id) : encodeURIComponent(session.id);
            const options = session.serverId ? { server: session.serverId } : undefined;
            const res = await Server.RequestAsync("POST", "/api/session/" + encodedId + "/generate", { prompt: prompt }, options);
            if (!res || !res.ok) {
                throw new Error((res && (res.error || res.statusText)) || "生成请求失败");
            }
            const text = summaryStore.extractText(res.json);
            if (!text) throw new Error("模型没有返回摘要");
            const record = {
                path: path,
                title: doc.title || "",
                sourceModified: Number(doc.modified || 0),
                sourceSize: Number(doc.size || 0),
                summary: text,
                updatedAt: Date.now(),
            };
            const written = await Workspace.WriteFileAsync(
                summaryStore.pathFor(path),
                JSON.stringify(record, null, 2) + "\n",
                { createDirs: true },
            );
            if (!written || written.ok === false) {
                throw new Error((written && written.error) || "写入摘要文件失败");
            }
            try {
                await Workspace.WriteFileAsync(summaryStore.SUMMARY_DIR + "/.gitignore", "*\n", { createDirs: true });
            } catch {
                // best effort ignore file
            }
            if (state.directory !== directory) return;
            state.summaryByPath[path] = record;
            state.summaryLoaded[path] = directory;
            state.summaryReady[path] = true;
            state.summaryDocRef[path] = doc;
            state.summaryError[path] = "";
            Toast.Info("摘要已更新");
        } catch (error) {
            if (state.directory === directory) {
                state.summaryError[path] = messageOf(error);
                Toast.Info("生成摘要失败：" + messageOf(error));
            }
        } finally {
            if (state.directory === directory) state.summaryBusy[path] = false;
            fire();
        }
    }

    function renderSummarySection(view, doc) {
        if (!doc || !doc.path) return [];
        if (state.summaryDocRef[doc.path] !== doc || state.summaryLoaded[doc.path] !== state.directory) {
            state.summaryDocRef[doc.path] = doc;
            state.summaryLoaded[doc.path] = state.directory;
            state.summaryReady[doc.path] = false;
            delete state.summaryByPath[doc.path];
            setTimeout(function () {
                loadSummary(doc);
            }, 0);
        }
        const ready = !!state.summaryReady[doc.path];
        const record = state.summaryByPath[doc.path];
        const changed = !!(record && summaryStore.isStale(record, doc));
        const busy = !!state.summaryBusy[doc.path];
        const err = state.summaryError[doc.path] || "";
        const children = [infoSection("AI 摘要", "summary-head")];
        if (record) {
            children.push(
                ui.text(record.summary, {
                    key: "summary-text-" + doc.path,
                    size: 12,
                    color: "text-base",
                    px: 12,
                    py: 2,
                    wrap: true,
                }),
            );
            children.push(
                infoLine(
                    "摘要更新于 " + formatDateTime(record.updatedAt) + (changed ? " · 文档已更新" : ""),
                    "summary-meta-" + doc.path,
                ),
            );
        } else if (!ready) {
            children.push(infoLine("读取摘要…", "summary-loading-" + doc.path));
        } else {
            children.push(infoLine("尚未生成摘要", "summary-empty-" + doc.path));
        }
        if (err) children.push(infoLine("生成失败：" + err, "summary-error-" + doc.path));
        if (!busy && ready && (!record || changed)) {
            children.push(
                ui.row({ key: "summary-actions-" + doc.path, w: "full", px: 12, pt: 4, gap: 6, align: "center" }, [
                    ui.button({
                        key: "summary-btn-" + doc.path,
                        text: record ? "更新摘要" : "生成摘要",
                        size: "small",
                        variant: "primary",
                        onPress: view.Handler(() => generateSummary(doc)),
                    }),
                ]),
            );
        } else if (busy) {
            children.push(infoLine("生成中…", "summary-busy-" + doc.path));
        }
        return children;
    }

    async function computeDocSpec(doc) {
        const directory = state.directory;
        await yieldFrame();
        let value = null;
        try {
            value = docSpecs.analyze(doc.path, doc.text || "", doc.kind);
        } catch {
            value = { id: "generic", label: doc.kind || "文档", sections: [], issues: [], groups: [], headingIssues: [] };
        }
        if (state.directory !== directory || state.specLoading[doc.path] !== doc) return;
        state.specCache[doc.path] = { doc: doc, value: value };
        delete state.specLoading[doc.path];
        fire();
    }

    function renderDocSpec(view, doc) {
        const cached = state.specCache[doc.path];
        if (!cached || cached.doc !== doc) {
            if (state.specLoading[doc.path] !== doc) {
                state.specLoading[doc.path] = doc;
                setTimeout(function () {
                    computeDocSpec(doc);
                }, 0);
            }
            return [infoSection("类型规范", "doc-spec-head"), infoLine("分析中…", "doc-spec-loading")];
        }
        const analysis = cached.value;
        const children = [infoSection("类型规范 · " + analysis.label, "doc-spec-head")];
        if (!analysis.sections.length && !analysis.groups.length && !analysis.issues.length) {
            children.push(infoLine("该类型暂无专属规范", "doc-spec-empty"));
            return children;
        }
        for (let i = 0; i < analysis.sections.length; i++) {
            const section = analysis.sections[i];
            const mark = section.present ? "✓ " : section.optional ? "○ " : "✗ ";
            const suffix = section.optional && !section.present ? "（可选，未出现）" : "";
            children.push(
                ui.text(mark + section.title + suffix, {
                    key: "doc-spec-sec-" + i,
                    size: 12,
                    color: section.present ? "text-base" : section.optional ? "text-weak" : "status-warning",
                    px: 12,
                    py: 1,
                    wrap: true,
                }),
            );
        }
        if (analysis.issues.length) {
            children.push(infoSection("规范问题", "doc-spec-issues-head", analysis.issues.length));
            analysis.issues.slice(0, 12).forEach((issue, index) => {
                children.push(
                    ui.col(
                        {
                            key: "doc-spec-issue-" + index,
                            w: "full",
                            px: 12,
                            py: 2,
                            radius: 4,
                            role: "button",
                            hover: "surface-hover",
                            onPress: view.Handler(() => openFileInTab(doc.path, state.sessionId, issue.line)),
                        },
                        [
                            ui.text((issue.line ? "L" + issue.line + " · " : "") + issue.message, {
                                size: 12,
                                color: "status-warning",
                                wrap: true,
                            }),
                        ],
                    ),
                );
            });
            if (analysis.issues.length > 12) {
                children.push(infoLine("… 还有 " + (analysis.issues.length - 12) + " 项", "doc-spec-issues-more"));
            }
        }
        for (const group of analysis.groups) {
            children.push(
                infoSection(group.title, "doc-spec-group-" + analysis.id + "-" + group.title, group.count),
            );
            const items = group.items || [];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                children.push(
                    ui.col(
                        {
                            key: "doc-spec-item-" + group.title + "-" + i,
                            w: "full",
                            px: 12,
                            py: 3,
                            gap: 1,
                            radius: 4,
                            role: "button",
                            hover: "surface-hover",
                            onPress: view.Handler(() => openFileInTab(doc.path, state.sessionId, item.line)),
                        },
                        [
                            ui.rich([{ text: item.title, color: "text-interactive", underline: true }], {
                                w: "full",
                                wrap: true,
                                size: 12,
                            }),
                            item.note
                                ? ui.text(item.note, {
                                      size: 11,
                                      color: item.missing && item.missing.length ? "status-warning" : "text-weak",
                                      wrap: true,
                                  })
                                : null,
                        ].filter(Boolean),
                    ),
                );
            }
        }
        return children;
    }

    function renderHeadingLinks(view, doc, headings, keyPrefix, limit) {
        if (!headings || !headings.length) return [];
        const max = limit || 40;
        const children = [infoSection("目录", keyPrefix + "-head", headings.length)];
        headings.slice(0, max).forEach((heading, index) => {
            children.push(
                ui.col(
                    {
                        key: keyPrefix + "-" + index,
                        w: "full",
                        px: 12,
                        py: 1,
                        radius: 4,
                        role: "button",
                        hover: "surface-hover",
                        onPress: view.Handler(() =>
                            openFileInTab(doc.path, state.sessionId, heading.line || undefined),
                        ),
                    },
                    [
                        ui.rich(
                            [
                                {
                                    text: "  ".repeat(Math.max(0, (heading.level || 1) - 1)) + heading.text,
                                    color: "text-interactive",
                                },
                            ],
                            { w: "full", wrap: true, size: 12 },
                        ),
                    ],
                ),
            );
        });
        if (headings.length > max) {
            children.push(infoLine("… 还有 " + (headings.length - max) + " 个标题", keyPrefix + "-more"));
        }
        return children;
    }

    function docLink(view, key, title, path, subtitle) {
        const target = String(path || "").replace(/\\/g, "/");
        const exists = !!(state.docByPath[target] || state.planByPath[target]);
        if (!exists) {
            return ui.col({ key: key, w: "full", px: 12, py: 4, gap: 1 }, [
                ui.text(title || target, { size: 12, color: "text-weak", wrap: true }),
                ui.text("链接目标不存在：" + target, { size: 11, color: "status-warning", mono: true, wrap: true }),
            ]);
        }
        return ui.col(
            {
                key: key,
                w: "full",
                px: 12,
                py: 4,
                gap: 1,
                radius: 4,
                role: "button",
                hover: "surface-hover",
                press: "surface-press",
                onPress: view.Handler(() => jumpToDoc(target)),
            },
            [
                ui.rich([{ text: title || target, color: "text-interactive", underline: true }], {
                    w: "full",
                    wrap: true,
                    size: 12,
                }),
                subtitle
                    ? ui.text(subtitle, {
                          size: 11,
                          color: "text-weak",
                          mono: true,
                          truncate: true,
                          shrink: true,
                      })
                    : null,
            ].filter(Boolean),
        );
    }

    function renderFindings(view, path) {
        const findings = findingsForFile(path);
        if (!findings.length) return [];
        const children = [infoSection("检查问题", "doc-findings-head", findings.length)];
        findings.slice(0, 12).forEach((item, index) => {
            const label = (item.line ? "L" + item.line + " · " : "") + itemText(item);
            children.push(
                ui.col(
                    {
                        key: "doc-finding-" + index,
                        w: "full",
                        px: 12,
                        py: 3,
                        radius: 4,
                        role: "button",
                        hover: "surface-hover",
                        onPress: view.Handler(() => openFileInTab(item.file || path, state.sessionId, item.line)),
                    },
                    [ui.text(label, { size: 12, color: "text-interactive", wrap: true })],
                ),
            );
        });
        if (findings.length > 12) {
            children.push(infoLine("… 还有 " + (findings.length - 12) + " 项", "doc-findings-more"));
        }
        return children;
    }

    function selectDoc(path) {
        if (!path || !state.docByPath[path]) return;
        const doc = state.docByPath[path];
        if (!previewableDoc(doc)) return;
        if (state.docPreview.docRef !== doc) closeDocPreview();
        state.selectedDoc = path;
        state.tab = TAB_DOCS;
        fire();
        task.spawn(ensureDocPreview(doc));
    }

    function selectDocsOverview() {
        closeDocPreview();
        state.selectedDoc = null;
        state.tab = TAB_DOCS;
        fire();
    }

    function listedDocs() {
        return state.docs.filter((doc) => previewableDoc(doc));
    }

    function selectPlan(path) {
        if (!path || !state.planByPath[path]) return;
        state.selectedPlan = path;
        state.tab = TAB_PLANS;
        fire();
    }

    function selectCheck(key) {
        state.selectedCheck = key;
        state.tab = TAB_CHECKS;
        fire();
    }

    function checkSelection() {
        const key = state.selectedCheck;
        if (!key) return null;
        for (const category of checkCategories()) {
            for (let index = 0; index < category.items.length; index++) {
                if (category.id + ":" + index === key) {
                    return { key: key, category: category, item: category.items[index] };
                }
            }
        }
        return null;
    }

    function selectCheckForFile(file) {
        for (const category of checkCategories()) {
            for (let index = 0; index < category.items.length; index++) {
                if (category.items[index].file === file) {
                    selectCheck(category.id + ":" + index);
                    return;
                }
            }
        }
    }

    function renderSplitLayout(view, sidebar, detail) {
        return ui.splitPane(
            {
                key: "scaffold-split",
                w: "full",
                h: "full",
                grow: 1,
                minH: 0,
                size: state.splitSize,
                minSize: 200,
                maxSize: 460,
                onResize: view.Handler((event) => {
                    if (typeof event.size === "number") state.splitSize = Math.round(event.size);
                }),
            },
            [sidebar, detail],
        );
    }

    function infoSection(title, key, badge) {
        return ui.row({ key: key, w: "full", px: 12, pt: 12, pb: 4, gap: 6, align: "center" }, [
            ui.text(title, { size: 11, weight: "semibold", color: "text-weak" }),
            badge !== undefined && badge !== null
                ? ui.badge({ text: String(badge), variant: badge > 0 ? "warning" : "neutral" })
                : null,
        ].filter(Boolean));
    }

    function infoLine(text, key) {
        return ui.text(text, { key: key, size: 12, color: "text-weak", px: 12, py: 2, wrap: true });
    }

    function infoLink(view, key, title, subtitle, onPress) {
        return ui.col(
            {
                key: key,
                w: "full",
                px: 12,
                py: 4,
                gap: 1,
                radius: 4,
                role: "button",
                hover: "surface-hover",
                press: "surface-press",
                onPress: view.Handler(onPress),
            },
            [
                ui.text(title, { size: 12, color: "text-strong", truncate: true, shrink: true }),
                subtitle
                    ? ui.text(subtitle, {
                          size: 11,
                          color: "text-weak",
                          mono: true,
                          truncate: true,
                          shrink: true,
                      })
                    : null,
            ].filter(Boolean),
        );
    }

    function infoTextBlock(text, key) {
        return ui.text(text, { key: key, size: 12, color: "text-weak", px: 12, py: 1, wrap: true });
    }

    function itemText(item) {
        if (item.message) return item.message;
        return item.text || item.ceiling || "";
    }

    function findingsForFile(file) {
        const report = state.checkReport;
        if (!report || !report.categories) return [];
        const out = [];
        for (const id of ["links", "paths", "config", "structure", "debt"]) {
            for (const item of report.categories[id] || []) {
                if (item.file === file) out.push(item);
            }
        }
        return out;
    }

    function companionPaths(docPath) {
        const out = [];
        if (docPath.endsWith("/DOMAIN.md")) {
            const p = docPath.replace(/DOMAIN\.md$/, "DATA-MODEL.md");
            if (state.docByPath[p]) out.push(p);
        }
        if (docPath.endsWith("/DATA-MODEL.md")) {
            const p = docPath.replace(/DATA-MODEL\.md$/, "DOMAIN.md");
            if (state.docByPath[p]) out.push(p);
        }
        return out;
    }

    function openTodoLines(todosList) {
        return (todosList || []).filter((todo) => !todo.done);
    }

    function renderTopology(view, graph, kind, selectedId, selectFn) {
        if (!graph || graph.nodes.length === 0) {
            return emptyState(kind === "docs" ? "没有可显示的文档关系" : "没有可显示的计划关系");
        }
        const edgeStyles = {
            link: { color: "border-base", width: 1 },
            hierarchy: { color: "border-base", width: 1 },
            dependency: { color: "accent", width: 1.25 },
            share: { color: "status-info", width: 1.25 },
            export: { color: "status-success", width: 1.25 },
            contract: { color: "status-warning", width: 1.25 },
            missing: { color: "status-danger", width: 1 },
        };
        const arrowTypes = {
            dependency: true,
            export: true,
            contract: true,
        };
        const visibleEdges = graph.edges.filter((edge) => {
            if (kind !== "docs") return true;
            if (edge.type === "hierarchy") return true;
            return state.relationFilter[edge.type] !== false;
        });
        const visibleNeighbors = {};
        for (const node of graph.nodes) visibleNeighbors[node.id] = [];
        for (const edge of visibleEdges) {
            if (visibleNeighbors[edge.from] && !visibleNeighbors[edge.from].includes(edge.to)) {
                visibleNeighbors[edge.from].push(edge.to);
            }
            if (visibleNeighbors[edge.to] && !visibleNeighbors[edge.to].includes(edge.from)) {
                visibleNeighbors[edge.to].push(edge.from);
            }
        }
        const selected = selectedId && graph.byId[selectedId] ? selectedId : null;
        const active = {};
        if (selected) {
            active[selected] = true;
            for (const neighbor of visibleNeighbors[selected] || []) active[neighbor] = true;
        }
        const shapes = [];
        for (const layer of graph.layers || []) {
            const lineY = layer.y + GRAPH_LAYER_LABEL_H - 5;
            shapes.push({
                kind: "line",
                from: [GRAPH_PAD, lineY],
                to: [Math.max(GRAPH_PAD + 120, graph.width - GRAPH_PAD), lineY],
                color: "border-weak",
                width: 1,
            });
        }
        for (const edge of visibleEdges) {
            const from = graph.byId[edge.from];
            const to = graph.byId[edge.to];
            if (!from || !to) continue;
            const highlight = !!selected && (edge.from === selected || edge.to === selected);
            const missing = edge.type === "missing" || from.missing || to.missing;
            const base = missing ? edgeStyles.missing : edgeStyles[edge.type] || edgeStyles.link;
            const ax = from.x + graph.nodeW / 2;
            const ay = from.y + graph.nodeH / 2;
            const bx = to.x + graph.nodeW / 2;
            const by = to.y + graph.nodeH / 2;
            const dx = bx - ax;
            const dy = by - ay;
            if (!dx && !dy) continue;
            const hw = graph.nodeW / 2;
            const hh = graph.nodeH / 2;
            const t = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
            const start = [ax + dx * t, ay + dy * t];
            const finish = [bx - dx * t, by - dy * t];
            const color = missing ? base.color : highlight ? "accent" : base.color;
            const width = highlight ? Math.max(1.5, base.width) : base.width;
            const shape = {
                kind: "line",
                from: start,
                to: finish,
                color: color,
                width: width,
            };
            if (missing) shape.dash = [4, 3];
            shapes.push(shape);
            if (!missing && arrowTypes[edge.type]) {
                const len = Math.hypot(dx, dy) || 1;
                const ux = dx / len;
                const uy = dy / len;
                const back = 7;
                const wing = 3.5;
                const basePoint = [finish[0] - ux * back, finish[1] - uy * back];
                shapes.push({
                    kind: "polygon",
                    points: [
                        finish,
                        [basePoint[0] - uy * wing, basePoint[1] + ux * wing],
                        [basePoint[0] + uy * wing, basePoint[1] - ux * wing],
                    ],
                    fill: color,
                });
            }
        }
        for (const node of graph.nodes) {
            if (!node.missing) continue;
            shapes.push({
                kind: "rect",
                rect: [node.x, node.y, graph.nodeW, graph.nodeH],
                radius: 6,
                stroke: "status-danger",
                strokeWidth: 1,
                dash: [4, 3],
            });
        }
        const layerViews = (graph.layers || []).map((layer) =>
            ui.text(layer.label, {
                key: "topo-layer-" + kind + "-" + layer.id,
                pin: { left: GRAPH_PAD, top: layer.y },
                size: 10,
                weight: "semibold",
                color: "text-weak",
            }),
        );
        const nodeViews = graph.nodes.map((node) => {
            const isSelected = node.id === selected;
            const isNeighbor = !!selected && !isSelected && !!active[node.id];
            const dimmed = !!selected && !active[node.id];
            const props = {
                key: "topo-node-" + kind + "-" + node.id,
                pin: { left: node.x, top: node.y },
                w: graph.nodeW,
                h: graph.nodeH,
                px: 6,
                gap: 0,
                align: "center",
                justify: "center",
                radius: 6,
                role: "button",
                label: node.label,
                help: node.missing ? "缺失目标：" + node.path : node.path || node.kind,
                opacity: dimmed ? 0.35 : 1,
                onPress: view.Handler(() => {
                    if (node.missing) {
                        Toast.Info("缺失目标：" + node.path);
                        return;
                    }
                    if (node.path) selectFn(node.path);
                }),
            };
            if (!node.missing) {
                props.fill = isSelected ? "accent-subtle" : "surface-1";
                props.border = isSelected ? "accent" : isNeighbor ? "border-strong" : "border-weak";
                props.borderWidth = isSelected ? 1.5 : 1;
                props.hover = "surface-hover";
                props.press = "surface-press";
            }
            return ui.col(props, [
                ui.text(node.label, {
                    size: 10,
                    color: node.missing ? "status-danger" : "text-strong",
                    truncate: true,
                    shrink: true,
                    textAlign: "center",
                }),
            ]);
        });
        const wrap = ui.col({ key: "topo-wrap-" + kind, w: graph.width, h: graph.height }, [
            ui.canvas({
                key: "topo-edges-" + kind,
                pin: { left: 0, top: 0 },
                w: graph.width,
                h: graph.height,
                viewBox: [graph.width, graph.height],
                shapes: shapes,
            }),
            ...layerViews,
            ...nodeViews,
        ]);
        return ui.col(
            {
                key: "topo-scroll-" + kind,
                w: "full",
                h: "full",
                grow: 1,
                minH: 0,
                scrollY: true,
                scrollX: true,
                px: 6,
                py: 6,
            },
            [wrap],
        );
    }

    function renderDocPreview(view, doc) {
        const preview = state.docPreview;
        const matching = preview.docRef === doc;
        if (!matching || preview.loading) {
            if (!matching && !preview.loading) task.spawn(ensureDocPreview(doc));
            return loadingState("渲染文档预览…");
        }
        const header = ui.row({ key: "doc-preview-head-" + doc.path, w: "full", px: 8, py: 6, gap: 6, align: "center" }, [
            ui.col({ grow: 1, shrink: true, minW: 0 }, [
                ui.text(doc.title, TITLE_STYLE),
                ui.text(doc.path, MONO_MUTED_STYLE, { shrink: true }),
            ]),
            ui.button({
                key: "doc-preview-source",
                text: "打开源码",
                label: "打开 JSON 源文件",
                size: "small",
                variant: "ghost",
                onPress: view.Handler(() => openFileInTab(doc.path, state.sessionId)),
            }),
        ]);
        const body = preview.error
            ? emptyState(preview.error)
            : ui.embed({
                  key: "doc-preview-embed-" + preview.embedId,
                  embed: preview.embedId,
                  w: "full",
                  h: "full",
                  grow: 1,
                  minH: 0,
                  radius: 0,
                  label: doc.title,
              });
        return ui.col({ key: "doc-preview-" + doc.path, w: "full", h: "full", minH: 0, grow: 1 }, [
            header,
            ui.divider(),
            body,
        ]);
    }

    const OVERVIEW_GROUPS = [
        { id: "l1", label: "L1 业务", types: ["business", "capability", "role"] },
        { id: "l2", label: "L2 架构与地图", types: ["architecture", "constraints", "contract", "domain-map", "data-model-map"] },
        { id: "domain", label: "领域模型", types: ["domain"] },
        { id: "data", label: "数据模型", types: ["data-model"] },
        { id: "glossary", label: "统一术语", types: ["glossary"] },
    ];

    function renderDocsOverview(view) {
        const docs = filteredDocs();
        const children = [
            ui.row({ key: "docs-overview-head", w: "full", gap: 8, align: "center" }, [
                ui.text("文档总览", { size: 13, weight: "semibold", color: "text-strong" }),
                ui.spacer(),
                ui.text(docs.length + " 篇文档", { size: 11, color: "text-weak", shrink: false }),
            ]),
        ];
        if (docs.length === 0) {
            children.push(ui.text("没有匹配的文档", { size: 12, color: "text-weak", px: 4, py: 8 }));
        }
        for (const group of OVERVIEW_GROUPS) {
            const items = docs
                .filter((doc) => doc.json && group.types.includes(doc.json.type))
                .sort((a, b) => (a.order || 999) - (b.order || 999) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
            if (items.length === 0) continue;
            children.push(
                ui.text(group.label, {
                    key: "overview-group-" + group.id,
                    size: 11,
                    weight: "semibold",
                    color: "text-weak",
                    pt: 6,
                }),
            );
            for (const doc of items) {
                children.push(
                    ui.col(
                        {
                            key: "overview-doc-" + doc.path,
                            w: "full",
                            minW: 0,
                            px: 10,
                            py: 8,
                            gap: 2,
                            radius: 6,
                            border: "border-weak",
                            fill: "surface-1",
                            hover: "surface-hover",
                            press: "surface-press",
                            role: "button",
                            label: doc.title,
                            onPress: view.Handler(() => selectDoc(doc.path)),
                        },
                        [
                            ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                                ui.text(doc.title, TITLE_STYLE),
                                ui.badge({ text: doc.kind, variant: "neutral", shrink: false }),
                            ]),
                            ui.text(doc.path, MONO_MUTED_STYLE, { shrink: true }),
                        ],
                    ),
                );
            }
        }
        return ui.col(
            { key: "docs-overview", w: "full", h: "full", minH: 0, grow: 1, scrollY: true, px: 12, py: 10, gap: 6 },
            children,
        );
    }

    function renderDocsInfo(view) {
        const selected = state.selectedDoc ? state.docByPath[state.selectedDoc] : null;
        if (selected && previewableDoc(selected)) return renderDocPreview(view, selected);
        return renderDocsOverview(view);
    }

    function renderPlansInfo(view) {
        return renderTopology(view, state.plansGraph, "plans", state.selectedPlan, selectPlan);
    }

    function checkObjectGroup(file, report) {
        const path = String(file || "");
        const planPaths = (report && report.planPaths) || [];
        if (state.planByPath[path] || planPaths.includes(path)) return "plans";
        if (
            state.docByPath[path] ||
            path.startsWith("docs/") ||
            path === "GLOSSARY.md" ||
            path === "GLOSSARY-MAP.md" ||
            path === ".opencode/scaffold.json"
        ) {
            return "docs";
        }
        return "source";
    }

    function checkObjects() {
        const report = state.checkReport;
        if (!report) return [];
        const map = new Map();
        for (const category of checkCategories()) {
            for (const item of category.items) {
                const file = String(item.file || "");
                if (!file) continue;
                if (!map.has(file)) {
                    const doc = state.docByPath[file];
                    const plan = state.planByPath[file];
                    map.set(file, {
                        file: file,
                        group: checkObjectGroup(file, report),
                        title: (doc && doc.title) || (plan && plan.title) || meta.basename(file) || file,
                        items: [],
                    });
                }
                map.get(file).items.push({
                    category: category.id,
                    label: category.label,
                    line: item.line || 0,
                    text: itemText(item),
                    noTrigger: !!item.noTrigger,
                    item: item,
                });
            }
        }
        const order = { docs: 0, plans: 1, source: 2 };
        return Array.from(map.values()).sort((a, b) => {
            if (order[a.group] !== order[b.group]) return order[a.group] - order[b.group];
            return a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
        });
    }

    function renderChecksInfo(view) {
        const report = state.checkReport;
        if (!report) {
            return ui.col({ key: "checks-info", w: "full", h: "full", pad: 12 }, [
                infoLine("还没有检查结果", "checks-info-empty"),
            ]);
        }
        const objects = checkObjects();
        const selected = objects.find((entry) => entry.file === state.selectedCheck) || objects[0] || null;
        if (!selected) {
            return ui.col({ key: "checks-info", w: "full", h: "full", grow: 1, pad: 12, gap: 6 }, [
                infoLine("上次刷新 " + formatDateTime(report.generatedAt), "checks-info-time"),
                infoLine("当前检查项全部通过。", "checks-info-clean"),
            ]);
        }
        const children = [
            infoLine(
                "上次刷新 " + formatDateTime(report.generatedAt) + " · 共 " + selected.items.length + " 项",
                "checks-info-time",
            ),
            ui.divider({ key: "checks-info-divider" }),
        ];
        selected.items.forEach((finding, index) => {
            const rowChildren = [
                ui.row({ w: "full", gap: 6, align: "center" }, [
                    ui.badge({ text: finding.label, variant: "neutral", shrink: false }),
                    finding.noTrigger ? ui.badge({ text: "no-trigger", variant: "warning", shrink: false }) : null,
                    ui.text(finding.line > 0 ? "第 " + finding.line + " 行" : "文件级", {
                        size: 11,
                        mono: true,
                        color: "text-weak",
                        shrink: false,
                    }),
                ].filter(Boolean)),
                ui.text(finding.text, { size: 12, color: "text-base", wrap: true }),
            ];
            children.push(
                ui.col(
                    {
                        key: "check-issue-" + index,
                        w: "full",
                        px: 12,
                        py: 6,
                        gap: 2,
                        radius: 4,
                        role: "button",
                        hover: "surface-hover",
                        press: "surface-press",
                        onPress: view.Handler(() => openFileInTab(selected.file, state.sessionId, finding.line)),
                    },
                    rowChildren,
                ),
            );
        });
        return ui.col(
            { key: "checks-info", w: "full", h: "full", minH: 0, grow: 1, scrollY: true, pb: 12, gap: 2 },
            children,
        );
    }

    function filteredDocs() {
        const all = listedDocs();
        const needle = filter.Text().trim().toLowerCase();
        if (!needle) return all;
        return all.filter((doc) => {
            const haystack = [doc.title, doc.path, doc.kind, doc.domain].join(" ").toLowerCase();
            return haystack.includes(needle);
        });
    }

    function filteredPlans() {
        const needle = filter.Text().trim().toLowerCase();
        if (!needle) return state.plans;
        return state.plans.filter((plan) => {
            const haystack = [plan.title, plan.path, plan.kind].join(" ").toLowerCase();
            return haystack.includes(needle);
        });
    }

    function buildDocTree(docs) {
        const root = { name: "docs", path: "docs", dirs: new Map(), files: [] };
        for (const doc of docs) {
            const rel = String(doc.path || "").replace(/^docs\//, "").split("/");
            let node = root;
            for (let i = 0; i < rel.length - 1; i++) {
                const seg = rel[i];
                if (!node.dirs.has(seg)) {
                    node.dirs.set(seg, {
                        name: seg,
                        path: node.path + "/" + seg,
                        dirs: new Map(),
                        files: [],
                    });
                }
                node = node.dirs.get(seg);
            }
            node.files.push(doc);
        }
        return root;
    }

    function countTreeDocs(node) {
        let count = node.files.length;
        for (const dir of node.dirs.values()) count += countTreeDocs(dir);
        return count;
    }

    function renderDocRow(view, doc, depth) {
        const selected = state.selectedDoc === doc.path;
        const indent = 4 + Math.max(0, depth || 0) * 14;
        return ui.row(
            {
                key: "doc-row-" + doc.path,
                w: "full",
                minW: 0,
                gap: 4,
                align: "center",
                radius: 4,
                hover: "surface-hover",
                selected: selected,
                pl: indent,
                pr: 4,
            },
            [
                ui.col(
                    {
                        key: "doc-row-main-" + doc.path,
                        grow: 1,
                        shrink: true,
                        minW: 0,
                        px: 4,
                        py: 6,
                        gap: 2,
                        role: "button",
                        label: doc.title,
                        onPress: view.Handler(() => selectDoc(doc.path)),
                    },
                    [
                        ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                            ui.text(doc.title, TITLE_STYLE),
                            ui.badge({
                                text: doc.kind,
                                variant: doc.isHtml ? "accent" : "neutral",
                                shrink: false,
                            }),
                        ]),
                        ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                            ui.text(doc.path, MONO_MUTED_STYLE, { shrink: true }),
                            doc.todos && doc.todos.total > 0
                                ? ui.text(doc.todos.done + "/" + doc.todos.total, {
                                      size: 11,
                                      color: "text-weak",
                                      tabular: true,
                                      shrink: false,
                                  })
                                : null,
                        ].filter(Boolean)),
                    ],
                ),
                ui.button({
                    key: "doc-open-" + doc.path,
                    text: "打开",
                    label: "打开文件",
                    help: "打开原生文件 tab",
                    size: "small",
                    variant: "ghost",
                    minW: 44,
                    shrink: false,
                    onPress: view.Handler(() => openFileInTab(doc.path, state.sessionId)),
                }),
            ],
        );
    }

    function renderDocTree(view, node, depth, searching) {
        const out = [];
        const files = node.files
            .slice()
            .sort((a, b) => (a.order || 999) - (b.order || 999) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
        for (const doc of files) out.push(renderDocRow(view, doc, depth));
        const dirs = Array.from(node.dirs.values()).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        for (const dir of dirs) {
            const collapsed = !searching && !!state.docTreeCollapsed[dir.path];
            out.push(
                ui.row(
                    {
                        key: "doc-dir-" + dir.path,
                        w: "full",
                        minW: 0,
                        gap: 4,
                        align: "center",
                        radius: 4,
                        hover: "surface-hover",
                        pl: 4 + depth * 14,
                        pr: 4,
                    },
                    [
                        ui.row(
                            {
                                key: "doc-dir-main-" + dir.path,
                                grow: 1,
                                shrink: true,
                                minW: 0,
                                gap: 6,
                                align: "center",
                                py: 6,
                                px: 4,
                                role: "button",
                                label: dir.name + " 目录",
                                onPress: view.Handler(() => {
                                    state.docTreeCollapsed[dir.path] = !state.docTreeCollapsed[dir.path];
                                    fire();
                                }),
                            },
                            [
                                ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak", shrink: false }),
                                ui.text(dir.name + "/", { size: 12, weight: "semibold", color: "text-base", truncate: true, shrink: true }),
                                ui.text(String(countTreeDocs(dir)), { size: 10, color: "text-weak", shrink: false }),
                            ],
                        ),
                    ],
                ),
            );
            if (!collapsed) out.push(...renderDocTree(view, dir, depth + 1, searching));
        }
        return out;
    }

    function renderPlanRow(view, plan) {
        const selected = state.selectedPlan === plan.path;
        return ui.row(
            {
                key: "plan-row-" + plan.path,
                w: "full",
                minW: 0,
                gap: 4,
                align: "center",
                radius: 4,
                hover: "surface-hover",
                selected: selected,
            },
            [
                ui.col(
                    {
                        key: "plan-row-main-" + plan.path,
                        grow: 1,
                        shrink: true,
                        minW: 0,
                        px: 4,
                        py: 6,
                        gap: 2,
                        role: "button",
                        label: plan.title,
                        onPress: view.Handler(() => selectPlan(plan.path)),
                    },
                    [
                        ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                            ui.text(plan.title, TITLE_STYLE),
                            ui.badge({
                                text: plan.kind,
                                variant: plan.absolute ? "accent" : "neutral",
                                shrink: false,
                            }),
                        ]),
                        ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                            ui.text(plan.path, MONO_MUTED_STYLE, { shrink: true }),
                            plan.todos && plan.todos.total > 0
                                ? ui.badge({
                                      text: plan.todos.done + "/" + plan.todos.total,
                                      variant: "neutral",
                                      shrink: false,
                                  })
                                : null,
                        ].filter(Boolean)),
                    ],
                ),
                ui.button({
                    key: "plan-open-" + plan.path,
                    text: "打开",
                    label: "打开文件",
                    help: "打开原生文件 tab",
                    size: "small",
                    variant: "ghost",
                    minW: 44,
                    shrink: false,
                    onPress: view.Handler(() => openFileInTab(plan.path, state.sessionId)),
                }),
            ],
        );
    }

    function renderDocPane(view, props) {
        const all = listedDocs();
        if (state.docsLoading && state.docs.length === 0) return loadingState("加载文档…");
        if (state.docsError && state.docs.length === 0) return emptyState(state.docsError);
        if (all.length === 0) {
            return emptyState("这个工作区没有可预览的 JSON 文档。\n在 docs/ 下创建符合 schema 的 .json 文档后会自动显示。");
        }
        const docs = filteredDocs();
        const searching = filter.Text().trim().length > 0;
        const selected = state.selectedDoc ? state.docByPath[state.selectedDoc] : null;
        const overviewSelected = !(selected && previewableDoc(selected));
        const rootRow = ui.row(
            {
                key: "doc-tree-root",
                w: "full",
                minW: 0,
                gap: 4,
                align: "center",
                radius: 4,
                hover: "surface-hover",
                selected: overviewSelected,
                px: 4,
                py: 6,
                role: "button",
                label: "文档总览",
                onPress: view.Handler(() => selectDocsOverview()),
            },
            [
                ui.row({ grow: 1, shrink: true, minW: 0, gap: 6, align: "center" }, [
                    ui.text("▾", { size: 11, color: "text-weak", shrink: false }),
                    ui.text("docs/", { size: 12, weight: "semibold", color: "text-base", truncate: true, shrink: true }),
                    ui.text(String(all.length), { size: 10, color: "text-weak", shrink: false }),
                ]),
            ],
        );
        const tree = docs.length ? renderDocTree(view, buildDocTree(docs), 1, searching) : [rootRow];
        const sidebar = ui.col(
            { key: "docs-list", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 2 },
            docs.length === 0
                ? [rootRow, ui.text("没有匹配的文档", { size: 12, color: "text-weak", pl: 18, py: 6 })]
                : [rootRow, ...tree],
        );
        return renderSplitLayout(view, sidebar, renderDocsInfo(view));
    }

    function renderPlansPane(view, props) {
        if (state.plansLoading && state.plans.length === 0) return loadingState("加载计划…");
        if (!state.plansLoading && state.plans.length === 0 && state.plansError) {
            return emptyState(state.plansError);
        }
        if (state.plans.length === 0) {
            return emptyState("没有找到计划。\n~/.opencode/plan/*.md 或 .scratch/ 下的 Markdown 会显示在这里。");
        }
        const plans = filteredPlans();
        const children = [];
        if (state.plansError) {
            children.push(
                ui.text(state.plansError, {
                    key: "plans-error",
                    size: 11,
                    color: "status-warning",
                    wrap: true,
                    px: 8,
                    py: 6,
                }),
            );
        }
        if (plans.length === 0) {
            children.push(ui.text("没有匹配的计划", { size: 12, color: "text-weak", px: 8, py: 8 }));
        } else {
            for (const item of plans) children.push(renderPlanRow(view, item));
        }
        const sidebar = ui.col(
            { key: "plans-list", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 2 },
            children,
        );
        return renderSplitLayout(view, sidebar, renderPlansInfo(view));
    }

    function checkCategories() {
        const report = state.checkReport;
        const cats = (report && report.categories) || {};
        return [
            { id: "links", label: "链接与锚点", items: Array.isArray(cats.links) ? cats.links : [] },
            { id: "paths", label: "路径引用", items: Array.isArray(cats.paths) ? cats.paths : [] },
            { id: "config", label: "配置", items: Array.isArray(cats.config) ? cats.config : [] },
            { id: "structure", label: "结构检查", items: Array.isArray(cats.structure) ? cats.structure : [] },
            { id: "debt", label: "技术债", items: Array.isArray(cats.debt) ? cats.debt : [] },
        ];
    }

    function renderCheckFinding(view, item, key, sessionId, selected, selectKey) {
        return ui.col(
            {
                key: key,
                w: "full",
                px: 12,
                py: 6,
                gap: 2,
                radius: 4,
                role: "button",
                hover: "surface-hover",
                selected: selected,
                onPress: view.Handler(() => selectCheck(selectKey)),
            },
            [
                ui.row({ w: "full", gap: 6, align: "center" }, [
                    ui.icon("warning", {
                        size: 14,
                        color: item.noTrigger ? "status-warning" : "text-weak",
                    }),
                    ui.text(item.file + ":" + item.line, {
                        size: 12,
                        mono: true,
                        color: "text-strong",
                        truncate: true,
                        shrink: true,
                    }),
                    item.noTrigger ? ui.badge({ text: "no-trigger", variant: "warning" }) : null,
                ].filter(Boolean)),
                ui.text(
                    itemText(item),
                    { size: 12, color: "text-weak", wrap: true },
                ),
            ],
        );
    }

    function renderChecksPane(view, props) {
        if (!state.checkReport) {
            if (state.checkLoading || state.checkRunning) return loadingState("正在检查文档…");
            if (state.checkError) return emptyState(state.checkError);
            return emptyState("还没有检查结果，点击右上角刷新。");
        }
        if (state.checkError) {
            // keep showing the last report; surface the error on the right
        }
        const objects = checkObjects();
        if (objects.length && !objects.some((entry) => entry.file === state.selectedCheck)) {
            state.selectedCheck = objects[0].file;
        }
        const groupDefs = [
            { id: "docs", label: "文档" },
            { id: "plans", label: "计划" },
            { id: "source", label: "源码" },
        ];
        const sidebarChildren = [];
        if (state.checkError) {
            sidebarChildren.push(
                ui.text("刷新失败：" + state.checkError, {
                    key: "check-error",
                    size: 11,
                    color: "status-warning",
                    wrap: true,
                    px: 8,
                    py: 4,
                }),
            );
        }
        if (objects.length === 0) {
            sidebarChildren.push(
                ui.text("没有发现问题的文档、计划或源码。", {
                    key: "checks-side-empty",
                    size: 12,
                    color: "text-weak",
                    wrap: true,
                    px: 8,
                    py: 8,
                }),
            );
        }
        for (const group of groupDefs) {
            const items = objects.filter((entry) => entry.group === group.id);
            if (items.length === 0) continue;
            sidebarChildren.push(
                ui.row(
                    { key: "check-group-" + group.id, w: "full", px: 8, pt: 8, pb: 4, gap: 6, align: "center" },
                    [
                        ui.text(group.label, { size: 11, weight: "semibold", color: "text-weak" }),
                        ui.badge({ text: String(items.length), variant: "neutral" }),
                    ],
                ),
            );
            for (const entry of items) {
                const selected = state.selectedCheck === entry.file;
                sidebarChildren.push(
                    ui.row(
                        {
                            key: "check-file-" + entry.file,
                            w: "full",
                            minW: 0,
                            gap: 6,
                            align: "center",
                            radius: 4,
                            hover: "surface-hover",
                            press: "surface-press",
                            selected: selected,
                            role: "button",
                            label: entry.title,
                            onPress: view.Handler(() => selectCheck(entry.file)),
                        },
                        [
                            ui.col({ grow: 1, shrink: true, minW: 0, px: 4, py: 5, gap: 1 }, [
                                ui.text(entry.title, TITLE_STYLE),
                                ui.text(entry.file, MONO_MUTED_STYLE, { shrink: true }),
                            ]),
                            ui.badge({
                                text: String(entry.items.length),
                                variant: "warning",
                                shrink: false,
                            }),
                        ],
                    ),
                );
            }
        }
        const sidebar = ui.col(
            { key: "checks-sidebar", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 1 },
            sidebarChildren,
        );
        return renderSplitLayout(view, sidebar, renderChecksInfo(view));
    }

    async function openScaffoldMenu() {
        if (!Menu || typeof Menu.OpenAsync !== "function") {
            Toast.Info("当前环境不支持菜单");
            return;
        }
        let picked = null;
        try {
            picked = await Menu.OpenAsync({
                anchorKey: "project-controls",
                label: "工程脚手架",
                items: [
                    { kind: "group", title: "规则强度" },
                    {
                        id: "mode:lite",
                        title: "lite",
                        detail: "直接做，更小方案顺口提",
                        checked: state.ruleMode === "lite",
                    },
                    {
                        id: "mode:full",
                        title: "full",
                        detail: "缺信息先问，最小完整改并校验",
                        checked: state.ruleMode === "full",
                    },
                    {
                        id: "mode:grill",
                        title: "grill",
                        detail: "分轮追问，方案确认后再做",
                        checked: state.ruleMode === "grill",
                    },
                    { kind: "separator" },
                    { id: "close", title: "关闭工程脚手架", danger: true },
                ],
            });
        } catch (error) {
            Toast.Info("打开菜单失败：" + messageOf(error));
            return;
        }
        if (!picked) return;
        if (picked === "close") {
            await setProjectEnabled(false);
            return;
        }
        if (picked.indexOf("mode:") === 0) {
            await setRuleMode(picked.slice(5));
        }
    }

    function renderProjectGate(view) {
        const directory = String(state.projectDir || "");
        if (state.projectBusy || state.projectLoading || state.projectStatus === "unknown") {
            return loadingState(state.projectBusy ? "写入项目配置…" : "检查项目状态…");
        }
        return ui.col({ key: "project-gate-" + directory, w: "full", h: "full", grow: 1, minH: 0, center: true, pad: 24, gap: 12 }, [
            ui.text("工程脚手架已关闭", { size: 15, weight: "semibold", color: "text-strong" }),
            ui.text("不注入规则、不加载 skills、不运行检查。", {
                size: 12,
                color: "text-weak",
                wrap: true,
                textAlign: "center",
            }),
            state.projectError
                ? ui.text("操作失败：" + state.projectError, {
                      size: 11,
                      color: "status-warning",
                      wrap: true,
                      textAlign: "center",
                  })
                : null,
            ui.row({ gap: 8, align: "center" }, [
                ui.button({
                    key: "scaffold-enable",
                    text: "启用",
                    variant: "primary",
                    onPress: view.Handler(() => setProjectEnabled(true)),
                }),
            ]),
        ].filter(Boolean));
    }

    function renderPanel(view, props) {
        const activeTab = state.tab;
        if (state.projectStatus !== "enabled") {
            return renderProjectGate(view);
        }
        const findingCount =
            state.checkReport && state.checkReport.summary ? state.checkReport.summary.total : null;
        const tabItems = [
            { id: TAB_DOCS, label: "文档", icon: "file-document", badge: String(listedDocs().length) },
            {
                id: TAB_PLANS,
                label: "计划",
                icon: "checklist",
                badge: state.plans.length > 0 ? String(state.plans.length) : undefined,
            },
            {
                id: TAB_CHECKS,
                label: "文档检查",
                icon: "review",
                badge: findingCount !== null ? String(findingCount) : undefined,
            },
            {
                id: TAB_CONTRACTS,
                label: "契约",
                icon: "code",
            },
        ];

        const toolbarChildren = [
            ui.tabs({
                key: "tabs",
                items: tabItems,
                value: activeTab,
                size: "small",
                onChange: view.Handler((event) => {
                    if (
                        event.value === TAB_DOCS ||
                        event.value === TAB_CONTRACTS ||
                        event.value === TAB_PLANS ||
                        event.value === TAB_CHECKS
                    ) {
                        state.tab = event.value;
                        if (event.value === TAB_CHECKS && !state.checkReport && !state.checkRunning && !state.checkLoading) {
                            requestCheck("tab");
                        }
                        if (event.value === TAB_CONTRACTS) startCodegraphLoad();
                        fire();
                    }
                }),
            }),
            ui.spacer(),
        ];
        if (activeTab === TAB_DOCS || activeTab === TAB_PLANS) {
            toolbarChildren.push(
                ui.field({
                    key: "filter",
                    editor: filter,
                    placeholder: activeTab === TAB_DOCS ? "筛选文档…" : "筛选计划…",
                    size: "small",
                    w: 180,
                    clearable: filter.Text().length > 0,
                }),
            );
        }
        toolbarChildren.push(
            ui.button({
                key: "project-controls",
                text: "规则 · " + state.ruleMode,
                label: "规则强度与关闭项目",
                help: "调整规则强度或关闭工程脚手架",
                variant: "ghost",
                size: "small",
                disabled: state.projectBusy,
                onPress: view.Handler(() => openScaffoldMenu()),
            }),
            ui.iconButton({
                key: "refresh",
                icon: "refresh",
                label: "刷新",
                size: "small",
                onPress: view.Handler(() => refreshAll()),
            }),
        );

        const toolbar = ui.row(
            { w: "full", px: 8, py: 8, gap: 8, align: "center", fill: "bg-base" },
            toolbarChildren,
        );

        let body;
        if (activeTab === TAB_DOCS) body = renderDocPane(view, props);
        else if (activeTab === TAB_CONTRACTS) body = renderContractsPane(view, props);
        else if (activeTab === TAB_PLANS) body = renderPlansPane(view, props);
        else body = renderChecksPane(view, props);

        return ui.col({ w: "full", h: "full", fill: "bg-base" }, [toolbar, ui.divider(), body]);
    }
});
