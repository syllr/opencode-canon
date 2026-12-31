import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || process.cwd());
const configPath = process.env.REL_CONFIG || path.join(root, '.opencode', 'relation-analysis.json');
let config = {};
if (fs.existsSync(configPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('配置根必须是 JSON 对象');
    config = parsed;
  } catch (error) {
    console.error(`关系分析配置解析失败（${rel(configPath)}）：${error && error.message ? error.message : String(error)}`);
    process.exit(1);
  }
}
function camelId(id) {
  return String(id).replace(/(^|[-_.])([a-zA-Z0-9])/g, (_, __, c) => c.toUpperCase());
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function rel(file) {
  return path.relative(root, file).replace(/\\/g, '/');
}

// 1) domain labels from docs/L2/*/DOMAIN.md
const domainsRoot = path.join(root, 'docs/L2');
const labelById = {};
if (fs.existsSync(domainsRoot)) {
  for (const entry of fs.readdirSync(domainsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const domainPath = path.join(domainsRoot, entry.name, 'DOMAIN.md');
    try {
      const text = fs.readFileSync(domainPath, 'utf8');
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
      const titleLine = fm && /^title:\s*(.+)$/m.exec(fm[1]);
      const heading = /^#\s+(.+)$/m.exec(text);
      labelById[entry.name] = (titleLine && titleLine[1].trim()) || (heading && heading[1].trim()) || entry.name;
    } catch {
      labelById[entry.name] = entry.name;
    }
  }
}

// 2) discover module packages under modules/*/*
const modules = [];
const modulesRoot = path.resolve(root, config.modulesRoot || 'modules');
if (fs.existsSync(modulesRoot)) {
  for (const group of fs.readdirSync(modulesRoot, { withFileTypes: true })) {
    if (!group.isDirectory()) continue;
    const groupDir = path.join(modulesRoot, group.name);
    for (const mod of fs.readdirSync(groupDir, { withFileTypes: true })) {
      if (!mod.isDirectory()) continue;
      const dir = path.join(groupDir, mod.name);
      const pkgPath = path.join(dir, 'package.json');
      if (!fs.existsSync(pkgPath)) continue;
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const id = mod.name;
      modules.push({
        id,
        pkgName: typeof pkg.name === 'string' ? pkg.name : id,
        label: labelById[id] || id,
        dir,
        pkgPath,
        pkg,
      });
    }
  }
}
const byPkg = new Map(modules.map((m) => [m.pkgName, m]));
const byId = new Map(modules.map((m) => [m.id, m]));

function endpoint(id) {
  const m = byId.get(id);
  return m && m.label !== id ? `${m.label}（${id}）` : id;
}

// facts keyed by source|target
const facts = new Map();
function fact(sourceId, targetId) {
  const key = sourceId + '\u0000' + targetId;
  if (!facts.has(key)) facts.set(key, { sourceId, targetId, imports: [], packageDep: false });
  return facts.get(key);
}

// 3) package.json dependencies + source imports
for (const mod of modules) {
  for (const depPkg of Object.keys(mod.pkg.dependencies || {})) {
    const target = byPkg.get(depPkg);
    if (target && target.id !== mod.id) fact(mod.id, target.id).packageDep = true;
  }
  const files = walk(mod.dir).filter((f) => /\.(?:[cm]?[jt]sx?)$/.test(f));
  for (const file of files) {
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    const re = /import\s+(?:type\s+)?([^;'"]*?)\s+from\s+["']([^"']+)["']/g;
    let m;
    while ((m = re.exec(text))) {
      const spec = m[2];
      const target = modules.find((item) => spec === item.pkgName || spec.startsWith(item.pkgName + '/'));
      if (!target || target.id === mod.id) continue;
      const symbolText = m[1]
        .replace(/[{}]/g, ' ')
        .replace(/\btype\b/g, ' ')
        .replace(/\bfrom\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const line = text.slice(0, m.index).split(/\r?\n/).length;
      const f = fact(mod.id, target.id);
      f.imports.push({ symbols: symbolText, file: rel(file), line });
    }
  }
}

// 4) composition root wiring (server/api-server/src/server.ts)
const serverPath = path.resolve(root, config.compositionRoot || 'server/api-server/src/server.ts');
const contracts = [];
const shares = [];
if (fs.existsSync(serverPath)) {
  const text = fs.readFileSync(serverPath, 'utf8');
  const lineAt = (index) => text.slice(0, index).split(/\r?\n/).length;
  const derivedFactoryMap = {};
  for (const m of modules) derivedFactoryMap[`create${camelId(m.id)}Module`] = m.id;
  const factoryMap = { ...derivedFactoryMap, ...(config.factoryMap || {}) };
  const varToModule = { ...(config.varToModule || {}) };
  const moduleCalls = [];
  const callRe = /const\s+([A-Za-z0-9_$]+)\s*=\s*(?:await\s+)?(create[A-Za-z0-9_$]+Module)\s*\(/g;
  let cm;
  while ((cm = callRe.exec(text))) {
    const modId = factoryMap[cm[2]];
    if (!modId) continue;
    const open = text.indexOf('(', cm.index);
    let depth = 0;
    let end = open;
    for (let i = open; i < text.length; i++) {
      const ch = text[i];
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) { end = i; break; }
      }
    }
    const block = text.slice(open, end + 1);
    const entry = { varName: cm[1], modId, block, line: lineAt(cm.index) };
    moduleCalls.push(entry);
    varToModule[cm[1]] = modId;
  }
  // shared kernel via shared injected locals configured by the project
  const sharedKernel = config.sharedKernel || '';
  const sharedFactories = Array.isArray(config.sharedFactories) ? config.sharedFactories.filter(Boolean) : [];
  if (sharedFactories.length && sharedKernel && byId.has(sharedKernel)) {
    for (const factory of sharedFactories) {
      const sharedRe = new RegExp('const\\s+([A-Za-z0-9_$]+)\\s*=\\s*' + factory + '\\s*\\(', 'g');
      let sm;
      while ((sm = sharedRe.exec(text))) {
        const shared = { name: sm[1], line: lineAt(sm.index) };
        const re = new RegExp('\\b' + shared.name + '\\b');
        for (const call of moduleCalls) {
          if (!re.test(call.block) || call.modId === sharedKernel) continue;
          shares.push({
            sourceId: call.modId,
            targetId: sharedKernel,
            evidence: `${rel(serverPath)}:${shared.line} ${shared.name} = ${factory}()`,
          });
        }
      }
    }
  }
  // aliases derived from module exports, e.g. const model = createModelClient(system.models)
  const aliasRefs = [];
  const aliasRe = /const\s+([A-Za-z0-9_$]+)\s*=\s*[^;\n]*?\b([A-Za-z0-9_$]+)\.([A-Za-z0-9_$.]+)/g;
  let am;
  while ((am = aliasRe.exec(text))) {
    const providerId = varToModule[am[2]];
    if (!providerId || am[1] === am[2]) continue;
    if (Object.prototype.hasOwnProperty.call(varToModule, am[1])) continue;
    aliasRefs.push({ alias: am[1], providerVar: am[2], providerId, member: am[3], line: lineAt(am.index) });
  }
  for (const call of moduleCalls) {
    for (const alias of aliasRefs) {
      if (alias.providerId === call.modId) continue;
      const re = new RegExp('\\b' + alias.alias + '\\b');
      if (!re.test(call.block)) continue;
      contracts.push({
        sourceId: call.modId,
        targetId: alias.providerId,
        evidence: `${rel(serverPath)}:${alias.line} ${alias.alias} ← ${alias.providerVar}.${alias.member}`,
      });
    }
  }
  for (const call of moduleCalls) {
    const seen = new Set();
    for (const [varName, providerId] of Object.entries(varToModule)) {
      if (providerId === call.modId) continue;
      const memberRe = new RegExp('\\b' + varName + '\\.([A-Za-z0-9_$.]+)', 'g');
      let mm;
      while ((mm = memberRe.exec(call.block))) {
        const key = providerId + '.' + mm[1];
        if (seen.has(key)) continue;
        seen.add(key);
        contracts.push({
          sourceId: call.modId,
          targetId: providerId,
          evidence: `${rel(serverPath)}:${lineAt(text.indexOf(call.block) + mm.index)} ${key}`,
        });
      }
      const bareRe = new RegExp('(?:[(,]\\s*|:\\s*)' + varName + '\\s*(?=[,)])');
      if (bareRe.test(call.block) && !seen.has(providerId + '.*')) {
        seen.add(providerId + '.*');
        contracts.push({
          sourceId: call.modId,
          targetId: providerId,
          evidence: `${rel(serverPath)}:${call.line} 注入 ${varName}`,
        });
      }
    }
  }
}

// 5) emit candidate rows
const rows = [];
const rowKeys = new Set();
function addRow(sourceId, relation, targetId, evidence) {
  if (!byId.has(sourceId) || !byId.has(targetId) || sourceId === targetId) return;
  const key = `${sourceId}|${relation}|${targetId}|${evidence}`;
  if (rowKeys.has(key)) return;
  rowKeys.add(key);
  rows.push({ sourceId, relation, targetId, evidence });
}

const sharedSymbolRe = Array.isArray(config.sharedSymbols) && config.sharedSymbols.length
  ? new RegExp(config.sharedSymbols.map((value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
  : /Store\b/;
for (const f of facts.values()) {
  const sharedSymbols = f.imports.some((item) => sharedSymbolRe.test(item.symbols));
  const first = f.imports[0];
  if (sharedSymbols) {
    const evidence = `${first.file}:${first.line} 共享 ${first.symbols}`;
    addRow(f.sourceId, 'share', f.targetId, evidence);
  } else if (first) {
    addRow(f.sourceId, '依赖', f.targetId, `${first.file}:${first.line} import ${first.symbols || '模块'}`);
  } else if (f.packageDep) {
    addRow(f.sourceId, '依赖', f.targetId, 'package.json 依赖');
  }
}
for (const c of contracts) addRow(c.sourceId, 'contract', c.targetId, c.evidence);
for (const s of shares) addRow(s.sourceId, 'share', s.targetId, s.evidence);

if (modules.length === 0) {
  console.error(`未在 ${path.relative(root, modulesRoot) || '.'} 下发现模块包；可在 ${path.relative(root, configPath)} 配置 modulesRoot / compositionRoot / prismaSchema / factoryMap / varToModule / sharedKernel / sharedFactories / sharedSymbols。`);
}
console.log('## 模块关系候选');
console.log('');
console.log('| 源 | 关系 | 目标 | 依据 / 说明 |');
console.log('|----|------|------|-------------|');
for (const row of rows.sort((a, b) =>
  (a.sourceId + a.relation + a.targetId).localeCompare(b.sourceId + b.relation + b.targetId))) {
  console.log(`| ${endpoint(row.sourceId)} | ${row.relation} | ${endpoint(row.targetId)} | ${row.evidence} |`);
}

// 6) Prisma schema relation candidates (data model layer, needs semantic review)
const prismaCandidates = [config.prismaSchema, 'integrations/db/prisma/schema.prisma', 'prisma/schema.prisma'].filter(Boolean).map((p) => path.resolve(root, p));
const prismaPath = prismaCandidates.find((p) => fs.existsSync(p)) || prismaCandidates[0];
if (fs.existsSync(prismaPath)) {
  const text = fs.readFileSync(prismaPath, 'utf8');
  const models = [];
  const modelRe = /^model\s+([A-Za-z0-9_]+)\s*\{([\s\S]*?)^\}/gm;
  let mm;
  while ((mm = modelRe.exec(text))) {
    models.push({ name: mm[1], body: mm[2] });
  }
  const pairs = [];
  const seen = new Set();
  for (const model of models) {
    for (const rawLine of model.body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('//') || line.startsWith('@@')) continue;
      if (!line.includes('@relation')) continue;
      const field = /^[A-Za-z0-9_]+\s+([A-Za-z0-9_]+)(\[\])?/.exec(line);
      if (!field) continue;
      const target = field[1];
      if (field[2] || target === model.name) continue;
      if (!models.some((m) => m.name === target)) continue;
      const key = model.name + '\u0000' + target;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ from: model.name, to: target });
    }
  }
  console.log('');
  console.log('## 数据模型关系候选（Prisma @relation，仅作参考，不写入文档）');
  console.log('');
  console.log('| 源模型 | 关系 | 目标模型 | 依据 / 说明 |');
  console.log('|--------|------|----------|-------------|');
  for (const pair of pairs.slice(0, 120)) {
    console.log(`| ${pair.from} | 引用 | ${pair.to} | ${rel(prismaPath)} @relation |`);
  }
}
