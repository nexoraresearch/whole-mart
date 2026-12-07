const WEIGHTS = [1, 5, 10, 50, 100];
const $ = (id) => document.getElementById(id);
const rupees = (n) => '₹' + n.toLocaleString('en-IN');

let catalog;
let category = 'all';
let query = '';
const chosen = {}; // product id -> selected pack weight
let cart = loadCart(); // [{ id, kg, qty }]

// The signed-in mobile number. It is not verified (that needs an OTP service).
const validPhone = (p) => /^[6-9]\d{9}$/.test(p);
let phone = localStorage.getItem('wm-phone') || '';
if (!validPhone(phone)) phone = '';

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('wm-cart'));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

const productOf = (id) => catalog.products.find((p) => p.id === id);
const packOf = (id, kg) => productOf(id)?.packs.find((p) => p.kg === kg);
const lineOf = (id, kg) => cart.find((l) => l.id === id && l.kg === kg);
const selectedKg = (id) => chosen[id] ?? Number($('allPacks').value);
// To use your own photo, replace public/photos/<product id>.jpg
const photo = (p) => `<img class="photo" src="/photos/${p.id}.jpg" alt="${p.name}">`;

function stepper(id, kg, qty) {
  return `<div class="stepper">
    <button type="button" data-step="-1" data-id="${id}" data-kg="${kg}" aria-label="Decrease quantity">−</button>
    <span>${qty}</span>
    <button type="button" data-step="1" data-id="${id}" data-kg="${kg}" aria-label="Increase quantity">+</button>
  </div>`;
}

function card(p) {
  const kg = selectedKg(p.id);
  const pack = packOf(p.id, kg);
  const line = lineOf(p.id, kg);
  const off = Math.round((1 - pack.price / pack.mrp) * 100);
  return `<article class="card">
    <div class="card-art">${photo(p)}<span>${kg} kg</span></div>
    <h3>${p.name}</h3>
    <p class="per-kg"><b>₹${(pack.price / kg).toFixed(2)}</b> per kg</p>
    <div class="price"><strong>${rupees(pack.price)}</strong><s>${rupees(pack.mrp)}</s><em>${off}% off</em></div>
    <select class="pack" data-pack="${p.id}" aria-label="Pack size for ${p.name}">
      ${WEIGHTS.map((w) => `<option value="${w}" ${w === kg ? 'selected' : ''}>${w} kg pack</option>`).join('')}
    </select>
    ${line ? stepper(p.id, kg, line.qty) : `<button class="add" data-add="${p.id}" aria-label="Add ${p.name} to cart">Add to cart</button>`}
  </article>`;
}

const loaded = new Map(); // photo address -> image already on the page

function renderProducts() {
  const q = query.toLowerCase();
  const price = (p) => packOf(p.id, selectedKg(p.id)).price;
  const [min, max] = $('price').value.split('-');
  const list = catalog.products.filter(
    (p) =>
      (q ? p.name.toLowerCase().includes(q) : category === 'all' || p.category === category) &&
      price(p) >= Number(min || 0) &&
      price(p) <= Number(max || Infinity)
  );
  const sort = $('sort').value;
  if (sort === 'low') list.sort((a, b) => price(a) - price(b));
  if (sort === 'high') list.sort((a, b) => price(b) - price(a));
  if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));

  const found = catalog.categories.find((c) => c.id === category);
  $('heading').textContent = q ? 'Search results' : found?.name ?? 'All Products';
  $('count').textContent = `${list.length} product${list.length === 1 ? '' : 's'}`;
  $('catSelect').value = q ? 'all' : category;
  $('hero').hidden = Boolean(q);
  $('grid').innerHTML = list.length ? list.map(card).join('') : '<p>No products found.</p>';
  // Reuse images so photos do not flicker each time the grid is redrawn.
  for (const img of $('grid').querySelectorAll('.photo')) {
    const src = img.getAttribute('src');
    if (loaded.has(src)) img.replaceWith(loaded.get(src));
    else loaded.set(src, img);
  }
}

// Show a category, optionally in a given pack size.
function show(cat, kg) {
  category = cat;
  query = $('search').value = '';
  $('price').value = '';
  if (kg) {
    $('allPacks').value = kg;
    for (const id in chosen) delete chosen[id];
  }
  renderProducts();
}

function renderCart() {
  const total = cart.reduce((s, l) => s + packOf(l.id, l.kg).price * l.qty, 0);
  const kg = cart.reduce((s, l) => s + l.kg * l.qty, 0);
  $('cartCount').textContent = cart.reduce((s, l) => s + l.qty, 0);
  $('cartTotal').textContent = rupees(total);
  $('checkout').hidden = !cart.length;
  $('summary').innerHTML = `<span>Total weight <b>${kg} kg</b></span><span>Total <b>${rupees(total)}</b></span>`;
  $('cartLines').innerHTML = cart.length
    ? cart
        .map((l) => {
          const p = productOf(l.id);
          const pack = packOf(l.id, l.kg);
          return `<div class="line">
            ${photo(p)}
            <div class="line-info">${p.name} : ${l.kg} kg<small>${rupees(pack.price)} each</small></div>
            ${stepper(l.id, l.kg, l.qty)}
            <b>${rupees(pack.price * l.qty)}</b>
          </div>`;
        })
        .join('')
    : '<p class="empty">Your cart is empty.</p>';
}

function changeQty(id, kg, delta) {
  const line = lineOf(id, kg);
  if (!line) cart.push({ id, kg, qty: 1 });
  else line.qty = Math.min(999, line.qty + delta);
  cart = cart.filter((l) => l.qty > 0);
  localStorage.setItem('wm-cart', JSON.stringify(cart));
  renderProducts();
  renderCart();
}

function openDrawer(open) {
  $('drawer').hidden = $('overlay').hidden = !open;
  if (open) {
    $('drawerTitle').textContent = 'Your cart';
    $('cartView').hidden = false;
    $('doneView').hidden = true;
    $('error').textContent = '';
    renderCart();
  }
}

function renderAccount() {
  $('signInLabel').innerHTML = phone ? `<span class="signed-number">${phone} · </span>Sign out` : 'Sign In';
  $('phone').value = phone;
}

function openSignIn() {
  $('signInPhone').value = $('signInError').textContent = '';
  $('signInDialog').showModal();
}

$('signInBtn').addEventListener('click', () => {
  if (!phone) return openSignIn();
  phone = '';
  localStorage.removeItem('wm-phone');
  $('checkout').reset();
  renderAccount();
});
$('signInCancel').addEventListener('click', () => $('signInDialog').close());
$('signInForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const entered = $('signInPhone').value.trim();
  if (!validPhone(entered)) {
    $('signInError').textContent = 'Enter a 10-digit mobile number.';
    return;
  }
  phone = entered;
  localStorage.setItem('wm-phone', phone);
  renderAccount();
  $('signInDialog').close();
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  if (el.dataset.add) changeQty(el.dataset.add, selectedKg(el.dataset.add), 1);
  if (el.dataset.step) changeQty(el.dataset.id, Number(el.dataset.kg), Number(el.dataset.step));
  const nav = el.dataset.nav;
  if (nav) {
    if (nav === 'offers') show('all', 100);
    else show(nav === 'shop' ? 'all' : nav);
    $('products').scrollIntoView();
  }
});

$('grid').addEventListener('change', (e) => {
  if (!e.target.dataset.pack) return;
  chosen[e.target.dataset.pack] = Number(e.target.value);
  renderProducts();
});
$('sort').addEventListener('change', renderProducts);
$('price').addEventListener('change', renderProducts);
$('catSelect').addEventListener('change', (e) => show(e.target.value));
$('allPacks').addEventListener('change', () => {
  for (const id in chosen) delete chosen[id];
  renderProducts();
});
$('search').addEventListener('input', (e) => {
  query = e.target.value.trim();
  renderProducts();
});
$('searchForm').addEventListener('submit', (e) => e.preventDefault());
$('openCart').addEventListener('click', () => openDrawer(true));
$('closeCart').addEventListener('click', () => openDrawer(false));
$('overlay').addEventListener('click', () => openDrawer(false));
// Escape closes the sign-in dialog first, leaving the cart open.
document.addEventListener('keydown', (e) => e.key === 'Escape' && !$('signInDialog').open && openDrawer(false));

$('checkout').addEventListener('submit', async (e) => {
  e.preventDefault();
  const button = $('placeOrder');
  const form = new FormData(e.target);
  const entered = form.get('phone').trim();
  if (!validPhone(entered)) {
    $('error').textContent = 'Enter a 10-digit mobile number.';
    return;
  }
  button.disabled = true;
  $('error').textContent = '';
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(form), items: cart }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    // Remember the number for the next order.
    phone = entered;
    localStorage.setItem('wm-phone', phone);
    renderAccount();

    cart = [];
    localStorage.removeItem('wm-cart');
    renderProducts();
    renderCart();
    $('doneNo').textContent = data.orderNo;
    $('doneTotal').textContent = rupees(data.total);
    $('waSend').href = data.whatsappUrl;
    $('waMine').href = data.customerWhatsappUrl;
    $('waMine').textContent = `SEND TO MY WHATSAPP (+91 ${phone})`;
    $('doneMsg').textContent = data.storeNotified
      ? 'The store has been sent your order on WhatsApp.'
      : 'Send the order list on WhatsApp.';
    $('waSend').hidden = data.storeNotified;
    $('waWarn').hidden = catalog.whatsappConfigured;
    $('drawerTitle').textContent = 'Order placed';
    $('cartView').hidden = true;
    $('doneView').hidden = false;
  } catch (err) {
    $('error').textContent = err instanceof TypeError ? 'Could not reach the store. Please try again.' : err.message;
  } finally {
    button.disabled = false;
  }
});

(async () => {
  catalog = await (await fetch('/api/catalog')).json();
  $('allPacks').innerHTML = WEIGHTS.map((w) => `<option value="${w}" ${w === 5 ? 'selected' : ''}>${w} kg</option>`).join('');
  $('waFloat').href = $('contactLink').href = catalog.enquiryUrl;
  // The store number comes from config.json.
  if (catalog.storeNumber) {
    $('phoneLink').href = `tel:+${catalog.storeNumber}`;
    $('phoneLink').textContent = '+' + catalog.storeNumber.replace(/^(91)(\d{5})(\d{5})$/, '$1 $2 $3');
  }
  $('catSelect').innerHTML = [{ id: 'all', name: 'All Categories' }, ...catalog.categories]
    .map((c) => `<option value="${c.id}">${c.name}</option>`)
    .join('');
  cart = cart.filter((l) => packOf(l.id, l.kg) && l.qty > 0);
  renderProducts();
  renderCart();
  renderAccount();
})();
