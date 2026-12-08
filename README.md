# Whole Mart

Wholesale grocery store: catalogue, cart, WhatsApp ordering and an order database.

## Run

Needs Node.js 22.13 or newer. The local version needs nothing installed.

```powershell
npm start
```

- Store: http://localhost:3000
- Orders (this computer only): http://localhost:3000/orders

## Cloudflare

The online store is at https://nexoraresearch.whole-mart.workers.dev. It runs from `worker.js`
(Cloudflare Workers), with orders in a D1 database.

```powershell
npm run cf:deploy
```

The online orders page (`/orders`) asks for a password: enter any user name. Set or change it with
`npx wrangler secret put ADMIN_PASSWORD`. WhatsApp credentials for automatic sending are added
the same way (`WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).

To try the Cloudflare version on this computer, put `ADMIN_PASSWORD=...` in `.dev.vars`,
run `npx wrangler d1 migrations apply DB --local`, then `npm run cf:dev`.

## WhatsApp number

Orders go to the seller's number, `whatsappNumber` in `config.json` (country code and no `+` or
spaces), then restart or deploy again. It is shown on the store page.

Customers are not asked for a mobile number. An order is saved to the database first. With
automatic sending set up (below), the seller gets it on WhatsApp with no tap. Otherwise, or if
sending fails, the customer taps **Send order on WhatsApp** and presses Send, and the seller sees
their number on that message. An order that is saved but never sent has no phone number.

## Automatic sending to the store

Uses Meta's WhatsApp Cloud API.

1. At https://developers.facebook.com, create an app and add WhatsApp to it.
2. The sender must be a different number from the store's. To try it out, use Meta's test
   number and add the store number as an allowed recipient.
3. In WhatsApp Manager, create a **Utility** template named `new_order`, language **English**
   (`en`), with this body, and wait for approval:

   ```
   New order {{1}} from {{2}}.
   Items: {{3}}
   Total: {{4}}
   Deliver to: {{5}}
   Please confirm with the customer.
   ```

4. Copy `.env.example` to `.env` and fill in the access token and **Phone number ID**.
   The token shown on the setup page is temporary; create a permanent system user token
   for real use.
5. Restart. The server prints that orders are sent automatically.

The orders page shows `sent`, `failed` or `not set up` for each order. `sent` means WhatsApp
accepted the message, not that it was delivered. Meta may charge per message.

## Where things are

| File | Contents |
| --- | --- |
| `catalog.js` | Categories, items, prices, bulk discounts |
| `server.js` | Web server, order checks, database |
| `public/` | Store page, cart, orders page |
| `public/photos/` | Product photos, named by product id. Sources and licences are in `PHOTO-SOURCES.md` |
| `data/wholemart.db` | SQLite database (`orders`, `order_items`) |

Sample items and prices only.
