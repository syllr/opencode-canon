// CodeGraph 1.5.0 management for the scaffold plugin.
// Binary + per-project index live under the user's cache; the project only gets
// an ignored `.codegraph` symlink (same model as oh-my-openagent).

import { createHash } from 'node:crypto';
import { execFile, execFileSync } from 'node:child_process';
import { access, chmod, lstat, mkdir, readdir, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { constants as fsConstants, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const CODEGRAPH_VERSION = '1.5.0';
const MANIFEST = {
  'darwin-arm64': {
    executableName: 'codegraph',
    sha256: 'cf5ee435a6e44d097b2f98f2b7b8b9422bb1094844404efed82519c5da1af2cf',
    url: 'https://github.com/colbymchenry/codegraph/releases/download/v1.5.0/codegraph-darwin-arm64.tar.gz',
  },
  'darwin-x64': {
    executableName: 'codegraph',
    sha256: '0a0ccc29bf7da9d10be1458d89d7e15c55927ae24cd95e9fa3de4bdfea059dde',
    url: 'https://github.com/colbymchenry/codegraph/releases/download/v1.5.0/codegraph-darwin-x64.tar.gz',
  },
  'linux-arm64': {
    executableName: 'codegraph',
    sha256: '9f17750aedf45d51f68caae39ed21d6e2a7290b2326e5c53f95a165918ebd1d8',
    url: 'https://github.com/colbymchenry/codegraph/releases/download/v1.5.0/codegraph-linux-arm64.tar.gz',
  },
  'linux-x64': {
    executableName: 'codegraph',
    sha256: '2ba65e87a1210b706bb1e67d5e48b5fc4a1935e43dbb3fb5f31c5597840d2e58',
    url: 'https://github.com/colbymchenry/codegraph/releases/download/v1.5.0/codegraph-linux-x64.tar.gz',
  },
  'win32-arm64': {
    executableName: 'codegraph.cmd',
    sha256: '19e0237ea5d8928f705d60e339eb319e7ec37490a69585712933c1534f3c0bc2',
    url: 'https://registry.npmjs.org/@colbymchenry/codegraph-win32-arm64/-/codegraph-win32-arm64-1.5.0.tgz',
  },
  'win32-x64': {
    executableName: 'codegraph.cmd',
    sha256: 'ef64c878acb129885c2d8306ddec6674af865810b4c0f6a9ba9fcd61e21ff9d8',
    url: 'https://registry.npmjs.org/@colbymchenry/codegraph-win32-x64/-/codegraph-win32-x64-1.5.0.tgz',
  },
};

export function codegraphHome(home = homedir()) {
  return join(home, '.opencode', 'canon', 'codegraph');
}

export async function codegraphStatusPath(workspaceRoot, home = homedir()) {
  const paths = await workspacePaths(workspaceRoot, home);
  return join(paths.dataDir, 'status.json');
}

export function codegraphBinPath(home = homedir()) {
  const asset = MANIFEST[`${process.platform}-${process.arch}`];
  return join(codegraphHome(home), 'bin', asset ? asset.executableName : process.platform === 'win32' ? 'codegraph.cmd' : 'codegraph');
}

export function codegraphEnv(home = homedir()) {
  return {
    CODEGRAPH_INSTALL_DIR: codegraphHome(home),
    CODEGRAPH_NO_DOWNLOAD: '1',
    CODEGRAPH_TELEMETRY: '0',
    DO_NOT_TRACK: '1',
    CODEGRAPH_NO_DAEMON: '1',
  };
}

export async function readCodeGraphStatus(workspaceRoot, home = homedir()) {
  try {
    const file = await codegraphStatusPath(workspaceRoot, home);
    const raw = await readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

let statusWriteSerial = 0;
export async function writeCodeGraphStatus(patch, workspaceRoot, home = homedir()) {
  const file = await codegraphStatusPath(workspaceRoot, home);
  let current = {};
  try {
    current = JSON.parse(await readFile(file, 'utf8')) || {};
  } catch {
    current = {};
  }
  const next = { ...current, ...patch, updatedAt: Date.now() };
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${++statusWriteSerial}.tmp`;
  await writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  await rename(tmp, file);
  return next;
}

async function isExecutable(file) {
  try {
    await access(file, fsConstants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function binaryVersionMatches(candidate) {
  try {
    const out = execFileSync(candidate, ['--version'], { encoding: 'utf8', timeout: 3000 });
    const match = /(\d+\.\d+\.\d+)/.exec(String(out || ''));
    return !!match && match[1] === CODEGRAPH_VERSION;
  } catch {
    return false;
  }
}

async function findExistingBinary(home) {
  const candidates = [
    codegraphBinPath(home),
    join(home, '.omo', 'codegraph', 'bin', process.platform === 'win32' ? 'codegraph.cmd' : 'codegraph'),
  ];
  try {
    const result = execFileSync('which', ['codegraph'], { encoding: 'utf8', timeout: 3000 }).trim();
    if (result) candidates.push(result);
  } catch {
    // not on PATH
  }
  for (const candidate of candidates) {
    if ((await isExecutable(candidate)) && binaryVersionMatches(candidate)) return candidate;
  }
  return null;
}

async function provisionBinary(home) {
  const platformKey = `${process.platform}-${process.arch}`;
  const asset = MANIFEST[platformKey];
  if (!asset) throw new Error(`不支持的平台：${platformKey}`);
  const installDir = codegraphHome(home);
  const workDir = join(installDir, '.downloads');
  await mkdir(workDir, { recursive: true });
  const archivePath = join(workDir, `codegraph-${CODEGRAPH_VERSION}-${platformKey}.tgz`);
  const response = await fetch(asset.url, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`CodeGraph 下载失败：HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (digest !== asset.sha256) {
    throw new Error(`CodeGraph 校验失败：期望 ${asset.sha256}，实际 ${digest}`);
  }
  await writeFile(archivePath, bytes);
  const extractDir = join(workDir, `extract-${Date.now()}`);
  await mkdir(extractDir, { recursive: true });
  await execFileAsync('tar', ['-xzf', archivePath, '-C', extractDir], { timeout: 120000 });
  const roots = await readdir(extractDir);
  if (roots.length !== 1) throw new Error(`CodeGraph 压缩包结构异常（根目录数 ${roots.length}）`);
  const bundleDir = join(extractDir, roots[0]);
  const entries = await readdir(bundleDir);
  await mkdir(installDir, { recursive: true });
  for (const entry of entries) {
    await rm(join(installDir, entry), { recursive: true, force: true });
    await rename(join(bundleDir, entry), join(installDir, entry));
  }
  const bin = codegraphBinPath(home);
  if (!existsSync(bin)) throw new Error(`CodeGraph 安装后缺少可执行文件：${bin}`);
  if (process.platform !== 'win32') await chmod(bin, 0o755);
  await writeFile(join(installDir, '.provisioned.json'), `${JSON.stringify({ version: CODEGRAPH_VERSION, platform: platformKey, bin }, null, 2)}\n`);
  await rm(workDir, { recursive: true, force: true });
  return bin;
}

export async function ensureCodeGraphBinary(home = homedir()) {
  const existing = await findExistingBinary(home);
  if (existing) return existing;
  return provisionBinary(home);
}

async function workspacePaths(workspaceRoot, home) {
  const root = await realpath(workspaceRoot).catch(() => resolve(workspaceRoot));
  const dataRoot = join(codegraphHome(home), 'projects');
  const hash = createHash('sha256').update(root).digest('hex').slice(0, 16);
  const safe = basename(root).replace(/[^A-Za-z0-9._-]/g, '-').replace(/-+/g, '-') || 'workspace';
  const dataDir = join(dataRoot, `${safe}-${hash}`);
  const projectLink = join(root, '.codegraph');
  return { root, dataRoot, dataDir, projectLink };
}

async function ensureGitExcluded(root) {
  if (!existsSync(join(root, '.git'))) return false;
  try {
    const excludeRel = execFileSync('git', ['rev-parse', '--git-path', 'info/exclude'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 4000,
    }).trim();
    if (!excludeRel) return false;
    const excludePath = resolve(root, excludeRel);
    let existing = '';
    try {
      existing = await readFile(excludePath, 'utf8');
    } catch {
      existing = '';
    }
    const lines = existing.split(/\r?\n/);
    if (lines.includes('.codegraph')) return true;
    await mkdir(dirname(excludePath), { recursive: true });
    await writeFile(excludePath, `${existing}${existing && !existing.endsWith('\n') ? '\n' : ''}.codegraph\n`, 'utf8');
    return true;
  } catch {
    return false;
  }
}

async function prepareWorkspace(workspaceRoot, home) {
  const paths = await workspacePaths(workspaceRoot, home);
  await mkdir(paths.dataDir, { recursive: true });
  await writeFile(join(paths.dataDir, 'source.json'), `${JSON.stringify({ sourceDir: paths.root, version: 1 }, null, 2)}\n`);
  let mode = 'global-linked';
  let exists = true;
  let stat = null;
  try {
    stat = await lstat(paths.projectLink);
  } catch {
    exists = false;
  }
  if (exists && stat) {
    if (stat.isSymbolicLink()) {
      let target = null;
      try {
        target = await realpath(paths.projectLink);
      } catch {
        target = null;
      }
      if (target && target === (await realpath(paths.dataDir).catch(() => paths.dataDir))) {
        mode = 'global-linked';
      } else if (target) {
        mode = 'existing-link';
      } else {
        throw new Error('项目里已有失效的 .codegraph 软链接，请先确认后手动移除');
      }
    } else if (stat.isDirectory()) {
      mode = 'in-project';
    } else {
      throw new Error('项目里已有同名 .codegraph 文件，无法创建索引链接');
    }
  }
  if (!exists) {
    try {
      await symlink(paths.dataDir, paths.projectLink, 'dir');
      mode = 'global-linked';
    } catch {
      await mkdir(paths.projectLink, { recursive: true });
      mode = 'in-project';
    }
  }
  await ensureGitExcluded(paths.root);
  const dbPath = mode === 'in-project' || mode === 'existing-link'
    ? join(paths.projectLink, 'codegraph.db')
    : join(paths.dataDir, 'codegraph.db');
  return { ...paths, mode, dbPath };
}

export async function ensureCodeGraphWorkspace(workspaceRoot, options = {}) {
  const home = options.home || homedir();
  const statusBase = { version: CODEGRAPH_VERSION, projectRoot: await realpath(workspaceRoot).catch(() => resolve(workspaceRoot)) };
  try {
    await writeCodeGraphStatus({ ...statusBase, status: 'provisioning', error: '', binPath: '', dbPath: '' }, workspaceRoot, home);
    const binPath = options.binPath || (await ensureCodeGraphBinary(home));
    await writeCodeGraphStatus({ ...statusBase, status: 'preparing', binPath }, workspaceRoot, home);
    const prepared = await prepareWorkspace(workspaceRoot, home);
    const dbExists = existsSync(prepared.dbPath);
    if (!dbExists) {
      await writeCodeGraphStatus({ ...statusBase, status: 'initializing', binPath, dbPath: prepared.dbPath }, workspaceRoot, home);
      const env = { ...process.env, ...codegraphEnv(home) };
      const result = await execFileAsync(binPath, ['init'], {
        cwd: prepared.root,
        env,
        timeout: options.initTimeoutMs || 180000,
        maxBuffer: 4 * 1024 * 1024,
      }).catch((error) => ({ stdout: error.stdout || '', stderr: error.stderr || '', failed: true, message: error.message }));
      if (result.failed) {
        throw new Error(`codegraph init 失败：${result.message || ''} ${String(result.stderr || '').trim()}`.trim());
      }
    }
    if (!existsSync(prepared.dbPath)) throw new Error(`codegraph init 未生成数据库：${prepared.dbPath}`);
    const status = await writeCodeGraphStatus(
      { ...statusBase, status: 'ready', error: '', binPath, dbPath: prepared.dbPath, codegraphDir: prepared.projectLink, mode: prepared.mode },
      workspaceRoot,
      home,
    );
    return status;
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    await writeCodeGraphStatus({ ...statusBase, status: 'error', error: message }, workspaceRoot, home).catch(() => {});
    throw error;
  }
}

export async function syncCodeGraph(workspaceRoot, options = {}) {
  const home = options.home || homedir();
  const status = await readCodeGraphStatus(workspaceRoot, home);
  if (!status || status.status !== 'ready' || !status.binPath) return { ok: false, error: 'CodeGraph 未就绪' };
  const root = await realpath(workspaceRoot).catch(() => resolve(workspaceRoot));
  try {
    const result = await execFileAsync(status.binPath, ['sync'], {
      cwd: root,
      env: { ...process.env, ...codegraphEnv(home) },
      timeout: options.timeoutMs || 60000,
      maxBuffer: 2 * 1024 * 1024,
    });
    return { ok: true, stdout: result.stdout || '' };
  } catch (error) {
    return { ok: false, error: error && error.message ? error.message : String(error) };
  }
}
