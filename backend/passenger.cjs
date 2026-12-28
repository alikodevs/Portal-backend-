/**
 * Phusion Passenger (cPanel Setup Node.js App) CommonJS entry wrapper.
 * Loads the ESM application server (server.js) safely under cPanel lsnode / Passenger loaders.
 */
'use strict';

const fs = require('fs');
const path = require('path');

// Ensure tmp directory exists for Passenger restart & logs
const tmpDir = path.join(__dirname, 'tmp');
if (!fs.existsSync(tmpDir)) {
  try { fs.mkdirSync(tmpDir, { recursive: true }); } catch (e) {}
}

import('./server.js').catch((err) => {
  const errMsg = `[${new Date().toISOString()}] Passenger Startup Error:\n${err?.stack || err}\n`;
  try {
    fs.writeFileSync(path.join(tmpDir, 'passenger_error.log'), errMsg);
  } catch (writeErr) {
    console.error('Could not write to tmp/passenger_error.log:', writeErr);
  }
  console.error('[Passenger Startup Error]', err);
  process.exit(1);
});

