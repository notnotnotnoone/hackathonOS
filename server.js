// HackathonOS v0: one page, one JSON file, no dependencies.
// node server.js            -> only this computer
// node server.js --share    -> teammates on the same network (needs the printed key)
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 4000;
const SHARE = process.argv.includes('--share');
const KEY = SHARE ? crypto.randomBytes(4).toString('hex') : '';
const DIR = path.join(__dirname, 'canvas');
const DIST = path.join(__dirname, 'web', 'dist');
const FILE = process.env.HOS_MAP || path.join(DIR, 'map.json');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
};

const empty = () => ({ idea: '', open: false, boxes: [], links: [], slice: [], needs: [] });

// Read on every request so an agent can edit map.json directly.
function read() {
  if (!fs.existsSync(FILE)) return empty();
  const data = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  return { ...empty(), ...data };
}
function write(map) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + '.tmp', JSON.stringify(map, null, 2));
  fs.renameSync(FILE + '.tmp', FILE);
}

const id = () => crypto.randomBytes(4).toString('hex');
const text = (v, max = 2000) => String(v ?? '').slice(0, max);
const need = (map, from, box, msg) => map.needs.push({ id: id(), from: text(from, 40), box, text: text(msg, 500) });

function apply(map, op) {
  const box = map.boxes.find((b) => b.id === op.id);
  switch (op.op) {
    case 'idea': map.idea = text(op.text, 5000); break;
    case 'add':
      map.boxes.push({
        id: id(), parent: op.parent || null, title: text(op.title, 60) || 'New box', note: '',
        x: Number(op.x) || 0, y: Number(op.y) || 0, status: 'ghost', owner: '',
      });
      break;
    case 'edit':
      if (!box) break;
      if ('title' in op) box.title = text(op.title, 60);
      if ('note' in op) box.note = text(op.note);
      if ('x' in op) box.x = Number(op.x) || 0;
      if ('y' in op) box.y = Number(op.y) || 0;
      if (['ghost', 'building', 'solid'].includes(op.status)) box.status = op.status;
      break;
    case 'delete': {
      const gone = new Set([op.id]);
      for (let grew = true; grew;) {
        grew = false;
        for (const b of map.boxes) if (gone.has(b.parent) && !gone.has(b.id)) { gone.add(b.id); grew = true; }
      }
      map.boxes = map.boxes.filter((b) => !gone.has(b.id));
      map.links = map.links.filter(([a, b]) => !gone.has(a) && !gone.has(b));
      map.slice = map.slice.filter((s) => !gone.has(s));
      map.needs = map.needs.filter((n) => !gone.has(n.box));
      break;
    }
    case 'link': {
      const i = map.links.findIndex(([a, b]) => (a === op.a && b === op.b) || (a === op.b && b === op.a));
      if (i >= 0) map.links.splice(i, 1);
      else if (op.a !== op.b) map.links.push([op.a, op.b]);
      break;
    }
    case 'trace':
      if (!box) break;
      map.slice = map.slice.includes(op.id) ? map.slice.filter((s) => s !== op.id) : [...map.slice, op.id];
      break;
    case 'build':
      for (const b of map.boxes) if (map.slice.includes(b.id) && b.status === 'ghost') b.status = 'building';
      break;
    case 'open': map.open = !map.open; break;
    case 'claim':
      if (box && map.open && !box.owner) { box.owner = text(op.who, 40); box.status = 'building'; }
      break;
    case 'release':
      if (box) { box.owner = ''; box.status = 'ghost'; }
      break;
    case 'done':
      if (box) need(map, box.owner || op.who, box.id, `finished "${box.title}". Check it.`);
      break;
    case 'flag': need(map, op.who, box ? box.id : null, op.text); break;
    case 'resolve': {
      const n = map.needs.find((x) => x.id === op.id);
      if (!n) break;
      const target = map.boxes.find((b) => b.id === n.box);
      if (target && op.solid) target.status = 'solid';
      map.needs = map.needs.filter((x) => x !== n);
      break;
    }
    default: throw new Error('unknown op');
  }
}

function send(res, code, body, type = 'application/json') {
  const headers = { 'content-type': type, 'cache-control': 'no-store' };
  if (type !== 'application/json') headers['content-length'] = Buffer.byteLength(body);
  res.writeHead(code, headers);
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

// Serve the built React page from web/dist. Paths stay inside DIST.
function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 404, { error: 'not found' });
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return send(res, 400, { error: 'bad path' }); }
  if (rel.includes('\0')) return send(res, 400, { error: 'bad path' });
  if (rel === '/' || rel === '') rel = '/index.html';
  const root = path.resolve(DIST);
  const file = path.resolve(root, rel.replace(/^[/\\]+/, ''));
  if (file !== root && !file.startsWith(root + path.sep)) return send(res, 404, { error: 'not found' });
  let stat;
  try { stat = fs.statSync(file); } catch { stat = null; }
  if (!stat || !stat.isFile()) {
    if (file === path.join(root, 'index.html')) {
      return send(res, 503, 'The React page is not built yet. Run "npm --prefix web run build" first.', 'text/plain; charset=utf-8');
    }
    return send(res, 404, { error: 'not found' });
  }
  const body = fs.readFileSync(file);
  res.writeHead(200, {
    'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

const server = http.createServer((req, res) => {
  try {
    // Refuse other hostnames when private, so a web page can't reach us by DNS tricks.
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (!SHARE && !['localhost', '127.0.0.1'].includes(host)) return send(res, 403, { error: 'bad host' });

    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      // The custom header blocks cross-site form posts; the key guards shared mode.
      if (req.headers['x-hos'] !== (KEY || '1')) return send(res, 401, { error: 'bad key' });

      if (req.method === 'GET' && url.pathname === '/api/map') return send(res, 200, { ...read(), file: FILE });
      if (req.method === 'POST' && url.pathname === '/api/op') {
        let body = '';
        req.on('data', (c) => { body += c; if (body.length > 1e5) req.destroy(); });
        req.on('end', () => {
          try {
            const map = read();
            apply(map, JSON.parse(body));
            write(map);
            send(res, 200, { ...map, file: FILE });
          } catch (e) { send(res, 400, { error: e.message }); }
        });
        return;
      }
      return send(res, 404, { error: 'not found' });
    }

    // Everything else is the built React app (old root index.html stays on disk, unused).
    return serveStatic(req, res, url.pathname);
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, SHARE ? '0.0.0.0' : '127.0.0.1', () => {
  console.log(`HackathonOS: http://localhost:${PORT}`);
  if (!SHARE) return;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`Team link: http://${a.address}:${PORT}/#${KEY}`);
  }
  console.log(`On this computer: http://localhost:${PORT}/#${KEY}`);
});
