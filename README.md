# Rafid Imran Mahaddi — Interactive 3D Room Portfolio

An original interactive 3D room portfolio inspired by immersive room-style portfolios, built for **Rafid Imran Mahaddi**. It uses Three.js for the 3D scene and plain HTML/CSS/JS for the UI overlays.

## What’s in it

- **3D room scene** — desk, monitor, window/city glow, shelf, lights, and decorative accents built with Three.js primitives.
- **Interactive markers + menu** — open Projects, Experience, About, and Contact panels.
- **Loading/enter screen** — “Loading the room” intro with Enter room / View simple version.
- **Overlay panels** — editable placeholder content for Rafid’s projects, experience, about, and contact.
- **Responsive fallback** — simple flat version for non-WebGL or “View simple version”.
- **Static deploy** — no build step; GitHub Actions workflow deploys to GitHub Pages.

## Personal details

- Name: Rafid Imran Mahaddi
- Email: rafidimranmahaddi@gmail.com
- Facebook: https://www.facebook.com/profile.php?id=61583273601719

## Run locally

```powershell
npx serve . -l 4173
# then open http://127.0.0.1:4173/
```

## Customize

- `index.html` — panel content, text, links, section copy.
- `styles.css` — palette, HUD/panel styling, responsive behavior.
- `main.js` — Three.js scene, lights, objects, markers, camera, interactions.

## Deploy

Push to `main`; `.github/workflows/deploy.yml` deploys to GitHub Pages.

Live URL (current repo): https://rafidimranmahaddi-dot.github.io/rafid-portfolio/

## Notes

- This is an **original implementation inspired by** the reference style, not a copy of any site’s code/assets.
- 3D assets are procedural primitives (no external model files required).
- For best visual quality, add custom GLB models, baked textures, and postprocessing later.
