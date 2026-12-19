// Tiny static server: `node serve.js` then open http://localhost:5173
// Sends the same security headers as the hosted site (from _headers), so problems show up locally first.
// Only this computer can open it. To try it on a phone on the same wifi: HOST=0.0.0.0 node serve.js (then anyone on that
// wifi can). Your own workouts (data/, my-private/) and hidden folders (.git) are never served.
const http = require('http'), fs = require('fs'), path = require('path');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.bin': 'application/octet-stream' };
const port = process.env.PORT || 5173, host = process.env.HOST || '127.0.0.1';

// the "/*" block of _headers; over plain http, drop the parts that only make sense on https
function securityHeaders() {
  const out = {};
  let txt = '';
  try { txt = fs.readFileSync(path.join(__dirname, '_headers'), 'utf8'); } catch (e) { return out; }
  let inAll = false;
  for (const line of txt.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { inAll = line.trim() === '/*'; continue; }
    const i = line.indexOf(':');
    if (inAll && i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  delete out['Strict-Transport-Security'];
  if (out['Content-Security-Policy']) out['Content-Security-Policy'] = out['Content-Security-Policy'].replace(/;\s*upgrade-insecure-requests/, '');
  return out;
}

http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(req.url.split('?')[0]); } catch (e) { res.writeHead(400); return res.end('Bad address'); }
  if (!p.startsWith('/') || /^\/[\/\\]/.test(p) || /(^|[\/\\])(\.(?!well-known[\/\\])|data[\/\\]|my-private[\/\\])/i.test(p)) { res.writeHead(404); return res.end('Not found'); } // no other sites, no private files
  // like Cloudflare Pages: /get opens get.html, and /get.html or /index.html send you to the short address
  if (/\.html$/i.test(p)) { // from the address as sent (still %-encoded), so no character can break the header
    try { res.writeHead(308, { Location: req.url.split('?')[0].replace(/(\/index)?\.html$/i, '') || '/' }); } catch (e) { res.writeHead(400); }
    return res.end();
  }
  if (p === '/') p = '/index.html';
  else if (!path.extname(p) && fs.existsSync(path.join(__dirname, path.normalize(p) + '.html'))) p += '.html';
  const f = path.join(__dirname, path.normalize(p));
  if (!f.startsWith(__dirname)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, Object.assign({ 'Content-Type': types[path.extname(f)] || 'application/octet-stream' }, securityHeaders()));
    res.end(buf);
  });
}).listen(port, host, () => console.log(`LastSet running at http://localhost:${port}${host === '127.0.0.1' ? '' : ' (and on this network)'}`));
