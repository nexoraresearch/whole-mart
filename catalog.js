// Sample catalogue. Prices are illustrative, in rupees per kg for a 1 kg pack.
const WEIGHTS = [1, 5, 10, 50, 100];

// Bigger packs are cheaper per kg.
const BULK_DISCOUNT = { 1: 0, 5: 0.03, 10: 0.05, 50: 0.09, 100: 0.12 };

const CATEGORIES = [
  { id: 'rice', name: 'Rice & Rice Products' },
  { id: 'flour', name: 'Atta & Flours' },
  { id: 'dals', name: 'Dals & Pulses' },
  { id: 'sugar', name: 'Sugar & Salt' },
];

// [id, category, name, price per kg, MRP per kg, illustration colour]
const ITEMS = [
  ['sona-masoori', 'rice', 'Sona Masoori Rice', 58, 68, '#2e7d4f'],
  ['basmati', 'rice', 'Basmati Rice', 110, 135, '#8a3b2e'],
  ['kolam', 'rice', 'Kolam Rice', 66, 78, '#1f6f8b'],
  ['idli-rice', 'rice', 'Idli Rice', 46, 55, '#6b5b95'],
  ['brown-rice', 'rice', 'Brown Rice', 84, 98, '#7a5230'],
  ['poha', 'rice', 'Poha (Flattened Rice)', 62, 74, '#b7791f'],
  ['wheat-atta', 'flour', 'Whole Wheat Atta', 42, 50, '#a0661f'],
  ['besan', 'flour', 'Besan (Gram Flour)', 96, 115, '#b08900'],
  ['toor-dal', 'dals', 'Toor Dal', 145, 170, '#c26a12'],
  ['moong-dal', 'dals', 'Moong Dal', 125, 148, '#5d7f26'],
  ['sugar', 'sugar', 'Sugar', 45, 50, '#3b6ea5'],
  ['salt', 'sugar', 'Iodised Salt', 22, 26, '#52606d'],
];

const PRODUCTS = ITEMS.map(([id, category, name, rate, mrpRate, color]) => ({
  id,
  category,
  name,
  color,
  packs: WEIGHTS.map((kg) => ({
    kg,
    price: Math.round(rate * kg * (1 - BULK_DISCOUNT[kg])),
    mrp: mrpRate * kg,
  })),
}));

module.exports = { CATEGORIES, PRODUCTS };
