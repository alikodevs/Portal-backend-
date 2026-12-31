const { spawn } = require('node:child_process');

const services = [
  { name: 'user-service', cmd: 'npx', args: ['nx', 'serve', 'user-service'] },
  { name: 'practice-service', cmd: 'npx', args: ['nx', 'serve', 'practice-service'] },
  { name: 'communication-service', cmd: 'npx', args: ['nx', 'serve', 'communication-service'] },
  { name: 'billing-service', cmd: 'npx', args: ['nx', 'serve', 'billing-service'] },
  { name: 'platform-service', cmd: 'npx', args: ['nx', 'serve', 'platform-service'] },
  { name: 'api-gateway', cmd: 'npx', args: ['nx', 'serve', 'api-gateway'] },
];

const children = services.map(({ name, cmd, args }) => {
  const child = spawn(cmd, args, {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, NX_DAEMON: 'false' },
  });
  child.on('exit', (code) => {
    console.log(`[${name}] exited with code ${code}`);
  });
  return child;
});

function shutdown() {
  for (const child of children) {
    child.kill('SIGTERM');
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

