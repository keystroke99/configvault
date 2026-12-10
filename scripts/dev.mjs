import { spawn } from 'node:child_process';

const commands = [
  ['backend', ['run', 'dev', '--workspace', 'backend']],
  ['frontend', ['run', 'dev', '--workspace', 'frontend']],
];

const children = commands.map(([name, args]) => {
  const child = spawn('npm', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, FORCE_COLOR: '1' },
  });
  child.on('error', (error) => {
    console.error(`[${name}] failed to start:`, error);
  });
  return child;
});

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

children.forEach((child, index) => {
  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    console.log(`[${commands[index][0]}] stopped (${signal ?? code ?? 0}); shutting down.`);
    shutdown(code ?? 1);
  });
});
