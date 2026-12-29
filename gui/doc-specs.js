// Deterministic document-type specifications: template section checklists and
// structural Markdown extraction (headings, tables, lists, Mermaid fences). No LLM.

const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;

function stripNumbering(text) {
    return String(text || "")
        .trim()
        .replace(/^\d+(?:\.\d+)*\.?\s+/, "")
        .replace(/^§\s*\d+(?:\.\d+)*\s*/, "");
}

function parseHeadings(text) {
    const lines = String(text || "").split(/\r?\n/);
    const headings = [];
    let fence = null;
    for (let i = 0; i < lines.length; i++) {
        const trimmed = lines[i].replace(/^\s+/, "");
        const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const match = HEADING_RE.exec(trimmed);
        if (match) {
            headings.push({
                level: match[1].length,
                text: match[2].trim(),
                clean: stripNumbering(match[2]),
                line: i + 1,
            });
        }
    }
    return { lines, headings };
}

function titleMatches(text, alias) {
    const c = stripNumbering(text);
    const a = stripNumbering(alias);
    if (!c || !a) return false;
    if (c === a) return true;
    if (
        c.startsWith(a + "（") ||
        c.startsWith(a + "(") ||
        c.startsWith(a + "：") ||
        c.startsWith(a + ":") ||
        c.startsWith(a + " ") ||
        c.startsWith(a + "·")
    ) {
        return true;
    }
    return false;
}

function findHeading(headings, aliases, from, to) {
    const start = from === undefined ? 0 : from;
    const end = to === undefined ? headings.length : to;
    for (let i = start; i < end; i++) {
        for (const alias of aliases) {
            if (titleMatches(headings[i].text, alias)) return i;
        }
    }
    return -1;
}

function sectionEndIndex(headings, index, stopLevel) {
    const level = stopLevel === undefined ? headings[index].level : stopLevel;
    for (let j = index + 1; j < headings.length; j++) {
        if (headings[j].level <= level) return j;
    }
    return headings.length;
}

function sectionBlock(lines, headings, index) {
    const start = headings[index].line;
    const endIndex = sectionEndIndex(headings, index);
    const end = endIndex < headings.length ? headings[endIndex].line - 1 : lines.length;
    return lines.slice(start, end).join("\n");
}

function checkSections(headings, defs) {
    return defs.map((def) => {
        const index = findHeading(headings, def.aliases || [def.title]);
        return {
            title: def.title,
            optional: !!def.optional,
            present: index >= 0,
            line: index >= 0 ? headings[index].line : 0,
        };
    });
}

function numberingIssues(headings) {
    const out = [];
    let top = 0;
    for (const heading of headings) {
        if (heading.level !== 1) continue;
        const match = /^(\d+)(?:\.(\d+))?\.?\s+/.exec(String(heading.text || "").trim());
        if (!match) continue;
        const n = Number(match[1]);
        if (match[2] !== undefined) {
            if (top && n !== top && n !== top + 1) {
                out.push({ line: heading.line, message: "一级标题编号不连续：" + heading.text });
            }
            if (n > top) top = n;
            continue;
        }
        if (top && n !== top && n !== top + 1) {
            out.push({ line: heading.line, message: "一级标题编号不连续：" + heading.text });
        }
        if (n > top) top = n;
    }
    return out;
}

function countTableRows(block) {
    let count = 0;
    let sepSeen = false;
    for (const line of String(block || "").split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("|")) {
            sepSeen = false;
            continue;
        }
        if (/^\|[\s:|-]+\|?$/.test(trimmed)) {
            sepSeen = true;
            continue;
        }
        if (sepSeen) count += 1;
    }
    return count;
}

function countMermaid(block) {
    const text = String(block || "");
    return (text.match(/```mermaid\b/g) || []).length + (text.match(/~~~mermaid\b/g) || []).length;
}

function hasSequenceDiagram(block) {
    const text = String(block || "");
    return /```mermaid[\s\S]*?sequenceDiagram|~~~mermaid[\s\S]*?sequenceDiagram/.test(text);
}

function analyzeRole(lines, headings) {
    const sections = checkSections(headings, [
        { title: "用户旅程", aliases: ["用户旅程"] },
        { title: "用户故事", aliases: ["用户故事"] },
    ]);
    const roleLine = lines.findIndex((line) => /定位与职责\s*[:：]/.test(line));
    const issues = [];
    const groups = [];
    if (roleLine < 0) {
        issues.push({ line: headings.length ? headings[0].line : 1, message: "缺少定位与职责说明" });
    } else {
        sections.unshift({ title: "定位与职责", optional: false, present: true, line: roleLine + 1 });
    }
    const journeyIdx = findHeading(headings, ["用户旅程"]);
    if (journeyIdx >= 0) {
        const block = sectionBlock(lines, headings, journeyIdx);
        if (!hasSequenceDiagram(block)) {
            issues.push({ line: headings[journeyIdx].line, message: "用户旅程缺少 Mermaid sequenceDiagram" });
        }
    }
    const storiesIdx = findHeading(headings, ["用户故事"]);
    const stories = [];
    if (storiesIdx >= 0) {
        const endIdx = sectionEndIndex(headings, storiesIdx);
        for (let i = storiesIdx + 1; i < endIdx; i++) {
            const h = headings[i];
            if (h.level !== 3) continue;
            const block = sectionBlock(lines, headings, i); // until next heading with level <= 3
            const missing = [];
            if (!/作为[\s\S]*?我想要[\s\S]*?以便/.test(block)) missing.push("Connextra");
            stories.push({
                title: h.clean,
                line: h.line,
                missing: missing,
                note: missing.length ? "缺 " + missing.join(" / ") : "完整",
            });
        }
        if (stories.length === 0) {
            issues.push({ line: headings[storiesIdx].line, message: "用户故事下没有三级标题条目" });
        }
    }
    if (stories.length) {
        groups.push({ title: "用户故事", count: stories.length, items: stories });
        const incomplete = stories.filter((story) => story.missing.length > 0).length;
        if (incomplete) issues.push({ line: 1, message: incomplete + " 个用户故事缺少结构项" });
    }
    return { sections, issues, groups };
}

function analyzeArchitecture(lines, headings) {
    const sections = checkSections(headings, [
        { title: "文档描述", aliases: ["文档描述"] },
        { title: "应用与模块", aliases: ["应用与模块"] },
        { title: "应用划分", aliases: ["应用划分"] },
        { title: "模块划分", aliases: ["模块划分"] },
        { title: "技术选型", aliases: ["技术选型"] },
        { title: "版本与兼容", aliases: ["版本与兼容"] },
        { title: "基础设施摘要", aliases: ["基础设施摘要", "基础设施与外部依赖"] },
        { title: "非功能约束", aliases: ["非功能约束"] },
    ]);
    const issues = [];
    const groups = [];
    const techIdx = findHeading(headings, ["技术选型"]);
    const apps = [];
    if (techIdx >= 0) {
        const endIdx = sectionEndIndex(headings, techIdx, 1);
        for (let i = techIdx + 1; i < endIdx; i++) {
            if (headings[i].level === 2) apps.push({ title: headings[i].clean, line: headings[i].line });
        }
    }
    if (apps.length) groups.push({ title: "应用", count: apps.length, items: apps.map((a) => ({ ...a, note: "技术选型" })) });
    return { sections: sections.concat([
        { title: "错误与重试契约", optional: true, present: findHeading(headings, ["错误与重试契约"]) >= 0, line: 0 },
    ]), issues, groups };
}

function analyzeDomain(lines, headings) {
    const docDescIdx = findHeading(headings, ["文档描述"]);
    const sections = [{ title: "文档描述", optional: false, present: docDescIdx >= 0, line: docDescIdx >= 0 ? headings[docDescIdx].line : 0 }];
    const h1s = [];
    for (let i = 0; i < headings.length; i++) {
        if (headings[i].level === 1) h1s.push({ h: headings[i], index: i });
    }
    const aggregates = [];
    for (const entry of h1s) {
        if (entry.h.clean === "文档描述") continue;
        const endIdx = sectionEndIndex(headings, entry.index, 1);
        const names = ["业务规则", "状态语义", "领域事件"];
        const present = [];
        for (const name of names) {
            if (findHeading(headings, [name], entry.index + 1, endIdx) >= 0) present.push(name);
        }
        aggregates.push({
            title: entry.h.clean,
            line: entry.h.line,
            present: present,
            note: present.length ? present.join(" / ") : "自定义章节（无模板子节）",
        });
    }
    const groups = [];
    if (aggregates.length) groups.push({ title: "聚合根", count: aggregates.length, items: aggregates });
    return { sections, issues: [], groups };
}

function analyzeDataModel(lines, headings) {
    const docDescIdx = findHeading(headings, ["文档描述"]);
    const sections = [{ title: "文档描述", optional: false, present: docDescIdx >= 0, line: docDescIdx >= 0 ? headings[docDescIdx].line : 0 }];
    const h1s = [];
    for (let i = 0; i < headings.length; i++) {
        if (headings[i].level === 1) h1s.push({ h: headings[i], index: i });
    }
    const models = [];
    const issues = [];
    for (const entry of h1s) {
        if (entry.h.clean === "文档描述") continue;
        const endIdx = sectionEndIndex(headings, entry.index, 1);
        const names = ["数据资产", "存储实体", "数据关系", "数据流转"];
        const present = [];
        const missing = [];
        let assetsRows = 0;
        let storageRows = 0;
        let erCount = 0;
        let flowCount = 0;
        for (const name of names) {
            const idx = findHeading(headings, [name], entry.index + 1, endIdx);
            if (idx < 0) {
                missing.push(name);
                continue;
            }
            present.push(name);
            const block = sectionBlock(lines, headings, idx);
            if (name === "数据资产") assetsRows = countTableRows(block);
            else if (name === "存储实体") storageRows = countTableRows(block);
            else if (name === "数据关系") erCount = countMermaid(block);
            else if (name === "数据流转") flowCount = countMermaid(block);
        }
        let note = missing.length ? "缺 " + missing.join(" / ") : "结构完整";
        if (present.length) {
            const parts = [];
            if (assetsRows) parts.push("资产 " + assetsRows + " 行");
            if (storageRows) parts.push("存储 " + storageRows + " 行");
            if (erCount) parts.push("ER 图");
            if (flowCount) parts.push("流转图");
            if (parts.length) note += " · " + parts.join(" · ");
        }
        models.push({ title: entry.h.clean, line: entry.h.line, missing: missing, note: note });
    }
    const groups = [];
    if (models.length) {
        groups.push({ title: "数据模型", count: models.length, items: models });
        const incomplete = models.filter((model) => model.missing.length > 0).length;
        if (incomplete) issues.push({ line: 1, message: incomplete + " 个数据模型缺少模板章节" });
    }
    return { sections, issues, groups };
}

const FIXED_SPECS = [
    {
        id: "rules",
        label: "文档规范",
        match: /^docs\/AGENTS\.md$/,
        sections: [
            { title: "文档布局", aliases: ["文档布局"] },
            { title: "归属 / 约定", aliases: ["归属", "约定"] },
            { title: "规则 / 红线", aliases: ["规则", "红线"] },
        ],
    },
    {
        id: "business",
        label: "业务全景",
        match: /^docs\/L1\/BUSINESS\.md$/,
        sections: [
            { title: "文档描述", aliases: ["文档描述"] },
            { title: "业务全景", aliases: ["业务全景"] },
            { title: "参与方与角色", aliases: ["参与方与角色"] },
            { title: "业务主线（价值链）", aliases: ["业务主线"] },
            { title: "业务模式", aliases: ["业务模式"] },
            { title: "业务规则", aliases: ["业务规则"] },
            { title: "产品能力", aliases: ["产品能力"] },
            { title: "产品能力架构图", aliases: ["产品能力架构图"] },
        ],
    },
    {
        id: "role",
        label: "角色",
        match: /^docs\/L1\/roles\/[^/]+\.md$/,
        analyze: analyzeRole,
    },
    {
        id: "architecture",
        label: "架构",
        match: /^docs\/L2\/ARCHITECTURE\.md$/,
        analyze: analyzeArchitecture,
    },
    {
        id: "domain-map",
        label: "领域地图",
        match: /^docs\/L2\/DOMAIN-MAP\.md$/,
        sections: [
            { title: "文档描述", aliases: ["文档描述"] },
            { title: "业务域清单", aliases: ["业务域清单"] },
            { title: "业务域映射图", aliases: ["业务域映射图"] },
            { title: "业务域依赖关系", aliases: ["业务域依赖关系"] },
        ],
    },
    {
        id: "data-model-map",
        label: "数据模型地图",
        match: /^docs\/L2\/DATA-MODEL-MAP\.md$/,
        sections: [
            { title: "文档描述", aliases: ["文档描述"] },
            { title: "数据模型清单", aliases: ["数据模型清单"] },
            { title: "存储选型与拓扑", aliases: ["存储选型与拓扑"] },
            { title: "数据全景图", aliases: ["数据全景图"] },
        ],
    },
    {
        id: "domain",
        label: "领域模型",
        match: /^docs\/L2\/[^/]+\/DOMAIN\.md$/,
        analyze: analyzeDomain,
    },
    {
        id: "data-model",
        label: "数据模型",
        match: /^docs\/L2\/[^/]+\/DATA-MODEL\.md$/,
        analyze: analyzeDataModel,
    },
];

function analyze(path, text, kind) {
    const p = String(path || "").replace(/\\/g, "/");
    const parsed = parseHeadings(text);
    const headings = parsed.headings;
    const lines = parsed.lines;
    let spec = null;
    for (const item of FIXED_SPECS) {
        if (item.match.test(p)) {
            spec = item;
            break;
        }
    }
    const headingIssues = numberingIssues(headings);
    if (!spec) {
        return {
            id: "generic",
            label: kind || "文档",
            sections: [],
            issues: [],
            groups: [],
            headingIssues: headingIssues,
            headings: headings,
        };
    }
    let details;
    if (spec.analyze) {
        details = spec.analyze(lines, headings);
    } else {
        details = { sections: checkSections(headings, spec.sections || []), issues: [], groups: [] };
    }
    return {
        id: spec.id,
        label: spec.label,
        sections: details.sections,
        issues: details.issues.concat(headingIssues),
        groups: details.groups,
        headings: headings,
    };
}

module.exports = {
    analyze,
    parseHeadings,
    stripNumbering,
};
