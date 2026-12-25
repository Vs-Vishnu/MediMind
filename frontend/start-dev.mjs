import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const viteBin = path.join(__dirname, 'node_modules', 'vite', 'bin', 'vite.js');

const vite = spawn(process.execPath, [viteBin, ...process.argv.slice(2)], {
  cwd: __dirname,
  stdio: ['inherit', 'pipe', 'pipe'],
});

let stderrBuf = '';
let fellBack = false;

vite.stdout.on('data', (chunk) => process.stdout.write(chunk));
vite.stderr.on('data', (chunk) => {
  const text = chunk.toString();
  stderrBuf += text;
  if (
    !fellBack &&
    (text.includes('ERR_DLOPEN_FAILED') ||
      text.includes('Application Control policy has blocked'))
  ) {
    fellBack = true;
    vite.kill();
    console.log(
      '[MediMind Frontend] Native .node addon blocked by Windows Application Control — starting pure-JS dev server...'
    );
    import('./dev-server.mjs');
    return;
  }
  if (!fellBack) process.stderr.write(chunk);
});

vite.on('exit', (code) => {
  if (!fellBack && code && code !== 0) {
    if (
      stderrBuf.includes('ERR_DLOPEN_FAILED') ||
      stderrBuf.includes('Application Control policy has blocked')
    ) {
      fellBack = true;
      import('./dev-server.mjs');
    } else {
      process.exit(code);
    }
  }
});

