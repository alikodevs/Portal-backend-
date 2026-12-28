import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const distDir = path.join(root, 'dist');
const backendDir = path.join(root, 'backend');
const backendPublicDir = path.join(backendDir, 'public');
const uploadsDir = path.join(backendDir, 'uploads');
const stageDir = path.join(root, '.cpanel-stage');
const frontendZipPath = path.join(root, 'cpanel-frontend-public_html.zip');
const backendZipPath = path.join(root, 'cpanel-backend-deploy.zip');

function zipFolder(sourceGlobDir, outZip) {
  if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
  execSync(`tar -a -c -f "${outZip}" -C "${sourceGlobDir}" .`, { stdio: 'inherit' });
}

console.log('[cPanel Build] 1/4 Building Vite production SPA (.env.production -> https://serawitlawbackend.alikohub.com/api)...');
execSync('node --max-old-space-size=8192 ./node_modules/vite/bin/vite.js build --mode production', {
  stdio: 'inherit',
  cwd: root,
  env: {
    ...process.env,
    NODE_OPTIONS: '--max-old-space-size=8192',
  },
});

console.log('[cPanel Build] 2/4 Creating cpanel-frontend-public_html.zip for serawitlaw.alikohub.com...');
zipFolder(distDir, frontendZipPath);

console.log('[cPanel Build] 3/4 Copying dist/ to backend/public/ and verifying entrypoints...');
fs.rmSync(backendPublicDir, { recursive: true, force: true });
fs.cpSync(distDir, backendPublicDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

const required = [
  path.join(distDir, 'index.html'),
  path.join(distDir, '.htaccess'),
  path.join(backendDir, 'server.js'),
  path.join(backendDir, 'passenger.cjs'),
  path.join(backendDir, 'package.json'),
];
for (const f of required) {
  if (!fs.existsSync(f)) {
    throw new Error(`Missing required cPanel file: ${f}`);
  }
}

console.log('[cPanel Build] 4/4 Creating cpanel-backend-deploy.zip for serawitlawbackend.alikohub.com...');
fs.rmSync(stageDir, { recursive: true, force: true });
fs.mkdirSync(stageDir, { recursive: true });

const copyEntries = ['package.json', 'package-lock.json', '.npmrc', 'server.js', 'passenger.cjs', '.env.production.example', '.htaccess', 'src', 'scripts', 'node_modules'];
for (const entry of copyEntries) {
  const srcPath = path.join(backendDir, entry);
  if (fs.existsSync(srcPath)) {
    fs.cpSync(srcPath, path.join(stageDir, entry), { recursive: true });
  }
}
fs.mkdirSync(path.join(stageDir, 'uploads'), { recursive: true });
zipFolder(stageDir, backendZipPath);
fs.rmSync(stageDir, { recursive: true, force: true });

console.log('\n[cPanel Build] Done! Upload these two archives via cPanel File Manager:');
console.log(` - Frontend (serawitlaw.alikohub.com document root): ${frontendZipPath}`);
console.log(` - Backend  (serawitlawbackend.alikohub.com Node app): ${backendZipPath}`);
