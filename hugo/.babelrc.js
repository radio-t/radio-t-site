// Targets: browsers with native ES2020 (??, ?.), see issue #172. No polyfills.
module.exports = {
  presets: [['@babel/preset-env', { modules: false, bugfixes: true }]],
  plugins: [['@babel/plugin-transform-react-jsx', { pragma: 'h' }]],
};
