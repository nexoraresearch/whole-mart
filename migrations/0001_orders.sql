CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  total_kg INTEGER NOT NULL,
  total INTEGER NOT NULL,
  whatsapp_status TEXT NOT NULL DEFAULT 'not set up'
);

CREATE TABLE order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  pack_kg INTEGER NOT NULL,
  qty INTEGER NOT NULL,
  pack_price INTEGER NOT NULL,
  line_total INTEGER NOT NULL
);

CREATE INDEX order_items_order ON order_items(order_id);
