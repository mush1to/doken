const path = require('path');

module.exports = {
  project: {
    ios: {},
    android: {},
  },
  assets: ['./assets/fonts/FORMUDPGothic', './assets/fonts/rounded-mgenplus'],
  dependencies: {
    'doken-save': {
      root: path.resolve(__dirname, 'modules/doken-save'),
    },
    'doken-export-ios': {
      root: path.resolve(__dirname, 'modules/doken-export-ios'),
      platforms: {
        android: null,
      },
    },
  },
};
