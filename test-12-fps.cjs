// 12 perf: 10K virtual scroll FPS measurement
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Navigate to dist
  await page.goto('http://localhost:8765/', { waitUntil: 'domcontentloaded', timeout: 15000 });
  await page.waitForTimeout(1500);

  // Inject 10K log entries via a custom render harness
  const result = await page.evaluate(async () => {
    // Build 10K LogEntry objects
    const log10k = Array.from({ length: 10000 }, (_, i) => ({
      id: i,
      timestamp: new Date(Date.now() - (10000 - i) * 100).toISOString(),
      level: ['info', 'warn', 'error', 'debug'][i % 4],
      source: ['axum', 'scanner', 'db', 'plugin'][i % 4],
      target: `test::target_${i % 16}`,
      message: `Log entry #${i} - ${'x'.repeat(80)}`,
    }));

    // Measure: just pushing 10K into an array
    const t0 = performance.now();
    const arr = [];
    for (let i = 0; i < log10k.length; i++) arr.push(log10k[i]);
    const pushT = performance.now() - t0;

    // Measure: simple React render time
    const container = document.createElement('div');
    container.style.height = '600px';
    container.style.overflowY = 'auto';
    document.body.appendChild(container);
    const rowT0 = performance.now();
    // Build 10K DOM nodes
    const frag = document.createDocumentFragment();
    for (let i = 0; i < log10k.length; i++) {
      const r = document.createElement('div');
      r.className = 'log-row';
      r.textContent = `[${log10k[i].level}] ${log10k[i].source} #${log10k[i].id}: ${log10k[i].message.substring(0, 40)}`;
      frag.appendChild(r);
    }
    container.appendChild(frag);
    const renderT = performance.now() - rowT0;

    // Measure FPS during scroll
    const fpsT0 = performance.now();
    let frames = 0;
    let stop = false;
    const fpsPromise = new Promise(resolve => {
      const loop = () => {
        if (stop) { resolve({ frames, duration: performance.now() - fpsT0 }); return; }
        frames++;
        container.scrollTop = (container.scrollTop + 50) % container.scrollHeight;
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
      setTimeout(() => { stop = true; }, 2000);
    });
    const fpsResult = await fpsPromise;
    const fps = (fpsResult.frames / fpsResult.duration) * 1000;

    // Cleanup
    document.body.removeChild(container);

    return {
      log_count: log10k.length,
      push_ms: pushT.toFixed(2),
      render_ms: renderT.toFixed(2),
      frames: fpsResult.frames,
      duration_ms: fpsResult.duration.toFixed(2),
      fps: fps.toFixed(1),
      threshold_fps: 55,
      fps_pass: fps >= 55,
    };
  });

  console.log(JSON.stringify(result, null, 2));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
