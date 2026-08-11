const { withFinalizedMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

function stripAps(filePath) {
  if (!fs.existsSync(filePath)) return;
  const raw = fs.readFileSync(filePath, 'utf8');
  if (!raw.includes('aps-environment')) return;
  fs.writeFileSync(
    filePath,
    raw.replace(/\s*<key>aps-environment<\/key>\s*<string>[^<]*<\/string>/g, ''),
  );
}

/** Strip Push entitlement after all other mods (Personal Team cannot use aps). */
function withNoPushEntitlement(config) {
  return withFinalizedMod(config, [
    'ios',
    async (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const walk = (dir) => {
        if (!fs.existsSync(dir)) return;
        for (const name of fs.readdirSync(dir)) {
          if (name === 'Pods' || name === 'build') continue;
          const full = path.join(dir, name);
          const st = fs.statSync(full);
          if (st.isDirectory()) walk(full);
          else if (name.endsWith('.entitlements')) stripAps(full);
        }
      };
      walk(root);
      return cfg;
    },
  ]);
}

module.exports = withNoPushEntitlement;
