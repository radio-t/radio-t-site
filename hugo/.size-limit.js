// file names are hashed: resolve them through the manifest written by `npm run build`
const manifest = require('./data/manifest.json');

// brotli sizes, ~20% above the sizes measured in December 2026: a jump past them is a dependency
// or bundling change worth a look
const limits = {
  '/app.js': '13 KB', // 10.6
  '/runtime.js': '1 KB', // 0.2 when emitted
  '/vendor.js': '10 KB', // 7.9
  '/vendor~sentry.js': '27 KB', // 22.2, loaded only on the first error
  '/app.css': '7.5 KB', // 6.4
  '/app-dark.css': '7.5 KB', // 6.5
  '/vendor.css': '6.5 KB', // 5.4
  '/vendor-dark.css': '6.5 KB', // 5.4
};

// runtime.js is only emitted when Rolldown needs it (the template skips it when absent)
module.exports = Object.entries(limits)
  .filter(([key]) => manifest[key])
  .map(([key, limit]) => ({
    name: `static/build${key}`, // the pre-Vite names, so size-limit reports compare against master
    path: `static/build${manifest[key]}`,
    limit,
  }));
