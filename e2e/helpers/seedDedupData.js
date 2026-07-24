// e2e/helpers/seedDedupData.js
// 25-asset-deduplication T17 — DB seed helper for E2E tests (ESM 版,避免 @types/node 依赖)
//
// 目的:
//   通过 Python sqlite3 直接写入 app_data.db,为 E2E 场景提供可控测试数据。
//   镜像 contract test 的 `seed_asset_with_hash` 模式,但通过 E2E 层调用。
//
// 设计决策 (ponytail first):
//   - 不新增 Rust 测试端点(避免污染生产代码)
//   - 用 Python 子进程(无需新增 npm 依赖,跨平台,Windows 友好)
//   - DB 路径从 config.toml 读取,与 dev-service.sh 保持一致
//   - 写入用 INSERT OR REPLACE 模式 → 幂等 → 测试可重复执行
//
// 已知陷阱:
//   - SQLite WAL 模式:写入对其他连接立即可见,无需 checkpoint
//   - mount_id 必须先存在(先调 POST /api/v1/storage-mounts 或脚本内置 seed)
//   - 写入后让 React Query 重新 fetch,等待 useQuery 刷新即可
//
// 用法 (在 .ts spec 中):
//   import { seedDedupAssets, seedMountPoint, clearAllAssets } from './helpers/seedDedupData.js';

import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename_local = fileURLToPath(import.meta.url);
const __dirname_local = path.dirname(__filename_local);
const PROJECT_ROOT = path.resolve(__dirname_local, '../..');

/**
 * 调用 Python 脚本执行 sqlite3 操作。
 * 脚本路径相对于 PROJECT_ROOT。
 */
function runPythonScript(scriptRelativePath, args) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(PROJECT_ROOT, scriptRelativePath);
    const py = spawn('python', [scriptPath, ...args], {
      cwd: PROJECT_ROOT,
      env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
    });
    let stdout = '';
    let stderr = '';
    py.stdout.on('data', (d) => (stdout += d.toString()));
    py.stderr.on('data', (d) => (stderr += d.toString()));
    py.on('error', (err) => reject(err));
    py.on('close', (code) => resolve({ stdout, stderr, code: code ?? -1 }));
  });
}

/**
 * 创建一个挂载点 (通过 HTTP API,与生产路径一致)。
 * 返回 mount_id。
 */
async function seedMountPoint(request, seed) {
  const response = await request.post('http://127.0.0.1:18080/api/v1/storage-mounts', {
    data: {
      name: seed.name,
      mount_type: seed.mount_type ?? 'local',
      base_path: seed.base_path,
    },
  });
  if (!response.ok()) {
    const body = await response.text();
    throw new Error(
      `seedMountPoint failed: status=${response.status()} body=${body.slice(0, 200)}`,
    );
  }
  const json = await response.json();
  const mountId = json?.data?.id;
  if (typeof mountId !== 'string') {
    throw new Error(`seedMountPoint: missing data.id, body=${JSON.stringify(json).slice(0, 200)}`);
  }
  return mountId;
}

/**
 * 通过 Python sqlite3 直接写入 assets 表。
 * 镜像 contract test 的 seed_asset_with_hash 模式。
 *
 * 注意:返回插入的 id 列表(按入参顺序)。
 */
async function seedDedupAssets(assets) {
  if (assets.length === 0) return [];
  const args = [
    '--db-path',
    path.join(PROJECT_ROOT, 'app_data.db'),
    '--json',
    JSON.stringify(assets),
  ];
  const result = await runPythonScript('scripts/seed_dedup_assets.py', args);
  if (result.code !== 0) {
    throw new Error(
      `seedDedupAssets failed: code=${result.code} stderr=${result.stderr.slice(0, 500)}`,
    );
  }
  try {
    const ids = JSON.parse(result.stdout.trim());
    if (!Array.isArray(ids)) {
      throw new Error(`seedDedupAssets: expected JSON array, got=${result.stdout.slice(0, 200)}`);
    }
    return ids.map((v) => Number(v));
  } catch (e) {
    throw new Error(
      `seedDedupAssets: failed to parse stdout as JSON: ${e.message} raw=${result.stdout.slice(0, 200)}`,
    );
  }
}

/**
 * 组合 helper:挂载点 + 资产一站式 seed。
 * 返回 mountId 与 assets.id 数组。
 */
async function seedDedupScenario(request, mount, assets) {
  const mountId = await seedMountPoint(request, mount);
  const assetIds = await seedDedupAssets(
    assets.map((a) => ({ ...a, mount_id: mountId })),
  );
  return { mountId, assetIds };
}

/**
 * 清理所有资产 + 挂载点(测试隔离)。
 * 使用 Python sqlite3,DELETE 而非 TRUNCATE(支持外键)。
 */
async function clearAllAssets() {
  const result = await runPythonScript('scripts/seed_dedup_assets.py', [
    '--db-path',
    path.join(PROJECT_ROOT, 'app_data.db'),
    '--clear',
  ]);
  if (result.code !== 0) {
    throw new Error(
      `clearAllAssets failed: code=${result.code} stderr=${result.stderr.slice(0, 500)}`,
    );
  }
}

/**
 * 统计 DB 中 file_hash=h 的资产数量(用于 DB 状态验证)。
 */
async function countAssetsWithHash(hash) {
  const result = await runPythonScript('scripts/seed_dedup_assets.py', [
    '--db-path',
    path.join(PROJECT_ROOT, 'app_data.db'),
    '--count-hash',
    hash,
  ]);
  if (result.code !== 0) {
    throw new Error(
      `countAssetsWithHash failed: code=${result.code} stderr=${result.stderr.slice(0, 500)}`,
    );
  }
  return Number(result.stdout.trim());
}

/**
 * 统计 DB 中资产总数(用于 E2E-2 step 13 等总数校验)。
 */
async function countAllAssets() {
  const result = await runPythonScript('scripts/seed_dedup_assets.py', [
    '--db-path',
    path.join(PROJECT_ROOT, 'app_data.db'),
    '--count-all',
  ]);
  if (result.code !== 0) {
    throw new Error(
      `countAllAssets failed: code=${result.code} stderr=${result.stderr.slice(0, 500)}`,
    );
  }
  return Number(result.stdout.trim());
}

export {
  seedMountPoint,
  seedDedupAssets,
  seedDedupScenario,
  clearAllAssets,
  countAssetsWithHash,
  countAllAssets,
};
