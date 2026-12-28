const path = require('node:path');
const { register } = require('tsconfig-paths');

// Nx compiles each service with its own copy of the shared libraries.
register({
  baseUrl: path.resolve(__dirname, '../dist/apps', process.env.SERVICE_NAME),
  paths: {
    '@workspace/*': ['libs/*/src/index.js'],
    '@prisma/client/*': ['../../../node_modules/@prisma/client/*/index.js'],
  },
});
