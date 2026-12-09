const path = require('path');

module.exports = {
  testEnvironment: 'jsdom',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '/dist/'],
  transform: {
    '^.+\\.(ts|tsx)$': [
      'ts-jest',
      {
        tsconfig: 'tsconfig.jest.json',
        diagnostics: true,
      },
    ],
  },
  moduleNameMapper: {
    // Test against core's sources so the suite does not depend on a prior build.
    '^@mito-forms/core$': path.join(__dirname, '../core/src'),
    // Force the CommonJS build; the default export map resolves to ESM under jest.
    '^jsonpath-plus$': path.join(
      __dirname,
      '../core/node_modules/jsonpath-plus/dist/index-node-cjs.cjs'
    ),
    '\\.(css|scss|sass)$': 'identity-obj-proxy',
  },
};
