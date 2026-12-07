// Sends each order to the store through Meta's WhatsApp Cloud API.
// `env` holds the credentials: process.env locally, secrets on Cloudflare.
// Without them nothing is sent.
const isConfigured = (env) => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

// Template values must be a single line, and the whole message has a length limit.
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

function itemList(lines, limit = 600) {
  let text = '';
  for (let i = 0; i < lines.length; i++) {
    const next = (text && text + ' | ') + lines[i];
    if (next.length > limit) return `${text} | and ${lines.length - i} more (see orders page)`;
    text = next;
  }
  return text;
}

// values fill {{1}}..{{5}} in the approved template.
async function sendOrder(env, to, { orderNo, customer, lines, total, address }) {
  const apiUrl = env.WHATSAPP_API_URL || 'https://graph.facebook.com/v26.0';
  const values = [orderNo, customer, itemList(lines), total, address];
  const res = await fetch(`${apiUrl}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: env.WHATSAPP_TEMPLATE || 'new_order',
        language: { code: env.WHATSAPP_TEMPLATE_LANG || 'en' },
        components: [{ type: 'body', parameters: values.map((v) => ({ type: 'text', text: oneLine(v) })) }],
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(`WhatsApp API ${res.status}: ${error?.message || res.statusText}`);
  }
}

module.exports = { isConfigured, sendOrder };
