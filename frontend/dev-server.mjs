import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import esbuild from 'esbuild';
import { compile } from 'tailwindcss';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.FRONTEND_PORT || 5173);
const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = Number(process.env.BACKEND_PORT || 5000);
const OUT_DIR = path.join(__dirname, '.dev-dist');

function collectSourceFiles(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSourceFiles(full, files);
    else if (/\.(tsx?|jsx?|html)$/.test(entry.name)) files.push(full);
  }
  return files;
}

function extractCandidates(files) {
  const set = new Set();
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const tokens = content.match(/[A-Za-z0-9_:\-/\[\]\.#%!]+/g) || [];
    for (const tok of tokens) set.add(tok);
  }
  return Array.from(set);
}

async function buildBundle() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Compile Tailwind v4 + src/index.css using pure-JS compiler (no native .node addons)
  const rawCss = fs.readFileSync(path.join(__dirname, 'src', 'index.css'), 'utf8');
  const twDir = path.dirname(fileURLToPath(import.meta.resolve('tailwindcss/index.css')));
  const compiler = await compile(rawCss, {
    loadStylesheet: async (id, base) => {
      if (id === 'tailwindcss') {
        const target = path.join(twDir, 'index.css');
        return { base: path.dirname(target), content: fs.readFileSync(target, 'utf8') };
      }
      const resolved = path.resolve(base || __dirname, id);
      return { base: path.dirname(resolved), content: fs.readFileSync(resolved, 'utf8') };
    },
  });
  const candidates = extractCandidates([
    path.join(__dirname, 'index.html'),
    ...collectSourceFiles(path.join(__dirname, 'src')),
  ]);
  const compiledCss = compiler.build(candidates);
  const leafletCssPath = path.join(__dirname, 'node_modules', 'leaflet', 'dist', 'leaflet.css');
  const leafletCss = fs.existsSync(leafletCssPath) ? fs.readFileSync(leafletCssPath, 'utf8') : '';
  fs.writeFileSync(path.join(OUT_DIR, 'main.css'), `${leafletCss}\n${compiledCss}`, 'utf8');

  // 2. Bundle React/TSX app with esbuild
  await esbuild.build({
    entryPoints: [path.join(__dirname, 'src', 'main.tsx')],
    bundle: true,
    format: 'esm',
    sourcemap: true,
    outfile: path.join(OUT_DIR, 'main.js'),
    loader: { '.css': 'empty' },
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1'),
      'import.meta.env.VITE_SOCKET_URL': JSON.stringify(`http://localhost:${BACKEND_PORT}`),
    },
  });

  // 3. Prepare HTML referencing main.css and main.js
  const rawHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const html = rawHtml
    .replace(
      '</head>',
      '  <link rel="stylesheet" href="/assets/main.css" />\n  </head>'
    )
    .replace('<script type="module" src="/src/main.tsx"></script>', '<script type="module" src="/assets/main.js"></script>');
  fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html, 'utf8');
}

function proxyRequest(req, res) {
  const proxyReq = http.request(
    {
      hostname: BACKEND_HOST,
      port: BACKEND_PORT,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: `${BACKEND_HOST}:${BACKEND_PORT}` },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    }
  );
  proxyReq.on('error', () => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: false, message: 'Backend service is not running on port 5000.' }));
  });
  req.pipe(proxyReq, { end: true });
}

await buildBundle();

let rebuildTimer = null;
fs.watch(path.join(__dirname, 'src'), { recursive: true }, () => {
  clearTimeout(rebuildTimer);
  rebuildTimer = setTimeout(() => {
    buildBundle()
      .then(() => console.log('[MediMind Frontend] Rebuilt bundle after file change.'))
      .catch((err) => console.error('[MediMind Frontend] Rebuild error:', err.message));
  }, 150);
});

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath.startsWith('/api') || urlPath.startsWith('/socket.io')) {
    return proxyRequest(req, res);
  }

  if (urlPath === '/assets/main.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
    return fs.createReadStream(path.join(OUT_DIR, 'main.js')).pipe(res);
  }
  if (urlPath === '/assets/main.css') {
    res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
    return fs.createReadStream(path.join(OUT_DIR, 'main.css')).pipe(res);
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  return fs.createReadStream(path.join(OUT_DIR, 'index.html')).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[MediMind Frontend] Running at http://localhost:${PORT}`);
});

