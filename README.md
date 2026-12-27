# AO Cleaning Company website

A copy of https://www.aocleaningco.com/ (December 2026), rebuilt from Squarespace as a static [Astro](https://astro.build) site.

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # static files in dist/
```

- `src/pages/`: Home, Services (`/services-content`), About and Contact, at the same addresses as the original. `/home` redirects to `/`.
- `src/data/site.ts`: phone, email, menu and the home page service list.
- `src/styles/global.css`: type sizes, colours and the page grid.
- `src/assets/`: the photos used on the original site.

## Different from the original

- **Contact form:** Squarespace's form service did not come with the copy. Sending opens the visitor's email app with the message filled in, addressed to the company. Replace this with a real form service before launch.
- The empty Squarespace cart page and the reCAPTCHA badge are left out.
