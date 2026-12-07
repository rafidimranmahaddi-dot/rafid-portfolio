# Admin panel guide

The admin panel is a separate page: `admin.html`.

## Live URLs

- Public site: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/
- Admin: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/admin.html

Choose one of two modes in **Data & backend**:

1. **Local demo** — quick preview, one browser only.
2. **Supabase** — real shared login, database, and uploads.

---

## Local demo mode

1. Open `admin.html`.
2. Choose **First time? Create local admin**.
3. Enter an email and password (at least 6 characters).
4. Click **Create admin**.

Edits, uploads, and login stay in that browser. Do not use a password from a real account.

---

## Supabase mode

### 1. Create the database

In your Supabase project, open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it.

This creates:

- `public.portfolio_content` — one JSON document with all editable site content
- `public.portfolio_media` — uploaded file metadata
- `public.admin_allowlist` — emails allowed to edit (already includes `rafidimranmahaddi@gmail.com`)
- `portfolio-media` Storage bucket
- Row Level Security policies: public read, admin-only write

### 2. Create the admin user

In Supabase Dashboard → **Authentication → Users**, add a user with email `rafidimranmahaddi@gmail.com` and a password you'll remember.

The allowlist entry is created automatically by the SQL script, so there's nothing else to run. To add another admin later:

```sql
insert into public.admin_allowlist (email)
values ('their@email.com')
on conflict (email) do nothing;
```

### Forgot the admin password?

1. In Supabase Dashboard → **Authentication → URL Configuration**:
   - Set **Site URL** to `https://rafidimranmahaddi-dot.github.io/rafid-portfolio` (no trailing slash)
   - Add the admin page under **Redirect URLs**: `https://rafidimranmahaddi-dot.github.io/rafid-portfolio/admin.html`
   - Add `http://localhost:4173/admin.html` only if you test locally.
2. Open `admin.html` and click **Forgot password?**.
3. Enter `rafidimranmahaddi@gmail.com` and click **Send reset link**.
4. Open the newest email from Supabase and follow the link. It returns to `admin.html`.
5. Enter a new password twice and click **Update password**.
6. Sign in with the new password.

Each reset link is single-use and expires after a short time, so request a fresh one if an old link fails. If the email does not arrive, check the spam folder and confirm the auth user exists. As a last resort, reset the password from Dashboard → **Authentication → Users**.

#### If Gmail says the link is invalid or expired immediately

Email security scanners can open links before you do and consume the default Supabase link. The admin page also supports the safer `token_hash` format:

1. In Supabase Dashboard → **Authentication → Email Templates → Reset Password**, replace the link with:

   ```html
   <a href="{{ .SiteURL }}/admin.html?token_hash={{ .TokenHash }}&type=recovery">Reset password</a>
   ```

2. Make sure **Site URL** has no trailing slash: `https://rafidimranmahaddi-dot.github.io/rafid-portfolio`
3. Save the template and request a fresh reset link.

The admin page verifies the token itself, so this link is not used up just by being opened by an email scanner.

### 3. Connect the admin page

1. Open `admin.html`.
2. Go to **Data & backend**.
3. Set **Provider** to `supabase`.
4. Paste your **Project URL** and **publishable key** (`sb_publishable_...`). Legacy `eyJ...` anon keys also work.
5. Click **Save changes** — the page will reload.
6. Click **Test connection** to confirm.
7. Sign in with the Supabase admin email/password.

Only paste the public publishable key (`sb_publishable_...`) or legacy `anon` key. Never paste a secret, `service_role`, or database key into this public page.

If `site-config.js` has been filled in for your project, every device picks up the connection automatically and you can skip the manual entry above. Per-browser settings entered here override `site-config.js`.

---

## Editing workflow

1. Use the sidebar to open a section.
2. Change fields directly.
3. Click **Save changes** in the top bar.
4. Reload the public site to see the changes.

Uploads are saved immediately. In **Projects**, the **Thumbnail URL** is the single image shown on the projects list. Under **Project images**, click **Add new image** to create a box, then paste one image URL or link into each box. You can add as many boxes as you need; each one becomes an image on that project’s own page. Use ↑ / ↓ to reorder, **Remove** to delete a box, and **Set thumbnail** to promote a link to the list thumbnail. Click **Save changes** when finished. Google Drive share links also work — the site automatically converts them to a CORS-friendly image URL, but the Drive file must be shared as **“Anyone with the link”**.

## What you can manage

- Site/hero text, name, role, meta description, email, buttons, and instructions.
- Section navigation labels, kicker text, titles, and intros.
- 3D marker labels, target panels, colors, and positions.
- Projects: add, edit, reorder, delete, chips, one thumbnail, and a multi-image gallery.
- Experience: add, edit, reorder, delete.
- About lead/body and both lists.
- Contact intro, note, and any number of contact links.
- Theme colors, exposure, bloom, fog, auto-rotate, and dust particles.
- JSON backups: export, import, and reset content.

## Backup files

**Export** downloads a JSON file containing content, media metadata, and backend config. **Import** restores it. If the imported config changes the backend provider, the admin page reloads so the mode takes effect.

## Troubleshooting

- **“This account is not in the admin allowlist”** — add that exact email to `public.admin_allowlist` in Supabase.
- **“Forgot password” email never arrives** — check spam and confirm the user exists in Authentication → Users. You can always reset it from that dashboard page.
- **Reset link says it is invalid or expired** — request a fresh link and use it promptly. Also confirm the live admin URL is listed under Authentication → URL Configuration → Redirect URLs.
- **“Connection failed”** — check the Project URL, publishable/anon key, and that `supabase/schema.sql` was run in the correct project.
- **Public site shows old content** — hard-reload after saving; Supabase content is cached locally for speed.
- **Upload fails** — check the Storage bucket `portfolio-media` exists and its policies were created.
