const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, 'src');
const port = Number(process.env.PORT || 4173);
http.createServer((req, res) => {
  const name = req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0].slice(1);
  const isAsset = /^assets\/[a-zA-Z0-9_.-]+\.(svg|ttf|txt)$/.test(name);
  if (!['index.html', 'style.css', 'app.js', 'ArcadeStore.js'].includes(name) && !isAsset) { res.writeHead(404); return res.end(); }
  res.setHeader('Content-Type', {'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml','.ttf':'font/ttf','.txt':'text/plain'}[path.extname(name)]);
  const stream = fs.createReadStream(path.join(root, name));
  stream.on('error', () => { res.writeHead(404); res.end(); });
  stream.pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Little Love Arcade: http://127.0.0.1:${port}`));
