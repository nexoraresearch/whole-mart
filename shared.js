// Order rules used by both the local server (server.js) and Cloudflare (worker.js).
const { CATEGORIES, PRODUCTS } = require('./catalog');
const config = require('./config.json');

const WA_NUMBER = String(config.whatsappNumber || '').replace(/\D/g, '');

const rupees = (n) => '₹' + n.toLocaleString('en-IN');
const orderNo = (id) => 'WM-' + String(id).padStart(5, '0');

class BadRequest extends Error {}

// Prices always come from the catalogue, never from the browser.
function parseOrder(body) {
  const name = String(body?.name ?? '').trim().replace(/\s+/g, ' ');
  const phone = String(body?.phone ?? '').replace(/\D/g, '');
  const address = String(body?.address ?? '').trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 80) throw new BadRequest('Enter your name or shop name.');
  if (!/^[6-9]\d{9}$/.test(phone)) throw new BadRequest('Enter a 10-digit mobile number.');
  if (address.length < 5 || address.length > 300) throw new BadRequest('Enter a delivery address.');
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) {
    throw new BadRequest('Your cart is empty.');
  }

  const items = body.items.map((line) => {
    const product = PRODUCTS.find((p) => p.id === line?.id);
    const pack = product?.packs.find((p) => p.kg === line.kg);
    const qty = line?.qty;
    if (!pack || !Number.isInteger(qty) || qty < 1 || qty > 999) {
      throw new BadRequest('An item in your cart is no longer valid. Remove it and try again.');
    }
    return { id: product.id, name: product.name, kg: pack.kg, qty, price: pack.price, total: pack.price * qty };
  });

  return {
    name,
    phone,
    address,
    items,
    total: items.reduce((sum, i) => sum + i.total, 0),
    totalKg: items.reduce((sum, i) => sum + i.kg * i.qty, 0),
  };
}

function whatsappMessage(id, order) {
  return [
    `*Order ${orderNo(id)}* - ${config.storeName}`,
    '',
    ...order.items.map((i, n) => `${n + 1}. ${i.name} - ${i.kg} kg x ${i.qty} = ${rupees(i.total)}`),
    '',
    `Total weight: ${order.totalKg} kg`,
    `*Total: ${rupees(order.total)}*`,
    '',
    `Name: ${order.name}`,
    `Phone: ${order.phone}`,
    `Address: ${order.address}`,
  ].join('\n');
}

// Defaults to the store. With no number configured, WhatsApp asks the sender to pick a chat.
const whatsappUrl = (text, number = WA_NUMBER) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

const catalogResponse = () => ({
  categories: CATEGORIES,
  products: PRODUCTS,
  whatsappConfigured: Boolean(WA_NUMBER),
  storeNumber: WA_NUMBER,
  enquiryUrl: whatsappUrl(`Hello ${config.storeName}, I have a wholesale enquiry.`),
});

const orderResponse = (id, order, storeNotified) => ({
  storeNotified,
  orderNo: orderNo(id),
  total: order.total,
  whatsappUrl: whatsappUrl(whatsappMessage(id, order)),
  customerWhatsappUrl: whatsappUrl(whatsappMessage(id, order), '91' + order.phone),
});

// Values for the automatic WhatsApp template.
const storeNotice = (id, order) => ({
  orderNo: orderNo(id),
  customer: `${order.name} (${order.phone})`,
  lines: order.items.map((i) => `${i.name} ${i.kg} kg x ${i.qty}`),
  total: `${rupees(order.total)} for ${order.totalKg} kg`,
  address: order.address,
});

module.exports = { WA_NUMBER, BadRequest, orderNo, parseOrder, catalogResponse, orderResponse, storeNotice };
