/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: 'widget',
  name: 'GoalWidget',
  displayName: "Today's Goals",
  deploymentTarget: '17.0',
  colors: {
    $accent: '#2F6F5E',
    $widgetBackground: {
      light: '#E8EEF2',
      dark: '#15201C',
    },
    ink: {
      light: '#14261F',
      dark: '#E8EEF2',
    },
    inkMuted: {
      light: '#3D5248',
      dark: '#9BB0A4',
    },
    done: {
      light: '#1F6B4A',
      dark: '#6BC49A',
    },
    line: {
      light: '#B7C5BE',
      dark: '#2F3F38',
    },
  },
  entitlements: {
    'com.apple.security.application-groups':
      config.ios?.entitlements?.['com.apple.security.application-groups'] ?? [
        'group.app.goalnotebook.personal',
      ],
  },
});
