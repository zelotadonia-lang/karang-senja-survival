// Serve game/ on localhost for play-testing: `node serve.ts`, then open http://localhost:8080.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = createServer((req, res) => {
  const raw = (req.url ?? '/').split('?')[0];
  const path = raw === '/' ? '/index.html' : raw;
  try {
    const file = join(here, 'game', path);
    const data = readFileSync(file);
    res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('not found');
  }
});
server.listen(8080, () => console.log('Karang Senja at http://localhost:8080'));
