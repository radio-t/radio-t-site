// Records bundle/page/dependency metrics and compares them with metrics/baseline.json.
// Run: npm run metrics (compare) | npm run metrics:update (write baseline).
// Reports only, never fails on a regression: the numbers are for review.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { test, settle } from '../support/fixtures';

const HUGO = path.resolve(__dirname, '../..');
const BASELINE = path.join(__dirname, 'baseline.json');
const CURRENT = path.join(__dirname, 'current.json');
const PAGES = {
  home: '/',
  podcast: '/p/2026/11/28/podcast-1040/',
  archives: '/archives/',
  online: '/online/',
};
const RUNS = 3; // timing metrics: median of N loads

type Metrics = Record<string, number | string>;
const metrics: Metrics = {};
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

test.describe.configure({ mode: 'serial' });
test.use({ frozenClock: true });

test('bundle sizes', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(HUGO, 'data/manifest.json'), 'utf8'));
  // metric names use the stable manifest keys, files have content hashes
  const files: [string, string][] = [
    ...Object.entries(manifest).map(
      ([k, v]) => [k.slice(1), (v as string).split('?')[0]] as [string, string]
    ),
    ['inline.js', '/inline.js'],
  ];
  const total = { raw: 0, gzip: 0, brotli: 0 };
  for (const [f, file] of files.sort()) {
    const buf = fs.readFileSync(path.join(HUGO, 'static/build', file));
    const raw = buf.length;
    const gzip = zlib.gzipSync(buf, { level: 9 }).length;
    const brotli = zlib.brotliCompressSync(buf).length;
    Object.assign(metrics, {
      [`bundle.${f}.raw`]: raw,
      [`bundle.${f}.gzip`]: gzip,
      [`bundle.${f}.brotli`]: brotli,
    });
    if (/\.(js|css)$/.test(f) && !f.includes('sentry') && !f.includes('-dark')) {
      total.raw += raw;
      total.gzip += gzip;
      total.brotli += brotli;
    }
  }
  // critical path: what a light-theme page load downloads (excludes lazy sentry chunk, dark css)
  Object.assign(metrics, {
    'bundle.critical.raw': total.raw,
    'bundle.critical.gzip': total.gzip,
    'bundle.critical.brotli': total.brotli,
  });
});

for (const [name, url] of Object.entries(PAGES)) {
  test(`page ${name}`, async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'CDP metrics are chromium-only');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');

    const samples: Record<string, number[]> = {};
    const add = (k: string, v: number) => (samples[k] ??= []).push(v);

    for (let i = 0; i < RUNS; i++) {
      const local = { requests: 0, js: 0, css: 0 };
      const onResponse = async (r) => {
        if (!r.url().startsWith('http://localhost')) return;
        local.requests++;
        const type = r.request().resourceType();
        if (type === 'script' || type === 'stylesheet') {
          const len = (await r.body().catch(() => Buffer.alloc(0))).length;
          if (type === 'script') local.js += len;
          else local.css += len;
        }
      };
      page.on('response', onResponse);
      await page.coverage.startJSCoverage({ resetOnNavigation: true });
      await page.goto(url);
      await settle(page);
      const coverage = await page.coverage.stopJSCoverage();
      page.off('response', onResponse);

      // V8 reports nested ranges outer-first; paint them in order so inner ranges override
      let used = 0;
      let totalJs = 0;
      for (const entry of coverage.filter((e) => e.url.includes('/build/') && e.source)) {
        const marks = new Uint8Array(entry.source!.length);
        for (const fn of entry.functions)
          for (const r of fn.ranges) marks.fill(r.count > 0 ? 1 : 0, r.startOffset, r.endOffset);
        totalJs += marks.length;
        used += marks.reduce((a, b) => a + b, 0);
      }
      const { metrics: m } = await cdp.send('Performance.getMetrics');
      const get = (k: string) => m.find((x) => x.name === k)?.value ?? 0;

      add('requests', local.requests);
      add('js_bytes', local.js);
      add('css_bytes', local.css);
      add('js_coverage_used_pct', totalJs ? Math.round((used / totalJs) * 100) : 0);
      add('dom_nodes', await page.evaluate(() => document.getElementsByTagName('*').length));
      add('mem.js_heap_kb', Math.round(get('JSHeapUsedSize') / 1024));
      add('timing.script_ms', Math.round(get('ScriptDuration') * 1000));
      add('timing.task_ms', Math.round(get('TaskDuration') * 1000));
      // performance.* is patched by the fake clock: take navigation timing from CDP
      add('timing.dcl_ms', Math.round((get('DomContentLoaded') - get('NavigationStart')) * 1000));
    }
    for (const [k, v] of Object.entries(samples)) metrics[`page.${name}.${k}`] = median(v);
  });
}

test('dependencies', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(HUGO, 'package.json'), 'utf8'));
  const lock = JSON.parse(fs.readFileSync(path.join(HUGO, 'package-lock.json'), 'utf8'));
  metrics['deps.direct'] =
    Object.keys(pkg.dependencies ?? {}).length + Object.keys(pkg.devDependencies ?? {}).length;
  metrics['deps.installed'] = Object.keys(lock.packages ?? {}).filter((p) =>
    p.startsWith('node_modules/')
  ).length;
  const npm = (cmd: string) => {
    try {
      return execSync(cmd, { cwd: HUGO, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    } catch (e: any) {
      return e.stdout?.toString() ?? '{}';
    } // npm outdated/audit exit 1 when they find something
  };
  const outdated = JSON.parse(npm('npm outdated --json') || '{}');
  metrics['deps.outdated'] = Object.keys(outdated).length;
  metrics['deps.outdated_major'] = Object.values<any>(outdated).filter(
    (o) => o.current && o.latest && o.current.split('.')[0] !== o.latest.split('.')[0]
  ).length;
  const audit = JSON.parse(npm('npm audit --json') || '{}').metadata?.vulnerabilities ?? {};
  for (const sev of ['critical', 'high', 'moderate', 'low'])
    metrics[`deps.audit.${sev}`] = audit[sev] ?? 0;
});

test('build', async () => {
  test.setTimeout(180_000);
  const t0 = Date.now();
  execSync('npm run build', { cwd: HUGO, stdio: 'ignore' });
  metrics['build.assets_s'] = Math.round((Date.now() - t0) / 100) / 10;
});

// JS composition by npm package (from rollup-plugin-visualizer raw data), e.g. what date-fns costs
test('bundle composition', async () => {
  test.setTimeout(180_000);
  execSync('npm run build', {
    cwd: HUGO,
    stdio: 'ignore',
    env: { ...process.env, ANALYZE: 'true' },
  });
  const report = JSON.parse(fs.readFileSync(path.join(HUGO, '.analyze/bundle.json'), 'utf8'));
  const byPkg: Record<string, { parsed: number; gzip: number }> = {};
  for (const meta of Object.values<any>(report.nodeMetas)) {
    const m = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(meta.id);
    for (const [file, uid] of Object.entries<string>(meta.moduleParts)) {
      if (!file.endsWith('.js')) continue;
      const bundle = file.replace(/-[\w-]{8}\.js$/, ''); // drop the content hash
      const part = report.nodeParts[uid];
      const key = `${bundle}:${m ? m[1] : 'src'}`;
      byPkg[key] ??= { parsed: 0, gzip: 0 };
      byPkg[key].parsed += part.renderedLength ?? 0;
      byPkg[key].gzip += part.gzipLength ?? 0;
    }
  }
  for (const [k, v] of Object.entries(byPkg)) {
    if (v.parsed < 1024) continue; // skip noise under 1 KB
    metrics[`composition.${k}.parsed`] = v.parsed;
    metrics[`composition.${k}.gzip`] = v.gzip;
  }
});

test.afterAll(() => {
  metrics['_meta.date'] = new Date().toISOString().slice(0, 10);
  metrics['_meta.commit'] = process.env.GIT_COMMIT || 'unknown'; // passed in by e2e/run.sh
  const update = !!process.env.METRICS_UPDATE;
  fs.writeFileSync(
    update ? BASELINE : CURRENT,
    `${JSON.stringify(metrics, Object.keys(metrics).sort(), 2)}\n`
  );
  if (update || !fs.existsSync(BASELINE))
    return console.log(`metrics written to ${update ? BASELINE : CURRENT}`);

  const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
  const rows = Object.keys({ ...base, ...metrics })
    .filter((k) => !k.startsWith('_meta'))
    .sort()
    .map((k) => {
      const [b, c] = [base[k], metrics[k]];
      const d = typeof b === 'number' && typeof c === 'number' ? c - b : NaN;
      const pct =
        typeof b === 'number' && b !== 0 && !isNaN(d)
          ? ` (${d > 0 ? '+' : ''}${((d / b) * 100).toFixed(1)}%)`
          : '';
      const mark = d === 0 ? ' ' : /\.(timing|mem)\./.test(k) ? '~' : '*';
      return `${mark} ${k.padEnd(42)} ${String(b ?? '-').padStart(10)} → ${String(c ?? '-').padStart(10)}${d ? pct : ''}`;
    });
  console.log(
    `\nmetrics vs baseline (${base['_meta.commit']}); * changed, ~ timing/memory (noisy)\n${rows.join('\n')}`
  );
});
