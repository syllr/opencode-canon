// Structured edit operations for DOMAIN, DATA, ADR and FLOW documents.

import path from 'node:path';
import { readDocText, walkMarkdown, hasInvalidSegments } from './doc-files.js';
import { parseAdrPath, adrPathForChain } from './doc-indexes.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const flowTree = require('../gui/flow-tree.js');

const LINK_RE = /\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;

function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseLinkTarget(raw) {
    const hash = raw.indexOf('#');
    return { pathPart: hash >= 0 ? raw.slice(0, hash) : raw, anchor: hash >= 0 ? raw.slice(hash + 1) : '' };
}

function resolveRel(fromDoc, rawPath) {
    if (!rawPath) return '';
    return path.posix.normalize(path.posix.join(path.posix.dirname(fromDoc), rawPath));
}

function relativeFrom(fromDoc, target) {
    const rel = path.posix.relative(path.posix.dirname(fromDoc), target);
    return rel.startsWith('.') ? rel : './' + rel;
}

function rewriteLinks(text, oldDocPath, newDocPath, resolveTarget) {
    const lines = String(text || '').split(/\r?\n/);
    let fence = null;
    const out = lines.map((line) => {
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            return line;
        }
        if (fence) return line;
        return line.replace(LINK_RE, (full, label, raw) => {
            if (/^(https?:|mailto:|tel:|data:)/i.test(raw)) return full;
            const { pathPart, anchor } = parseLinkTarget(raw);
            const oldTarget = pathPart ? resolveRel(oldDocPath, pathPart) : oldDocPath;
            const replacement = resolveTarget({ full, label, raw, pathPart, anchor, oldTarget });
            if (!replacement) return full;
            return replacement;
        });
    });
    return out.join('\n');
}

function setDocText(text) {
    return String(text || '').endsWith('\n') ? String(text || '') : `${text || ''}\n`;
}

function findHeadingLine(lines, predicate) {
    let fence = null;
    for (let index = 0; index < lines.length; index += 1) {
        const line = lines[index];
        const fenceMatch = /^(```+|~~~+)/.exec(line.trimStart());
        if (fenceMatch) {
            const marker = fenceMatch[1][0];
            if (!fence) fence = marker;
            else if (fence === marker) fence = null;
            continue;
        }
        if (fence) continue;
        const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line.trim());
        if (match && predicate(match[1].length, match[2].trim(), index)) return index;
    }
    return -1;
}

function sectionEnd(lines, headingIndex, level) {
    for (let index = headingIndex + 1; index < lines.length; index += 1) {
        const match = /^(#{1,6})\s+/.exec(lines[index].trim());
        if (match && match[1].length <= level) return index;
    }
    return lines.length;
}

function appendLineToSection(lines, headingIndex, level, lineText) {
    let end = sectionEnd(lines, headingIndex, level);
    while (end > headingIndex + 1 && !lines[end - 1].trim()) end -= 1;
    lines.splice(end, 0, lineText);
    return lines;
}

function findLinkLineRange(lines, oldDocPath, targetDocPath) {
    for (let index = 0; index < lines.length; index += 1) {
        let matched = false;
        const line = lines[index];
        LINK_RE.lastIndex = 0;
        let m;
        while ((m = LINK_RE.exec(line))) {
            if (/^(https?:|mailto:|tel:|data:|#)/i.test(m[2])) continue;
            const { pathPart } = parseLinkTarget(m[2]);
            if (resolveRel(oldDocPath, pathPart) === targetDocPath) matched = true;
        }
        if (matched) return index;
    }
    return -1;
}

function requireSlug(value, label = 'slug') {
    const slug = String(value || '').trim();
    if (!/^[A-Za-z0-9._-]+$/.test(slug) || slug === '.' || slug === '..') {
        throw new Error(`${label} 只允许字母、数字、点、下划线和连字符，且不能是 . 或 ..`);
    }
    return slug;
}

function requireValidPath(kind, value) {
    if (!value || typeof value !== 'string') throw new Error('缺少文档路径');
    const normalized = value.replace(/\\/g, '/');
    if (hasInvalidSegments(normalized)) throw new Error('文档路径包含非法路径段：' + value);
    if (kind === 'domain' && !/^docs\/DOMAIN\/[^/]+\/DOMAIN\.md$/.test(normalized)) throw new Error('DOMAIN 路径不合法：' + value);
    if (kind === 'data' && !/^docs\/DOMAIN\/[^/]+\/data\/[^/]+\.md$/.test(normalized)) throw new Error('DATA 路径不合法：' + value);
    if (kind === 'adr' && !parseAdrPath(normalized).valid) throw new Error('ADR 路径不合法：' + value);
    if (kind === 'flow' && !flowTree.flowFolderPath(normalized)) throw new Error('FLOW 路径不合法：' + value);
    return normalized;
}

function readRequired(root, rel) {
    try {
        return readDocText(root, rel, null);
    } catch {
        throw new Error('文档不存在：' + rel);
    }
}

function textExists(root, rel) {
    try {
        readDocText(root, rel, null);
        return true;
    } catch {
        return false;
    }
}

function ensurePathFree(root, rel, allowed) {
    if (textExists(root, rel) && !(allowed && allowed.has(rel))) throw new Error('目标路径已存在：' + rel);
}

function lineLinksTo(line, docPath, targetPath) {
    LINK_RE.lastIndex = 0;
    let m;
    while ((m = LINK_RE.exec(line))) {
        if (/^(https?:|mailto:|tel:|data:|#)/i.test(m[2])) continue;
        const { pathPart } = parseLinkTarget(m[2]);
        if (pathPart && resolveRel(docPath, pathPart) === targetPath) return true;
    }
    return false;
}

function removeLines(text, predicate) {
    return String(text || '')
        .split(/\r?\n/)
        .filter((line) => !predicate(line))
        .join('\n');
}

function removeAdrChildLinkLines(text, docPath, targetPath) {
    let inChildrenSection = false;
    const lines = String(text || '').split(/\r?\n/);
    const kept = [];
    for (const line of lines) {
        const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line.trim());
        if (match) {
            const level = match[1].length;
            if (level === 2) inChildrenSection = /^子决策/.test(match[2].trim());
            else if (level < 2) inChildrenSection = false;
        }
        if (inChildrenSection && /^\s*[-*]\s+/.test(line) && lineLinksTo(line, docPath, targetPath)) continue;
        kept.push(line);
    }
    return kept.join('\n');
}

function removeFlowSubflowLinkLines(text, docPath, targetPath) {
    return removeLines(text, (line) => /^\s*子流程[：:]/.test(line) && lineLinksTo(line, docPath, targetPath));
}

function extractDocsMeta(text, fallbackTitle) {
    const titleMatch = /^#\s+(.+?)\s*$/m.exec(String(text || ''));
    const descMatch = /^description:\s*(.+?)\s*$/m.exec(String(text || ''));
    return {
        title: titleMatch ? titleMatch[1].trim() : fallbackTitle || '',
        description: descMatch ? descMatch[1].trim() : '',
    };
}

export function applyStructured(kind, root, action, input) {
    const i = input || {};
    if (kind === 'data') return applyData(root, action, i);
    if (kind === 'domain') return applyDomain(root, action, i);
    if (kind === 'adr') return applyAdr(root, action, i);
    if (kind === 'flow') return applyFlow(root, action, i);
    throw new Error('未知文档类型：' + kind);
}

// ---------- DATA ----------

function applyData(root, action, input) {
    if (action === 'add_field') {
        const docPath = requireValidPath('data', input.path);
        const lines = readRequired(root, docPath).split(/\r?\n/);
        const name = String(input.name || '').trim();
        const type = String(input.type || '').trim();
        const requirement = String(input.requirement || '').trim();
        const description = String(input.description || '').trim();
        if (!name || !type || !description) throw new Error('add_field 需要 name、type、description');
        if (!['必填', '可选'].includes(requirement)) throw new Error('add_field 的 requirement 必须是 必填 或 可选');
        let headingIndex = findHeadingLine(lines, (level, title) => level === 2 && title === '字段');
        if (headingIndex < 0) {
            const insertBefore = findHeadingLine(lines, (level, title) => level === 2 && (title === '状态语义' || title === '物理关联'));
            const block = ['## 字段', '', `- \`${name}\`（${type}，${requirement}）：${description}`, ''];
            if (insertBefore >= 0) lines.splice(insertBefore, 0, ...block);
            else lines.push('', ...block);
        } else {
            appendLineToSection(lines, headingIndex, 2, `- \`${name}\`（${type}，${requirement}）：${description}`);
        }
        return [{ path: docPath, content: setDocText(lines.join('\n')) }];
    }
    if (action === 'add_relation') {
        const docPath = requireValidPath('data', input.path);
        const relType = String(input.type || '').trim();
        if (!['归属', '引用', '派生'].includes(relType)) throw new Error('add_relation 的 type 必须是 归属 / 引用 / 派生');
        const field = String(input.field || '').trim();
        const targetPath = requireValidPath('data', input.targetPath || input.target);
        const description = String(input.description || '').trim();
        if (!field || !description) throw new Error('add_relation 需要 field、description');
        const targetText = readRequired(root, targetPath);
        const titleMatch = /^#\s+(.+?)\s*$/m.exec(targetText);
        const label = String(input.label || (titleMatch ? titleMatch[1].trim() : path.posix.basename(targetPath, '.md')));
        const lines = readRequired(root, docPath).split(/\r?\n/);
        const rel = relativeFrom(docPath, targetPath);
        const lineText = `- ${relType} → 字段 \`${field}\` → [${label}](${rel})：${description}`;
        let headingIndex = findHeadingLine(lines, (level, title) => level === 2 && title === '物理关联');
        if (headingIndex < 0) {
            lines.push('', '## 物理关联', '', lineText);
        } else {
            appendLineToSection(lines, headingIndex, 2, lineText);
        }
        return [{ path: docPath, content: setDocText(lines.join('\n')) }];
    }
    if (action === 'rename') {
        const oldPath = requireValidPath('data', input.path);
        const newSlug = requireSlug(input.newSlug, 'newSlug');
        const doc = path.posix.dirname(oldPath);
        const newPath = `${doc}/${newSlug}.md`;
        if (newPath === oldPath) throw new Error('新旧路径相同');
        ensurePathFree(root, newPath, null);
        const changes = [];
        const newTitle = input.newTitle ? String(input.newTitle).trim() : '';
        const files = walkMarkdown(root, 'docs/DOMAIN', null);
        for (const rel of files) {
            let text = readRequired(root, rel);
            const newRel = rel === oldPath ? newPath : rel;
            text = rewriteLinks(text, rel, newRel, ({ full, label, raw, pathPart, anchor, oldTarget }) => {
                if (oldTarget !== oldPath) return null;
                const target = pathPart ? relativeFrom(newRel, newPath) : newPath;
                return `[${label}](${target}${anchor ? '#' + anchor : ''})`;
            });
            if (rel === oldPath && newTitle) {
                text = text.replace(/^(---\r?\n[\s\S]*?)title:\s*.*$/m, `$1title: ${newTitle}`);
                text = text.replace(/^#\s+.*$/m, `# ${newTitle}`);
            }
            if (text !== readRequired(root, rel)) changes.push({ path: rel, content: setDocText(text) });
        }
        const moved = changes.find((change) => change.path === oldPath);
        if (moved) changes.push({ path: newPath, content: moved.content });
        else changes.push({ path: newPath, content: setDocText(rewriteLinks(readRequired(root, oldPath), oldPath, newPath, () => null)) });
        changes.push({ path: oldPath, content: null });
        return compactChanges(changes);
    }
    throw new Error(`DATA 不支持结构化操作：${action}`);
}

// ---------- DOMAIN ----------

function addEntityToRoot(lines, name, parent) {
    let rootHeading = findHeadingLine(lines, (level, title) => level === 2 && title === '聚合根');
    if (rootHeading < 0) {
        lines.push('', '## 聚合根', '');
        rootHeading = lines.length - 1;
    }
    if (parent && parent !== name) {
        const rangeEnd = sectionEnd(lines, rootHeading, 2);
        for (let index = rootHeading + 1; index < rangeEnd; index += 1) {
            const line = lines[index];
            if (new RegExp(`^- \\[[^\\]]+\\]\\(#${escapeRegExp(parent)}\\)`).test(line.trim())) {
                const child = `[${name}](#${name})`;
                if (line.includes('：无内部实体')) lines[index] = line.replace('：无内部实体', `：${child}`);
                else if (line.includes('：')) lines[index] = `${line}、${child}`;
                else lines[index] = `${line}：${child}`;
                return;
            }
        }
        throw new Error('聚合根不存在：' + parent);
    }
    appendLineToSection(lines, rootHeading, 2, `- [${name}](#${name})`);
    return lines;
}

function addViewToList(lines, name) {
    let heading = findHeadingLine(lines, (level, title) => level === 2 && title === '只读视图');
    if (heading < 0) {
        lines.push('', '## 只读视图', '');
        heading = lines.length - 2;
    }
    appendLineToSection(lines, heading, 2, `- [${name}](#${name})`);
    return lines;
}

function applyDomain(root, action, input) {
    if (action === 'add_entity') {
        const docPath = requireValidPath('domain', input.path);
        const name = String(input.name || '').trim();
        const entityType = String(input.entityType || '业务对象').trim();
        const instanceKey = String(input.instanceKey || '').trim();
        const dataPath = requireValidPath('data', input.dataPath || input.physicalSource);
        const description = String(input.description || '').trim();
        const parent = input.aggregateRoot ? String(input.aggregateRoot).trim() : name;
        if (!name || !instanceKey) throw new Error('add_entity 需要 name、instanceKey');
        if (!['业务对象', '只读视图'].includes(entityType)) throw new Error('entityType 必须是 业务对象 / 只读视图');
        readRequired(root, dataPath);
        const lines = readRequired(root, docPath).split(/\r?\n/);
        const relData = relativeFrom(docPath, dataPath);
        const block = [
            `### ${name}`,
            '',
            `实体类型：${entityType}`,
            `实例标识：${instanceKey}`,
            `物理源：[${name}](${relData})`,
            ...(description ? ['', description] : []),
            '',
        ];
        let entitiesHeading = findHeadingLine(lines, (level, title) => level === 2 && title === '实体');
        if (entitiesHeading < 0) {
            lines.push('', '## 实体', '', ...block);
        } else {
            let end = sectionEnd(lines, entitiesHeading, 2);
            while (end > entitiesHeading + 1 && !lines[end - 1].trim()) end -= 1;
            lines.splice(end, 0, '', ...block);
        }
        if (entityType === '只读视图') addViewToList(lines, name);
        else addEntityToRoot(lines, name, parent);
        return [{ path: docPath, content: setDocText(lines.join('\n')) }];
    }
    if (action === 'add_relation') {
        const docPath = requireValidPath('domain', input.path);
        const entity = String(input.entity || '').trim();
        const name = String(input.name || '').trim();
        const cardinality = String(input.cardinality || '').trim();
        const targetEntity = String(input.targetEntity || '').trim();
        const description = String(input.description || '').trim();
        if (!entity || !name || !targetEntity || !description) throw new Error('add_relation 需要 entity、name、targetEntity、description');
        if (!['1:1', '1:N', 'N:1', 'N:M'].includes(cardinality)) throw new Error('cardinality 必须是 1:1 / 1:N / N:1 / N:M');
        const currentDomain = /^docs\/DOMAIN\/([^/]+)\/DOMAIN\.md$/.exec(docPath)[1];
        const targetDomain = input.targetDomain ? String(input.targetDomain).trim() : currentDomain;
        const targetPath = input.targetPath ? String(input.targetPath).trim() : `docs/DOMAIN/${targetDomain}/DOMAIN.md`;
        const linkTarget = targetPath === docPath ? `#${targetEntity}` : `${relativeFrom(docPath, targetPath)}#${targetEntity}`;
        const lines = readRequired(root, docPath).split(/\r?\n/);
        let entityHeading = findHeadingLine(lines, (level, title) => level === 3 && title === entity);
        if (entityHeading < 0) throw new Error('实体不存在：' + entity);
        const entityEnd = sectionEnd(lines, entityHeading, 3);
        let relationHeading = -1;
        for (let index = entityHeading + 1; index < entityEnd; index += 1) {
            if (/^####\s+关系\s*$/.test(lines[index].trim())) {
                relationHeading = index;
                break;
            }
        }
        const lineText = `- ${name}（${cardinality}）→ [${targetEntity}](${linkTarget})：${description}`;
        if (relationHeading >= 0) {
            appendLineToSection(lines, relationHeading, 4, lineText);
        } else {
            let insertAt = entityEnd;
            while (insertAt > entityHeading + 1 && !lines[insertAt - 1].trim()) insertAt -= 1;
            lines.splice(insertAt, 0, '', '#### 关系', '', lineText);
        }
        return [{ path: docPath, content: setDocText(lines.join('\n')) }];
    }
    if (action === 'rename_entity') {
        const docPath = requireValidPath('domain', input.path);
        const from = String(input.from || '').trim();
        const to = String(input.to || '').trim();
        if (!from || !to) throw new Error('rename_entity 需要 from、to');
        if (from === to) throw new Error('新旧实体名相同');
        const files = walkMarkdown(root, 'docs/DOMAIN', null).filter((rel) => /\/DOMAIN\.md$/.test(rel));
        const changes = [];
        for (const rel of files) {
            const original = readRequired(root, rel);
            let text = rewriteLinks(original, rel, rel, ({ full, label, pathPart, anchor, oldTarget }) => {
                if (oldTarget !== docPath || anchor !== from) return null;
                const nextLabel = label === from ? to : label;
                const nextPath = pathPart ? pathPart : '';
                return `[${nextLabel}](${nextPath}#${to})`;
            });
            if (rel === docPath) {
                text = text.replace(new RegExp(`^###\\s+${escapeRegExp(from)}\\s*$`, 'gm'), (match) => match.replace(from, to));
            }
            if (text !== original) changes.push({ path: rel, content: setDocText(text) });
        }
        return changes;
    }
    throw new Error(`DOMAIN 不支持结构化操作：${action}`);
}

// ---------- ADR ----------

function adrTemplate(input) {
    const title = String(input.title || '').trim();
    const description = String(input.description || '').trim();
    const decision = String(input.decision || '').trim();
    if (!title || !description || !decision) throw new Error('create 需要 title、description、decision');
    return setDocText(`---\ntype: adr\ntitle: ${title}\ndescription: ${description}\n---\n\n# ${title}\n\n## 决策\n\n${decision}\n`);
}

function appendAdrChildLink(parentText, parentPath, childPath, title, description) {
    const lines = String(parentText).split(/\r?\n/);
    const rel = relativeFrom(parentPath, childPath);
    const line = `- [${title}](${rel})${description ? '：' + description : ''}`;
    let heading = findHeadingLine(lines, (level, titleText) => level === 2 && /^子决策/.test(titleText));
    if (heading < 0) {
        lines.push('', '## 子决策（可选）', '', line);
    } else {
        appendLineToSection(lines, heading, 2, line);
    }
    return setDocText(lines.join('\n'));
}

function applyAdr(root, action, input) {
    if (action === 'create') {
        const slug = requireSlug(input.slug);
        const parentPath = input.parent ? requireValidPath('adr', input.parent) : '';
        if (parentPath) readRequired(root, parentPath);
        const parentChain = parentPath ? parseAdrPath(parentPath).chain : [];
        const chain = [...parentChain, slug];
        const newPath = adrPathForChain(chain);
        ensurePathFree(root, newPath, null);
        const content = adrTemplate(input);
        const changes = [{ path: newPath, content }];
        if (parentPath) {
            const parentText = readRequired(root, parentPath);
            changes.push({
                path: parentPath,
                content: appendAdrChildLink(parentText, parentPath, newPath, String(input.title).trim(), String(input.description).trim()),
            });
        }
        return changes;
    }
    if (action === 'move' || action === 'rename') {
        const oldPath = requireValidPath('adr', input.path);
        const oldText = readRequired(root, oldPath);
        const oldParsed = parseAdrPath(oldPath);
        const oldChain = oldParsed.chain;
        const oldParentPath = oldChain.length > 1 ? adrPathForChain(oldChain.slice(0, -1)) : '';
        const newSlug = requireSlug(input.newSlug || oldParsed.slug, 'newSlug');
        let newParentChain = oldChain.slice(0, -1);
        let newParentPath = oldParentPath;
        if (Object.prototype.hasOwnProperty.call(input, 'newParent') && typeof input.newParent === 'string') {
            const raw = input.newParent.trim();
            if (!raw) {
                newParentPath = '';
                newParentChain = [];
            } else {
                newParentPath = requireValidPath('adr', raw);
                readRequired(root, newParentPath);
                newParentChain = parseAdrPath(newParentPath).chain;
            }
        }
        if (newParentChain.length >= oldChain.length && oldChain.every((part, index) => newParentChain[index] === part)) {
            throw new Error('不能把 ADR 移动到自己的子决策下');
        }
        const newChain = [...newParentChain, newSlug];
        const newSubjectPath = adrPathForChain(newChain);
        const reparented = Boolean(newParentPath !== oldParentPath);
        const files = walkMarkdown(root, 'docs/adr', null);
        const adrDocs = files.filter((rel) => parseAdrPath(rel).valid);
        const mapping = new Map();
        for (const rel of adrDocs) {
            const chain = parseAdrPath(rel).chain;
            if (chain.length < oldChain.length) continue;
            if (!oldChain.every((part, index) => chain[index] === part)) continue;
            const tail = chain.slice(oldChain.length);
            mapping.set(rel, adrPathForChain([...newChain, ...tail]));
        }
        mapping.set(oldPath, newSubjectPath);
        let changedAny = false;
        for (const [oldRel, newRel] of mapping) if (oldRel !== newRel) changedAny = true;
        if (!changedAny) throw new Error('新旧路径相同');
        for (const rel of mapping.keys()) ensurePathFree(root, mapping.get(rel), new Set(mapping.keys()));
        const changes = [];
        const changed = new Map();
        for (const rel of adrDocs) {
            const newPath = mapping.get(rel) || rel;
            const original = readRequired(root, rel);
            let text = original;
            if (reparented && oldParentPath && rel === oldParentPath) text = removeAdrChildLinkLines(text, rel, oldPath);
            text = rewriteLinks(text, rel, newPath, ({ label, pathPart, anchor, oldTarget }) => {
                const target = mapping.get(oldTarget);
                if (!target) return null;
                const relTarget = pathPart ? relativeFrom(newPath, target) : target;
                return `[${label}](${relTarget}${anchor ? '#' + anchor : ''})`;
            });
            if (text !== original || newPath !== rel) changed.set(newPath, { path: newPath, content: setDocText(text) });
        }
        if (reparented && newParentPath) {
            const meta = extractDocsMeta(oldText, oldParsed.slug);
            const parentExisting = changed.get(newParentPath);
            const parentText = parentExisting ? parentExisting.content : readRequired(root, newParentPath);
            if (findLinkLineRange(parentText.split(/\r?\n/), newParentPath, newSubjectPath) < 0) {
                changed.set(newParentPath, {
                    path: newParentPath,
                    content: appendAdrChildLink(parentText, newParentPath, newSubjectPath, meta.title, meta.description),
                });
            }
        }
        if (!changed.has(newSubjectPath)) {
            const original = oldText;
            const text = rewriteLinks(original, oldPath, newSubjectPath, ({ label, pathPart, anchor, oldTarget }) => {
                const target = mapping.get(oldTarget);
                if (!target) return null;
                const relTarget = pathPart ? relativeFrom(newSubjectPath, target) : target;
                return `[${label}](${relTarget}${anchor ? '#' + anchor : ''})`;
            });
            changed.set(newSubjectPath, { path: newSubjectPath, content: setDocText(text) });
        }
        for (const item of changed.values()) changes.push({ path: item.path, content: item.content });
        for (const old of mapping.keys()) if (!changed.has(old)) changes.push({ path: old, content: null });
        return compactChanges(changes);
    }
    throw new Error(`ADR 不支持结构化操作：${action}`);
}

// ---------- FLOW ----------

function flowPathForSegments(segments) {
    if (!segments.length) return '';
    let out = `docs/flows/${segments[0]}`;
    if (segments.length === 1) return `${out}/${segments[0]}.md`;
    for (let index = 1; index < segments.length; index += 1) out += `/children/${segments[index]}`;
    return `${out}/${segments[segments.length - 1]}.md`;
}

function flowSegmentsOf(rel) {
    return flowTree.flowNodePath({ path: rel });
}

function applyFlow(root, action, input) {
    if (action === 'create_subflow') {
        const parentPath = requireValidPath('flow', input.parentPath);
        readRequired(root, parentPath);
        const slug = requireSlug(input.slug);
        const title = String(input.title || '').trim();
        const description = String(input.description || '').trim();
        const step = String(input.step || '').trim();
        const stepTitle = String(input.stepTitle || title).trim();
        if (!title || !description || !step) throw new Error('create_subflow 需要 title、description、step');
        const parentDir = path.posix.dirname(parentPath);
        const newPath = `${parentDir}/children/${slug}/${slug}.md`;
        ensurePathFree(root, newPath, null);
        const body = String(input.body || '').trim();
        const content = setDocText(`---\ntype: flow\ntitle: ${title}\ndescription: ${description}\n---\n\n# ${title}\n${body ? '\n' + body + '\n' : ''}`);
        const parentLines = readRequired(root, parentPath).split(/\r?\n/);
        const heading = findHeadingLine(parentLines, (level, titleText) => {
            const match = /^(\d+(?:\.\d+)*)\.?\s+/.exec(titleText);
            return match && match[1] === step;
        });
        if (heading < 0) throw new Error(`父流程中找不到步骤 ${step}`);
        const rel = relativeFrom(parentPath, newPath);
        const linkLine = `子流程：[${stepTitle}](${rel})`;
        parentLines.splice(heading + 1, 0, '', linkLine);
        return [
            { path: newPath, content },
            { path: parentPath, content: setDocText(parentLines.join('\n')) },
        ];
    }
    if (action === 'move' || action === 'rename') {
        const oldPath = requireValidPath('flow', input.path);
        const oldText = readRequired(root, oldPath);
        const oldSegments = flowSegmentsOf(oldPath);
        const oldParentPath = flowTree.flowParentPath(oldPath);
        const newSlug = requireSlug(input.newSlug || oldSegments[oldSegments.length - 1], 'newSlug');
        let newParentSegments = oldSegments.slice(0, -1);
        let newParentPath = oldParentPath;
        if (Object.prototype.hasOwnProperty.call(input, 'newParent') && typeof input.newParent === 'string') {
            const raw = input.newParent.trim();
            if (!raw) {
                newParentPath = '';
                newParentSegments = [];
            } else {
                newParentPath = requireValidPath('flow', raw);
                readRequired(root, newParentPath);
                newParentSegments = flowSegmentsOf(newParentPath);
            }
        }
        if (newParentSegments.length >= oldSegments.length && oldSegments.every((part, index) => newParentSegments[index] === part)) {
            throw new Error('不能把流程移动到自己的子流程下');
        }
        const newSegments = [...newParentSegments, newSlug];
        const movedSubjectPath = flowPathForSegments(newSegments);
        const reparented = Boolean(newParentPath !== oldParentPath);
        const files = walkMarkdown(root, 'docs/flows', null).filter((rel) => flowTree.flowFolderPath(rel));
        const mapping = new Map();
        for (const rel of files) {
            const segments = flowSegmentsOf(rel);
            if (segments.length < oldSegments.length) continue;
            if (!oldSegments.every((part, index) => segments[index] === part)) continue;
            mapping.set(rel, flowPathForSegments([...newSegments, ...segments.slice(oldSegments.length)]));
        }
        mapping.set(oldPath, movedSubjectPath);
        let changedAny = false;
        for (const [oldRel, newRel] of mapping) if (oldRel !== newRel) changedAny = true;
        if (!changedAny) throw new Error('新旧路径相同');
        for (const rel of mapping.keys()) ensurePathFree(root, mapping.get(rel), new Set(mapping.keys()));
        const changes = [];
        const changed = new Map();
        for (const rel of files) {
            const newPath = mapping.get(rel) || rel;
            const original = readRequired(root, rel);
            let text = original;
            if (reparented && oldParentPath && rel === oldParentPath) text = removeFlowSubflowLinkLines(text, rel, oldPath);
            text = rewriteLinks(text, rel, newPath, ({ label, pathPart, anchor, oldTarget }) => {
                const target = mapping.get(oldTarget);
                if (!target) return null;
                const relTarget = pathPart ? relativeFrom(newPath, target) : target;
                return `[${label}](${relTarget}${anchor ? '#' + anchor : ''})`;
            });
            if (text !== original || newPath !== rel) changed.set(newPath, { path: newPath, content: setDocText(text) });
        }
        if (reparented && newParentPath) {
            const existing = changed.get(newParentPath);
            const parentContent = existing ? existing.content : readRequired(root, newParentPath);
            const lines = parentContent.split(/\r?\n/);
            const step = String(input.step || '').trim();
            let heading = step
                ? findHeadingLine(lines, (level, titleText) => {
                      const match = /^(\d+(?:\.\d+)*)\.?\s+/.exec(titleText);
                      return match && match[1] === step;
                  })
                : -1;
            if (step && heading < 0) throw new Error(`新父流程中找不到步骤 ${step}`);
            const relLink = relativeFrom(newParentPath, movedSubjectPath);
            const label = String(input.stepTitle || oldSegments[oldSegments.length - 1]).trim();
            const linkLine = `子流程：[${label}](${relLink})`;
            if (heading >= 0) lines.splice(heading + 1, 0, '', linkLine);
            else lines.push('', linkLine);
            changed.set(newParentPath, { path: newParentPath, content: setDocText(lines.join('\n')) });
        }
        if (!changed.has(movedSubjectPath)) {
            const text = rewriteLinks(oldText, oldPath, movedSubjectPath, ({ label, pathPart, anchor, oldTarget }) => {
                const target = mapping.get(oldTarget);
                if (!target) return null;
                const relTarget = pathPart ? relativeFrom(movedSubjectPath, target) : target;
                return `[${label}](${relTarget}${anchor ? '#' + anchor : ''})`;
            });
            changed.set(movedSubjectPath, { path: movedSubjectPath, content: setDocText(text) });
        }
        for (const item of changed.values()) changes.push({ path: item.path, content: item.content });
        for (const old of mapping.keys()) if (!changed.has(old)) changes.push({ path: old, content: null });
        return compactChanges(changes);
    }
    throw new Error(`FLOW 不支持结构化操作：${action}`);
}

function compactChanges(changes) {
    const byPath = new Map();
    for (const change of changes) byPath.set(change.path, change);
    return Array.from(byPath.values());
}

