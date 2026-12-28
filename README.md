# AO Cleaning Company website

A rebuild of https://www.aocleaningco.com/ (December 2026) in [Astro](https://astro.build), with online prices, booking and an owner's area. It runs on Cloudflare Workers, with a Cloudflare D1 database.

```sh
npm install
cp .dev.vars.example .dev.vars   # local owner password
npm run dev                      # http://localhost:4321, owner pages at /admin
npm test && npm run check
npm run build
```

## Showcase copy

The site is a concept for now, not the live site. A copy that looks finished is published at https://kwkoch.github.io/ao-cleaning-website/ by `.github/workflows/demo.yml` after every merge to `main`. It is marked `noindex`.

GitHub Pages can't run server code, so the copy runs the real server code inside the visitor's browser (a service worker, with SQLite as the database). Booking, the forms and the owner pages (`/admin`, no password) all work on made-up customers. Nothing is sent, and what a visitor types is saved only in their own browser. So the last step of each form asks people to call or email. `/demo-reset` puts the made-up data back.

```sh
npm run demo                               # into demo-dist/, for the address above
npm run demo -- https://example.com/path   # for another address
```

- `demo/build.ts`: turns the normal build into the demo. `demo/page.ts` fixes links and adds `noindex`.
- `demo/worker.ts`: answers bookings, forms and owner pages. `demo/sample.ts` holds the made-up data.
- `demo/workers.ts`, `demo/database.ts`: stand in for Cloudflare's database and file store.

`src/data/showcase.ts` is the switch: it hides the draft notes and changes the last step of each form. The normal build leaves it off.

## Prices and calendar

**The prices are placeholders until the owner confirms them.** The hourly rate and speeds come from the growth plan's assumptions, the extras are a guess at the time each takes, and the deep clean and per-square-foot rates were set from other companies' prices in December 2026. The owner changes prices, hours, days off and towns at `/admin/settings`. Customers never see the rough figure these give: it is only for the owner.

- `src/lib/booking/settings.ts`: the starting values.
- `src/lib/booking/services.ts`: what each service asks, first about the job and then for the visit. A service without visit questions isn't booked online.
- `src/lib/booking/pricing.ts`: size and level of clean to our own rough figure, and to the time a visit needs.
- `src/lib/booking/estimates.ts`: estimate requests, their photos and the estimator's final price.
- `src/lib/booking/schedule.ts`, `store.ts`: free times and saving bookings. A time is checked and taken in one database statement, so it can't be booked twice.
- `src/lib/booking/notify.ts`: every email about a booking.

How a customer gets a price:

1. `/book` (or `/book/<service>`), which also slides open over any page from the "Get an estimate" button (`EstimatePanel.astro`): service, size, level of clean, optional photos, a name and an email or phone. It only collects details and shows no price.
2. The request lands in `/admin/estimates` with its photos, and the owner gets an email. The owner sees a rough figure there and sets the price. Customers who left an email get it by email; for a phone number the page opens a ready-written text message.
3. `/estimate/<token>`: the customer's own page. Homes go straight on to picking a time (a walkthrough for very big ones). Commercial and construction jobs end here. The price shows once the owner has set it.

The browser shrinks photos to 1,600 px JPEGs, which also removes their location. They are stored privately and deleted with the request after 180 days.

Homes, move-outs and listings are priced from size and level. Construction and commercial get a range. A home too big for one day books a walkthrough. A repeat clean can start with a deep clean and go on at the standard price. Repeat visits are added once the owner approves the first one.

## Hiring

- **Jobs:** `src/data/jobs.ts` holds each job's pay, hours, towns and duties. They are placeholders until the owner agrees them. Then set `confirmed: true`, which removes the draft note, lets search engines list the page and adds Google's job markup. Set `open: false` to take a job down.
- **Applications:** the form on `/careers/<job>` posts to `/api/applications`. It needs an available-by date and two references, saves the answers, stores the optional résumé privately, and emails the owner and the applicant.
- **Applicant board:** `/admin/hiring`, behind the owner sign-in.
- Don't add questions about age, birth or school dates, criminal history or past pay. Oregon [limits when employers can ask](https://oregon.gov/boli/workers/Pages/hiring-discrimination.aspx).

## Shared pieces

- `src/middleware.ts`: only the signed-in owner gets anything under `/admin`.
- `src/lib/server/`: sign-in, email (Resend), private files, form limits and the hourly job (reminders, repeat visits, clearing old records).
- `migrations/`: database changes. The site applies new files itself when it starts.
- `src/pages/`: Home, Services, About and Contact keep the original addresses or redirect to the new ones.

## Logo

The company stamp is drawn at three levels of detail so it stays readable:

- `src/assets/logo/stamp.svg`: the full stamp, for 100 px and up. Used in the footer; `public/logo.png` is the copy search engines read.
- `src/assets/logo/stamp-small.svg`: ring and letters only, for 40 to 100 px. Used in the headers.
- `public/favicon.svg` and `.png`, `public/apple-touch-icon.png`: thicker white letters on dark, for browser tabs and phone home screens.

## Going live

1. `npm run deploy` with a Cloudflare account. It creates the database and file store.
2. Set two secrets: `OWNER_PASSWORD` (long and random) and `RESEND_API_KEY`. Without the second, bookings still work but no email is sent.
3. In `cloudflare.config.ts`, set `SITE_URL` to the address in use (reminder emails link to it), and `EMAIL_FROM` to an address on a domain verified in Resend.
4. Clear any test bookings before pointing the real domain here.
