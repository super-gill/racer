/** How electron-builder makes the desktop app and its installer (npm run build:app). */
import { GAME_FILE, GAME_TITLE } from '../src/shared/config.js';

export default {
  // Windows knows the installed game by this, so a newer version replaces the old one: never change it.
  appId: 'io.github.supergill.podracer',
  productName: GAME_TITLE,
  directories: {
    output: 'dist/app',
    buildResources: 'desktop'
  },
  files: [
    'desktop',
    '!desktop/builder.mjs',
    'server/host.js',
    'server/lanRace.js',
    'server/diskFiles.js',
    'src',
    'public',
    '!node_modules/three/**/*',
    'node_modules/three/package.json',
    'node_modules/three/LICENSE',
    'node_modules/three/build/three.module.js',
    {
      from: 'node_modules/three/examples/jsm',
      to: 'node_modules/three/examples/jsm',
      filter: [
        '**/*.js',
        '!libs/**'
      ]
    }
  ],
  electronLanguages: [
    'en-US',
    'en-GB'
  ],
  win: {
    target: [
      'nsis'
    ],
    icon: 'desktop/icon.png'
  },
  linux: {
    target: [
      'dir'
    ]
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    artifactName: `${GAME_FILE}-Setup-\${version}.\${ext}`,
    deleteAppDataOnUninstall: false
  }
};
