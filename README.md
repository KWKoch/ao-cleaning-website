# AO Cleaning Company website

A rebuild of https://www.aocleaningco.com/ (December 2026) in [Astro](https://astro.build), with online prices, booking and an owner's area. It runs on Cloudflare Workers, with a Cloudflare D1 database.

```sh
npm install
cp .dev.vars.example .dev.vars   # local owner password
npm run dev                      # http://localhost:4321, owner pages at /admin
npm test && npm run check
npm run build
```

## Prices and calendar

**The prices are placeholders until the owner confirms them.** They come from the growth plan's assumptions; the prices for extras are a guess at the time each takes. The owner changes prices, hours, days off and towns at `/admin/settings`. The site says "Sample prices" until she ticks "These are my real prices" there.

- `src/lib/booking/settings.ts`: the starting values.
- `src/lib/booking/services.ts`: what each service asks the customer.
- `src/lib/booking/pricing.ts`: size or hours to price. The page and the server both use it.
- `src/lib/booking/schedule.ts`, `store.ts`: free times and saving bookings. A time is checked and taken in one database statement, so it can't be booked twice.
- `src/lib/booking/notify.ts`: every email about a booking.

House cleaning, move-outs and listing cleans are booked at a fixed price. Construction and commercial show a range and book a walkthrough, and so does any job too long for one day. Repeat visits are added once the owner approves the first one.

## Shared pieces

- `src/middleware.ts`: only the signed-in owner gets anything under `/admin`.
- `src/lib/server/`: sign-in, email (Resend), private files, form limits and the hourly job (reminders, repeat visits, clearing old records).
- `migrations/`: database changes. The site applies new files itself when it starts.
- `src/pages/`: Home, Services, About and Contact keep the original addresses or redirect to the new ones.

## Going live

1. `npm run deploy` with a Cloudflare account. It creates the database and file store.
2. Set two secrets: `OWNER_PASSWORD` (long and random) and `RESEND_API_KEY`. Without the second, bookings still work but no email is sent.
3. In `cloudflare.config.ts`, set `SITE_URL` to the address in use (reminder emails link to it), and `EMAIL_FROM` to an address on a domain verified in Resend.
4. Clear any test bookings before pointing the real domain here.
