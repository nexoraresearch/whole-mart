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

Set `whatsappNumber` in `config.json` with the country code and no `+` or spaces
(`91` followed by the 10-digit number), then restart.
`910000000000` is a dummy placeholder: nothing sent to it reaches anyone.

Customers enter their mobile number with the order, or beforehand with **Sign In**. The number
is not verified; that needs an OTP service.

An order is saved to the database first. With automatic sending set up (below), the store
gets it on WhatsApp with no tap. Otherwise, or if sending fails, the customer sees
**Also send to the store**, which opens WhatsApp with the list filled in.
**Send to my WhatsApp** (the signed-in number) always needs the customer to press Send.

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

Sample items and prices only. Customer mobile numbers are not verified.
