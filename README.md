# Rafid Imran Mahaddi — Interactive 3D Room Portfolio

An original interactive 3D room portfolio inspired by immersive room-style portfolios, built for **Rafid Imran Mahaddi**. It uses Three.js for the 3D scene and plain HTML/CSS/JS for the UI overlays, with a separate admin page for editing content.

## What’s in it

- **3D room scene** — desk, monitor, window/city glow, shelf, lights, and decorative accents built with Three.js primitives.
- **Interactive markers + menu** — open Projects, Experience, About, and Contact panels.
- **Loading/enter screen** — “Loading the room” intro with Enter / Simple version.
- **Editable content** — projects, experience, about, contact links, section labels, marker labels/positions/colors, theme colors, and scene settings.
- **Admin page** — `admin.html` with email/password sign-in, dashboards, editors, uploads, import/export, and reset.
- **Two modes** — local demo mode or shared Supabase mode.
- **Sound effects only** — no background music; SFX toggle in the HUD.
- **Responsive fallback** — simple flat version for non-WebGL or “Simple version”.
- **Static deploy** — no build step; GitHub Actions workflow deploys to GitHub Pages.

## Personal details

- Name: Rafid Imran Mahaddi
- Email: rafidimranmahaddi@gmail.com
- Facebook: https://www.facebook.com/profile.php?id=61583273601719

## Run locally

```powershell
npx serve . -l 4173
# Public site:  http://127.0.0.1:4173/
# Admin page:   http://127.0.0.1:4173/admin.html
```

## Admin panel

Open `admin.html` in a separate tab/page.

### Local demo mode

Create a local admin email/password on first use. Content and uploads stay in that browser only.

### Supabase mode

1. Create a Supabase project.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.
3. In Supabase Auth, add your admin user with email `rafidimranmahaddi@gmail.com` and a password. The schema already allowlists that email.
4. In the admin page, open **Data & backend**, choose **Supabase**, paste the Project URL and publishable key (`sb_publishable_...`), then save and reload.
5. Sign in with that Supabase email/password.

Then the public site reads content from Supabase and the admin writes to the same shared database. Uploads go to Supabase Storage.

See `ADMIN_GUIDE.md` for a full walkthrough.

## Files

- `site-config.js` — deployed public Supabase URL/publishable key (safe to commit).
- `content.js` — default content and local storage adapter.
- `backend.js` — Supabase adapter (Auth, Postgres, Storage).
- `supabase/schema.sql` — tables, policies, storage bucket, and admin allowlist.
- `admin.html` / `admin.css` / `admin.js` — separate admin page and UI.
- `index.html` — public page structure.
- `styles.css` — public palette, HUD/panel styling, responsive behavior.
- `main.js` — Three.js scene, lights, objects, markers, camera, interactions.

## Deploy

Push to `main`; `.github/workflows/deploy.yml` deploys to GitHub Pages.

- Public site: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/
- Admin page: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/admin.html

## Notes

- This is an **original implementation inspired by** the reference style, not a copy of any site’s code/assets.
- 3D assets are procedural primitives (no external model files required).
- Never paste a Supabase secret or `service_role` key into the admin page. Only the public publishable (or legacy anon) key belongs there.
- Row Level Security in `supabase/schema.sql` allows public reads and admin-only writes.
