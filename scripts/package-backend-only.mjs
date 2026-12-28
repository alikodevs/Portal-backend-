import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const backendDir = path.join(root, 'backend');
const stageDir = path.join(root, '.cpanel-stage');
const backendZipPath = path.join(root, 'cpanel-backend-deploy.zip');

function zipFolder(sourceGlobDir, outZip) {
  if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
  execSync(`tar -a -c -f "${outZip}" -C "${sourceGlobDir}" .`, { stdio: 'inherit' });
}

console.log('[Backend Packager] Staging backend files with pre-built node_modules...');
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

const copyEntries = [
  'package.json',
  'package-lock.json',
  '.npmrc',
  'server.js',
  'passenger.cjs',
  '.env.production.example',
  '.htaccess',
  'src',
  'scripts',
  'node_modules',
];

for (const entry of copyEntries) {
  const srcPath = path.join(backendDir, entry);
  if (fs.existsSync(srcPath)) {
    console.log(` -> copying ${entry}...`);
    fs.cpSync(srcPath, path.join(stageDir, entry), { recursive: true });
  }
}
fs.mkdirSync(path.join(stageDir, 'uploads'), { recursive: true });

console.log('[Backend Packager] Creating cpanel-backend-deploy.zip with full node_modules included...');
zipFolder(stageDir, backendZipPath);
fs.rmSync(stageDir, { recursive: true, force: true });

const stats = fs.statSync(backendZipPath);
console.log(`[Backend Packager] Successfully generated cpanel-backend-deploy.zip (${(stats.size / (1024 * 1024)).toFixed(2)} MB)`);
