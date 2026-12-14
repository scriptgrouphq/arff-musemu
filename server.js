// خادم ثابت بسيط بلا اعتماديات: npm start
const http = require('http'), fs = require('fs'), path = require('path');
const root = __dirname;
let port = +process.env.PORT || 8080;
const fixed = !!process.env.PORT;
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.avif':'image/avif', '.md':'text/markdown; charset=utf-8', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8', '.mp3':'audio/mpeg' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, path.normalize(p));
  if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(f).toLowerCase()] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
});
// if the port is busy, try the next one (up to 20 tries) instead of crashing
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && !fixed && port < 8100) {
    console.log(`Port ${port} is busy, trying ${port + 1}…`);
    server.listen(++port);
  } else {
    console.error(e.message);
    process.exit(1);
  }
});
server.on('listening', () => console.log(`ARF museum running at http://localhost:${port}`));
server.listen(port);
