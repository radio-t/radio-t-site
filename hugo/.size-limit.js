// file names are hashed: resolve them through the manifest written by `npm run build`
const manifest = require('./data/manifest.json');

const limits = {
  '/app.js': '22 KB',
  '/runtime.js': '4 KB',
  '/vendor.js': '110 KB',
  '/vendor~sentry.js': '120 KB',
  '/app.css': '8 KB',
  '/app-dark.css': '8 KB',
  '/vendor.css': '8 KB',
  '/vendor-dark.css': '8 KB',
};

module.exports = Object.entries(limits).map(([key, limit]) => ({
  name: key.slice(1),
  path: `static/build${manifest[key]}`,
  limit,
}));
