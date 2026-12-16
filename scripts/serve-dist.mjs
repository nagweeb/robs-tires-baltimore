// Serves dist/ the way GitHub Pages does: under the repository path, with 404.html for misses.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

export const BASE = process.env.BASE_PATH || '/robs-tires-baltimore';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };

export function serve(port = 0) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = url.startsWith(BASE) ? path.join('dist', url.slice(BASE.length)) : null;
    if (file?.endsWith(path.sep)) file = path.join(file, 'index.html');
    let code = 200;
    if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { code = 404; file = 'dist/404.html'; }
    const ext = path.extname(file);
    let body = fs.readFileSync(file);
    const head = { 'content-type': types[ext] ?? 'application/octet-stream', 'cache-control': 'max-age=600' };
    if (/html|js|css|svg|glb|json/.test(ext) && /gzip/.test(req.headers['accept-encoding'] ?? '')) { body = zlib.gzipSync(body); head['content-encoding'] = 'gzip'; }
    res.writeHead(code, head).end(body);
  });
  return new Promise((r) => server.listen(port, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}${BASE}` })));
}

if (process.argv[2] === 'run') serve(Number(process.argv[3]) || 4391).then(({ url }) => console.log(`${url}/`));
