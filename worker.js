// The store on Cloudflare: Workers for the API, D1 for orders, static assets for the pages.
import shared from './shared.js';
import whatsapp from './whatsapp.js';

const { WA_NUMBER, BadRequest, orderNo, parseOrder, catalogResponse, orderResponse, storeNotice } = shared;

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const visitor = (request) => request.headers.get('CF-Connecting-IP') || 'unknown';

// Allows 10 of each action per visitor per minute. Visitor addresses are stored only as hashes.
async function allowed(db, action, request) {
  const minute = Math.floor(Date.now() / 60_000);
  const hash = new Uint8Array(await digest(visitor(request)));
  const key = action + ':' + Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('');
  const [, counted] = await db.batch([
    db.prepare('DELETE FROM rate_limits WHERE minute < ?').bind(minute),
    db
      .prepare(
        `INSERT INTO rate_limits (key, minute, count) VALUES (?, ?, 1)
         ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count`
      )
      .bind(key, minute),
  ]);
  return counted.results[0].count <= 10;
}

async function saveOrder(db, order) {
  // A batch is one transaction, so MAX(id) is the order inserted just above.
  const items = db.prepare(
    `INSERT INTO order_items (order_id, product_id, product_name, pack_kg, qty, pack_price, line_total)
     VALUES ((SELECT MAX(id) FROM orders), ?, ?, ?, ?, ?, ?)`
  );
  const [inserted] = await db.batch([
    db
      .prepare('INSERT INTO orders (created_at, customer_name, phone, address, total_kg, total) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(new Date().toISOString(), order.name, order.phone, order.address, order.totalKg, order.total),
    ...order.items.map((i) => items.bind(i.id, i.name, i.kg, i.qty, i.price, i.total)),
  ]);
  return inserted.meta.last_row_id;
}

// The order is already saved, so a failed send must not fail the order.
async function notifyStore(env, id, order) {
  if (!whatsapp.isConfigured(env) || !WA_NUMBER) return false;
  let status = 'sent';
  try {
    await whatsapp.sendOrder(env, WA_NUMBER, storeNotice(id, order));
  } catch (err) {
    status = 'failed';
    console.error(`${orderNo(id)}: ${err.message}`);
  }
  await env.DB.prepare('UPDATE orders SET whatsapp_status = ? WHERE id = ?').bind(status, id).run();
  return status === 'sent';
}

async function listOrders(db) {
  const [orders, items] = await db.batch([
    db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200'),
    db.prepare('SELECT * FROM order_items WHERE order_id IN (SELECT id FROM orders ORDER BY id DESC LIMIT 200)'),
  ]);
  return orders.results.map((o) => ({
    ...o,
    order_no: orderNo(o.id),
    items: items.results.filter((i) => i.order_id === o.id),
  }));
}

const digest = (text) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));

// Orders hold customer details: ask for the admin password (any user name).
// Returns a response to send back when access is refused, otherwise null.
async function refuseAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return json({ error: 'Set the ADMIN_PASSWORD secret to view orders.' }, 403);
  const ask = () =>
    new Response('Password required.', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="Whole Mart orders", charset="UTF-8"' },
    });

  const [scheme, encoded] = (request.headers.get('Authorization') || '').split(' ');
  if (scheme !== 'Basic' || !encoded) return ask();
  let password;
  try {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const text = new TextDecoder().decode(bytes);
    password = text.slice(text.indexOf(':') + 1);
  } catch {
    return ask();
  }
  if (crypto.subtle.timingSafeEqual(await digest(password), await digest(env.ADMIN_PASSWORD))) return null;
  // Slow down password guessing.
  return (await allowed(env.DB, 'admin', request)) ? ask() : json({ error: 'Too many attempts. Wait a minute.' }, 429);
}

async function placeOrder(request, env) {
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) throw new BadRequest('Expected JSON.');
  if (!(await allowed(env.DB, 'order', request))) return json({ error: 'Too many orders at once. Please wait a minute.' }, 429);

  const text = await request.text();
  if (text.length > 50_000) throw new BadRequest('Order is too large.');
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    throw new BadRequest('Invalid order data.');
  }
  const order = parseOrder(body);
  const id = await saveOrder(env.DB, order);
  return json(orderResponse(id, order, await notifyStore(env, id, order)), 201);
}

export default {
  async fetch(request, env) {
    try {
      const { pathname } = new URL(request.url);

      if (pathname === '/api/catalog' && request.method === 'GET') return json(catalogResponse());
      if (pathname === '/api/orders' && request.method === 'POST') return await placeOrder(request, env);

      if (pathname === '/api/orders' || /^\/orders(\.html)?\/?$/i.test(pathname)) {
        const refused = await refuseAdmin(request, env);
        if (refused) return refused;
        if (pathname === '/api/orders') return json(await listOrders(env.DB));
      }
      if (pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);

      return env.ASSETS.fetch(request);
    } catch (err) {
      if (err instanceof BadRequest) return json({ error: err.message }, 400);
      console.error(err);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  },
};
