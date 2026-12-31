// opencode-canon GUI plugin: Documents / Plans / Contracts side panel for OpenCode Desktop.

const plugin = require("@opencode/plugin");
const ui = require("@opencode/ui");
const meta = require("./meta");
const docSchema = require("./doc-schema");
const contractSchema = require("./contract-schema");
const contractRender = require("./contract-render");
const debtSchema = require("./debt-schema");
const debtRender = require("./debt-render");
const scanIgnore = require("./scan-ignore");
const codegraph = require("./codegraph");

const PANEL = "docs";
const TAB_DOCS = "docs";
const TAB_CONTRACTS = "contracts";
const TAB_PLANS = "plans";
const TAB_MATERIALS = "materials";
const TAB_DEBTS = "debts";
const SOURCE_DOCS = "docs";
const SOURCE_PLANS = "plans";
const SOURCE_CONTRACTS = "contracts";
const SOURCE_DEBTS = "debts";
const CODEGRAPH_CONFIG_PATH = "codegraph.json";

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
    let Server = null;
    try {
        Server = ctx.GetService("Server");
    } catch {
        Server = null;
    }
    const Layout = ctx.GetService("Layout");
    const Process = ctx.GetService("Process");
    const I18n = ctx.GetService("I18n");
    const Theme = ctx.GetService("Theme");
    const Toast = ctx.GetService("Toast");
    const Links = ctx.GetService("Links");
    const Menu = ctx.GetService("Menu");
    let Embeds = null;
    let Composer = null;
    let Dialog = null;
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
    try {
        Dialog = ctx.GetService("Dialog");
    } catch {
        Dialog = null;
    }

    const changed = ctx.CreateSignal();
    let disposed = false;
    let codegraphPollTimer = null;
    const codegraphSyncs = new Map();
    let contractRefreshBusy = null;
    let contractDetailPollKey = "";
    let selectedPollTimer = null;
    let selectedPolling = false;
    let docsReloadPending = false;
    let plansRefreshing = false;
    let materialsRefreshing = false;
    let materialsReloadPending = false;
    let debtsReloadPending = false;
    let sidebarAnim = 0;
    const generations = { docs: 0, debts: 0, contracts: 0 };

    const state = {
        tab: TAB_DOCS,
        directory: "",
        docs: [],
        docByPath: {},
        docsLoading: false,
        docsError: "",
        docsLoadedFor: null,
        plansMetaKey: "",
        plans: [],
        planByPath: {},
        plansLoading: false,
        plansError: "",
        plansLoadedFor: null,
        selectedDoc: null,
        docTypeFilter: "all",
        materialNodes: {},
        materialLoadedFor: null,
        materialLoading: false,
        materialError: "",
        materialFilter: "all",
        materialExpanded: {},
        materialDirLoading: {},
        selectedMaterial: null,
        materialHeadings: {},
        sidebarCollapsed: false,
        sidebarSize: 280,
        selectedPlan: null,
        docTreeCollapsed: {},
        outlineCollapsed: {},
        fileOpenMode: {},
        splitSize: 280,
        sessionId: "",
        pending: { query: "", docPath: "", planPath: "", topology: null },
        projectDir: "",
        projectStatus: "unknown",
        projectLoading: false,
        projectBusy: false,
        projectError: "",
        ruleMode: "none",
        codegraphStatus: null,
        codegraphStatusLoading: false,
        codegraphStatusError: "",
        codegraphPollCount: 0,
        contractKey: "",
        contractsLoaded: false,
        contractEntries: [],
        contractIssues: [],
        contractLoading: false,
        contractError: "",
        contractSyncing: false,
        contractSyncedFor: null,
        selectedContract: null,
        contractKindFilter: "all",
        contractTreeCollapsed: {},
        contractAutoLoadedFor: null,
        contractPreview: { entryRef: null, graphRef: null, graphError: "", embedId: null, loading: false, error: "" },
        topologyKey: "",
        topologyTree: null,
        topologyLoading: false,
        topologyError: "",
        debts: [],
        debtIssues: [],
        debtLoading: false,
        debtError: "",
        debtText: "",
        debtsLoadedFor: null,
        selectedDebt: null,
        debtKindFilter: "all",
        debtSeverityFilter: "all",
        debtTreeCollapsed: {},
        debtPreview: { entryRef: null, embedId: null, loading: false, error: "" },
    };

    function fire() {
        if (!disposed) changed.Fire();
    }

    function previewableDoc(doc) {
        return !!(doc && doc.isContentDoc);
    }

    async function readScanExcludePatterns() {
        try {
            const result = await Workspace.ReadFileAsync(CODEGRAPH_CONFIG_PATH);
            if (result && typeof result.text === "string") return scanIgnore.parseExcludePatterns(result.text);
        } catch {
            // no codegraph.json or unreadable
        }
        return [];
    }

    function closeContractPreview() {
        const current = state.contractPreview;
        if (current && current.embedId && Embeds && typeof Embeds.Close === "function") {
            try {
                Embeds.Close(current.embedId);
            } catch {
                // ignore
            }
        }
        state.contractPreview = { entryRef: null, graphRef: null, graphError: "", embedId: null, loading: false, error: "" };
    }

    function closeDebtPreview() {
        const current = state.debtPreview;
        if (current && current.embedId && Embeds && typeof Embeds.Close === "function") {
            try {
                Embeds.Close(current.embedId);
            } catch {
                // ignore
            }
        }
        state.debtPreview = { entryRef: null, embedId: null, loading: false, error: "" };
    }

    function handleEmbedMessage(embedId, payload) {
        if (!payload || typeof payload !== "object") return;
        if (payload.type === "doc-debug") return;
        if (payload.type === "contract-quote") {
            handleContractQuote(embedId, payload);
            return;
        }
        if (payload.type === "contract-open") {
            if (!state.contractPreview || embedId !== state.contractPreview.embedId) return;
            const file = String(payload.filePath || "");
            if (file) openFileInTab(file, state.sessionId, Number(payload.line || 0));
            return;
        }
        if (payload.type === "debt-quote") {
            handleDebtQuote(embedId, payload);
            return;
        }
        if (payload.type === "debt-open") {
            if (!state.debtPreview || embedId !== state.debtPreview.embedId) return;
            const file = String(payload.filePath || "");
            if (file) openFileInTab(file, state.sessionId, Number(payload.line || 0));
            return;
        }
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

    function handleContractQuote(embedId, payload) {
        if (!payload || payload.type !== "contract-quote") return;
        if (!state.contractPreview || embedId !== state.contractPreview.embedId) return;
        const text = String(payload.text || "").trim();
        if (!text) return;
        const composer = getComposerService();
        if (!composer || typeof composer.AttachQuote !== "function") {
            Toast.Info("当前没有可用的对话输入框，无法引用");
            return;
        }
        const label = String(payload.label || "契约");
        const source = String(payload.source || "");
        try {
            composer.AttachQuote({ text: text, label: label, source: source, focus: true });
        } catch (error) {
            Toast.Info("引用失败：" + messageOf(error));
        }
    }

    function handleDebtQuote(embedId, payload) {
        if (!payload || payload.type !== "debt-quote") return;
        if (!state.debtPreview || embedId !== state.debtPreview.embedId) return;
        const text = String(payload.text || "").trim();
        if (!text) return;
        const composer = getComposerService();
        if (!composer || typeof composer.AttachQuote !== "function") {
            Toast.Info("当前没有可用的对话输入框，无法引用");
            return;
        }
        const label = String(payload.label || "技术债");
        const source = String(payload.source || "");
        try {
            composer.AttachQuote({ text: text, label: label, source: source, focus: true });
        } catch (error) {
            Toast.Info("引用失败：" + messageOf(error));
        }
    }

    async function ensureContractPreview(entry) {
        const graph = state.topologyTree;
        const graphError = state.topologyError || "";
        const current = state.contractPreview;
        if (current.entryRef === entry && current.graphRef === graph && current.graphError === graphError && (current.embedId || current.loading)) return;
        closeContractPreview();
        state.contractPreview = { entryRef: entry, graphRef: graph, graphError: graphError, embedId: null, loading: true, error: "" };
        fire();
        if (!Embeds || typeof Embeds.CreateAsync !== "function" || (typeof Embeds.Available === "function" && !Embeds.Available())) {
            state.contractPreview = { entryRef: entry, graphRef: graph, graphError: graphError, embedId: null, loading: false, error: "当前环境不支持内嵌契约预览（需要 embeds 能力）" };
            fire();
            return;
        }
        try {
            const html = contractRender.buildContractHtml({
                entry: entry,
                graph: graph,
                graphError: graphError,
                graphLoading: !!state.topologyLoading && !graph,
            });
            if (disposed || state.selectedContract !== entry.key || state.contractPreview.entryRef !== entry) return;
            const embedId = await Embeds.CreateAsync({ html: html, title: entry.node.name || entry.title || "契约" });
            const still = state.contractPreview;
            if (disposed || state.selectedContract !== entry.key || still.entryRef !== entry || still.graphRef !== graph || still.graphError !== graphError) {
                try {
                    Embeds.Close(embedId);
                } catch {
                    // ignore
                }
                return;
            }
            still.embedId = embedId;
            still.loading = false;
            fire();
        } catch (error) {
            if (state.selectedContract === entry.key && state.contractPreview.entryRef === entry) {
                state.contractPreview = { entryRef: entry, graphRef: graph, graphError: graphError, embedId: null, loading: false, error: "渲染契约预览失败：" + messageOf(error) };
                fire();
            }
        }
    }

    async function ensureDebtPreview(entry) {
        const current = state.debtPreview;
        if (current.entryRef === entry && (current.embedId || current.loading)) return;
        closeDebtPreview();
        state.debtPreview = { entryRef: entry, embedId: null, loading: true, error: "" };
        fire();
        if (!Embeds || typeof Embeds.CreateAsync !== "function" || (typeof Embeds.Available === "function" && !Embeds.Available())) {
            state.debtPreview = { entryRef: entry, embedId: null, loading: false, error: "当前环境不支持内嵌技术债预览（需要 embeds 能力）" };
            fire();
            return;
        }
        try {
            const html = debtRender.buildDebtHtml({ entry: entry });
            if (disposed || state.selectedDebt !== entry.key || state.debtPreview.entryRef !== entry) return;
            const embedId = await Embeds.CreateAsync({ html: html, title: entry.title || "技术债" });
            const still = state.debtPreview;
            if (disposed || state.selectedDebt !== entry.key || still.entryRef !== entry) {
                try {
                    Embeds.Close(embedId);
                } catch {
                    // ignore
                }
                return;
            }
            still.embedId = embedId;
            still.loading = false;
            fire();
        } catch (error) {
            if (state.selectedDebt === entry.key && state.debtPreview.entryRef === entry) {
                state.debtPreview = { entryRef: entry, embedId: null, loading: false, error: "渲染技术债预览失败：" + messageOf(error) };
                fire();
            }
        }
    }

    if (Embeds && Embeds.Message && typeof Embeds.Message.Connect === "function") {
        Embeds.Message.Connect((embedId, payload) => handleEmbedMessage(embedId, payload));
    }

    function resetForDirectory(directory) {
        closeContractPreview();
        closeDebtPreview();
        state.directory = directory;
        state.outlineCollapsed = {};
        state.codegraphStatus = null;
        state.codegraphStatusError = "";
        state.codegraphPollCount = 0;
        state.contractKey = "";
        state.contractsLoaded = false;
        state.contractEntries = [];
        state.contractIssues = [];
        state.contractLoading = false;
        state.contractError = "";
        state.contractSyncing = false;
        state.contractSyncedFor = null;
        state.selectedContract = null;
        state.contractKindFilter = "all";
        state.contractTreeCollapsed = {};
        state.contractAutoLoadedFor = null;
        state.topologyKey = "";
        state.topologyTree = null;
        state.topologyLoading = false;
        state.topologyError = "";
        state.debts = [];
        state.debtIssues = [];
        state.debtLoading = false;
        state.debtError = "";
        state.debtsLoadedFor = null;
        state.selectedDebt = null;
        state.debtKindFilter = "all";
        state.debtSeverityFilter = "all";
        state.debtTreeCollapsed = {};
        state.selectedDoc = null;
        state.docTypeFilter = "all";
        state.materialNodes = {};
        state.materialLoadedFor = null;
        state.materialLoading = false;
        state.materialError = "";
        state.materialFilter = "all";
        state.materialExpanded = {};
        state.materialDirLoading = {};
        state.selectedMaterial = null;
        state.materialHeadings = {};
        state.selectedPlan = null;
        state.docTreeCollapsed = {};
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
        state.plansMetaKey = "";
        state.pending = { query: "", docPath: "", planPath: "", topology: null };
        generations.docs += 1;
        generations.debts += 1;
        generations.contracts += 1;
        docsReloadPending = false;
        debtsReloadPending = false;
        materialsReloadPending = false;
        contractRefreshBusy = null;
        contractDetailPollKey = "";
    }

    // ---- unified refresh coordinator ---------------------------------------

    function refreshSourceAvailable() {
        return !!state.directory && state.projectStatus === "enabled";
    }

    function stopSelectedPoll() {
        if (selectedPollTimer == null) return;
        try {
            task.cancel(selectedPollTimer);
        } catch {
            // ignore
        }
        selectedPollTimer = null;
    }

    function pollSelectedOnce() {
        if (disposed || state.projectStatus !== "enabled" || !state.directory) return;
        if (selectedPolling) return;
        let job = null;
        if (state.tab === TAB_DOCS) {
            if (!state.docsLoading) {
                job = async () => {
                    let changed = false;
                    try {
                        changed = await docsListChanged();
                    } catch {
                        changed = false;
                    }
                    if (changed) {
                        loadDocsIfNeeded(true);
                        return;
                    }
                    const doc = state.selectedDoc ? state.docByPath[state.selectedDoc] : null;
                    if (doc && previewableDoc(doc)) await reloadDocFromDisk(doc.path, true);
                };
            }
        } else if (state.tab === TAB_PLANS) {
            if (!plansRefreshing) {
                job = async () => {
                    const changed = await refreshPlans(false);
                    if (changed) return;
                    const plan = state.selectedPlan ? state.planByPath[state.selectedPlan] : null;
                    if (plan) await reloadPlanFromDisk(plan, true);
                };
            }
        } else if (state.tab === TAB_MATERIALS) {
            job = async () => {
                const node = state.selectedMaterial ? state.materialNodes[state.selectedMaterial] : null;
                if (node && !node.isDir && node.types.includes("md")) await reloadMaterialFromDisk(node.path, true);
            };
        } else if (state.tab === TAB_CONTRACTS) {
            if (state.selectedContract && !state.contractLoading && !state.contractSyncing && !state.topologyLoading) {
                job = () => refreshSelectedContractDetail();
            }
        } else if (state.tab === TAB_DEBTS) {
            if (!state.debtLoading) job = () => pollDebtsOnce();
        }
        if (!job) return;
        selectedPolling = true;
        task.spawn(async () => {
            try {
                await job();
            } finally {
                selectedPolling = false;
            }
        });
    }

    function startSelectedPoll() {
        stopSelectedPoll();
        if (disposed || state.projectStatus !== "enabled" || !state.directory) return;
        selectedPollTimer = task.delay(1, () => {
            selectedPollTimer = null;
            if (disposed || state.projectStatus !== "enabled" || !state.directory) return;
            pollSelectedOnce();
            startSelectedPoll();
        });
    }

    let statePollTimer = null;
    async function syncProjectState() {
        const directory = state.projectDir || state.directory;
        if (disposed || !directory || state.projectBusy || state.projectLoading || state.projectStatus === "unknown") return;
        let current;
        try {
            current = await callScaffoldRpc("getState", {}, directory);
        } catch {
            return;
        }
        if (disposed || (state.projectDir || state.directory) !== directory) return;
        const status = current && current.enabled === true ? "enabled" : "disabled";
        const mode = normalizeRuleMode(current && current.mode);
        if (status === state.projectStatus) {
            if (mode !== state.ruleMode) {
                state.ruleMode = mode;
                fire();
            }
            return;
        }
        state.ruleMode = mode;
        state.projectStatus = status;
        if (status === "enabled") {
            ensureLoaded(directory);
            activateTabSurface();
            startSelectedPoll();
        } else {
            stopSelectedPoll();
            resetForDirectory(directory);
        }
        fire();
    }

    function startStatePoll() {
        if (disposed || statePollTimer != null) return;
        statePollTimer = task.delay(2, () => {
            statePollTimer = null;
            if (disposed) return;
            task.spawn(async () => {
                try {
                    await syncProjectState();
                } finally {
                    startStatePoll();
                }
            });
        });
    }

    function activateTabSurface() {
        if (!refreshSourceAvailable()) return;
        const tab = state.tab;
        if (tab === TAB_PLANS) {
            task.spawn(() => refreshPlans(true));
        } else if (tab === TAB_MATERIALS) {
            if (state.materialLoadedFor !== state.directory && !materialsRefreshing) task.spawn(() => refreshMaterials());
        } else if (tab === TAB_DEBTS) {
            ensureDebtsLoaded(true);
        } else if (tab === TAB_CONTRACTS) {
            if (state.contractAutoLoadedFor !== state.directory) {
                state.contractAutoLoadedFor = state.directory;
                state.contractKey = "";
                task.spawn(() => refreshContractsNow());
            }
        }
    }

    function reloadTabOnEntry(tab) {
        if (!refreshSourceAvailable()) return;
        if (tab === TAB_DOCS) {
            loadDocsIfNeeded(true);
        } else if (tab === TAB_PLANS) {
            task.spawn(() => refreshPlans(true));
        } else if (tab === TAB_MATERIALS) {
            task.spawn(() => refreshMaterials());
        } else if (tab === TAB_DEBTS) {
            ensureDebtsLoaded(true);
        } else if (tab === TAB_CONTRACTS) {
            manualRefreshContracts();
        }
    }

    // ---- project enable/disable -------------------------------------------

    const RULE_LABELS = { none: "无", lean: "精简", grill: "确认" };

    function ruleLabel(mode) {
        return RULE_LABELS[mode] || RULE_LABELS.none;
    }

    function normalizeRuleMode(value) {
        const mode = String(value || "").trim().toLowerCase();
        if (mode === "ultra") return "grill";
        if (mode === "lite" || mode === "full") return "lean";
        return ["none", "lean", "grill"].includes(mode) ? mode : "none";
    }

    async function callScaffoldRpc(method, input, directory) {
        if (!Server || typeof Server.RpcAsync !== "function") {
            throw new Error("当前环境不支持服务端 RPC");
        }
        const options = directory ? { directory } : undefined;
        const result = await Server.RpcAsync("opencode-canon", method, input || {}, options);
        if (!result || !result.ok) {
            const error = result && (result.error || result.message || result.json);
            const message = typeof error === "string" ? error : error && error.message ? error.message : "RPC 调用失败";
            throw new Error(message);
        }
        const body = result.json;
        if (body && typeof body === "object" && !Array.isArray(body) && Object.prototype.hasOwnProperty.call(body, "output")) {
            const output = body.output;
            if (output && typeof output === "object" && !Array.isArray(output)) return output;
        }
        return body && typeof body === "object" && !Array.isArray(body) ? body : {};
    }

    async function readRuleMode() {
        try {
            const current = await callScaffoldRpc("getState", {}, state.projectDir || state.directory);
            return normalizeRuleMode(current && current.mode);
        } catch {
            return "none";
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
        if (!["none", "lean", "grill"].includes(mode) || state.projectBusy) return;
        state.projectBusy = true;
        state.projectError = "";
        fire();
        try {
            const next = await callScaffoldRpc("setMode", { mode }, state.projectDir || state.directory);
            state.ruleMode = normalizeRuleMode(next && next.mode);
            Toast.Info("规则强度：" + ruleLabel(state.ruleMode));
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
        let mode = "none";
        try {
            const current = await callScaffoldRpc("getState", {}, dir);
            status = current && current.enabled === true ? "enabled" : "disabled";
            mode = normalizeRuleMode(current && current.mode);
        } catch (error) {
            status = "disabled";
            mode = "none";
            state.projectError = "读取项目状态失败：" + messageOf(error);
        }
        if (disposed || state.projectDir !== dir) return;
        state.ruleMode = mode;
        state.projectStatus = status;
        state.projectLoading = false;
        if (status === "enabled") {
            ensureLoaded(dir);
            activateTabSurface();
            startSelectedPoll();
        } else {
            stopSelectedPoll();
            if (state.directory && state.directory !== dir) resetForDirectory(dir);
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
            const next = await callScaffoldRpc("setEnabled", { enabled: !!enabled }, directory);
            if (disposed || state.projectDir !== directory) return;
            state.projectStatus = next && next.enabled === true ? "enabled" : "disabled";
            state.ruleMode = normalizeRuleMode(next && next.mode);
            if (state.projectStatus === "enabled") {
                ensureLoaded(directory);
                activateTabSurface();
                startSelectedPoll();
            } else {
                stopSelectedPoll();
                resetForDirectory(directory);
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

    async function listDocEntries() {
        const entries = [];
        const seen = {};

        function add(entry) {
            const path = String(entry.path || "").replace(/\\/g, "/");
            if (!path || seen[path]) return;
            if (path.startsWith("docs/L2/assets/") || path.startsWith(".scratch/")) return;
            if (!path.endsWith(".md")) return;
            seen[path] = true;
            entries.push({ path, modified: entry.modified || 0, size: entry.size || 0 });
        }

        const rootEntries = await Workspace.ListDirAsync();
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
        return entries;
    }

    async function docsListChanged() {
        if (state.docsLoadedFor !== state.directory) return true;
        const entries = await listDocEntries();
        if (entries.length !== state.docs.length) return true;
        const byPath = state.docByPath;
        for (const entry of entries) {
            const doc = byPath[entry.path];
            if (!doc || (doc.modified || 0) !== entry.modified || (doc.size || 0) !== entry.size) return true;
        }
        return false;
    }

    async function runDocsLoad(directory, generation) {
        const token = generation === undefined ? generations.docs : generation;
        try {
            const entries = await listDocEntries();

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

            const labels = {};

            const docs = [];
            for (const item of raw) {
                const path = item.entry.path;
                const parsed = meta.parseFrontmatter(item.text);
                const info = meta.classify(path);
                const body = parsed.body || item.text;
                const docInfo = docSchema.parseMarkdownDoc(item.text);
                const isContentDoc = docInfo.ok;
                const title = isContentDoc
                    ? docInfo.title
                    : meta.deriveTitle(path, body, parsed.data, labels);
                const todosList = meta.extractTodos(body);
                const linksOut = extractDocLinks(body, path);
                const offset = parsed.lines || 0;
                const headings = meta.extractHeadings(body).map((heading) => ({
                    level: heading.level,
                    text: heading.text,
                    line: heading.line + offset,
                }));
                docs.push({
                    id: path,
                    path,
                    absolute: false,
                    isContentDoc,
                    type: isContentDoc ? docInfo.type : "",
                    title,
                    kind: isContentDoc ? docSchema.typeInfo(docInfo.type).label : info.kind,
                    order: info.order,
                    domain: info.domain || "",
                    text: item.text,
                    modified: item.entry.modified || 0,
                    size: item.entry.size || 0,
                    lines: item.text ? item.text.split(/\r?\n/).length : 0,
                    chars: item.text ? item.text.length : 0,
                    frontmatter: parsed.data || {},
                    headings,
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

            if (state.directory !== directory || generations.docs !== token) return;
            state.docs = docs;
            state.docByPath = byPath;
            if (state.selectedDoc && !byPath[state.selectedDoc]) state.selectedDoc = null;
                state.docsError = "";
            state.docsLoadedFor = directory;
        } catch (error) {
            if (state.directory !== directory || generations.docs !== token) return;
            state.docsError = "加载文档失败：" + messageOf(error);
            state.docsLoadedFor = directory;
        } finally {
            if (state.directory === directory && generations.docs === token) {
                state.docsLoading = false;
                tryPending();
                fire();
            }
            if (docsReloadPending && !disposed) {
                docsReloadPending = false;
                state.docsLoading = false;
                loadDocsIfNeeded(true);
            }
        }
    }

    function normalizeProjectPath(value) {
        return String(value || "")
            .trim()
            .replace(/\\/g, "/")
            .replace(/\/+$/, "");
    }

    function parsePlanDocument(text, directory) {
        const parsed = meta.parseFrontmatter(text);
        const lines = String(text || "").split(/\r?\n/);
        const bodyStart = parsed.lines || 0;
        const tasks = meta.extractPlanTasks(text).filter((task) => task.line >= bodyStart);
        const data = parsed.data || {};
        const project = normalizeProjectPath(data.project);
        return { parsed: parsed, bodyStart: bodyStart, lines: lines, tasks: tasks, project: project };
    }

    function applyPlanParsed(plan, directory) {
        const info = parsePlanDocument(plan.text, directory);
        plan.bodyStart = info.bodyStart;
        plan.tasks = info.tasks;
        plan.project = info.project;
        plan.frontmatter = info.parsed.data || {};
        const offset = info.parsed.lines || 0;
        plan.headings = meta.extractHeadings(info.parsed.body || plan.text).map((heading) => ({
            level: heading.level,
            text: heading.text,
            line: heading.line + offset,
        }));
        const counts = { todo: 0, doing: 0, done: 0, skipped: 0 };
        for (const task of info.tasks) counts[task.status] += 1;
        plan.todos = { done: counts.done, total: info.tasks.length };
        return info;
    }

    async function reloadDocFromDisk(filePath, silent) {
        const target = String(filePath || "");
        if (!target || disposed) return false;
        const directory = state.directory;
        const existing = state.docByPath[target];
        if (!existing) return false;
        let text = "";
        try {
            const result = await Workspace.ReadFileAsync(target);
            if (!result || typeof result.text !== "string") return false;
            text = result.text;
        } catch {
            return false;
        }
        if (disposed || state.directory !== directory) return false;
        const current = state.docByPath[target];
        if (!current) return false;
        if (silent && current.text === text) return false;
        let stat = null;
        try {
            stat = await Workspace.StatAsync(target);
        } catch {
            stat = null;
        }
        if (disposed || state.directory !== directory) return false;
        const parsed = meta.parseFrontmatter(text);
        const info = meta.classify(target);
        const body = parsed.body || text;
        const docInfo = docSchema.parseMarkdownDoc(text);
        const isContentDoc = docInfo.ok;
        const title = isContentDoc ? docInfo.title : meta.deriveTitle(target, body, parsed.data, {});
        const todosList = meta.extractTodos(body);
        const linksOut = extractDocLinks(body, target);
        const offset = parsed.lines || 0;
        const headings = meta.extractHeadings(body).map((heading) => ({
            level: heading.level,
            text: heading.text,
            line: heading.line + offset,
        }));
        Object.assign(current, {
            isContentDoc,
            type: isContentDoc ? docInfo.type : "",
            title,
            kind: isContentDoc ? docSchema.typeInfo(docInfo.type).label : info.kind,
            order: info.order,
            domain: info.domain || "",
            text,
            modified: (stat && stat.modified) || current.modified || Date.now(),
            size: (stat && stat.size) || Buffer.byteLength(text, "utf8"),
            lines: text ? text.split(/\r?\n/).length : 0,
            chars: text.length,
            frontmatter: parsed.data || {},
            headings,
            todos: { done: todosList.filter((todo) => todo.done).length, total: todosList.length },
            todosList,
            linksOut,
        });
        fire();
        return true;
    }

    async function reloadPlanFromDisk(plan, silent) {
        if (!plan || disposed) return false;
        const directory = state.directory;
        let text = "";
        try {
            if (plan.absolute) {
                const result = await Process.RunAsync({ program: "cat", args: [plan.path], timeout: 8 });
                if (!result || !result.ok) {
                    if (!disposed && state.directory === directory) task.spawn(() => refreshPlans(true));
                    return false;
                }
                text = String(result.stdout || "");
            } else {
                const result = await Workspace.ReadFileAsync(plan.path);
                if (!result || typeof result.text !== "string") {
                    if (!disposed && state.directory === directory) task.spawn(() => refreshPlans(true));
                    return false;
                }
                text = result.text;
            }
        } catch {
            if (!disposed && state.directory === directory) task.spawn(() => refreshPlans(true));
            return false;
        }
        if (disposed || state.directory !== directory) return false;
        const current = state.planByPath[plan.path];
        if (!current) return false;
        if (silent && current.text === text) return false;
        let stat = null;
        if (plan.absolute) {
            try {
                const result = await Process.RunAsync({
                    program: "sh",
                    args: [
                        "-c",
                        'stat -f "%m %z" "$1" 2>/dev/null || stat -c "%Y %s" "$1" 2>/dev/null || true',
                        "sh",
                        plan.path,
                    ],
                    timeout: 5,
                });
                if (result && result.ok) {
                    const parts = String(result.stdout || "").trim().split(/\s+/);
                    if (parts.length >= 2 && Number(parts[0]) > 0) {
                        stat = { modified: Number(parts[0]) * 1000, size: Number(parts[1]) || 0 };
                    }
                }
            } catch {
                stat = null;
            }
        } else {
            try {
                const value = await Workspace.StatAsync(plan.path);
                if (value && value.exists) stat = value;
            } catch {
                stat = null;
            }
        }
        if (disposed || state.directory !== directory) return false;
        current.text = text;
        current.modified = (stat && stat.modified) || current.modified || Date.now();
        current.size = (stat && stat.size) || Buffer.byteLength(text, "utf8");
        current.lines = text ? text.split(/\r?\n/).length : 0;
        current.chars = text.length;
        applyPlanParsed(current, directory);
        fire();
        return true;
    }

    async function scanPlanEntries() {
        const entries = [];
        let loadError = "";
        let listed = null;
        try {
            listed = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'for f in "$HOME"/.opencode/plan/*.md; do [ -f "$f" ] || continue; m=$(stat -f %m "$f" 2>/dev/null || stat -c %Y "$f" 2>/dev/null || echo 0); printf "%s\\t%s\\n" "$m" "$f"; done | sort -rn',
                ],
                timeout: 8,
            });
        } catch (error) {
            loadError = messageOf(error);
        }
        if (listed && listed.ok) {
            for (const line of String(listed.stdout || "").split(/\r?\n/)) {
                if (!line.trim()) continue;
                const tab = line.indexOf("\t");
                if (tab <= 0) continue;
                const mtime = Number(line.slice(0, tab)) * 1000;
                const absPath = line.slice(tab + 1).trim();
                if (!absPath) continue;
                entries.push({ path: absPath, absolute: true, modified: mtime || 0 });
            }
        } else if (listed && !listed.ok) {
            loadError = (listed.error || listed.stderr || "无法列出计划目录").toString().trim();
        }
        try {
            const scratchDir = await Workspace.StatAsync(".scratch");
            if (scratchDir && scratchDir.exists && scratchDir.isDir) {
                const walkScratch = async (dir) => {
                    let children;
                    try {
                        children = await Workspace.ListDirAsync(dir);
                    } catch {
                        return;
                    }
                    for (const child of children || []) {
                        if (child.isDir) {
                            if (child.name === "node_modules" || child.name === ".git" || String(child.name || "").startsWith(".")) continue;
                            await walkScratch(child.path);
                        } else if (String(child.path || "").endsWith(".md")) {
                            entries.push({ path: child.path, absolute: false, modified: child.modified || 0, size: child.size || 0 });
                        }
                    }
                };
                await walkScratch(".scratch");
            }
        } catch {
            // no .scratch in this workspace
        }
        return { entries, loadError };
    }

    async function refreshPlans(force) {
        const directory = state.directory;
        if (!directory || state.projectStatus !== "enabled" || plansRefreshing) return false;
        plansRefreshing = true;
        const initial = state.plansLoadedFor !== directory;
        if (initial) {
            state.plansLoading = true;
            state.plansError = "";
            fire();
        }
        try {
            const scanned = await scanPlanEntries();
            if (disposed || state.directory !== directory) return false;
            const metaKey = scanned.entries.map((entry) => entry.path + "|" + entry.modified).sort().join("\n");
            if (!force && !initial && !scanned.loadError && metaKey === state.plansMetaKey) return false;
            const current = normalizeProjectPath(directory);
            const plans = [];
            for (const entry of scanned.entries) {
                let text = "";
                try {
                    if (entry.absolute) {
                        const result = await Process.RunAsync({ program: "cat", args: [entry.path], timeout: 8 });
                        if (!result || !result.ok) continue;
                        text = String(result.stdout || "");
                    } else {
                        const result = await Workspace.ReadFileAsync(entry.path);
                        if (result && typeof result.text === "string") text = result.text;
                    }
                } catch {
                    continue;
                }
                if (disposed || state.directory !== directory) return false;
                const plan = {
                    id: entry.path,
                    path: entry.path,
                    absolute: entry.absolute,
                    title: meta.deriveTitle(entry.path, text, meta.parseFrontmatter(text).data, {}),
                    order: entry.absolute ? 0 : 1,
                    text,
                    modified: entry.modified,
                    size: entry.absolute ? text.length : entry.size || 0,
                    lines: text ? text.split(/\r?\n/).length : 0,
                    chars: text.length,
                    linksOut: [],
                };
                applyPlanParsed(plan, directory);
                if (entry.absolute && plan.project !== current) continue;
                plans.push(plan);
            }
            plans.sort((a, b) => (b.modified || 0) - (a.modified || 0));
            const previousByPath = state.planByPath || {};
            for (let i = 0; i < plans.length; i += 1) {
                const previous = previousByPath[plans[i].path];
                if (previous && previous.text === plans[i].text && previous.modified === plans[i].modified) {
                    plans[i] = previous;
                }
            }
            const byPath = {};
            for (const plan of plans) byPath[plan.path] = plan;
            const nextError = scanned.loadError ? "读取 ~/.opencode/plan 失败：" + scanned.loadError + "（需要插件 capabilities 中的 process）" : "";
            const unchanged =
                plans.length === state.plans.length &&
                plans.every((plan, index) => plan === state.plans[index]) &&
                state.plansError === nextError;
            state.plansMetaKey = metaKey;
            state.plansLoadedFor = directory;
            state.plansError = nextError;
            state.plansLoading = false;
            if (!unchanged) {
                state.plans = plans;
                state.planByPath = byPath;
                if (state.selectedPlan && !byPath[state.selectedPlan]) state.selectedPlan = null;
                tryPending();
                fire();
            } else if (state.selectedPlan && !byPath[state.selectedPlan]) {
                state.selectedPlan = null;
                fire();
            }
            return !unchanged;
        } catch (error) {
            if (!disposed && state.directory === directory) {
                state.plansError = "读取 ~/.opencode/plan 失败：" + messageOf(error);
                state.plansLoading = false;
                fire();
            }
            return false;
        } finally {
            plansRefreshing = false;
            if (!disposed && state.directory === directory && state.plansLoading) {
                state.plansLoading = false;
                fire();
            }
        }
    }

    const MATERIAL_TYPES = ["md", "env", "properties", "yml", "yaml", "json", "docker"];
    const MATERIAL_EXTRA_IGNORE_DIRS = [".workdesk-test"];

    function shellSingleQuote(value) {
        return "'" + String(value).replace(/'/g, "'\\''") + "'";
    }

    function materialBlacklistDirs() {
        const names = [];
        for (const name of scanIgnore.DEFAULT_IGNORE_DIRS) {
            if (name === ".git" || name === ".codegraph") continue;
            names.push(name);
        }
        for (const name of MATERIAL_EXTRA_IGNORE_DIRS) names.push(name);
        return Array.from(new Set(names)).sort();
    }

    const MATERIAL_TYPE_TESTS = {
        md: ["-name '*.md'"],
        env: ["-name '.env'", "-name '.env.*'", "-name '*.env'"],
        properties: ["-name '*.properties'"],
        yml: ["-name '*.yml'"],
        yaml: ["-name '*.yaml'"],
        json: ["-name '*.json'"],
        docker: [
            "-name 'Dockerfile*'",
            "-name '.dockerignore'",
            "-name '*.dockerignore'",
            "-name 'docker-compose*.yml'",
            "-name 'docker-compose*.yaml'",
            "-name 'compose*.yml'",
            "-name 'compose*.yaml'",
        ],
    };

    function materialFileTests(filter) {
        if (filter && filter !== "all" && filter !== "ignored" && MATERIAL_TYPE_TESTS[filter]) {
            return MATERIAL_TYPE_TESTS[filter].join(" -o ");
        }
        return MATERIAL_TYPES.flatMap((type) => MATERIAL_TYPE_TESTS[type]).join(" -o ");
    }

    function materialListScript(options) {
        const mode = options.mode;
        const fileTests = materialFileTests(mode === "normal" ? options.filter : "all");
        const names = materialBlacklistDirs().map((name) => shellSingleQuote(name)).join(" ");
        const dirTests = materialBlacklistDirs()
            .map((name) => "-name " + shellSingleQuote(name))
            .join(" -o ");
        const skipHidden = "\\( -name '.git' -o -name '.codegraph' \\)";
        const pruneIgnored = `\\( ${skipHidden} -o ${dirTests} -o -exec test -e '{}/.git' ';' \\)`;
        const probePrune = mode === "normal" ? pruneIgnored : skipHidden;
        const lines = [
            'cd "$1" || exit 1',
            "probe() {",
            `    find "$1" -mindepth 1 \\( ${probePrune} \\) -prune -o -type f \\( ${fileTests} \\) -print -quit 2>/dev/null | grep -q .`,
            "}",
        ];
        if (mode === "ignoredRoot") {
            lines.push(
                `find . -mindepth 1 -type d ${skipHidden} -prune -o -type d \\( ${dirTests} -o -exec test -e '{}/.git' ';' \\) -prune -print | sed 's|^\\./||' | while IFS= read -r rel; do`,
                '    if probe "./$rel"; then echo "DI $rel"; fi',
                "done",
            );
            return lines.join("\n");
        }
        lines.push(`find . -mindepth 1 -maxdepth 1 -type f \\( ${fileTests} \\) -print | sed 's|^\\./||;s|^|F |'`);
        lines.push(
            "find . -mindepth 1 -maxdepth 1 -type d -print | while IFS= read -r d; do",
            "    base=${d#./}",
            '    case "$base" in .git|.codegraph) continue ;; esac',
            "    ignored=0",
            `    for name in ${names}; do if [ "$base" = "$name" ]; then ignored=1; break; fi; done`,
            '    if [ "$ignored" = 0 ] && [ -e "$d/.git" ]; then ignored=1; fi',
        );
        if (mode === "ignoredInside") {
            lines.push('    if probe "$d"; then');
            lines.push('        if [ "$ignored" = 1 ]; then echo "DI $base"; else echo "DN $base"; fi');
            lines.push("    fi");
        } else {
            lines.push('    [ "$ignored" = 1 ] && continue');
            lines.push('    if probe "$d"; then echo "DN $base"; fi');
        }
        lines.push("done");
        return lines.join("\n");
    }

    async function scanMaterialDirectory(rootRel, options) {
        const result = await Process.RunAsync({
            program: "sh",
            args: ["-c", materialListScript(options), "sh", rootRel || "."],
            cwd: state.directory,
            timeout: 8,
        });
        if (!result || !result.ok) {
            throw new Error((result && (result.error || result.stderr)) || "读取资料目录失败");
        }
        const dirs = [];
        const files = [];
        for (const line of String(result.stdout || "").split(/\r?\n/)) {
            if (!line) continue;
            let kind = "";
            let rel = "";
            if (line.startsWith("DI ")) {
                kind = "DI";
                rel = line.slice(3);
            } else if (line.startsWith("DN ")) {
                kind = "DN";
                rel = line.slice(3);
            } else if (line.startsWith("F ")) {
                kind = "F";
                rel = line.slice(2);
            } else {
                continue;
            }
            rel = rel.replace(/\\/g, "/").replace(/^\.\//, "");
            if (!rel || rel === ".") continue;
            if (kind === "F") files.push(rel);
            else dirs.push({ path: rel, blacklisted: kind === "DI" });
        }
        return { dirs, files };
    }

    function materialFileInfo(filePath) {
        const base = String(filePath || "").split("/").pop() || "";
        const lower = base.toLowerCase();
        const types = [];
        const docker =
            lower === "dockerfile" ||
            lower.startsWith("dockerfile.") ||
            lower === ".dockerignore" ||
            lower.endsWith(".dockerignore") ||
            /^docker-compose.*\.(yml|yaml)$/.test(lower) ||
            /^compose.*\.(yml|yaml)$/.test(lower);
        if (docker) types.push("docker");
        if (lower === ".env" || lower.startsWith(".env.") || lower.endsWith(".env")) types.push("env");
        const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".") + 1) : "";
        if (ext === "md" || ext === "properties" || ext === "yml" || ext === "yaml" || ext === "json") types.push(ext);
        if (!types.length) return null;
        return { types, label: types[0] };
    }

    function ensureMaterialDir(nodes, dirPath, flags) {
        if (!dirPath) {
            if (!nodes[""]) {
                nodes[""] = {
                    path: "",
                    name: "",
                    isDir: true,
                    blacklisted: false,
                    underIgnored: false,
                    loaded: true,
                    children: [],
                };
            }
            return nodes[""];
        }
        if (nodes[dirPath]) {
            if (flags) {
                if (flags.blacklisted) nodes[dirPath].blacklisted = true;
                if (flags.underIgnored) nodes[dirPath].underIgnored = true;
            }
            return nodes[dirPath];
        }
        const slash = dirPath.lastIndexOf("/");
        const parentPath = slash >= 0 ? dirPath.slice(0, slash) : "";
        const parent = ensureMaterialDir(nodes, parentPath);
        const node = {
            path: dirPath,
            name: dirPath.slice(slash + 1),
            isDir: true,
            blacklisted: !!(flags && flags.blacklisted),
            underIgnored: !!(flags && flags.underIgnored),
            loaded: false,
            children: [],
        };
        nodes[dirPath] = node;
        if (!parent.children.includes(dirPath)) parent.children.push(dirPath);
        return node;
    }

    function addMaterialFile(nodes, filePath, info, underIgnored) {
        if (nodes[filePath]) return;
        const slash = filePath.lastIndexOf("/");
        const parentPath = slash >= 0 ? filePath.slice(0, slash) : "";
        const parent = ensureMaterialDir(nodes, parentPath);
        nodes[filePath] = {
            path: filePath,
            name: filePath.slice(slash + 1),
            isDir: false,
            types: info.types,
            label: info.label,
            underIgnored: !!underIgnored,
        };
        if (!parent.children.includes(filePath)) parent.children.push(filePath);
    }

    async function restoreMaterialSelection(filePath, directory, filter) {
        if (!filePath) return false;
        if (disposed || state.directory !== directory || state.materialFilter !== filter) return false;
        const parts = filePath.split("/").filter(Boolean);
        if (!parts.length) return false;
        if (parts.length === 1) {
            const node = state.materialNodes[filePath];
            return !!(node && !node.isDir && materialFileVisible(node));
        }
        const ancestors = [];
        for (let i = 1; i < parts.length; i += 1) ancestors.push(parts.slice(0, i).join("/"));
        let start = -1;
        for (let i = 0; i < ancestors.length; i += 1) {
            const node = state.materialNodes[ancestors[i]];
            if (node && node.isDir) {
                start = i;
                break;
            }
        }
        if (start < 0) return false;
        for (let i = start; i < ancestors.length; i += 1) {
            const dir = ancestors[i];
            const node = state.materialNodes[dir];
            if (!node || !node.isDir) return false;
            if (!node.loaded) await loadMaterialDirectory(dir);
            if (disposed || state.directory !== directory || state.materialFilter !== filter) return false;
            if (!state.materialNodes[dir]) return false;
            state.materialExpanded[dir] = true;
        }
        const fileNode = state.materialNodes[filePath];
        return !!(fileNode && !fileNode.isDir && materialFileVisible(fileNode));
    }

    async function refreshMaterials() {
        const directory = state.directory;
        if (!directory || state.projectStatus !== "enabled") return false;
        if (materialsRefreshing) {
            materialsReloadPending = true;
            return false;
        }
        materialsRefreshing = true;
        const filter = state.materialFilter;
        state.materialLoading = true;
        state.materialError = "";
        fire();
        try {
            const mode = filter === "ignored" ? "ignoredRoot" : "normal";
            const scanned = await scanMaterialDirectory("", { mode: mode, filter: filter });
            if (disposed || state.directory !== directory) return false;
            if (state.materialFilter !== filter) {
                materialsReloadPending = true;
                return false;
            }
            const nodes = {};
            ensureMaterialDir(nodes, "");
            for (const dir of scanned.dirs) {
                if (mode === "ignoredRoot") {
                    const node = {
                        path: dir.path,
                        name: dir.path,
                        isDir: true,
                        blacklisted: true,
                        underIgnored: true,
                        loaded: false,
                        children: [],
                    };
                    nodes[dir.path] = node;
                    nodes[""].children.push(dir.path);
                    continue;
                }
                const node = ensureMaterialDir(nodes, dir.path, {
                    blacklisted: dir.blacklisted,
                    underIgnored: filter === "ignored" && dir.blacklisted,
                });
                node.loaded = false;
            }
            for (const rel of scanned.files) {
                const info = materialFileInfo(rel);
                if (info) addMaterialFile(nodes, rel, info, false);
            }
            state.materialNodes = nodes;
            state.materialLoadedFor = directory;
            state.materialExpanded = {};
            state.materialDirLoading = {};
            state.materialHeadings = {};
            if (state.selectedMaterial) {
                const restored = await restoreMaterialSelection(state.selectedMaterial, directory, filter);
                if (disposed || state.directory !== directory) return false;
                if (state.materialFilter !== filter) {
                    materialsReloadPending = true;
                    return false;
                }
                if (!restored) state.selectedMaterial = null;
            }
            const selected = state.selectedMaterial ? state.materialNodes[state.selectedMaterial] : null;
            if (selected && !selected.isDir && selected.types.includes("md")) {
                task.spawn(() => reloadMaterialFromDisk(selected.path, false));
            }
            state.materialError = "";
            return true;
        } catch (error) {
            if (!disposed && state.directory === directory) {
                state.materialError = "读取资料目录失败：" + messageOf(error);
            }
            return false;
        } finally {
            materialsRefreshing = false;
            if (!disposed && state.directory === directory) {
                state.materialLoading = false;
                fire();
            }
            if (!disposed && materialsReloadPending) {
                materialsReloadPending = false;
                if (state.projectStatus === "enabled") task.spawn(() => refreshMaterials());
            }
        }
    }

    async function loadMaterialDirectory(dirPath) {
        const directory = state.directory;
        const node = state.materialNodes[dirPath];
        if (!node || !node.isDir || node.loaded || state.materialDirLoading[dirPath]) return;
        state.materialDirLoading[dirPath] = true;
        fire();
        try {
            const insideIgnored = state.materialFilter === "ignored" && (node.blacklisted || node.underIgnored);
            const mode = insideIgnored ? "ignoredInside" : "normal";
            const filter = insideIgnored ? "all" : state.materialFilter;
            const scanned = await scanMaterialDirectory(dirPath, { mode: mode, filter: filter });
            if (disposed || state.directory !== directory) return;
            const nodes = state.materialNodes;
            const target = nodes[dirPath];
            if (!target) return;
            const prefix = dirPath + "/";
            for (const dir of scanned.dirs) {
                const abs = prefix + dir.path;
                const dirNode = ensureMaterialDir(nodes, abs, {
                    blacklisted: dir.blacklisted,
                    underIgnored: insideIgnored || dir.blacklisted,
                });
                dirNode.loaded = false;
            }
            const fileUnderIgnored = insideIgnored || !!target.underIgnored || !!target.blacklisted;
            for (const rel of scanned.files) {
                const abs = prefix + rel;
                const info = materialFileInfo(abs);
                if (info) addMaterialFile(nodes, abs, info, fileUnderIgnored);
            }
            target.loaded = true;
            target.error = "";
        } catch (error) {
            const target = state.materialNodes[dirPath];
            if (target) target.error = "加载目录失败：" + messageOf(error);
        } finally {
            delete state.materialDirLoading[dirPath];
            if (!disposed && state.directory === directory) fire();
        }
    }

    function toggleMaterialDir(node) {
        if (!node || !node.isDir) return;
        const open = !!state.materialExpanded[node.path];
        state.materialExpanded[node.path] = !open;
        fire();
        if (!open && !node.loaded && !state.materialDirLoading[node.path]) {
            task.spawn(() => loadMaterialDirectory(node.path));
        }
    }

    async function reloadMaterialFromDisk(filePath, silent) {
        const target = state.materialNodes[filePath];
        if (!target || target.isDir || !target.types.includes("md")) return false;
        const directory = state.directory;
        let text = "";
        try {
            const result = await Workspace.ReadFileAsync(filePath);
            if (!result || typeof result.text !== "string") return false;
            text = result.text;
        } catch {
            return false;
        }
        if (disposed || state.directory !== directory) return false;
        const parsed = meta.parseFrontmatter(text);
        const body = parsed.body || text;
        const offset = parsed.lines || 0;
        const headings = meta.extractHeadings(body).map((heading) => ({
            level: heading.level,
            text: heading.text,
            line: heading.line + offset,
        }));
        if (silent && JSON.stringify(state.materialHeadings[filePath] || []) === JSON.stringify(headings)) return false;
        state.materialHeadings[filePath] = headings;
        fire();
        return true;
    }

    function selectMaterial(path) {
        const node = state.materialNodes[path];
        if (!node || node.isDir) return;
        state.selectedMaterial = path;
        state.tab = TAB_MATERIALS;
        fire();
        if (node.types.includes("md")) task.spawn(() => reloadMaterialFromDisk(path, false));
    }

    function materialFileVisible(node) {
        if (!node || node.isDir) return false;
        const doc = state.docByPath[node.path];
        if (doc && previewableDoc(doc)) return false;
        if (state.materialFilter === "ignored") return !!node.underIgnored;
        if (state.materialFilter !== "all" && !node.types.includes(state.materialFilter)) return false;
        return true;
    }

    function materialNodeHasVisible(node) {
        if (!node) return false;
        if (!node.isDir) return materialFileVisible(node);
        if (!node.loaded) return true;
        for (const childPath of node.children || []) {
            const child = state.materialNodes[childPath];
            if (child && materialNodeHasVisible(child)) return true;
        }
        return false;
    }

    function materialFilterOptions() {
        const defs = [["all", "全部"], ...MATERIAL_TYPES.map((type) => [type, type]), ["ignored", "过滤目录"]];
        return defs.map(([value, label]) => ({ value: value, label: label }));
    }

    function setMaterialFilter(value) {
        const next = value === "all" || value === "ignored" || MATERIAL_TYPES.includes(value) ? value : "all";
        if (state.materialFilter === next) return;
        state.materialFilter = next;
        state.materialExpanded = {};
        fire();
        task.spawn(() => refreshMaterials());
    }

    function renderMaterialRow(view, node, depth) {
        const indent = 4 + depth * 14;
        if (node.isDir) {
            const expanded = !!state.materialExpanded[node.path];
            const ignored = !!node.blacklisted;
            return ui.row(
                {
                    key: "material-dir-row-" + node.path,
                    w: "full",
                    minW: 0,
                    gap: 4,
                    align: "center",
                    radius: 4,
                    hover: "surface-hover",
                    pl: indent,
                    pr: 4,
                },
                [
                    ui.row(
                        {
                            key: "material-dir-main-" + node.path,
                            grow: 1,
                            shrink: true,
                            minW: 0,
                            gap: 4,
                            align: "center",
                            px: 4,
                            py: 6,
                            role: "button",
                            label: node.name + (ignored ? " 已忽略目录" : " 目录"),
                            onPress: view.Handler(() => toggleMaterialDir(node)),
                        },
                        [
                            ui.text(expanded ? "▾" : "▸", {
                                size: 11,
                                color: ignored ? "status-warning" : "text-weak",
                                shrink: false,
                            }),
                            ui.text(node.name + "/", {
                                size: 12,
                                weight: "semibold",
                                color: ignored ? "status-warning" : "text-base",
                                truncate: true,
                                shrink: true,
                            }),
                            ignored ? ui.badge({ text: "已忽略", variant: "neutral", shrink: false }) : null,
                        ],
                    ),
                ],
            );
        }
        const selected = state.selectedMaterial === node.path;
        return ui.row(
            {
                key: "material-row-" + node.path,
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
                        key: "material-row-main-" + node.path,
                        grow: 1,
                        shrink: true,
                        minW: 0,
                        px: 4,
                        py: 6,
                        gap: 2,
                        role: "button",
                        label: node.name,
                        onPress: view.Handler(() => selectMaterial(node.path)),
                    },
                    [
                        ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, [
                            ui.text(node.name, TITLE_STYLE),
                            ui.badge({ text: node.label, variant: "neutral", shrink: false }),
                        ]),
                        ui.text(node.path, MONO_MUTED_STYLE, { shrink: true }),
                    ],
                ),
                ui.button({
                    key: "material-open-" + node.path,
                    text: "打开",
                    label: "打开文件",
                    help: "打开原生文件 tab",
                    size: "small",
                    variant: "ghost",
                    minW: 44,
                    shrink: false,
                    onPress: view.Handler(() => openFileInTab(node.path, state.sessionId)),
                }),
            ],
        );
    }

    function renderMaterialTree(view, parentPath, depth, out) {
        const parent = state.materialNodes[parentPath];
        if (!parent) return;
        const children = (parent.children || [])
            .map((childPath) => state.materialNodes[childPath])
            .filter(Boolean)
            .sort((a, b) => {
                if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
                return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
            });
        for (const child of children) {
            if (child.isDir) {
                if (!materialNodeHasVisible(child)) continue;
                out.push(renderMaterialRow(view, child, depth));
                const expanded = !!state.materialExpanded[child.path];
                if (!expanded) continue;
                if (state.materialDirLoading[child.path]) {
                    out.push(
                        ui.text("正在加载…", {
                            key: "material-loading-" + child.path,
                            size: 11,
                            color: "text-weak",
                            pl: 4 + depth * 14 + 16,
                            py: 2,
                        }),
                    );
                    continue;
                }
                if (child.error) {
                    out.push(
                        ui.text(child.error, {
                            key: "material-dir-error-" + child.path,
                            size: 11,
                            color: "status-warning",
                            wrap: true,
                            pl: 4 + depth * 14 + 16,
                            py: 2,
                        }),
                    );
                }
                if (child.loaded) renderMaterialTree(view, child.path, depth + 1, out);
            } else if (materialFileVisible(child)) {
                out.push(renderMaterialRow(view, child, depth));
            }
        }
    }

    function manualRefreshMaterials() {
        if (disposed || !refreshSourceAvailable()) return;
        task.spawn(() => refreshMaterials());
    }

    function renderMaterialsPane(view) {
        if (state.materialLoading && !state.materialLoadedFor) return loadingState("加载资料…");
        if (state.materialError && !state.materialLoadedFor) return emptyState(state.materialError);
        const nodes = state.materialNodes;
        if (!nodes[""]) {
            return emptyState("这个工作区没有可显示的资料文件。\n支持 md、env、properties、yml、yaml、json 与 Docker 文件。");
        }
        const tree = [];
        renderMaterialTree(view, "", 0, tree);
        const toolbar = ui.row({ key: "materials-toolbar", w: "full", px: 8, py: 6, gap: 6, align: "center" }, [
            renderTypeFilterControl(
                view,
                "material-type-filter",
                materialFilterOptions(),
                state.materialFilter,
                (value) => setMaterialFilter(value),
                "类型",
            ),
            ui.spacer(),
            ui.iconButton({
                key: "material-refresh",
                icon: "refresh",
                label: "刷新资料",
                help: "手动刷新资料",
                size: "small",
                disabled: state.materialLoading,
                onPress: view.Handler(() => manualRefreshMaterials()),
            }),
        ]);
        const children = [toolbar];
        if (state.materialLoading) {
            children.push(
                ui.text("正在刷新资料…", { key: "materials-refreshing", size: 11, color: "text-weak", wrap: true, px: 8, py: 4 }),
            );
        }
        if (state.materialError) {
            children.push(
                ui.text(state.materialError, {
                    key: "materials-error",
                    size: 11,
                    color: "status-warning",
                    wrap: true,
                    px: 8,
                    py: 4,
                }),
            );
        }
        if (!tree.length) {
            children.push(
                ui.text("当前筛选下没有资料文件。", { key: "materials-empty", size: 12, color: "text-weak", wrap: true, px: 8, py: 8 }),
            );
        } else {
            children.push(...tree);
        }
        const sidebar = ui.col(
            { key: "materials-list", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 1 },
            children,
        );
        return renderSplitLayout(view, sidebar, renderMaterialsInfo(view));
    }

    function renderMaterialsInfo(view) {
        const node = state.selectedMaterial ? state.materialNodes[state.selectedMaterial] : null;
        if (!node || node.isDir) return emptyState("选择左侧资料查看详情。");
        const openButton = ui.button({
            key: "material-open-detail",
            text: "打开",
            label: "打开文件",
            help: "打开原生文件 tab",
            size: "small",
            variant: "ghost",
            shrink: false,
            onPress: view.Handler(() => openFileInTab(node.path, state.sessionId)),
        });
        if (node.types.includes("md")) {
            const headings = state.materialHeadings[node.path];
            return renderMarkdownOutline(
                view,
                node.path,
                headings || [],
                headings ? "该文件没有标题" : "正在读取标题…",
                openButton,
            );
        }
        return ui.col(
            { key: "material-detail-" + node.path, w: "full", h: "full", minH: 0, grow: 1, px: 8, py: 8, gap: 8 },
            [
                ui.row({ w: "full", minW: 0, gap: 8, align: "center" }, [
                    ui.text(node.name, { size: 13, weight: "semibold", color: "text-strong", grow: 1, truncate: true, shrink: true }),
                    ui.badge({ text: node.label, variant: "neutral", shrink: false }),
                    openButton,
                ]),
                ui.text(node.path, MONO_MUTED_STYLE),
                ui.text("非 Markdown 文件，点击「打开」用原生文件视图查看。", { size: 12, color: "text-weak", wrap: true }),
            ],
        );
    }

    function loadDocsIfNeeded(force) {
        const dir = state.directory;
        if (!dir || state.projectStatus !== "enabled") return;
        if (state.docsLoading) {
            if (force) docsReloadPending = true;
            return;
        }
        if (!force && state.docsLoadedFor === dir) return;
        const token = ++generations.docs;
        state.docsLoading = true;
        state.docsError = "";
        fire();
        task.spawn(() => runDocsLoad(dir, token));
    }

    function ensureLoaded(directory) {
        const dir = String(directory || "");
        if (!dir || state.projectStatus !== "enabled") return;
        if (state.directory !== dir) resetForDirectory(dir);

        loadDocsIfNeeded(false);
        if (state.plansLoadedFor !== dir && !plansRefreshing) task.spawn(() => refreshPlans(false));
        if (state.tab === TAB_MATERIALS && state.materialLoadedFor !== dir && !materialsRefreshing) {
            task.spawn(() => refreshMaterials());
        }
        if (state.tab === TAB_DEBTS) ensureDebtsLoaded();
    }

    // ---- selection and opening --------------------------------------------

    function tryPending() {
        if (state.pending.topology && state.contractsLoaded) {
            const target = state.pending.topology || {};
            const wantedEntry = String(target.entry || "").trim();
            const wantedFunction = String(target.function || "").trim();
            const found = state.contractEntries.find((entry) => {
                if (entry.component !== target.component) return false;
                if (wantedEntry && entry.id !== wantedEntry && entry.module !== wantedEntry && entry.title !== wantedEntry) return false;
                if (wantedFunction && entry.node.name !== wantedFunction && entry.node.qualifiedName !== wantedFunction) return false;
                return true;
            });
            state.pending.topology = null;
            if (found) {
                state.selectedContract = found.key;
                state.tab = TAB_CONTRACTS;
                state.topologyTree = null;
                state.topologyKey = "";
                state.topologyError = "";
                fire();
                task.spawn(() => loadTopology(found, true));
                return;
            }
        }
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
                selectDoc(found.path);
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
                selectPlan(found.path);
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
                    selectDoc(found.path);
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
                    selectPlan(found.path);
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
            task.spawn(() => loadProjectState(session.directory));
        } else if (state.projectStatus === "enabled") {
            ensureLoaded(session.directory);
        }
        state.pending.query = "";
        state.pending.docPath = "";
        state.pending.planPath = "";
        state.pending.topology = null;
        if (request.docPath) state.pending.docPath = request.docPath;
        if (request.planPath) state.pending.planPath = request.planPath;
        if (request.query) state.pending.query = request.query;
        if (request.topology) {
            state.pending.topology = request.topology;
            state.tab = TAB_CONTRACTS;
            state.contractAutoLoadedFor = state.directory;
            if (state.projectStatus === "enabled") task.spawn(() => refreshContractsNow());
        }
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
        if (rel.startsWith("docs/")) {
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
        if (!path.endsWith(".md")) return false;
        return (
            path.includes("/.opencode/plan/") ||
            path.startsWith("~/.opencode/plan/") ||
            /(^|\/)docs\//.test(path) ||
            /(^|\/)\.scratch\//.test(path)
        );
    }

    // ---- commands / menus / links / tools ---------------------------------

    ctx.AddCommand({
        id: "open",
        title: "项目视图：打开面板",
        description: "查看项目文档、计划、契约、技术债与拓扑",
        keywords: "项目视图 docs 文档 计划 plan 架构 契约 contract 技术债 debt 债务 拓扑 topology 图",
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
        title: "项目视图",
        description: "文档、计划、资料、契约、技术债与拓扑",
        icon: "file-document",
        order: 40,
        wide: true,
        width: 640,
        mobile: { title: "项目视图", order: 40, kind: "tab", icon: "file-document" },
        render(view, props) {
            const directory = String(props.directory || "");
            if (props.sessionId) state.sessionId = props.sessionId;
            if (directory && state.projectDir !== directory) {
                task.spawn(() => loadProjectState(directory));
            } else if (directory && state.projectStatus === "enabled") {
                ensureLoaded(directory);
            }
            const version = [
                changed.Version(),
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
                state.selectedMaterial || "",
                state.materialFilter,
                state.materialLoadedFor || "",
                state.materialLoading ? "1" : "0",
                state.contractKey,
                state.contractsLoaded ? "1" : "0",
                state.contractLoading ? "1" : "0",
                state.contractError,
                state.contractKindFilter,
                String(state.contractEntries.length),
                state.selectedContract || "",
                state.contractPreview.embedId || "",
                state.contractPreview.loading ? "1" : "0",
                state.contractPreview.error || "",
                state.topologyKey,
                state.topologyLoading ? "1" : "0",
                state.topologyError,
                state.topologyTree ? "1" : "0",
                state.contractSyncing ? "1" : "0",
                state.debtsLoadedFor || "",
                state.debtLoading ? "1" : "0",
                state.debtError || "",
                String(state.debts.length),
                state.debtIssues.length ? "i" + String(state.debtIssues.length) : "",
                state.selectedDebt || "",
                state.debtPreview.embedId || "",
                state.debtPreview.loading ? "1" : "0",
                state.debtPreview.error || "",
                state.debtKindFilter,
                state.debtSeverityFilter,
                String(state.splitSize),
                state.docsLoading ? "1" : "0",
                state.plansLoading ? "1" : "0",
                state.docsLoadedFor || "",
                state.docTypeFilter,
                state.plansLoadedFor || "",
                Theme && typeof Theme.Current === "function" ? Theme.Current().id : "",
            ].join(":");
            return view.Memo("canon-panel", version, () => renderPanel(view, props));
        },
        onFocus(props) {
            const directory = String(props.directory || "");
            if (!directory) return;
            task.spawn(async () => {
                await loadProjectState(directory, true);
                if (disposed || state.projectDir !== directory || state.projectStatus !== "enabled") return;
                ensureLoaded(directory);
                await refreshRuleMode();
                activateTabSurface();
            });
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
        name: "canon_open_doc",
        description: "在 OpenCode 侧栏的项目视图面板中打开项目文档或计划。",
        inputSchema: {
            type: "object",
            properties: {
                path: {
                    type: "string",
                    description: "工作区相对路径（如 docs/L2/architecture/architecture.md），或 ~/.opencode/plan 下的绝对路径",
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
        name: "canon_open_topology",
        description: "在 OpenCode 侧栏的项目视图「契约」页签中打开指定契约条目并定位，同时展示其调用树（Inbound 从入口向内部展开，Outbound 从调用方向外展开到该出口）。",
        inputSchema: {
            type: "object",
            properties: {
                component: { type: "string", description: "契约组件 id，如 api-server" },
                entry: { type: "string", description: "可选，契约条目 id / module / title" },
                function: { type: "string", description: "可选，入口函数名（精确匹配 CodeGraph 符号名）" },
            },
            required: ["component"],
            additionalProperties: false,
        },
        call(args, context) {
            const component = args && typeof args.component === "string" ? args.component.trim() : "";
            if (!component) throw new Error("缺少 component");
            const sid = context.targetSessionId || context.sessionId;
            const session = sid ? Sessions.Get(sid) : Sessions.Routed();
            if (!session) throw new Error("请先打开一个会话");
            const target = {
                component,
                entry: args && typeof args.entry === "string" ? args.entry.trim() : "",
                function: args && typeof args.function === "string" ? args.function.trim() : "",
            };
            openPanel({ sessionId: session.id, topology: target });
            return target;
        },
    });

    try {
        const routed = Sessions.Routed();
        if (routed && routed.directory) task.spawn(() => loadProjectState(routed.directory));
    } catch {
        // Routed is optional on older hosts
    }
    try {
        Sessions.RoutedChanged.Connect((session) => {
            if (session && session.directory && !disposed) task.spawn(() => loadProjectState(session.directory));
        });
    } catch {
        // RoutedChanged is optional on older hosts
    }

    startStatePoll();

    ctx.Disposing.Connect(() => {
        disposed = true;
        stopSelectedPoll();
        if (statePollTimer != null) {
            try {
                task.cancel(statePollTimer);
            } catch {
                // ignore
            }
            statePollTimer = null;
        }
        if (codegraphPollTimer != null) {
            try {
                task.cancel(codegraphPollTimer);
            } catch {
                // ignore
            }
            codegraphPollTimer = null;
        }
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

    function openMarkdownPreviewInTab(sid, normalized) {
        const instance = "//" + normalized;
        const modeKey = String(sid || "") + "|" + normalized;
        let exists = false;
        try {
            const stored = typeof Layout.StoredPanels === "function" ? Layout.StoredPanels(sid) : [];
            exists = Array.isArray(stored) && stored.includes("file://" + normalized);
        } catch {
            exists = false;
        }
        const known = state.fileOpenMode[modeKey];
        state.fileOpenMode[modeKey] = "preview";
        if (exists && known !== "preview") {
            try {
                Layout.ClosePanel("file:main", { sessionId: sid, instance });
            } catch {
                // ignore close failure; fall through to reopen
            }
            task.delay(0.05, () => {
                if (disposed) return;
                try {
                    Layout.OpenPanel("file:main", { sessionId: sid, instance });
                } catch (error) {
                    Toast.Info("打开失败：" + messageOf(error));
                }
            });
            return;
        }
        Layout.OpenPanel("file:main", { sessionId: sid, instance });
    }

    function openFileInTab(file, sessionId, line) {
        const path = String(file || "");
        if (!path) return;
        const sid = sessionId || state.sessionId || undefined;
        const normalized = path.replace(/\\/g, "/");
        const absolute = normalized.startsWith("/") || /^[A-Za-z]:\//.test(normalized);
        const markdown = /\.md$/i.test(normalized);
        const modeKey = String(sid || "") + "|" + normalized;
        try {
            if (line && line > 0 && !absolute) {
                state.fileOpenMode[modeKey] = "source";
                Workspace.OpenFile(sid, path, { startLine: line, endLine: line });
            } else if (markdown) {
                openMarkdownPreviewInTab(sid, normalized);
            } else if (absolute) {
                Layout.OpenPanel("file:main", { sessionId: sid, instance: "//" + normalized });
            } else {
                Workspace.OpenFile(sid, path);
            }
        } catch (error) {
            Toast.Info("打开失败：" + messageOf(error));
        }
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
                'cat "$HOME/.opencode/canon/codegraph/projects/${safe}-${hash}/status.json" 2>/dev/null';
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

    function isCodegraphTab() {
        return state.tab === TAB_CONTRACTS;
    }

    function scheduleCodegraphPoll() {
        stopCodegraphPoll();
        if (disposed || !isCodegraphTab()) return;
        if (state.codegraphPollCount > 180) return;
        codegraphPollTimer = task.delay(1, () => {
            codegraphPollTimer = null;
            state.codegraphPollCount += 1;
            if (disposed || !isCodegraphTab()) return;
            startCodegraphLoad();
        });
    }

    function startCodegraphLoad() {
        if (disposed || state.codegraphStatusLoading) return;
        stopCodegraphPoll();
        state.codegraphStatusLoading = true;
        state.codegraphStatusError = "";
        fire();
        task.spawn(async () => {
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
                    if (state.tab === TAB_CONTRACTS) task.spawn(() => refreshContractsNow());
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
        });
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

    function syncCodegraphShared(status) {
        if (!status || status.status !== "ready" || !status.binPath) {
            return Promise.resolve({ ok: false, error: "CodeGraph 未就绪" });
        }
        const directory = state.directory;
        const key = directory + "\n" + status.binPath;
        const existing = codegraphSyncs.get(key);
        if (existing) return existing.promise;
        const entry = { promise: null };
        entry.promise = (async () => {
            try {
                const result = await Process.RunAsync({
                    program: status.binPath,
                    args: ["sync"],
                    cwd: directory,
                    env: codegraphEnv(status.binPath),
                    timeout: 60,
                });
                if (!result || !result.ok) {
                    return { ok: false, error: (result && (result.error || result.stderr)) || "未知错误" };
                }
                return { ok: true };
            } catch (error) {
                return { ok: false, error: messageOf(error) };
            }
        })().finally(() => {
            if (codegraphSyncs.get(key) === entry) codegraphSyncs.delete(key);
        });
        codegraphSyncs.set(key, entry);
        return entry.promise;
    }

    async function resolveCodegraphStatus() {
        const directory = state.directory;
        let status = state.codegraphStatus && state.codegraphStatus.status === "ready" ? state.codegraphStatus : null;
        if (!status) {
            status = await readCodegraphStatusFile();
            if (disposed || state.directory !== directory) return null;
            state.codegraphStatus = status;
        }
        return status;
    }

    const CONTRACT_REFRESH_TIMEOUT_MS = 2000;

    function contractTimeoutError(stage, startedAt) {
        const elapsedMs = Math.max(0, Date.now() - startedAt);
        const error = new Error(`契约刷新超过 2 秒（阶段：${stage}，耗时 ${elapsedMs}ms）`);
        error.contractTimeout = true;
        error.stage = stage;
        error.elapsedMs = elapsedMs;
        return error;
    }

    function waitForDeadline(promise, deadline) {
        return new Promise((resolve) => {
            let settled = false;
            const seconds = Math.max(1, Math.ceil((deadline - Date.now()) / 1000));
            const timer = task.delay(seconds, () => {
                if (settled) return;
                settled = true;
                resolve({ timedOut: true });
            });
            Promise.resolve(promise).then(
                (value) => {
                    if (settled) return;
                    settled = true;
                    try {
                        task.cancel(timer);
                    } catch {
                        // ignore
                    }
                    resolve({ timedOut: false, value: value });
                },
                (error) => {
                    if (settled) return;
                    settled = true;
                    try {
                        task.cancel(timer);
                    } catch {
                        // ignore
                    }
                    resolve({ timedOut: false, error: error });
                },
            );
        });
    }

    function manualRefreshContracts() {
        if (disposed || !refreshSourceAvailable()) return;
        state.contractKey = "";
        task.spawn(() => refreshContractsNow());
    }

    async function refreshContractsNow() {
        if (disposed || !refreshSourceAvailable()) return;
        const directory = state.directory;
        if (contractRefreshBusy && contractRefreshBusy.directory === directory) return;
        const generation = ++generations.contracts;
        const refreshToken = { directory: directory, generation: generation };
        contractRefreshBusy = refreshToken;
        const startedAt = Date.now();
        const deadline = startedAt + CONTRACT_REFRESH_TIMEOUT_MS;
        let stage = "读取 CodeGraph 状态";
        try {
            const status = await resolveCodegraphStatus();
            if (disposed || state.directory !== directory || generations.contracts !== generation) return;
            if (Date.now() >= deadline) throw contractTimeoutError(stage, startedAt);
            if (!status || status.status !== "ready" || !status.dbPath) {
                if (state.tab === TAB_CONTRACTS) startCodegraphLoad();
                return;
            }
            state.contractSyncing = true;
            state.contractError = "";
            fire();
            stage = "同步 CodeGraph 索引";
            const syncOutcome = await waitForDeadline(syncCodegraphShared(status), deadline);
            if (disposed || state.directory !== directory || generations.contracts !== generation) return;
            if (syncOutcome.timedOut) throw contractTimeoutError(stage, startedAt);
            if (syncOutcome.error) throw syncOutcome.error;
            const sync = syncOutcome.value;
            if (!sync.ok) {
                state.contractSyncing = false;
                state.contractSyncedFor = null;
                state.contractError = "CodeGraph 同步失败：" + sync.error;
                fire();
                return;
            }
            state.contractSyncedFor = directory;
            state.contractKey = "";
            stage = "加载契约条目";
            if (Date.now() >= deadline) throw contractTimeoutError(stage, startedAt);
            await loadContractEntries(true, generation, { deadline: deadline, startedAt: startedAt });
            if (disposed || state.directory !== directory || generations.contracts !== generation) return;
            if (Date.now() >= deadline) throw contractTimeoutError(stage, startedAt);
            state.contractSyncing = false;
            fire();
        } catch (error) {
            if (!error || !error.contractTimeout) {
                if (!disposed && state.directory === directory && generations.contracts === generation) {
                    state.contractSyncing = false;
                    state.contractLoading = false;
                    state.contractError = "契约刷新失败：" + messageOf(error);
                    fire();
                }
                return;
            }
            if (disposed || state.directory !== directory || generations.contracts !== generation) return;
            state.contractSyncing = false;
            state.contractLoading = false;
            state.contractError = error.message;
            fire();
            let sessionID = String(state.sessionId || "").trim();
            if (!sessionID) {
                try {
                    const routed = Sessions.Routed();
                    if (routed && routed.id) sessionID = String(routed.id);
                } catch {
                    // no routed session
                }
            }
            if (sessionID) {
                try {
                    await callScaffoldRpc(
                        "notifySlowContract",
                        {
                            sessionID,
                            directory,
                            elapsedMs: Math.round(error.elapsedMs || Date.now() - startedAt),
                            stage: error.stage || stage,
                        },
                        directory,
                    );
                } catch {
                    // best effort: the UI error is still shown
                }
            }
        } finally {
            if (contractRefreshBusy === refreshToken) contractRefreshBusy = null;
            if (!disposed && state.directory === directory && generations.contracts === generation && state.contractSyncing) {
                state.contractSyncing = false;
                fire();
            }
        }
    }

    function contractIssueText(node, issue) {
        return (node ? node.filePath + ":" + node.startLine + " " + node.name + " " : "") + issue.pointer + ": " + issue.message;
    }

    async function loadContractEntries(force, generation, options) {
        const token = generation === undefined ? generations.contracts : generation;
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready" || !status.dbPath) return;
        const key = status.dbPath + ":" + String(status.updatedAt || 0);
        if (!force && state.contractsLoaded && state.contractKey === key) return;
        state.contractLoading = true;
        state.contractError = "";
        fire();
        try {
            let nodes;
            const queryPromise = codegraph.queryContractNodes(Process, status.dbPath);
            if (options && options.deadline) {
                const queryOutcome = await waitForDeadline(queryPromise, options.deadline);
                if (generations.contracts !== token || state.codegraphStatus !== status) return;
                if (queryOutcome.timedOut) throw contractTimeoutError("加载契约条目", options.startedAt);
                if (queryOutcome.error) throw queryOutcome.error;
                nodes = queryOutcome.value;
            } else {
                nodes = await queryPromise;
            }
            if (generations.contracts !== token || state.codegraphStatus !== status) return;
            if (options && options.deadline && Date.now() >= options.deadline) {
                throw contractTimeoutError("加载契约条目", options.startedAt);
            }
            const entries = [];
            const issues = [];
            const seen = new Map();
            const exclude = await readScanExcludePatterns();
            if (options && options.deadline && Date.now() >= options.deadline) {
                throw contractTimeoutError("加载契约条目", options.startedAt);
            }
            for (const node of nodes) {
                if (scanIgnore.isContractIgnored(node.filePath, exclude)) continue;
                const parsed = contractSchema.parseContractDoc(node.docstring);
                if (parsed.issues.length) {
                    for (const issue of parsed.issues) issues.push(contractIssueText(node, issue));
                }
                if (!parsed.entry) continue;
                const keyValue = contractSchema.contractKey(parsed.entry);
                if (seen.has(keyValue)) {
                    issues.push(contractIssueText(node, { pointer: "id", message: "重复的契约条目：" + keyValue }));
                    continue;
                }
                const entry = { ...parsed.entry, key: keyValue, node: node };
                seen.set(keyValue, entry);
                entries.push(entry);
            }
            entries.sort((a, b) => {
                if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1;
                if (a.component !== b.component) return a.component < b.component ? -1 : 1;
                if (a.module !== b.module) return a.module < b.module ? -1 : 1;
                return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
            });
            state.contractEntries = entries;
            state.contractIssues = issues;
            state.contractKey = key;
            state.contractsLoaded = true;
            if (state.selectedContract && !entries.some((entry) => entry.key === state.selectedContract)) {
                state.selectedContract = null;
                state.topologyTree = null;
                state.topologyKey = "";
                closeContractPreview();
            } else if (state.selectedContract) {
                state.topologyKey = "";
                state.topologyTree = null;
            }
            fire();
            tryPending();
            if (!state.pending.topology && state.tab === TAB_CONTRACTS) ensureTopologyForSelected();
        } catch (error) {
            const timedOut =
                (error && error.contractTimeout) || (options && options.deadline && Date.now() >= options.deadline);
            if (timedOut) {
                throw error && error.contractTimeout ? error : contractTimeoutError("加载契约条目", options.startedAt);
            }
            if (generations.contracts === token && state.codegraphStatus === status) {
                state.contractError = "读取契约标记失败：" + messageOf(error);
                state.contractsLoaded = false;
            }
        } finally {
            if (generations.contracts === token && state.codegraphStatus === status) {
                state.contractLoading = false;
                fire();
            }
        }
    }

    function selectedContractEntry() {
        if (!state.selectedContract) return null;
        return state.contractEntries.find((entry) => entry.key === state.selectedContract) || null;
    }

    function selectContract(key) {
        const entry = state.contractEntries.find((item) => item.key === key);
        if (!entry) return;
        state.selectedContract = entry.key;
        state.topologyTree = null;
        state.topologyKey = "";
        state.topologyError = "";
        closeContractPreview();
        fire();
        if (state.codegraphStatus && state.codegraphStatus.status === "ready") task.spawn(() => loadTopology(entry, true));
    }

    function setContractKindFilter(kind) {
        const next = kind === "inbound" || kind === "outbound" || kind === "job" ? kind : "all";
        if (state.contractKindFilter === next) return;
        state.contractKindFilter = next;
        const current = selectedContractEntry();
        if (current && next !== "all" && current.kind !== next) {
            state.selectedContract = null;
            state.topologyTree = null;
            state.topologyKey = "";
            state.topologyError = "";
            closeContractPreview();
        }
        fire();
    }

    const TOPOLOGY_MAX_DEPTH = 8;
    const TOPOLOGY_MAX_NODES = 200;
    const TOPOLOGY_MAX_EDGES = 1000;
    const CALL_NODE_W = 220;
    const CALL_NODE_H = 54;
    const CALL_COL_GAP = 22;
    const CALL_ROW_GAP = 26;
    const CALL_LAYER_GAP = 46;
    const CALL_COLS_PER_LAYER = 4;
    const CALL_GRAPH_PAD = 20;

    function topologyNode(node, dist) {
        return {
            id: node.id,
            name: node.name || "(anonymous)",
            qualifiedName: node.qualifiedName || node.name || "",
            kind: node.kind || "",
            signature: node.signature || "",
            returnType: node.returnType || "",
            filePath: node.filePath || "",
            startLine: node.startLine || 0,
            contractKind: contractSchema.detectContractKind(node.docstring || ""),
            dist: dist || 0,
            displayLayer: 0,
            x: 0,
            y: 0,
            loop: false,
        };
    }

    function layoutCallGraph(direction, nodes, edges) {
        const maxDist = nodes.reduce((max, node) => Math.max(max, node.dist || 0), 0);
        for (const node of nodes) {
            node.displayLayer = direction === "inbound" ? node.dist || 0 : maxDist - (node.dist || 0);
        }
        const byLayer = new Map();
        for (const node of nodes) {
            const layer = node.displayLayer;
            if (!byLayer.has(layer)) byLayer.set(layer, []);
            byLayer.get(layer).push(node);
        }
        const layers = Array.from(byLayer.keys()).sort((a, b) => a - b);
        const incoming = new Map();
        for (const edge of edges) {
            if (!incoming.has(edge.to)) incoming.set(edge.to, []);
            incoming.get(edge.to).push(edge.from);
        }
        const placedX = new Map();
        const specs = [];
        for (const layer of layers) {
            const list = byLayer.get(layer).slice();
            const score = new Map();
            for (const node of list) {
                const xs = (incoming.get(node.id) || [])
                    .filter((id) => placedX.has(id))
                    .map((id) => placedX.get(id));
                score.set(node.id, xs.length ? xs.reduce((sum, value) => sum + value, 0) / xs.length : Number.MAX_SAFE_INTEGER);
            }
            list.sort((a, b) => (score.get(a.id) - score.get(b.id)) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
            const rows = [];
            for (let index = 0; index < list.length; index += CALL_COLS_PER_LAYER) {
                rows.push(list.slice(index, index + CALL_COLS_PER_LAYER));
            }
            let layerWidth = 0;
            for (const row of rows) {
                const rowWidth = row.length * CALL_NODE_W + Math.max(0, row.length - 1) * CALL_COL_GAP;
                if (rowWidth > layerWidth) layerWidth = rowWidth;
                for (let index = 0; index < row.length; index += 1) {
                    placedX.set(row[index].id, index * (CALL_NODE_W + CALL_COL_GAP) + CALL_NODE_W / 2);
                }
            }
            specs.push({ rows, layerWidth });
        }
        const maxRowWidth = specs.reduce((max, spec) => Math.max(max, spec.layerWidth), 0);
        let y = CALL_GRAPH_PAD;
        for (let specIndex = 0; specIndex < specs.length; specIndex += 1) {
            const spec = specs[specIndex];
            const layerOffset = CALL_GRAPH_PAD + (maxRowWidth - spec.layerWidth) / 2;
            for (let rowIndex = 0; rowIndex < spec.rows.length; rowIndex += 1) {
                const row = spec.rows[rowIndex];
                const rowWidth = row.length * CALL_NODE_W + Math.max(0, row.length - 1) * CALL_COL_GAP;
                const rowOffset = layerOffset + (spec.layerWidth - rowWidth) / 2;
                const rowY = y + rowIndex * (CALL_NODE_H + CALL_ROW_GAP);
                for (let index = 0; index < row.length; index += 1) {
                    row[index].x = rowOffset + index * (CALL_NODE_W + CALL_COL_GAP);
                    row[index].y = rowY;
                }
            }
            const layerHeight = spec.rows.length * CALL_NODE_H + Math.max(0, spec.rows.length - 1) * CALL_ROW_GAP;
            y += layerHeight + (specIndex < specs.length - 1 ? CALL_LAYER_GAP : 0);
        }
        return { nodes, width: maxRowWidth + CALL_GRAPH_PAD * 2, height: y + CALL_GRAPH_PAD };
    }

    async function buildTopologyGraph(status, entry, exclude) {
        const rootNode = entry.node;
        const direction = entry.kind === "outbound" ? "outbound" : "inbound";
        const nodes = new Map([[rootNode.id, topologyNode(rootNode, 0)]]);
        const edges = [];
        const edgeSeen = new Set();
        let truncated = false;
        let frontier = [rootNode.id];
        const deepest = [];
        for (let depth = 0; depth < TOPOLOGY_MAX_DEPTH && frontier.length; depth += 1) {
            const rows =
                direction === "inbound"
                    ? await codegraph.queryCallsOut(Process, status.dbPath, frontier)
                    : await codegraph.queryCallsIn(Process, status.dbPath, frontier);
            const next = [];
            const nextSet = new Set();
            for (const row of rows) {
                const parentId = direction === "inbound" ? row.fromId : row.toId;
                const parent = nodes.get(parentId);
                const childNode = row.node;
                if (!parent || !childNode || !childNode.id) continue;
                if (scanIgnore.isContractIgnored(childNode.filePath, exclude)) continue;
                const fromId = direction === "inbound" ? parentId : childNode.id;
                const toId = direction === "inbound" ? childNode.id : parentId;
                if (fromId === toId) {
                    parent.loop = true;
                    continue;
                }
                let child = nodes.get(childNode.id);
                let created = false;
                if (!child) {
                    if (nodes.size >= TOPOLOGY_MAX_NODES) {
                        truncated = true;
                        continue;
                    }
                    child = topologyNode(childNode, depth + 1);
                    nodes.set(child.id, child);
                    created = true;
                }
                const edgeKey = fromId + "->" + toId;
                if (!edgeSeen.has(edgeKey)) {
                    if (edges.length >= TOPOLOGY_MAX_EDGES) truncated = true;
                    else {
                        edgeSeen.add(edgeKey);
                        edges.push({ from: fromId, to: toId });
                    }
                }
                const stop = direction === "inbound" && child.contractKind === "outbound";
                if (stop) continue;
                if (depth + 1 < TOPOLOGY_MAX_DEPTH) {
                    if (!nextSet.has(child.id)) {
                        nextSet.add(child.id);
                        next.push(child.id);
                    }
                } else if (created && depth + 1 === TOPOLOGY_MAX_DEPTH) {
                    deepest.push(child.id);
                }
            }
            frontier = next;
        }
        if (deepest.length) {
            const rows =
                direction === "inbound"
                    ? await codegraph.queryCallsOut(Process, status.dbPath, deepest)
                    : await codegraph.queryCallsIn(Process, status.dbPath, deepest);
            if (rows.length) truncated = true;
        }
        const nodeList = Array.from(nodes.values());
        const layout = layoutCallGraph(direction, nodeList, edges);
        return {
            direction,
            entryKey: entry.key,
            entryNodeId: rootNode.id,
            nodes: layout.nodes,
            edges,
            nodeW: CALL_NODE_W,
            nodeH: CALL_NODE_H,
            width: layout.width,
            height: layout.height,
            nodeCount: nodeList.length,
            edgeCount: edges.length,
            truncated,
        };
    }

    async function loadTopology(entry, force) {
        const status = state.codegraphStatus;
        if (!entry || !status || status.status !== "ready" || !status.dbPath) return;
        const key = status.dbPath + ":" + String(status.updatedAt || 0) + ":" + entry.key;
        if (!force && state.topologyKey === key && state.topologyTree) return;
        state.topologyLoading = true;
        state.topologyError = "";
        state.topologyKey = key;
        fire();
        try {
            const exclude = await readScanExcludePatterns();
            const graph = await buildTopologyGraph(status, entry, exclude);
            if (state.selectedContract !== entry.key || state.codegraphStatus !== status) return;
            state.topologyTree = graph;
        } catch (error) {
            if (state.selectedContract === entry.key) {
                state.topologyError = "生成调用拓扑失败：" + messageOf(error);
                state.topologyTree = null;
            }
        } finally {
            if (state.selectedContract === entry.key) {
                state.topologyLoading = false;
                fire();
            }
        }
    }

    function ensureTopologyForSelected() {
        const entry = selectedContractEntry();
        if (!entry) return;
        const status = state.codegraphStatus;
        if (!status || status.status !== "ready") return;
        if (!state.topologyTree && !state.topologyLoading) task.spawn(() => loadTopology(entry, false));
    }

    async function readCodegraphDbSignature(dbPath) {
        try {
            const result = await Process.RunAsync({
                program: "sh",
                args: [
                    "-c",
                    'sig() { if [ -e "$1" ]; then stat -f "%m:%z" "$1" 2>/dev/null || stat -c "%Y:%s" "$1" 2>/dev/null || true; fi; }; sig "$1"; sig "$1-wal"',
                    "sh",
                    dbPath,
                ],
                timeout: 2,
            });
            if (!result || !result.ok) return "";
            return String(result.stdout || "").trim();
        } catch {
            return "";
        }
    }

    async function refreshSelectedContractDetail() {
        const entry = selectedContractEntry();
        const status = state.codegraphStatus;
        if (!entry || !status || status.status !== "ready" || !status.dbPath || state.topologyLoading) return;
        const directory = state.directory;
        const signature = await readCodegraphDbSignature(status.dbPath);
        if (disposed || state.directory !== directory || state.selectedContract !== entry.key || state.codegraphStatus !== status) return;
        if (!signature) return;
        const pollKey = status.dbPath + ":" + signature + ":" + entry.key;
        if (contractDetailPollKey === pollKey && state.topologyTree) return;
        let activeEntry = entry;
        let entryChanged = false;
        try {
            const node = await codegraph.queryContractNode(Process, status.dbPath, entry.node && entry.node.id);
            if (disposed || state.directory !== directory || state.selectedContract !== entry.key || state.codegraphStatus !== status) return;
            if (node) {
                const parsed = contractSchema.parseContractDoc(node.docstring);
                if (parsed.entry) {
                    const key = contractSchema.contractKey(parsed.entry);
                    const nodeChanged = JSON.stringify(node) !== JSON.stringify(entry.node || {});
                    if (key !== entry.key) {
                        if (state.contractKindFilter !== "all" && state.contractKindFilter !== parsed.entry.kind) {
                            state.selectedContract = null;
                            state.topologyTree = null;
                            state.topologyKey = "";
                            closeContractPreview();
                            fire();
                            return;
                        }
                        const duplicate = state.contractEntries.some((item) => item.key === key && item.key !== entry.key);
                        if (!duplicate) {
                            const nextEntry = { ...parsed.entry, key: key, node: node };
                            state.contractEntries = state.contractEntries.map((item) => (item.key === entry.key ? nextEntry : item));
                            state.selectedContract = key;
                            activeEntry = nextEntry;
                            entryChanged = true;
                        }
                    } else if (nodeChanged) {
                        const nextEntry = { ...parsed.entry, key: key, node: node };
                        state.contractEntries = state.contractEntries.map((item) => (item.key === entry.key ? nextEntry : item));
                        activeEntry = nextEntry;
                        entryChanged = true;
                    }
                }
            }
        } catch {
            return;
        }
        let graph;
        try {
            const exclude = await readScanExcludePatterns();
            graph = await buildTopologyGraph(status, activeEntry, exclude);
        } catch {
            return;
        }
        if (disposed || state.directory !== directory || state.selectedContract !== activeEntry.key || state.codegraphStatus !== status) return;
        contractDetailPollKey = status.dbPath + ":" + signature + ":" + activeEntry.key;
        const graphChanged = JSON.stringify(state.topologyTree || null) !== JSON.stringify(graph);
        if (graphChanged) {
            state.topologyTree = graph;
            state.topologyKey = status.dbPath + ":" + String(status.updatedAt || 0) + ":" + activeEntry.key;
            state.topologyError = "";
        }
        if (!graphChanged && !entryChanged) return;
        fire();
    }

    function renderContractDetail(view, entry) {
        if (!entry) return emptyState("选择左侧契约条目查看详情与调用拓扑。");
        const graph = state.topologyTree;
        const graphError = state.topologyError || "";
        const preview = state.contractPreview;
        const matching = preview.entryRef === entry && preview.graphRef === graph && preview.graphError === graphError;
        if (!matching) {
            task.spawn(() => ensureContractPreview(entry));
            return loadingState("渲染契约预览…");
        }
        if (preview.error) return emptyState(preview.error);
        if (!preview.embedId) return loadingState("渲染契约预览…");
        return ui.col({ key: "contract-detail-" + entry.key, w: "full", h: "full", grow: 1, minH: 0 }, [
            ui.embed({
                key: "contract-preview-embed-" + preview.embedId,
                embed: preview.embedId,
                w: "full",
                h: "full",
                grow: 1,
                minH: 0,
                radius: 0,
            }),
        ]);
    }

    function contractKindVariant(kind) {
        if (kind === "inbound") return "accent";
        if (kind === "job") return "success";
        return "warning";
    }

    function contractDisplayTitle(entry) {
        const title = String(entry.title || entry.id || "");
        const name = entry.node && entry.node.name ? String(entry.node.name) : "";
        const suffix = name ? " · " + name : "";
        return suffix && title.endsWith(suffix) ? title.slice(0, -suffix.length) : title;
    }

    function contractRow(view, entry, depth) {
        const selected = state.selectedContract === entry.key;
        const indent = 4 + (depth || 0) * 14;
        return ui.row(
            {
                key: "contract-row-" + entry.key,
                w: "full",
                minW: 0,
                gap: 4,
                align: "center",
                radius: 4,
                hover: "surface-hover",
                selected: selected,
                pl: indent,
                pr: 4,
                py: 5,
                role: "button",
                label: entry.node.name + " · " + entry.title,
                onPress: view.Handler(() => selectContract(entry.key)),
            },
            [
                ui.col({ grow: 1, shrink: true, minW: 0, gap: 1 }, [
                    ui.row({ w: "full", minW: 0, gap: 5, align: "center" }, [
                        ui.text(entry.node.name, TITLE_STYLE),
                        ui.badge({ text: entry.kind, variant: contractKindVariant(entry.kind), shrink: false }),
                    ]),
                    ui.text(contractDisplayTitle(entry), { size: 11, color: "text-weak", truncate: true, shrink: true }),
                ]),
            ],
        );
    }

    function buildContractTree(entries) {
        const root = { dirs: new Map(), files: new Map(), count: 0 };
        for (const entry of entries) {
            const filePath = String((entry.node && entry.node.filePath) || "")
                .replace(/\\/g, "/")
                .replace(/^\.\//, "");
            const parts = filePath.split("/").filter(Boolean);
            if (!parts.length) continue;
            let node = root;
            node.count += 1;
            for (let index = 0; index < parts.length - 1; index += 1) {
                const name = parts[index];
                if (!node.dirs.has(name)) {
                    node.dirs.set(name, {
                        name,
                        path: parts.slice(0, index + 1).join("/"),
                        dirs: new Map(),
                        files: new Map(),
                        count: 0,
                    });
                }
                node = node.dirs.get(name);
                node.count += 1;
            }
            const fileName = parts[parts.length - 1];
            if (!node.files.has(fileName)) {
                node.files.set(fileName, { name: fileName, path: filePath, entries: [], count: 0 });
            }
            const fileNode = node.files.get(fileName);
            fileNode.entries.push(entry);
            fileNode.count += 1;
        }
        return root;
    }

    function contractDirChain(dir) {
        const names = [dir.name];
        let leaf = dir;
        while (leaf.files.size === 0 && leaf.dirs.size === 1) {
            leaf = leaf.dirs.values().next().value;
            names.push(leaf.name);
        }
        const label = names.length > 2 ? names[0] + "/…/" + names[names.length - 1] + "/" : names.join("/") + "/";
        return { leaf, label, fullPath: leaf.path };
    }

    function renderContractTree(view, node, depth, out) {
        const dirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name));
        for (const dir of dirs) {
            const chain = contractDirChain(dir);
            const collapseKey = "dir:" + dir.path;
            const collapsed = !!state.contractTreeCollapsed[collapseKey];
            out.push(
                ui.row(
                    { key: "contract-dir-" + dir.path, w: "full", minW: 0, gap: 4, align: "center", radius: 4, hover: "surface-hover", pl: 4 + depth * 14, pr: 4 },
                    [
                        ui.row(
                            {
                                key: "contract-dir-main-" + dir.path,
                                grow: 1,
                                shrink: true,
                                minW: 0,
                                gap: 6,
                                align: "center",
                                py: 5,
                                px: 4,
                                role: "button",
                                label: chain.label + " 目录",
                                help: chain.fullPath,
                                onPress: view.Handler(() => {
                                    state.contractTreeCollapsed[collapseKey] = !state.contractTreeCollapsed[collapseKey];
                                    fire();
                                }),
                            },
                            [
                                ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak", shrink: false }),
                                ui.text(chain.label, { size: 12, weight: "semibold", color: "text-base", truncate: true, shrink: true }),
                                ui.text(String(dir.count), { size: 10, color: "text-weak", shrink: false }),
                            ],
                        ),
                    ],
                ),
            );
            if (!collapsed) renderContractTree(view, chain.leaf, depth + 1, out);
        }
        const files = Array.from(node.files.values()).sort((a, b) => a.name.localeCompare(b.name));
        for (const file of files) {
            const collapseKey = "file:" + file.path;
            const collapsed = !!state.contractTreeCollapsed[collapseKey];
            out.push(
                ui.row(
                    { key: "contract-file-" + file.path, w: "full", minW: 0, gap: 4, align: "center", radius: 4, hover: "surface-hover", pl: 4 + depth * 14, pr: 4 },
                    [
                        ui.row(
                            {
                                key: "contract-file-main-" + file.path,
                                grow: 1,
                                shrink: true,
                                minW: 0,
                                gap: 6,
                                align: "center",
                                py: 5,
                                px: 4,
                                role: "button",
                                label: file.name + " 文件",
                                onPress: view.Handler(() => {
                                    state.contractTreeCollapsed[collapseKey] = !state.contractTreeCollapsed[collapseKey];
                                    fire();
                                }),
                            },
                            [
                                ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak", shrink: false }),
                                ui.text(file.name, { size: 12, color: "text-base", mono: true, truncate: true, shrink: true }),
                                ui.text(String(file.entries.length), { size: 10, color: "text-weak", shrink: false }),
                            ],
                        ),
                    ],
                ),
            );
            if (collapsed) continue;
            const entries = file.entries
                .slice()
                .sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
            for (const entry of entries) out.push(contractRow(view, entry, depth + 1));
        }
    }

    function renderContractsPane(view) {
        const status = state.codegraphStatus;
        const ready = !!(status && status.status === "ready");
        if (!ready && !state.codegraphStatusError) {
            const text =
                state.codegraphStatusLoading || !status
                    ? "读取 CodeGraph 状态…"
                    : "CodeGraph 正在准备索引（" + status.status + "）…";
            return loadingState(text);
        }
        const loading = !state.contractsLoaded || state.contractLoading || state.contractSyncing;
        if (ready && loading && !state.contractEntries.length && !state.contractError) {
            return loadingState(
                state.contractSyncing && !state.contractLoading ? "正在同步 CodeGraph 索引并加载契约…" : "正在加载契约条目…",
            );
        }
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
            const topItems = [];
            if (state.contractEntries.length) {
                const counts = { all: state.contractEntries.length, inbound: 0, outbound: 0, job: 0 };
                for (const entry of state.contractEntries) counts[entry.kind] = (counts[entry.kind] || 0) + 1;
                const filterDefs = [
                    ["all", "全部"],
                    ["inbound", "Inbound"],
                    ["outbound", "Outbound"],
                    ["job", "Job"],
                ];
                topItems.push(
                    renderTypeFilterControl(
                        view,
                        "contract-type-filter",
                        filterDefs.map(([kind, label]) => ({
                            value: kind,
                            label: label + " (" + String(counts[kind] || 0) + ")",
                        })),
                        state.contractKindFilter,
                        (value) => setContractKindFilter(value),
                    ),
                );
            } else {
                topItems.push(ui.text("契约", { size: 12, color: "text-weak" }));
            }
            topItems.push(ui.spacer());
            topItems.push(
                ui.iconButton({
                    key: "contract-refresh",
                    icon: "refresh",
                    label: "刷新契约",
                    help: "手动刷新契约",
                    size: "small",
                    disabled: state.contractLoading || state.contractSyncing,
                    onPress: view.Handler(() => manualRefreshContracts()),
                }),
            );
            leftChildren.push(ui.row({ key: "contract-toolbar", w: "full", px: 8, py: 6, gap: 6, align: "center" }, topItems));
            if (loading) {
                leftChildren.push(
                    ui.text("正在刷新契约…", { key: "contract-refreshing", size: 11, color: "text-weak", wrap: true, px: 8, py: 4 }),
                );
            }
            if (state.contractIssues.length) {
                leftChildren.push(
                    ui.text("标记问题 " + state.contractIssues.length + " 项", { key: "contract-issues", size: 11, color: "status-warning", wrap: true, px: 8, py: 4 }),
                );
                for (let index = 0; index < state.contractIssues.length; index += 1) {
                    leftChildren.push(
                        ui.text(state.contractIssues[index], { key: "contract-issue-" + index, size: 11, color: "status-warning", wrap: true, px: 10, pb: 3 }),
                    );
                }
            }
            if (state.contractError) {
                leftChildren.push(ui.text(state.contractError, { key: "contract-error", size: 11, color: "status-warning", wrap: true, px: 8, py: 4 }));
            }
            if (!state.contractEntries.length) {
                leftChildren.push(ui.text("没有找到带 @contract 文档注释的契约条目。", { key: "contract-empty", size: 12, color: "text-weak", wrap: true, px: 8, py: 8 }));
            } else {
                const filtered =
                    state.contractKindFilter === "all"
                        ? state.contractEntries
                        : state.contractEntries.filter((entry) => entry.kind === state.contractKindFilter);
                if (!filtered.length) {
                    leftChildren.push(ui.text("该类型暂无契约条目。", { key: "contract-filter-empty", size: 12, color: "text-weak", wrap: true, px: 8, py: 8 }));
                } else {
                    renderContractTree(view, buildContractTree(filtered), 0, leftChildren);
                }
            }
        }
        const sidebar = ui.col({ key: "contracts-sidebar", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 1 }, leftChildren);
        const detail = !ready
            ? emptyState(state.codegraphStatusError || "CodeGraph 正在准备中…")
            : renderContractDetail(view, selectedContractEntry());
        return renderSplitLayout(view, sidebar, detail);
    }

    // ---- source-comment technical debt tab --------------------------------

    async function runDebtsLoad(directory, generation) {
        const token = generation === undefined ? generations.debts : generation;
        try {
            let text = null;
            try {
                const read = await Workspace.ReadFileAsync(debtSchema.DEBT_PATH);
                if (read && typeof read.text === "string") text = read.text;
            } catch {
                text = null;
            }
            if (state.directory !== directory || generations.debts !== token) return;
            const result =
                typeof text === "string"
                    ? debtSchema.parseDebtText(text, debtSchema.DEBT_PATH)
                    : { entries: [], issues: [] };
            state.debtText = typeof text === "string" ? text : "";
            state.debts = result.entries;
            state.debtIssues = result.issues;
            state.debtsLoadedFor = directory;
            state.debtError = "";
            if (state.selectedDebt && !result.entries.some((entry) => entry.key === state.selectedDebt)) {
                state.selectedDebt = null;
                closeDebtPreview();
            }
        } catch (error) {
            if (state.directory === directory && generations.debts === token) {
                state.debts = [];
                state.debtIssues = [];
                state.debtsLoadedFor = directory;
                state.debtError = "读取技术债清单失败：" + messageOf(error);
                state.selectedDebt = null;
                closeDebtPreview();
            }
        } finally {
            if (state.directory === directory && generations.debts === token) {
                state.debtLoading = false;
                fire();
            }
            if (state.directory === directory && debtsReloadPending && !disposed) {
                debtsReloadPending = false;
                state.debtLoading = false;
                ensureDebtsLoaded(true);
            }
        }
    }

    function ensureDebtsLoaded(force) {
        const directory = state.directory;
        if (!directory || state.projectStatus !== "enabled") return;
        if (state.debtLoading) {
            if (force || state.debtsLoadedFor !== directory) debtsReloadPending = true;
            return;
        }
        if (!force && state.debtsLoadedFor === directory) return;
        const token = ++generations.debts;
        state.debtLoading = true;
        state.debtError = "";
        task.spawn(() => runDebtsLoad(directory, token));
        fire();
    }

    async function pollDebtsOnce() {
        if (disposed || state.debtLoading) return;
        const directory = state.directory;
        let text = null;
        try {
            const read = await Workspace.ReadFileAsync(debtSchema.DEBT_PATH);
            if (read && typeof read.text === "string") text = read.text;
        } catch {
            text = null;
        }
        if (disposed || state.directory !== directory) return;
        const normalized = typeof text === "string" ? text : "";
        if (normalized === state.debtText) return;
        state.debtText = normalized;
        const result =
            typeof text === "string"
                ? debtSchema.parseDebtText(text, debtSchema.DEBT_PATH)
                : { entries: [], issues: [] };
        state.debts = result.entries;
        state.debtIssues = result.issues;
        state.debtsLoadedFor = directory;
        state.debtError = "";
        if (state.selectedDebt && !result.entries.some((entry) => entry.key === state.selectedDebt)) {
            state.selectedDebt = null;
            closeDebtPreview();
        }
        fire();
    }

    function selectedDebtEntry() {
        if (!state.selectedDebt) return null;
        return state.debts.find((entry) => entry.key === state.selectedDebt) || null;
    }

    function selectDebt(key) {
        const entry = state.debts.find((item) => item.key === key);
        if (!entry) return;
        if (state.selectedDebt !== entry.key) closeDebtPreview();
        state.selectedDebt = entry.key;
        fire();
        task.spawn(() => ensureDebtPreview(entry));
        ensureDebtsLoaded(true);
    }

    function visibleDebts() {
        return state.debts.filter((entry) => {
            if (state.debtKindFilter !== "all" && entry.kind !== state.debtKindFilter) return false;
            if (state.debtSeverityFilter !== "all" && entry.severity !== state.debtSeverityFilter) return false;
            return true;
        });
    }

    function dropDebtSelectionIfFiltered() {
        const current = selectedDebtEntry();
        if (!current) return;
        if (!visibleDebts().some((entry) => entry.key === current.key)) {
            state.selectedDebt = null;
            closeDebtPreview();
        }
    }

    function setDebtKindFilter(value) {
        const next = value === "all" || debtSchema.KINDS.includes(value) ? value : "all";
        if (state.debtKindFilter === next) return;
        state.debtKindFilter = next;
        dropDebtSelectionIfFiltered();
        fire();
    }

    function setDebtSeverityFilter(value) {
        const next = value === "all" || debtSchema.SEVERITIES.includes(value) ? value : "all";
        if (state.debtSeverityFilter === next) return;
        state.debtSeverityFilter = next;
        dropDebtSelectionIfFiltered();
        fire();
    }

    function debtSeverityVariant(severity) {
        if (severity === "高") return "danger";
        if (severity === "中") return "warning";
        if (severity === "低") return "success";
        return "neutral";
    }

    function buildDebtTree(entries) {
        const root = { dirs: new Map(), files: new Map(), count: 0 };
        for (const entry of entries) {
            const filePath = String(entry.filePath || "")
                .replace(/\\/g, "/")
                .replace(/^\.\//, "");
            const parts = filePath.split("/").filter(Boolean);
            if (!parts.length) continue;
            let node = root;
            node.count += 1;
            for (let index = 0; index < parts.length - 1; index += 1) {
                const name = parts[index];
                if (!node.dirs.has(name)) {
                    node.dirs.set(name, {
                        name,
                        path: parts.slice(0, index + 1).join("/"),
                        dirs: new Map(),
                        files: new Map(),
                        count: 0,
                    });
                }
                node = node.dirs.get(name);
                node.count += 1;
            }
            const fileName = parts[parts.length - 1];
            if (!node.files.has(fileName)) {
                node.files.set(fileName, { name: fileName, path: filePath, entries: [], count: 0 });
            }
            const fileNode = node.files.get(fileName);
            fileNode.entries.push(entry);
            fileNode.count += 1;
        }
        return root;
    }

    function debtDirChain(dir) {
        const names = [dir.name];
        let leaf = dir;
        while (leaf.files.size === 0 && leaf.dirs.size === 1) {
            leaf = leaf.dirs.values().next().value;
            names.push(leaf.name);
        }
        const label = names.length > 2 ? names[0] + "/…/" + names[names.length - 1] + "/" : names.join("/") + "/";
        return { leaf, label, fullPath: leaf.path };
    }

    function debtRow(view, entry, depth) {
        const selected = state.selectedDebt === entry.key;
        const indent = 4 + (depth || 0) * 14;
        const title = entry.title || "未命名技术债";
        const sub = [
            ui.text(entry.kind || "未分类", { size: 11, color: "text-weak", shrink: false }),
            !entry.trigger ? ui.text("未写触发条件", { size: 11, color: "status-warning", shrink: false }) : null,
        ].filter(Boolean);
        return ui.row(
            {
                key: "debt-row-" + entry.key,
                w: "full",
                minW: 0,
                gap: 4,
                align: "center",
                radius: 4,
                hover: "surface-hover",
                selected: selected,
                pl: indent,
                pr: 4,
                py: 5,
                role: "button",
                label: title,
                onPress: view.Handler(() => selectDebt(entry.key)),
            },
            [
                ui.col({ grow: 1, shrink: true, minW: 0, gap: 1 }, [
                    ui.row({ w: "full", minW: 0, gap: 5, align: "center" }, [
                        ui.text(title, { size: 12, weight: "medium", color: "text-strong", truncate: true, shrink: true }),
                        ui.badge({ text: entry.severity || "未分级", variant: debtSeverityVariant(entry.severity), shrink: false }),
                    ]),
                    ui.row({ w: "full", minW: 0, gap: 6, align: "center" }, sub),
                ]),
            ],
        );
    }

    function renderDebtTree(view, node, depth, out) {
        const dirs = Array.from(node.dirs.values()).sort((a, b) => a.name.localeCompare(b.name));
        for (const dir of dirs) {
            const chain = debtDirChain(dir);
            const collapseKey = "dir:" + dir.path;
            const collapsed = !!state.debtTreeCollapsed[collapseKey];
            out.push(
                ui.row(
                    { key: "debt-dir-" + dir.path, w: "full", minW: 0, gap: 4, align: "center", radius: 4, hover: "surface-hover", pl: 4 + depth * 14, pr: 4 },
                    [
                        ui.row(
                            {
                                key: "debt-dir-main-" + dir.path,
                                grow: 1,
                                shrink: true,
                                minW: 0,
                                gap: 6,
                                align: "center",
                                py: 5,
                                px: 4,
                                role: "button",
                                label: chain.label + " 目录",
                                help: chain.fullPath,
                                onPress: view.Handler(() => {
                                    state.debtTreeCollapsed[collapseKey] = !state.debtTreeCollapsed[collapseKey];
                                    fire();
                                }),
                            },
                            [
                                ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak", shrink: false }),
                                ui.text(chain.label, { size: 12, weight: "semibold", color: "text-base", truncate: true, shrink: true }),
                                ui.text(String(dir.count), { size: 10, color: "text-weak", shrink: false }),
                            ],
                        ),
                    ],
                ),
            );
            if (!collapsed) renderDebtTree(view, chain.leaf, depth + 1, out);
        }
        const files = Array.from(node.files.values()).sort((a, b) => a.name.localeCompare(b.name));
        for (const file of files) {
            const collapseKey = "file:" + file.path;
            const collapsed = !!state.debtTreeCollapsed[collapseKey];
            out.push(
                ui.row(
                    { key: "debt-file-" + file.path, w: "full", minW: 0, gap: 4, align: "center", radius: 4, hover: "surface-hover", pl: 4 + depth * 14, pr: 4 },
                    [
                        ui.row(
                            {
                                key: "debt-file-main-" + file.path,
                                grow: 1,
                                shrink: true,
                                minW: 0,
                                gap: 6,
                                align: "center",
                                py: 5,
                                px: 4,
                                role: "button",
                                label: file.name + " 文件",
                                onPress: view.Handler(() => {
                                    state.debtTreeCollapsed[collapseKey] = !state.debtTreeCollapsed[collapseKey];
                                    fire();
                                }),
                            },
                            [
                                ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak", shrink: false }),
                                ui.text(file.name, { size: 12, color: "text-base", mono: true, truncate: true, shrink: true }),
                                ui.text(String(file.entries.length), { size: 10, color: "text-weak", shrink: false }),
                            ],
                        ),
                    ],
                ),
            );
            if (collapsed) continue;
            const entries = file.entries.slice().sort((a, b) => a.line - b.line);
            for (const entry of entries) out.push(debtRow(view, entry, depth + 1));
        }
    }

    function renderDebtDetail(view, entry) {
        if (!entry) return emptyState("选择左侧技术债条目查看详情。");
        const preview = state.debtPreview;
        if (preview.entryRef !== entry) {
            task.spawn(() => ensureDebtPreview(entry));
            return loadingState("渲染技术债预览…");
        }
        if (preview.error) return emptyState(preview.error);
        if (!preview.embedId) return loadingState("渲染技术债预览…");
        return ui.col({ key: "debt-detail-" + entry.key, w: "full", h: "full", grow: 1, minH: 0 }, [
            ui.embed({
                key: "debt-preview-embed-" + preview.embedId,
                embed: preview.embedId,
                w: "full",
                h: "full",
                grow: 1,
                minH: 0,
                radius: 0,
            }),
        ]);
    }

    function debtKindFilterOptions() {
        const counts = {};
        for (const entry of state.debts) {
            if (entry.kind) counts[entry.kind] = (counts[entry.kind] || 0) + 1;
        }
        const options = [{ value: "all", label: "全部 (" + String(state.debts.length) + ")" }];
        for (const kind of debtSchema.KINDS) {
            if (counts[kind]) options.push({ value: kind, label: kind + " (" + String(counts[kind]) + ")" });
        }
        return options;
    }

    function debtSeverityFilterOptions() {
        const counts = {};
        for (const entry of state.debts) {
            if (entry.severity) counts[entry.severity] = (counts[entry.severity] || 0) + 1;
        }
        const options = [{ value: "all", label: "全部 (" + String(state.debts.length) + ")" }];
        for (const severity of debtSchema.SEVERITIES) {
            if (counts[severity]) options.push({ value: severity, label: severity + " (" + String(counts[severity]) + ")" });
        }
        return options;
    }

    function renderDebtsPane(view) {
        if (state.debtLoading && !state.debts.length && !state.debtError) return loadingState("读取技术债清单…");
        const leftChildren = [];
        if (state.debtIssues.length) {
            leftChildren.push(
                ui.text("标记问题 " + state.debtIssues.length + " 项", {
                    key: "debt-issues",
                    size: 11,
                    color: "status-warning",
                    wrap: true,
                    px: 8,
                    py: 4,
                }),
            );
            for (let index = 0; index < state.debtIssues.length; index += 1) {
                leftChildren.push(
                    ui.text(state.debtIssues[index], {
                        key: "debt-issue-" + index,
                        size: 11,
                        color: "status-warning",
                        wrap: true,
                        px: 10,
                        pb: 3,
                    }),
                );
            }
        }
        if (state.debtError) {
            leftChildren.push(ui.text(state.debtError, { key: "debt-error", size: 11, color: "status-warning", wrap: true, px: 8, py: 4 }));
        }
        if (!state.debts.length) {
            if (!state.debtError) {
                leftChildren.push(
                    ui.text("docs/TECH-DEBT.json 没有技术债条目。", {
                        key: "debt-empty",
                        size: 12,
                        color: "text-weak",
                        wrap: true,
                        px: 8,
                        py: 8,
                    }),
                );
            }
        } else {
            leftChildren.push(
                ui.row({ key: "debt-filters", w: "full", px: 8, py: 6, gap: 12, align: "center" }, [
                    renderTypeFilterControl(
                        view,
                        "debt-kind-filter",
                        debtKindFilterOptions(),
                        state.debtKindFilter,
                        (value) => setDebtKindFilter(value),
                        "类型",
                    ),
                    renderTypeFilterControl(
                        view,
                        "debt-severity-filter",
                        debtSeverityFilterOptions(),
                        state.debtSeverityFilter,
                        (value) => setDebtSeverityFilter(value),
                        "级别",
                    ),
                ]),
            );
            const filtered = visibleDebts();
            if (!filtered.length) {
                leftChildren.push(
                    ui.text("当前筛选下没有技术债条目。", {
                        key: "debt-filter-empty",
                        size: 12,
                        color: "text-weak",
                        wrap: true,
                        px: 8,
                        py: 8,
                    }),
                );
            } else {
                renderDebtTree(view, buildDebtTree(filtered), 0, leftChildren);
            }
        }
        const sidebar = ui.col(
            { key: "debts-sidebar", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 1 },
            leftChildren,
        );
        return renderSplitLayout(view, sidebar, renderDebtDetail(view, selectedDebtEntry()));
    }

    function selectDoc(path) {
        if (!path || !state.docByPath[path]) return;
        const doc = state.docByPath[path];
        if (!previewableDoc(doc)) return;
        state.selectedDoc = path;
        state.tab = TAB_DOCS;
        activateTabSurface();
        fire();
        task.spawn(() => reloadDocFromDisk(path, false));
    }

    function listedDocs() {
        return state.docs.filter((doc) => previewableDoc(doc));
    }

    function selectPlan(path) {
        const plan = path ? state.planByPath[path] : null;
        if (!plan) return;
        state.selectedPlan = plan.path;
        state.tab = TAB_PLANS;
        activateTabSurface();
        fire();
        task.spawn(() => reloadPlanFromDisk(plan, false));
    }

    function renderSplitLayout(view, sidebar, detail) {
        const size = Math.max(0, Math.round(state.sidebarSize));
        if (size <= 0) {
            return ui.col({ key: "canon-detail", w: "full", h: "full", grow: 1, minH: 0 }, [detail]);
        }
        return ui.splitPane(
            {
                key: "canon-split",
                w: "full",
                h: "full",
                grow: 1,
                minH: 0,
                size: size,
                minSize: 0,
                maxSize: 460,
                onResize: view.Handler((event) => {
                    if (typeof event.size === "number") {
                        const next = Math.max(0, Math.min(460, Math.round(event.size)));
                        state.sidebarSize = next;
                        if (next >= 200) state.splitSize = next;
                        if (next === 0 && !state.sidebarCollapsed) {
                            state.sidebarCollapsed = true;
                            fire();
                        }
                    }
                }),
            },
            [sidebar, detail],
        );
    }

    function toggleSidebar(view) {
        const nextCollapsed = !state.sidebarCollapsed;
        const restore = Math.max(240, Math.min(460, state.splitSize || 280));
        const target = nextCollapsed ? 0 : restore;
        const start = state.sidebarSize;
        state.sidebarCollapsed = nextCollapsed;
        const token = ++sidebarAnim;
        let step = 0;
        const steps = 10;
        const tick = () => {
            if (disposed || token !== sidebarAnim) return;
            step += 1;
            const t = step / steps;
            const eased = 1 - Math.pow(1 - t, 3);
            state.sidebarSize = Math.round(start + (target - start) * eased);
            fire();
            if (step < steps) task.delay(0.016, tick);
            else {
                state.sidebarSize = target;
                if (target > 0) state.splitSize = target;
                fire();
            }
        };
        fire();
        task.delay(0.016, tick);
    }

    function buildHeadingTree(headings) {
        const roots = [];
        const stack = [];
        for (const heading of headings || []) {
            const node = {
                level: Math.max(1, Math.min(6, Number(heading.level) || 1)),
                text: String(heading.text || ""),
                line: Number(heading.line) || 0,
                children: [],
            };
            while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop();
            if (stack.length) stack[stack.length - 1].children.push(node);
            else roots.push(node);
            stack.push(node);
        }
        return roots;
    }

    function renderMarkdownOutline(view, path, headings, emptyText, actions) {
        if (!headings || !headings.length) {
            if (!actions) return emptyState(emptyText || "没有标题");
            return ui.col({ key: "outline-empty-" + path, w: "full", h: "full", minH: 0, grow: 1, px: 8, py: 8, gap: 4 }, [
                ui.row({ key: "outline-actions-" + path, w: "full", minW: 0, gap: 4, align: "center" }, [
                    ui.spacer(),
                    actions,
                ]),
                emptyState(emptyText || "没有标题"),
            ]);
        }
        const roots = buildHeadingTree(headings);
        const rows = [];
        if (actions) {
            rows.push(
                ui.row({ key: "outline-actions-" + path, w: "full", minW: 0, gap: 4, align: "center", px: 4, py: 2 }, [
                    ui.spacer(),
                    actions,
                ]),
            );
        }
        const seen = {};
        function walk(nodes) {
            for (const node of nodes) {
                const base = path + "|" + node.level + "|" + node.text;
                seen[base] = (seen[base] || 0) + 1;
                const key = base + "#" + seen[base];
                const hasChildren = node.children.length > 0;
                const collapsed = hasChildren && !!state.outlineCollapsed[key];
                const indent = Math.max(0, node.level - 1) * 12;
                rows.push(
                    ui.row(
                        {
                            key: "outline-row-" + key,
                            w: "full",
                            minW: 0,
                            pl: 4 + indent,
                            pr: 4,
                            gap: 2,
                            align: "center",
                            radius: 4,
                            hover: "surface-hover",
                        },
                        [
                            hasChildren
                                ? ui.col(
                                      {
                                          key: "outline-caret-" + key,
                                          w: 16,
                                          shrink: false,
                                          py: 3,
                                          role: "button",
                                          label: collapsed ? "展开标题" : "收起标题",
                                          onPress: view.Handler(() => {
                                              state.outlineCollapsed[key] = !state.outlineCollapsed[key];
                                              fire();
                                          }),
                                      },
                                      [ui.text(collapsed ? "▸" : "▾", { size: 11, color: "text-weak" })],
                                  )
                                : ui.col({ key: "outline-gap-" + key, w: 16, shrink: false }, []),
                            ui.col(
                                {
                                    key: "outline-title-" + key,
                                    grow: 1,
                                    shrink: true,
                                    minW: 0,
                                    py: 3,
                                    role: "button",
                                    label: node.text,
                                    onPress: view.Handler(() => openFileInTab(path, state.sessionId, node.line)),
                                },
                                [
                                    ui.text(node.text, {
                                        size: node.level <= 1 ? 13 : 12,
                                        weight: node.level <= 1 ? "semibold" : "regular",
                                        color: node.level <= 1 ? "text-strong" : "text-base",
                                        wrap: true,
                                    }),
                                ],
                            ),
                        ],
                    ),
                );
                if (hasChildren && !collapsed) walk(node.children);
            }
        }
        walk(roots);
        return ui.col(
            { key: "outline-" + path, w: "full", h: "full", minH: 0, grow: 1, scrollY: true, px: 8, py: 8, gap: 1 },
            rows,
        );
    }

    async function openFilterMenu(anchorKey, current, options, onPick, menuLabel) {
        if (!Menu || typeof Menu.OpenAsync !== "function") {
            Toast.Info("当前环境不支持菜单");
            return;
        }
        let picked = null;
        try {
            picked = await Menu.OpenAsync({
                anchorKey: anchorKey,
                label: menuLabel || "类型筛选",
                items: options.map((opt) => ({ id: opt.value, title: opt.label, checked: opt.value === current })),
            });
        } catch (error) {
            Toast.Info("打开筛选菜单失败：" + messageOf(error));
            return;
        }
        if (typeof picked === "string" && picked) onPick(picked);
    }

    function renderTypeFilterControl(view, keyPrefix, options, current, onPick, label) {
        const active = options.find((opt) => opt.value === current) || options[0];
        const textLabel = label || "类型";
        return ui.row({ key: keyPrefix + "-control", gap: 4, align: "center" }, [
            ui.text(textLabel, { key: keyPrefix + "-label", size: 12, color: "text-weak", shrink: false }),
            ui.row(
                {
                    key: keyPrefix + "-trigger",
                    role: "button",
                    label: textLabel + "筛选",
                    radius: 4,
                    px: 4,
                    py: 2,
                    gap: 3,
                    align: "center",
                    hover: "surface-hover",
                    onPress: view.Handler(() => openFilterMenu(keyPrefix + "-trigger", current, options, onPick, textLabel + "筛选")),
                },
                [
                    ui.text(active ? active.label : current, { size: 12, color: "text-base", truncate: true, shrink: true }),
                    ui.text("▾", { key: keyPrefix + "-caret", size: 10, color: "text-weak", shrink: false }),
                ],
            ),
        ]);
    }

    function renderTypeFilterRow(view, keyPrefix, options, current, onPick, label) {
        return ui.row({ key: keyPrefix + "-row", w: "full", px: 8, py: 6, gap: 6, align: "center" }, [
            renderTypeFilterControl(view, keyPrefix, options, current, onPick, label),
        ]);
    }

    function docTypeFilterOptions() {
        const docs = listedDocs();
        const counts = {};
        for (const doc of docs) {
            const type = doc.type || "";
            if (type) counts[type] = (counts[type] || 0) + 1;
        }
        const options = [{ value: "all", label: "全部 (" + String(docs.length) + ")" }];
        const types = Object.keys(docSchema.TYPES)
            .map((type) => ({ type: type, info: docSchema.typeInfo(type) }))
            .filter((item) => item.info && counts[item.type] > 0)
            .sort((a, b) => (a.info.order || 999) - (b.info.order || 999));
        for (const item of types) {
            options.push({ value: item.type, label: item.info.label + " (" + String(counts[item.type]) + ")" });
        }
        return options;
    }

    function filteredDocs() {
        const docs = listedDocs();
        if (state.docTypeFilter === "all") return docs;
        return docs.filter((doc) => doc.type === state.docTypeFilter);
    }

    function setDocTypeFilter(type) {
        const next = type === "all" || docSchema.typeInfo(type) ? type : "all";
        if (state.docTypeFilter === next) return;
        state.docTypeFilter = next;
        const selected = state.selectedDoc ? state.docByPath[state.selectedDoc] : null;
        if (selected && next !== "all" && selected.type !== next) {
            state.selectedDoc = null;
        }
        fire();
    }

    function renderDocsInfo(view) {
        const selected = state.selectedDoc ? state.docByPath[state.selectedDoc] : null;
        if (selected && previewableDoc(selected)) {
            return renderMarkdownOutline(view, selected.path, selected.headings, "该文档没有标题");
        }
        return emptyState("选择左侧文档查看标题骨架。");
    }

    function isSafePlanPath(plan) {
        if (!plan || typeof plan.path !== "string" || !plan.path) return false;
        const raw = plan.path.replace(/\\/g, "/");
        if (plan.absolute) {
            const parts = raw.split("/");
            const file = parts.pop() || "";
            const parent = parts.pop() || "";
            const grand = parts.pop() || "";
            return grand === ".opencode" && parent === "plan" && /^[^/]+\.md$/i.test(file);
        }
        if (!raw.startsWith(".scratch/") || !raw.toLowerCase().endsWith(".md")) return false;
        return !raw.split("/").some((part) => !part || part === "." || part === "..");
    }

    async function deleteSelectedPlan(plan) {
        if (!plan || disposed || !isSafePlanPath(plan) || state.selectedPlan !== plan.path) return;
        if (!Dialog || typeof Dialog.ConfirmAsync !== "function") {
            Toast.Info("当前环境不支持删除确认");
            return;
        }
        let confirmed = false;
        try {
            confirmed = await Dialog.ConfirmAsync({
                title: "删除计划",
                body: "确认删除这个计划？\n" + plan.path + "\n删除后不可恢复。",
                confirmLabel: "删除",
                cancelLabel: "取消",
                destructive: true,
            });
        } catch (error) {
            Toast.Info("打开确认对话框失败：" + messageOf(error));
            return;
        }
        if (!confirmed || disposed || state.selectedPlan !== plan.path) return;
        const directory = state.directory;
        try {
            const result = plan.absolute
                ? await Process.RunAsync({ program: "rm", args: ["--", plan.path], timeout: 8 })
                : await Process.RunAsync({ program: "rm", args: ["--", plan.path], cwd: directory, timeout: 8 });
            if (!result || !result.ok) {
                throw new Error((result && (result.error || result.stderr)) || "删除失败");
            }
        } catch (error) {
            Toast.Info("删除计划失败：" + messageOf(error));
            return;
        }
        if (disposed || state.directory !== directory) return;
        if (state.selectedPlan === plan.path) state.selectedPlan = null;
        state.plans = state.plans.filter((item) => item.path !== plan.path);
        delete state.planByPath[plan.path];
        fire();
        task.spawn(() => refreshPlans(true));
        Toast.Info("已删除计划：" + plan.path);
    }

    function renderPlansInfo(view) {
        const plan = state.selectedPlan ? state.planByPath[state.selectedPlan] : null;
        if (!plan) return emptyState("选择左侧计划查看标题骨架。");
        const action = isSafePlanPath(plan)
            ? ui.button({
                  key: "plan-delete",
                  text: "删除",
                  label: "删除计划",
                  help: "删除当前计划文件",
                  size: "small",
                  variant: "danger",
                  shrink: false,
                  onPress: view.Handler(() => {
                      task.spawn(() => deleteSelectedPlan(plan));
                  }),
              })
            : null;
        return renderMarkdownOutline(view, plan.path, plan.headings, "该计划没有标题", action);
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
                                variant: "neutral",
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
                        ui.text(plan.title, TITLE_STYLE),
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
            ].filter(Boolean),
        );
    }

    function renderDocPane(view, props) {
        const all = listedDocs();
        if (state.docsLoading && state.docs.length === 0) return loadingState("加载文档…");
        if (state.docsError && state.docs.length === 0) return emptyState(state.docsError);
        if (all.length === 0) {
            return emptyState("这个工作区没有内容文档。\n在 docs/ 下创建带 frontmatter type/title 的 .md 文档后会自动显示。");
        }
        const docs = filteredDocs();
        const tree = docs.length ? renderDocTree(view, buildDocTree(docs), 0, false) : [];
        const filterRow = renderTypeFilterRow(
            view,
            "doc-type-filter",
            docTypeFilterOptions(),
            state.docTypeFilter,
            (value) => setDocTypeFilter(value),
        );
        const sidebar = ui.col(
            { key: "docs-list", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 2 },
            docs.length === 0
                ? [filterRow, ui.text("没有匹配的文档", { size: 12, color: "text-weak", pl: 18, py: 6 })]
                : [filterRow, ...tree],
        );
        return renderSplitLayout(view, sidebar, renderDocsInfo(view));
    }

    function renderPlansPane(view, props) {
        if (state.plansLoading && state.plans.length === 0) return loadingState("加载计划…");
        if (!state.plansLoading && state.plans.length === 0 && state.plansError) {
            return emptyState(state.plansError);
        }
        if (state.plans.length === 0) {
            return emptyState("没有找到当前项目的计划。\n在 ~/.opencode/plan/ 下创建 Markdown 计划后会显示在这里。");
        }
        const plans = state.plans;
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
        for (const item of plans) children.push(renderPlanRow(view, item));
        const sidebar = ui.col(
            { key: "plans-list", w: "full", h: "full", minH: 0, scrollY: true, pad: 4, gap: 2 },
            children,
        );
        return renderSplitLayout(view, sidebar, renderPlansInfo(view));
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
                        id: "mode:none",
                        title: "无",
                        detail: "原汁原味，不注入任何规则",
                        checked: state.ruleMode === "none",
                    },
                    {
                        id: "mode:lean",
                        title: "精简",
                        detail: "懒资深工程师，最小完整改动",
                        checked: state.ruleMode === "lean",
                    },
                    {
                        id: "mode:grill",
                        title: "确认",
                        detail: "精简 + 每轮方案确认后再动手",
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
            return loadingState(state.projectBusy ? "更新项目状态…" : "检查项目状态…");
        }
        return ui.col({ key: "project-gate-" + directory, w: "full", h: "full", grow: 1, minH: 0, center: true, pad: 24, gap: 12 }, [
            ui.text("工程脚手架已关闭", { size: 15, weight: "semibold", color: "text-strong" }),
            ui.text("不注入规则、不加载 skills、不启用文档工具。", {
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
                    key: "canon-enable",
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
        const tabItems = [
            { id: TAB_DOCS, label: "文档", icon: "file-document", badge: String(listedDocs().length) },
            {
                id: TAB_PLANS,
                label: "计划",
                icon: "checklist",
                badge: state.plans.length > 0 ? String(state.plans.length) : undefined,
            },
            {
                id: TAB_MATERIALS,
                label: "资料",
                icon: "file-document",
            },
            {
                id: TAB_CONTRACTS,
                label: "契约",
                icon: "code",
            },
            {
                id: TAB_DEBTS,
                label: "技术债",
                icon: "warning",
            },
        ];

        const toolbarChildren = [
            ui.iconButton({
                key: "toggle-sidebar",
                icon: state.sidebarCollapsed ? "sidebar" : "sidebar-active",
                label: state.sidebarCollapsed ? "展开侧栏" : "收起侧栏",
                help: state.sidebarCollapsed ? "展开左侧列表" : "收起左侧列表",
                size: "small",
                onPress: view.Handler(() => toggleSidebar(view)),
            }),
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
                        event.value === TAB_MATERIALS ||
                        event.value === TAB_DEBTS
                    ) {
                        state.tab = event.value;
                        reloadTabOnEntry(event.value);
                        fire();
                    }
                }),
            }),
            ui.spacer(),
        ];
        toolbarChildren.push(
            ui.button({
                key: "project-controls",
                text: "规则 · " + ruleLabel(state.ruleMode),
                label: "规则强度与关闭项目",
                help: "调整规则强度或关闭工程脚手架",
                variant: "ghost",
                size: "small",
                disabled: state.projectBusy,
                onPress: view.Handler(() => openScaffoldMenu()),
            }),
        );

        const toolbar = ui.row(
            { w: "full", px: 8, py: 8, gap: 8, align: "center", fill: "bg-base" },
            toolbarChildren,
        );

        let body;
        if (activeTab === TAB_DOCS) body = renderDocPane(view, props);
        else if (activeTab === TAB_PLANS) body = renderPlansPane(view, props);
        else if (activeTab === TAB_MATERIALS) body = renderMaterialsPane(view);
        else if (activeTab === TAB_CONTRACTS) body = renderContractsPane(view);
        else body = renderDebtsPane(view);

        return ui.col({ w: "full", h: "full", fill: "bg-base" }, [toolbar, ui.divider(), body]);
    }
});
