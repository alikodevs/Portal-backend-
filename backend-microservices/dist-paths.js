const Module = require('node:module');
const path = require('node:path');

const svc = process.env.SERVICE_NAME;
const origResolve = Module._resolveFilename;

Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith('@workspace/') && svc) {
    const lib = request.slice('@workspace/'.length);
    const target = path.resolve(__dirname, 'dist', 'apps', svc, 'libs', lib, 'src', 'index.js');
    return origResolve.call(this, target, parent, isMain, options);
  }
  if (request.startsWith('@prisma/client/')) {
    const target = path.resolve(__dirname, 'node_modules', request);
    return origResolve.call(this, target, parent, isMain, options);
  }
  return origResolve.call(this, request, parent, isMain, options);
};
