#!/usr/bin/env node
// 检查仓库内 AGENTS.md：标记、篇幅、链接与锚点、跨文件重复、必检目录；跳过嵌套 Git 仓库与 docs/AGENTS.md 标记要求。
// 用法：node check-agents.mjs [--root <dir>] [--changed] [--require <glob>]...
// 必检目录也可写在项目根 AGENTS.md 的注释里：<!-- agent-guide:require: modules/*/* src/packages/* -->
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'
import process from 'node:process'

function argValue(name) {
  const index = process.argv.indexOf(name)
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1]
  const eq = process.argv.find((item) => item.startsWith(`${name}=`))
  return eq ? eq.slice(name.length + 1) : undefined
}
const REPO = resolve(argValue('--root') || process.cwd())
const IGNORE_DIRS = new Set(['node_modules', '.git', 'dist', 'lib', 'build', 'coverage', '.idea', '.next', '.turbo', '.cache', 'target'])
const MAX_BLOCK_LINES = 100
const MAX_TOTAL_LINES = 160
const errors = []
const warnings = []

function walkAgents(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name) || entry.isSymbolicLink()) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (existsSync(join(full, '.git'))) continue
      walkAgents(full, out)
    } else if (entry.name === 'AGENTS.md') out.push(full)
  }
  return out
}

function walkDirs(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || IGNORE_DIRS.has(entry.name) || entry.name.startsWith('.')) continue
    const full = join(dir, entry.name)
    if (existsSync(join(full, '.git'))) continue
    out.push(full)
    walkDirs(full, out)
  }
  return out
}

function globToRegExp(pattern) {
  let re = ''
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        if (pattern[i + 2] === '/') {
          re += '(?:.*/)?'
          i += 2
        } else {
          re += '.*'
          i += 1
        }
      } else re += '[^/]*'
    } else if (ch === '?') re += '[^/]'
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

const files = walkAgents(REPO).sort()
const contents = new Map(files.map((file) => [file, readFileSync(file, 'utf8')]))
const rootFile = join(REPO, 'AGENTS.md')
const rootText = contents.get(rootFile) || ''

// 必检目录：根 AGENTS.md 的 agent-guide:require 注释 + --require 参数（可多个）
const requirePatterns = []
const marker = /<!--\s*agent-guide:require:\s*([^>]+?)\s*-->/.exec(rootText)
if (marker) requirePatterns.push(...marker[1].split(/[,\s]+/).filter(Boolean))
for (let i = 0; i < process.argv.length; i++) {
  const arg = process.argv[i]
  if (arg === '--require' && process.argv[i + 1]) requirePatterns.push(process.argv[i + 1])
  else if (arg.startsWith('--require=')) requirePatterns.push(arg.slice('--require='.length))
}

if (requirePatterns.length > 0) {
  const dirs = walkDirs(REPO)
  for (const pattern of requirePatterns) {
    const re = globToRegExp(pattern.replace(/\/+$/, ''))
    const matched = dirs.filter((dir) => re.test(relative(REPO, dir).split('\\').join('/')))
    if (matched.length === 0) warnings.push(`--require ${pattern}: 没有匹配到目录`)
    for (const dir of matched) {
      const relDir = relative(REPO, dir).split('\\').join('/')
      if (!existsSync(join(dir, 'AGENTS.md'))) errors.push(`${relDir}/AGENTS.md: 缺少 AGENTS.md（必检目录）`)
    }
  }
}

function headingSlugs(text) {
  return new Set(
    text
      .split('\n')
      .filter((line) => /^#{1,6}\s/.test(line))
      .map((line) =>
        line
          .replace(/^#{1,6}\s+/, '')
          .trim()
          .toLowerCase()
          .replace(/[`*_~]/g, '')
          .replace(/[^\p{L}\p{N}\s-]/gu, '')
          .replace(/\s+/g, '-'),
      ),
  )
}
const slugs = new Map(files.map((file) => [file, headingSlugs(contents.get(file))]))

for (const file of files) {
  const rel = relative(REPO, file).split('\\').join('/')
  const text = contents.get(file)
  const lines = text.split('\n')
  if (file !== rootFile) {
    if (rel !== 'docs/AGENTS.md') {
      const begin = text.indexOf('<!-- agent-guide:begin -->')
      const end = text.indexOf('<!-- agent-guide:end -->')
      if (begin === -1 || end === -1 || end < begin) errors.push(`${rel}: 缺少成对的 agent-guide 标记`)
      else {
        const blockLines = text.slice(begin, end).split('\n').length
        if (blockLines > MAX_BLOCK_LINES) errors.push(`${rel}: 标记块 ${blockLines} 行，超过上限 ${MAX_BLOCK_LINES}`)
      }
    }
    if (lines.length > MAX_TOTAL_LINES) errors.push(`${rel}: 总行数 ${lines.length}，超过上限 ${MAX_TOTAL_LINES}`)
  }

  const linkScanText = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')
  for (const match of linkScanText.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const target = match[1].split(/\s+/)[0]
    if (/^(?:https?:|mailto:)/.test(target) || target.startsWith('#')) continue
    const [pathPart, anchor] = target.split('#')
    const resolved = pathPart === '' ? file : resolve(dirname(file), pathPart)
    if (!existsSync(resolved)) {
      errors.push(`${rel}: 链接目标不存在 ${target}`)
      continue
    }
    if (anchor !== undefined && extname(resolved) === '.md' && contents.has(resolved)) {
      const slug = decodeURIComponent(anchor).toLowerCase()
      if (!slugs.get(resolved).has(slug)) warnings.push(`${rel}: 锚点未找到 ${target}`)
    }
  }
}

function normalizeLine(line) {
  return line.replace(/^[-*\d.\s]+/, '').replace(/[`*_~]/g, '').replace(/\s+/g, ' ').trim()
}
const owners = new Map()
for (const file of files) {
  if (file === rootFile) continue
  for (const raw of contents.get(file).split('\n')) {
    if (!/^\s*[-*]\s/.test(raw)) continue
    const line = normalizeLine(raw)
    if (line.length < 16) continue
    if (line.includes('不属于这里') || line.includes('职责')) continue
    if (!owners.has(line)) owners.set(line, [])
    owners.get(line).push(relative(REPO, file).split('\\').join('/'))
  }
}
for (const [line, where] of owners) {
  if (where.length > 1) warnings.push(`跨文件重复规则（${where.join('、')}）：${line.slice(0, 80)}`)
}

if (process.argv.includes('--changed')) {
  try {
    const changed = [
      ...execFileSync('git', ['diff', '--name-only', 'HEAD'], { cwd: REPO, encoding: 'utf8' }).split('\n'),
      ...execFileSync('git', ['ls-files', '--others', '--exclude-standard'], { cwd: REPO, encoding: 'utf8' }).split('\n'),
    ].filter(Boolean)
    const changedSet = new Set(changed)
    const dirs = new Set(changed.map((file) => dirname(file)).filter((dir) => dir !== '.' && dir !== 'docs'))
    for (const dir of dirs) {
      let cur = dir
      while (cur !== '.' && cur !== '') {
        const guide = join(cur, 'AGENTS.md').replaceAll('\\', '/')
        if (files.some((file) => relative(REPO, file).replaceAll('\\', '/') === guide) && !changedSet.has(guide)) {
          warnings.push(`${guide}: 目录 ${dir} 有改动但该 AGENTS.md 未更新，请核对是否需要同步`)
        }
        cur = dirname(cur)
      }
    }
  } catch {
    warnings.push('--changed 检查跳过：无法读取 git 工作区状态')
  }
}

for (const item of warnings) console.warn(`警告: ${item}`)
for (const item of errors) console.error(`错误: ${item}`)
console.log(`检查 ${files.length} 份 AGENTS.md：${errors.length} 个错误，${warnings.length} 个警告`)
process.exit(errors.length > 0 ? 1 : 0)
