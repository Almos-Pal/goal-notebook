const {
  withPodfileProperties,
  withXcodeProject,
} = require('@expo/config-plugins');

/** Keep iOS deployment target high enough for WidgetKit + ExtensionStorage. */
function withIosDeployment17(config) {
  config = withPodfileProperties(config, (cfg) => {
    cfg.modResults['ios.deploymentTarget'] = '17.0';
    return cfg;
  });

  return withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const configurations = project.pbxXCBuildConfigurationSection();
    for (const key of Object.keys(configurations)) {
      const configItem = configurations[key];
      if (typeof configItem !== 'object' || !configItem.buildSettings) continue;
      configItem.buildSettings.IPHONEOS_DEPLOYMENT_TARGET = '17.0';
    }
    return cfg;
  });
}

module.exports = withIosDeployment17;
