# Admin panel guide

The admin panel is a separate page: `admin.html`.

## Live URLs

- Public site: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/
- Admin: https://rafidimranmahaddi-dot.github.io/rafid-portfolio/admin.html

## First login

1. Open `admin.html`.
2. Choose **First time? Create local admin**.
3. Enter an email and a password (at least 6 characters).
4. Click **Create admin**.

After that, use the email and password on the sign-in form.

## Editing workflow

1. Use the sidebar to open a section.
2. Change fields directly.
3. Click **Save changes** in the top bar.
4. Reload the public site to see the changes.

Uploads are saved immediately. To use an upload in a project, open **Media uploads** and click **Insert as project**, or copy its URL into a project’s image field.

## What you can manage

- Site/hero text, name, role, meta description, email, buttons, and instructions.
- Section navigation labels, kicker text, titles, and intros.
- 3D marker labels, target panels, colors, and positions.
- Projects: add, edit, reorder, delete, chips, and images.
- Experience: add, edit, reorder, delete.
- About lead/body and both lists.
- Contact intro, note, and any number of contact links.
- Theme colors, exposure, bloom, fog, auto-rotate, and dust particles.
- JSON backups: export, import, and reset content.

## Local demo mode limits

This build is a **UI-first local adapter**:

- login/password and content are stored in your browser’s `localStorage`;
- changes do not sync to other devices or private browsing sessions;
- clearing site data removes the admin and content;
- uploads are limited to 1.5 MB each because browser storage is small;
- it is not a secure production login.

Do not use a password you use on real accounts.

## Next step: Supabase

The **Data & backend** tab already has fields for provider, project URL, public anon key, and admin email. No secret keys should ever be pasted there.

To make the panel shared and secure, the next build should connect:

- Supabase Auth for email/password login;
- Postgres tables for content;
- Supabase Storage for uploads;
- row-level security so only the admin can write and everyone can read public content.
