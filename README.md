# Rafid Imran Mahaddi — Interactive 3D Room Portfolio

An original interactive 3D room portfolio inspired by immersive room-style portfolios, built for **Rafid Imran Mahaddi**. It uses Three.js for the 3D scene and plain HTML/CSS/JS for the UI overlays, with a separate admin page for editing content.

## What’s in it

- **3D room scene** — desk, monitor, window/city glow, shelf, lights, and decorative accents built with Three.js primitives.
- **Interactive markers + menu** — open Projects, Experience, About, and Contact panels.
- **Loading/enter screen** — “Loading the room” intro with Enter / Simple version.
- **Editable content** — projects, experience, about, contact links, section labels, marker labels/positions/colors, theme colors, and scene settings.
- **Admin page** — `admin.html` with email/password sign-in, dashboard, editors, uploads, import/export, and reset.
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

Open `admin.html` in a separate tab/page. On first use, create a local admin email and password. Then you can:

- edit all public text, links, section labels, and contact links;
- add, edit, reorder, and delete projects, experience entries, markers, and contact links;
- upload files and insert images into project cards;
- change the room palette, bloom, fog, camera rotation, and dust count;
- export/import a JSON backup and reset content.

**Important:** the admin is currently in **local demo mode**. Login, content, and uploads are stored in that browser only. It is not a secure shared backend. A real Supabase-backed login/database/storage connection is the next step.

## Customize in code

- `content.js` — default content and local storage adapter.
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
- The local demo admin uses browser storage. Do not use a real password you use elsewhere.
- For a production multi-device admin, connect Supabase Auth, Postgres, and Storage.
