const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  {
    ignores: ['node_modules/**', 'dist/**', 'web-build/**', '.expo/**', 'android/**', 'ios/**'],
  },
  {
    rules: {
      'import/no-unresolved': 'off',
      'react/prop-types': 'off',
    },
  },
];
