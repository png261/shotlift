import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'ShotLift – Screenshot Beautifier',
    short_name: 'ShotLift',
    description:
      'Capture the current tab and frame it on a clean background with padding, rounded corners and a shadow. Runs locally.',
    permissions: ['activeTab', 'storage'],
    action: { default_title: 'Capture this tab with ShotLift' },
    commands: {
      _execute_action: {
        suggested_key: { default: 'Alt+Shift+S', mac: 'Alt+Shift+S' },
      },
    },
  },
});
