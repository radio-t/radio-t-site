// Builds JS/CSS into static/build and writes data/manifest.json for the Hugo templates.
// Dev: `npm run dev` runs this dev server next to `hugo serve` (see layouts/partials/assets.html).
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, minify } from 'vite';
import purgecss from '@fullhuman/postcss-purgecss';
import purgecssFromHtml from 'purgecss-from-html';

const OUT = 'static/build';
const shouldMinify = process.env.DO_NOT_MINIFY !== 'true';
// the supported browsers (the only place they are set): ES2020 and Intl.RelativeTimeFormat
// (Safari 14, Sept 2020), see issue #172. Use no DOM APIs newer than these, they are not polyfilled.
const TARGET = ['chrome80', 'edge80', 'firefox72', 'safari14'];

// manifest key (used by the Hugo templates) -> source entry
const ENTRIES = {
  '/app.js': 'src/js/app.js',
  '/vendor.css': 'src/scss/vendor.scss',
  '/app.css': 'src/scss/app.scss',
  '/vendor-dark.css': 'src/scss/vendor-dark.scss',
  '/app-dark.css': 'src/scss/app-dark.scss',
};

// Writes data/manifest.json ("/app.css" -> "/app-<hash>.css"), the theme-switching
// inline.js and the SVG sprite, all at the paths the templates expect.
function hugoAssets() {
  return {
    name: 'hugo-assets',
    apply: 'build',
    async closeBundle() {
      const viteManifestPath = path.join(OUT, '.vite/manifest.json');
      const vite = JSON.parse(fs.readFileSync(viteManifestPath, 'utf8'));
      fs.rmSync(path.join(OUT, '.vite'), { recursive: true }); // don't publish it
      const manifest = Object.fromEntries(
        Object.entries(ENTRIES).map(([key, src]) => [key, `/${vite[src].file}`])
      );
      const vendor = Object.values(vite).find((e) => e.name === 'vendor' && !e.isEntry);
      if (vendor) manifest['/vendor.js'] = `/${vendor.file}`;
      // shared bundler helpers; always its own chunk (like webpack's manifest.js)
      const runtime = Object.values(vite).find((e) => e.name === 'rolldown-runtime');
      if (runtime) manifest['/runtime.js'] = `/${runtime.file}`;
      const sentry = Object.values(vite).find((e) => e.name === 'vendor~sentry');
      if (sentry) manifest['/vendor~sentry.js'] = `/${sentry.file}`;

      fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
      fs.copyFileSync('src/images/icons-sprite.svg', path.join(OUT, 'images/icons-sprite.svg'));
      manifest['/images/icons-sprite.svg'] = '/images/icons-sprite.svg';

      const inline = fs.readFileSync('src/js/inline.js', 'utf8');
      const { code } = shouldMinify
        ? await minify('inline.js', inline, { compress: { target: 'es2020' }, mangle: true })
        : { code: inline };
      fs.writeFileSync(path.join(OUT, 'inline.js'), code);

      fs.mkdirSync('data', { recursive: true });
      fs.writeFileSync('data/manifest.json', `${JSON.stringify(manifest, null, 2)}\n`);
    },
  };
}

// Same rules as the old purgecss-webpack-plugin setup.
const purge = purgecss({
  content: ['layouts/**/*.html', 'src/**/*.{js,ts,jsx,tsx}'],
  safelist: {
    // elements that only appear in posts (markdown, raw HTML): the content globs above don't see them
    standard: [
      'hr',
      'ol',
      'dl',
      'dt',
      'dd',
      'blockquote',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'del',
      'sub',
      'sup',
      'details',
      'summary',
      'mark', // search highlights: only JS creates <mark>
    ],
    deep: [
      /is-online/,
      /has-audio/,
      /post-podcast-content/,
      /fa-step-forward/,
      /sidebar-open/,
      /comments-counter-avatars-item/,
      /loaded/,
      /highlight/,
      /language-/,
      /code/,
      /pre/,
    ],
  },
  extractors: [
    { extensions: ['html'], extractor: purgecssFromHtml },
    {
      extensions: ['js'],
      // classes toggled from JS: classList.add('foo') etc.
      extractor: (content) => [...content.matchAll(/classList.\w+.\('(.*)'/gm)].map((m) => m[1]),
    },
  ],
});

export default defineConfig(async ({ command }) => ({
  base: command === 'build' ? '/build/' : '/', // dev: the templates point at the dev server root
  publicDir: command === 'serve' ? 'static' : false, // dev: CSS url('/images/...') resolve here
  define: { __ENABLE_SENTRY__: JSON.stringify(!!process.env.ENABLE_SENTRY) },
  oxc: { jsx: { runtime: 'classic', pragma: 'h' } }, // h from src/js/dom.js: JSX builds real DOM
  css: {
    postcss: { plugins: command === 'build' ? [purge] : [] },
    preprocessorOptions: {
      scss: {
        // Bootstrap 4 uses deprecated Sass features; nothing to act on until it is replaced
        quietDeps: true,
        silenceDeprecations: [
          'import',
          'global-builtin',
          'color-functions',
          'slash-div',
          'if-function',
          'abs-percent',
        ],
      },
    },
  },
  server: { port: 5173, strictPort: true }, // default CORS already allows localhost:1313
  build: {
    outDir: OUT,
    emptyOutDir: true,
    manifest: true,
    target: TARGET,
    minify: shouldMinify,
    // not lightningcss: it rewrites translate3d() to 2D translate(), dropping the compositing layer (visible diffs)
    cssMinify: shouldMinify && 'esbuild',
    assetsDir: '.',
    assetsInlineLimit: 0, // keep images as files, like before (data URIs would bloat the render-blocking CSS)
    reportCompressedSize: false,
    rolldownOptions: {
      input: Object.fromEntries(
        Object.entries(ENTRIES).map(([k, src]) => [
          k.slice(1).replace(/\.(js|css)$/, (m) => (m === '.css' ? '-css' : '')),
          src,
        ])
      ),
      output: {
        entryFileNames: '[name]-[hash].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (info) =>
          /\.css$/.test(info.names?.[0] ?? '')
            ? '[name]-[hash][extname]'
            : 'images/[name]-[hash][extname]',
        codeSplitting: {
          groups: [
            // loaded lazily on the first error only (src/js/sentry.js)
            {
              name: 'vendor~sentry',
              test: /node_modules[\\/]@sentry|src[\\/]js[\\/]sentry-sdk/,
              priority: 2,
            },
            { name: 'vendor', test: /node_modules/, priority: 1 },
          ],
        },
      },
    },
  },
  plugins: [
    hugoAssets(),
    process.env.ANALYZE &&
      (await import('rollup-plugin-visualizer')).visualizer({
        filename: '.analyze/bundle.html',
        template: 'treemap',
        gzipSize: true,
        brotliSize: true,
      }),
    process.env.ANALYZE &&
      (await import('rollup-plugin-visualizer')).visualizer({
        filename: '.analyze/bundle.json',
        template: 'raw-data',
        gzipSize: true,
        brotliSize: true,
      }),
  ],
}));
