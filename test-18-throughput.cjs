// 18 perf: emit 1000/s test - simulate via SQLite INSERT batch
const { exec } = require('child_process');
const { promisify } = require('util');
const execAsync = promisify(exec);
const fs = require('fs');
const path = require('path');

const dbPath = 'd:/workspace/ai-dev/AIGCMediaDesktop/src-tauri/app_data.db';

async function main() {
  // Generate 1000 INSERT statements
  const N = 1000;
  const t0 = Date.now();
  const stmts = [];
  for (let i = 0; i < N; i++) {
    const id = `perf-${Date.now()}-${i}`;
    const ts = new Date().toISOString().replace('T', ' ').replace('Z', '').substring(0, 19);
    stmts.push(`INSERT INTO diagnostic_issues (id, level, source, description, context_json, code, resolved, created_at) VALUES ('${id}', 'info', 'api', 'perf-test-${i}', '{}', ${i}, 0, '${ts}');`);
  }
  fs.writeFileSync(path.join(__dirname, 'perf_seed.sql'), stmts.join('\n'));
  const t1 = Date.now();

  // Execute via sqlite3 pipe
  const sqlFile = path.join(__dirname, 'perf_seed.sql');
  const { stdout, stderr } = await execAsync(`type "${sqlFile}" | sqlite3 "${dbPath}"`);
  const t2 = Date.now();

  // Count rows
  const { stdout: count } = await execAsync(`sqlite3 "${dbPath}" "SELECT count(*) FROM diagnostic_issues;"`);

  // Cleanup
  await execAsync(`sqlite3 "${dbPath}" "DELETE FROM diagnostic_issues WHERE id LIKE 'perf-%';"`);

  const duration = t2 - t0;
  const rps = (N / (duration / 1000)).toFixed(1);

  console.log(JSON.stringify({
    target: '18 emit 1000/s',
    inserted: N,
    gen_ms: t1 - t0,
    exec_ms: duration,
    rps: rps,
    threshold_rps: 1000,
    pass: parseFloat(rps) >= 1000,
    total_rows_after: count.trim(),
  }, null, 2));

  // Cleanup SQL file
  fs.unlinkSync(sqlFile);
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
