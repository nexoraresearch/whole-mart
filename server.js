const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { PRODUCTS } = require('./catalog');
const whatsapp = require('./whatsapp');
const { WA_NUMBER, BadRequest, orderNo, parseOrder, catalogResponse, orderResponse, storeNotice } = require('./shared');
const config = require('./config.json');

try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch (err) {
  if (err.code !== 'ENOENT') throw err;
}

const PORT = Number(process.env.PORT) || config.port || 3000;
const HOST = process.env.HOST || '127.0.0.1';

fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
const db = new DatabaseSync(path.join(__dirname, 'data', 'wholemart.db'));
db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    address TEXT NOT NULL,
    total_kg INTEGER NOT NULL,
    total INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES orders(id),
    product_id TEXT NOT NULL,
    product_name TEXT NOT NULL,
    pack_kg INTEGER NOT NULL,
    qty INTEGER NOT NULL,
    pack_price INTEGER NOT NULL,
    line_total INTEGER NOT NULL
  );
`);
if (!db.prepare('PRAGMA table_info(orders)').all().some((c) => c.name === 'whatsapp_status')) {
  db.exec("ALTER TABLE orders ADD COLUMN whatsapp_status TEXT NOT NULL DEFAULT 'not set up'");
}

const AUTO_SEND = whatsapp.isConfigured(process.env) && Boolean(WA_NUMBER);

const STATIC = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css'],
  '/logo.svg': ['logo.svg', 'image/svg+xml'],
  '/orders': ['orders.html', 'text/html'],
  '/credits': ['credits.html', 'text/html'],
};
const PHOTOS = new Set(PRODUCTS.map((p) => `/photos/${p.id}.jpg`));

function saveOrder(order) {
  db.exec('BEGIN');
  try {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO orders (created_at, customer_name, phone, address, total_kg, total) VALUES (?, ?, ?, ?, ?, ?)')
      .run(new Date().toISOString(), order.name, order.phone, order.address, order.totalKg, order.total);
    const insert = db.prepare(
      'INSERT INTO order_items (order_id, product_id, product_name, pack_kg, qty, pack_price, line_total) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const i of order.items) insert.run(lastInsertRowid, i.id, i.name, i.kg, i.qty, i.price, i.total);
    db.exec('COMMIT');
    return Number(lastInsertRowid);
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// The order is already saved, so a failed send must not fail the order.
async function notifyStore(id, order) {
  if (!AUTO_SEND) return false;
  let status = 'sent';
  try {
    await whatsapp.sendOrder(process.env, WA_NUMBER, storeNotice(id, order));
  } catch (err) {
    status = 'failed';
    console.error(`${orderNo(id)}: ${err.message}`);
  }
  db.prepare('UPDATE orders SET whatsapp_status = ? WHERE id = ?').run(status, id);
  return status === 'sent';
}

function listOrders() {
  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  return db
    .prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200')
    .all()
    .map((o) => ({ ...o, order_no: orderNo(o.id), items: items.all(o.id) }));
}

// Orders hold customer details, so they are readable only on the server machine.
function isLocal(req) {
  const ip = req.socket.remoteAddress;
  const host = (req.headers.host || '').split(':')[0];
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip) && ['localhost', '127.0.0.1'].includes(host);
}

function send(res, status, body, type = 'application/json') {
  res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8` });
  res.end(type === 'application/json' ? JSON.stringify(body) : body);
}

async function readJson(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw new BadRequest('Expected JSON.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 50_000) throw new BadRequest('Order is too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new BadRequest('Invalid order data.');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost');

    if (req.method === 'GET' && pathname === '/api/catalog') {
      return send(res, 200, catalogResponse());
    }

    if (req.method === 'POST' && pathname === '/api/orders') {
      const order = parseOrder(await readJson(req));
      const id = saveOrder(order);
      const storeNotified = await notifyStore(id, order);
      return send(res, 201, orderResponse(id, order, storeNotified));
    }

    if (req.method === 'GET' && (pathname === '/orders' || pathname === '/api/orders') && !isLocal(req)) {
      return send(res, 403, { error: 'Orders can only be viewed on the store computer.' });
    }
    if (req.method === 'GET' && pathname === '/api/orders') return send(res, 200, listOrders());

    if (req.method === 'GET' && Object.hasOwn(STATIC, pathname)) {
      const [file, type] = STATIC[pathname];
      return send(res, 200, fs.readFileSync(path.join(__dirname, 'public', file)), type);
    }

    if (req.method === 'GET' && PHOTOS.has(pathname)) {
      const file = path.join(__dirname, 'public', pathname);
      if (fs.existsSync(file)) {
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=3600' });
        return res.end(fs.readFileSync(file));
      }
    }

    send(res, 404, { error: 'Not found' });
  } catch (err) {
    if (err instanceof BadRequest) return send(res, 400, { error: err.message });
    console.error(err);
    send(res, 500, { error: 'Something went wrong. Please try again.' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`${config.storeName} running at http://localhost:${PORT}`);
  console.log(`Orders: http://localhost:${PORT}/orders`);
  if (!WA_NUMBER) console.log('Set "whatsappNumber" in config.json (country code + number), then restart.');
  console.log(AUTO_SEND ? 'Orders are sent to the store on WhatsApp automatically.' : 'Automatic WhatsApp is off. See README.md.');
});
