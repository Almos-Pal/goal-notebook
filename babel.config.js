module.exports = function (api) {
  api.cache(true);
  return {
    // `unstable_transformImportMeta` rewrites `import.meta` to a runtime registry
    // so bundles that reference it (e.g. zustand's devtools middleware) parse in
    // the web bundle, which Expo loads as a classic script. No-op on native.
    presets: [['babel-preset-expo', { unstable_transformImportMeta: true }]],
  };
};
