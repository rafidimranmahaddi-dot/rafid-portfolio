# Rafid Imran Mahaddi — Portfolio

An original, static portfolio site built in a minimal editorial style. It uses
only HTML, CSS, and vanilla JavaScript — no build step and no framework.

## Stack

- Static HTML/CSS/JS
- Google Fonts: Instrument Serif, Inter, DM Mono
- Canvas-generated hero flow field
- Scroll reveals, magnetic buttons, custom cursor, marquee
- Responsive down to small phones
- Respects `prefers-reduced-motion`

## Structure

```text
.
├── index.html
├── 404.html
├── styles.css
├── main.js
├── assets/
│   └── favicon.svg
├── .github/workflows/deploy.yml
└── .nojekyll
```

## Preview locally

From this folder:

```powershell
npx serve .
```

Or with Python:

```powershell
python -m http.server 4173
```

Then open `http://localhost:4173`.

## Customize

### Name, email, Facebook

- `index.html` — wordmark, hero title, contact email, Facebook link, footer
- `index.html` — `<meta>` title/description and Open Graph tags

### Projects

Replace the four `<article class="project">` blocks in `index.html`.
Each card has a `data-tone` attribute (`shell`, `olive`, `nude`, `ink`) that
controls its generated gradient artwork. Swap in real images later by replacing
`.project-visual` content with an `<img>` or `<video>`.

### Colors

Edit the tokens at the top of `styles.css`:

```css
:root {
  --bg: #dfdfe3;      /* Pewter */
  --shell: #f1a17e;   /* Scallop Seashell */
  --olive: #a3aa5a;   /* Olive Green */
  --nude: #e7b46a;    /* Nude */
  --ink: #121211;
  --paper: #f2f0ea;
}
```

### About / services

Edit the `#about` section in `index.html`. The portrait is a CSS placeholder —
replace `.portrait-frame` with your own image when ready.

## Deploy to GitHub Pages

1. Create a new GitHub repository, for example `rafid-portfolio`.
2. From this folder:

   ```powershell
   git init
   git add .
   git commit -m "Initial portfolio"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPO.git
   git push -u origin main
   ```

3. In the repository: **Settings → Pages → Build and deployment → Source**,
   choose **GitHub Actions**.
4. The included workflow deploys on every push to `main`.
5. Your site will be at `https://rafidimranmahaddi-dot.github.io/rafid-portfolio/`.

If you use a custom domain, add a `CNAME` file containing the domain and update
the Open Graph URL in `index.html`.

## Notes

- The contact form is intentionally absent: GitHub Pages cannot process forms.
  The email link and copy button are the contact actions for now.
- All visuals are generated with CSS/canvas. No third-party images, videos, or
  commercial fonts are bundled.
- The code is original and can be reused for this portfolio.
