// Deterministic docs checks: local Markdown links, anchors, referenced paths,
// required docs, and ownership targets. No LLM, no dependencies.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

export const DEFAULT_DOCS = ['docs/**/*.json', 'docs/**/*.md', 'GLOSSARY.json', 'GLOSSARY.md', 'GLOSSARY-MAP.md'];

export function loadConfig(root) {
  let user = {};
  let configPath = '.opencode/scaffold.json';
  for (const name of ['scaffold.json', 'docs-guard.json']) {
    const file = path.join(root, '.opencode', name);
    if (!existsSync(file)) continue;
    try {
      user = JSON.parse(readFileSync(file, 'utf8'));
      configPath = `.opencode/${name}`;
      break;
    } catch {
      // try the legacy config name
    }
  }
  return {
    docs: Array.isArray(user.docs) ? user.docs : DEFAULT_DOCS,
    pathPrefixes: Array.isArray(user.pathPrefixes) ? user.pathPrefixes : ['docs/'],
    required: Array.isArray(user.required) ? user.required : [],
    ownership: user.ownership && typeof user.ownership === 'object' ? user.ownership : {},
    ignore: (Array.isArray(user.ignore) ? user.ignore : []).concat(['docs/**/assets/**']),
    configPath,
  };
}

function walk(root, dir = '') {
  const out = [];
  const abs = path.join(root, dir);
  let entries;
  try {
    entries = readdirSync(abs, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...walk(root, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

export function globToRegExp(pattern) {
  const norm = pattern.replaceAll('\\', '/').replace(/^\.\//, '');
  let re = '';
  for (let i = 0; i < norm.length; i++) {
    const ch = norm[i];
    if (ch === '*') {
      if (norm[i + 1] === '*') {
        if (norm[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${re}$`);
}

export function matchGlob(rel, pattern) {
  return globToRegExp(pattern).test(rel.replaceAll('\\', '/').replace(/^\.\//, ''));
}

function matchesAny(rel, patterns) {
  return patterns.some((p) => matchGlob(rel, p));
}

export function isDocFile(rel, config) {
  return matchesAny(rel, config.docs);
}

export function listDocs(root, config) {
  const files = walk(root);
  return files.filter((rel) => isDocFile(rel, config) && !matchesAny(rel, config.ignore));
}

export function slugifyHeading(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-');
}

export function collectAnchors(text) {
  const anchors = new Set();
  let fence = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trimStart();
    const match = /^(```+|~~~+)/.exec(trimmed);
    if (match) {
      const marker = match[1][0];
      if (!fence) fence = marker;
      else if (fence === marker) fence = null;
      continue;
    }
    if (fence) continue;
    const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(trimmed);
    if (heading) anchors.add(slugifyHeading(heading[2]));
  }
  return anchors;
}

function finding(file, line, message) {
  return { file, line, message, severity: 'error' };
}

function checkLinksAndPaths(root, rel, text, config, anchorCache) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  let fence = null;

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index];
    const lineNo = index + 1;
    const trimmed = raw.trimStart();
    const fenceMatch = /^(```+|~~~+)/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!fence) fence = marker;
      else if (fence === marker) fence = null;
      continue;
    }
    if (fence) continue;

    const withoutInline = raw.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length));
    const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let m;
    while ((m = linkRe.exec(withoutInline))) {
      const target = m[1].trim().replace(/^<|>$/g, '');
      if (!target || /^(https?:|mailto:|tel:|data:)/i.test(target)) continue;
      let decoded = target;
      try {
        decoded = decodeURIComponent(target);
      } catch {
        // keep the raw target: malformed escapes still resolve or report normally
      }
      const hashIndex = decoded.indexOf('#');
      const rawTarget = hashIndex >= 0 ? decoded.slice(0, hashIndex) : decoded;
      const anchor = hashIndex >= 0 ? decoded.slice(hashIndex + 1) : '';
      let destRel = rel;
      if (rawTarget) {
        const abs = path.resolve(path.dirname(path.join(root, rel)), rawTarget);
        destRel = path.relative(root, abs).replaceAll('\\', '/');
        if (destRel.startsWith('..')) {
          findings.push(finding(rel, lineNo, `链接目标跑到仓库外：${target}`));
          continue;
        }
        if (!existsSync(abs)) {
          findings.push(finding(rel, lineNo, `链接目标不存在：${target}`));
          continue;
        }
      }
      if (anchor && destRel.endsWith('.md')) {
        let anchors = anchorCache.get(destRel);
        if (!anchors) {
          try {
            anchors = collectAnchors(readFileSync(path.join(root, destRel), 'utf8'));
          } catch {
            anchors = new Set();
          }
          anchorCache.set(destRel, anchors);
        }
        if (!anchors.has(anchor.toLowerCase())) {
          findings.push(finding(rel, lineNo, `锚点不存在：${target}`));
        }
      }
    }

    const codeRe = /`([^`]+)`/g;
    while ((m = codeRe.exec(raw))) {
      let token = m[1].trim();
      token = token.replace(/[。，,.;:：)）]+$/g, '');
      if (!token || /\s/.test(token)) continue;
      if (/[<>{}*?]|:\/\/|^\//.test(token)) continue;
      if (!config.pathPrefixes.some((prefix) => token.startsWith(prefix))) continue;
      const clean = token.split('#')[0];
      if (!clean || clean.endsWith('/')) continue;
      const candidates = [path.join(root, clean), path.resolve(path.dirname(path.join(root, rel)), clean)];
      if (!candidates.some((candidate) => existsSync(candidate))) {
        findings.push(finding(rel, lineNo, `引用的路径不存在：${token}`));
      }
    }
  }
  return findings;
}

export function checkFile(root, rel, config = loadConfig(root), anchorCache = new Map()) {
  const abs = path.join(root, rel);
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch {
    return [finding(rel, 1, '文件不存在')];
  }
  return checkLinksAndPaths(root, rel, text, config, anchorCache);
}

export function checkProject(root, config = loadConfig(root)) {
  const findings = [];
  const allFiles = walk(root);
  const anchorCache = new Map();
  const docs = listDocs(root, config);

  for (const rel of docs) {
    findings.push(...checkFile(root, rel, config, anchorCache));
  }

  const configPath = config.configPath || '.opencode/scaffold.json';
  for (const required of config.required) {
    const exists = allFiles.some((rel) => matchGlob(rel, required)) || existsSync(path.join(root, required));
    if (!exists) findings.push(finding(configPath, 1, `required 文档不存在：${required}`));
  }

  for (const [codePattern, docPatterns] of Object.entries(config.ownership)) {
    for (const docPattern of Array.isArray(docPatterns) ? docPatterns : [docPatterns]) {
      const exists = allFiles.some((rel) => matchGlob(rel, docPattern)) || existsSync(path.join(root, docPattern));
      if (!exists) {
        findings.push(finding(configPath, 1, `ownership（${codePattern}）指向的文档不存在：${docPattern}`));
      }
    }
  }

  return findings;
}

export function ownershipHits(rel, config) {
  const hits = [];
  for (const [codePattern, docPatterns] of Object.entries(config.ownership)) {
    if (!matchGlob(rel, codePattern)) continue;
    hits.push(...(Array.isArray(docPatterns) ? docPatterns : [docPatterns]));
  }
  return hits;
}

export function formatFindings(findings) {
  if (findings.length === 0) return 'docs-check: 通过，没有发现机械问题。';
  const lines = [`docs-check: 发现 ${findings.length} 个问题`];
  for (const f of findings) lines.push(`- ${f.file}:${f.line} ${f.message}`);
  return lines.join('\n');
}
