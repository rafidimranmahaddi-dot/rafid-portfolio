(function () {
  'use strict';

  const PC = window.PortfolioContent;
  const backend = window.PortfolioBackend;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const SESSION_KEY = 'rafid-portfolio-admin-session';
  const initialQuery = new URLSearchParams(String(window.location.search || '').replace(/^\?/, ''));
  const initialHash = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
  function firstAuthParam(name) {
    return initialHash.get(name) || initialQuery.get(name) || '';
  }
  const initialRecoveryType = firstAuthParam('type');
  const recoveryTokenHash = firstAuthParam('token_hash');
  const recoveryCode = initialQuery.get('code') || '';
  let recoveryActive = initialRecoveryType === 'recovery' || !!recoveryTokenHash || !!recoveryCode;
  const initialAuthError = firstAuthParam('error_description') || firstAuthParam('error_code') || firstAuthParam('error') || '';

  const remoteMode = backend.isConfigured();
  let draft = PC.load();
  let media = remoteMode ? [] : PC.loadMedia();
  let config = PC.loadConfig();
  let admin = PC.loadAdmin();
  let dirty = false;
  let remoteReady = false;
  let currentView = 'overview';

  function normalizeGalleries() {
    (draft.projects || []).forEach(project => {
      if (!Array.isArray(project.gallery)) project.gallery = [];
    });
  }
  normalizeGalleries();
  let toastTimer = null;

  const viewTitles = {
    overview: 'Overview', site: 'Site & hero', sections: 'Sections', markers: '3D markers',
    projects: 'Projects', experience: 'Experience', about: 'About', contact: 'Contact',
    theme: 'Theme & scene', media: 'Media uploads', data: 'Data & backend',
  };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // Google Drive share links open a webpage, not an image. Use Google's
  // CORS-friendly image endpoint so previews render, with fallbacks.
  function imageCandidates(src) {
    const value = String(src || '').trim();
    if (!value) return [];
    const urls = [];
    const fileMatch = value.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
    const idMatch = value.match(/[?&]id=([\w-]+)/i);
    const id = fileMatch ? fileMatch[1] : (idMatch ? idMatch[1] : '');
    if (id && /google\.com/i.test(value)) {
      urls.push(`https://lh3.googleusercontent.com/d/${id}=w1400`);
      urls.push(`https://lh3.googleusercontent.com/d/${id}=s1400`);
      urls.push(`https://lh3.googleusercontent.com/d/${id}`);
    }
    urls.push(value);
    return urls.filter((url, index) => urls.indexOf(url) === index);
  }

  function setImageSrc(img, src) {
    const urls = imageCandidates(src);
    if (!urls.length) { img.removeAttribute('src'); return; }
    let i = 0;
    const tryNext = () => { if (i < urls.length) img.src = urls[i++]; };
    img.onerror = tryNext;
    tryNext();
  }

  function getPath(object, path) {
    return String(path).split('.').reduce((value, key) => (value === null || value === undefined ? undefined : value[key]), object);
  }

  function setPath(object, path, value) {
    const keys = String(path).split('.');
    let cursor = object;
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!cursor[key] || typeof cursor[key] !== 'object') cursor[key] = {};
      cursor = cursor[key];
    }
    cursor[keys[keys.length - 1]] = value;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function markDirty() {
    dirty = true;
    const status = $('#save-status');
    const save = $('#save-btn');
    if (status) { status.textContent = 'Unsaved changes'; status.classList.add('dirty'); }
    if (save) save.classList.add('has-changes');
  }

  function clearDirty() {
    dirty = false;
    const status = $('#save-status');
    const save = $('#save-btn');
    if (status) { status.textContent = 'All changes saved'; status.classList.remove('dirty'); }
    if (save) save.classList.remove('has-changes');
  }

  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
  }

  function setAuthError(message) {
    const error = $('#auth-error');
    if (error) error.textContent = message || '';
  }

  function updateModeLabels() {
    const label = remoteMode ? 'Supabase connected' : 'Local demo mode';
    const sideMode = $('#side-mode');
    const authNote = $('#auth-note');
    if (sideMode) sideMode.textContent = label;
    if (remoteMode && authNote) {
      authNote.textContent = 'Supabase mode: use the admin user you created in Supabase Auth. Your content and uploads are shared across devices.';
    }
  }

  function hideAuthBlocks() {
    $('#login-block').hidden = true;
    $('#setup-block').hidden = true;
    $('#forgot-block').hidden = true;
    $('#recovery-block').hidden = true;
  }

  function clearAuthParams() {
    const url = new URL(window.location.href);
    ['error', 'error_code', 'error_description', 'code', 'token_hash', 'type'].forEach(name => url.searchParams.delete(name));
    url.hash = '';
    history.replaceState(null, '', url.href);
  }

  function showLogin() {
    hideAuthBlocks();
    $('#login-block').hidden = false;
    $('#show-setup').hidden = remoteMode;
    $('#forgot-password').hidden = !remoteMode;
    $('#reset-admin').hidden = remoteMode;
    $('#auth-sub').textContent = remoteMode
      ? 'Sign in with your Supabase admin email and password.'
      : 'Sign in to manage your portfolio content.';
    updateModeLabels();
    setAuthError('');
  }

  function showSetup() {
    if (remoteMode) { showLogin(); return; }
    hideAuthBlocks();
    $('#setup-block').hidden = false;
    $('#auth-sub').textContent = 'Create the first local admin for this browser.';
    updateModeLabels();
    setAuthError('');
  }

  function showForgotPassword() {
    if (!remoteMode) { showLogin(); return; }
    hideAuthBlocks();
    $('#forgot-block').hidden = false;
    $('#auth-sub').textContent = 'Reset your Supabase admin password by email.';
    setAuthError('');
    const status = $('#forgot-status');
    if (status) { status.hidden = true; status.textContent = ''; }
    const submit = $('#forgot-form button[type="submit"]');
    if (submit) { submit.disabled = false; submit.textContent = 'Send reset link'; }
    const email = $('#login-email').value.trim();
    if (email) $('#forgot-email').value = email;
    updateModeLabels();
  }

  function showRecovery() {
    hideAuthBlocks();
    $('#recovery-block').hidden = false;
    $('#auth-sub').textContent = 'Choose a new password for your admin account.';
    setAuthError('');
    const submit = $('#recovery-form button[type="submit"]');
    if (submit) { submit.disabled = false; submit.textContent = 'Update password'; }
    updateModeLabels();
  }

  function showAuth() {
    $('#auth-view').hidden = false;
    $('#admin-view').hidden = true;
    if (remoteMode || admin) showLogin(); else showSetup();
  }

  async function prepareRemoteData() {
    const remote = await backend.loadContent();
    if (remote && Object.keys(remote).length) {
      draft = PC.merge(PC.defaults, remote);
    } else {
      draft = PC.load();
      await backend.saveContent(draft);
    }
    normalizeGalleries();
    PC.saveContent(draft);
    media = await backend.listMedia();
    PC.saveMedia(media);
    remoteReady = true;
  }

  async function showAdmin() {
    $('#auth-view').hidden = true;
    $('#admin-view').hidden = false;
    updateModeLabels();
    if (remoteMode && !remoteReady) {
      try {
        await prepareRemoteData();
      } catch (error) {
        showToast('Could not load cloud content: ' + (error.message || 'unknown error'));
      }
    }
    renderAll();
  }

  function switchView(name) {
    currentView = name;
    $$('#side-nav button').forEach(btn => btn.classList.toggle('active', btn.dataset.view === name));
    $$('.view').forEach(view => { view.hidden = view.dataset.view !== name; });
    $('#topbar-title').textContent = viewTitles[name] || name;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Form builders ----------
  function field(label, path, options = {}) {
    const wrap = el('label', 'field');
    if (options.wide) wrap.classList.add('span-2');
    wrap.append(el('span', '', label));

    let control;
    if (options.type === 'textarea') {
      control = el('textarea');
      control.rows = options.rows || 4;
    } else if (options.type === 'select') {
      control = el('select');
      (options.options || []).forEach(option => {
        const value = typeof option === 'string' ? option : option.value;
        const text = typeof option === 'string' ? option : option.label;
        const opt = el('option', '', text);
        opt.value = value;
        control.append(opt);
      });
    } else {
      control = el('input');
      control.type = options.type || 'text';
      if (options.step !== undefined) control.step = options.step;
      if (options.min !== undefined) control.min = options.min;
      if (options.max !== undefined) control.max = options.max;
      if (options.placeholder) control.placeholder = options.placeholder;
    }

    let value = getPath(draft, path);
    if (options.transform === 'lines') value = Array.isArray(value) ? value.join('\n') : (value || '');
    if (options.transform === 'chips') value = Array.isArray(value) ? value.join(', ') : (value || '');
    if (control.type === 'checkbox') control.checked = !!value;
    else control.value = value === undefined || value === null ? '' : String(value);

    control.dataset.path = path;
    if (options.transform) control.dataset.transform = options.transform;
    wrap.append(control);
    if (options.help) wrap.append(el('small', 'field-help', options.help));
    return wrap;
  }

  function configField(label, path, options = {}) {
    const wrap = el('label', 'field');
    if (options.wide) wrap.classList.add('span-2');
    wrap.append(el('span', '', label));
    let control;
    if (options.type === 'textarea') {
      control = el('textarea');
      control.rows = options.rows || 4;
    } else if (options.type === 'select') {
      control = el('select');
      (options.options || []).forEach(option => {
        const value = typeof option === 'string' ? option : option.value;
        const text = typeof option === 'string' ? option : option.label;
        const opt = el('option', '', text);
        opt.value = value;
        control.append(opt);
      });
    } else {
      control = el('input');
      control.type = options.type || 'text';
      if (options.placeholder) control.placeholder = options.placeholder;
    }
    const value = getPath(config, path);
    control.value = value === undefined || value === null ? '' : String(value);
    control.dataset.configPath = path;
    wrap.append(control);
    if (options.help) wrap.append(el('small', 'field-help', options.help));
    return wrap;
  }

  function grid(fields) {
    const wrapper = el('div', 'form-grid');
    fields.forEach(item => wrapper.append(item));
    return wrapper;
  }

  function fieldGroup(title, ...children) {
    const group = el('fieldset', 'field-group');
    group.append(el('legend', '', title));
    children.forEach(child => group.append(child));
    return group;
  }

  function viewHead(title, description) {
    const head = el('div', 'view-head');
    head.append(el('p', 'eyebrow', 'Portfolio control'), el('h2', '', title), el('p', '', description));
    return head;
  }

  function miniButton(label, action, collection, index) {
    const button = el('button', 'mini-btn', label);
    button.type = 'button';
    button.dataset.action = action;
    if (collection) button.dataset.collection = collection;
    if (index !== undefined) button.dataset.index = String(index);
    return button;
  }

  function cardShell(title, index, collection, allowMove = true) {
    const card = el('article', 'edit-card');
    const head = el('div', 'card-head');
    head.append(el('h3', '', title));
    const actions = el('div', 'card-actions');
    if (allowMove) {
      actions.append(miniButton('↑', 'up', collection, index), miniButton('↓', 'down', collection, index));
    }
    const del = miniButton('Delete', 'delete', collection, index);
    del.classList.add('delete');
    actions.append(del);
    head.append(actions);
    card.append(head);
    return card;
  }

  function rowButton(label, action, className = 'btn ghost', collection) {
    const button = el('button', className, label);
    button.type = 'button';
    button.dataset.action = action;
    if (collection) button.dataset.collection = collection;
    return button;
  }

  function applyAdminTheme() {
    const vars = { bg: '--bg', bgDeep: '--bg-deep', panel: '--surface', text: '--text', muted: '--muted', pewter: '--pewter', shell: '--shell', olive: '--olive', nude: '--nude' };
    Object.entries(vars).forEach(([key, cssVar]) => {
      if (draft.theme[key]) document.documentElement.style.setProperty(cssVar, draft.theme[key]);
    });
  }

  // ---------- Render views ----------
  function renderOverview() {
    const host = $('#view-overview');
    host.replaceChildren();
    host.append(viewHead('Overview', 'A quick look at your site content. Use the sidebar to edit each part, then save changes.'));

    const stats = el('div', 'stat-grid');
    const saved = PC.lastSaved();
    [
      [draft.projects.length, 'Projects'],
      [draft.experience.length, 'Experience entries'],
      [draft.markers.length, '3D markers'],
      [media.length, 'Uploaded files'],
    ].forEach(([count, label]) => {
      const stat = el('div', 'stat');
      stat.append(el('strong', '', count), el('span', '', label));
      stats.append(stat);
    });
    host.append(stats);

    const notice = el('div', 'notice');
    if (remoteMode) {
      notice.append(el('strong', '', 'Supabase mode: '), document.createTextNode('content and uploads are shared across devices. Visitors can read public content; only your admin account can write. '));
    } else {
      notice.append(el('strong', '', 'Local demo mode: '), document.createTextNode('this admin is secure enough for a single-browser preview only. Content, uploads, and the admin login stay in this browser. '));
    }
    notice.append(el('strong', '', 'Last saved: '), document.createTextNode(saved ? new Date(saved).toLocaleString() : 'never'));
    host.append(notice);

    const actions = el('div', 'row-actions');
    actions.append(rowButton('Open public site', 'open-site', 'btn'), rowButton('Export backup', 'export', 'btn ghost'));
    host.append(actions);
  }

  function renderSite() {
    const host = $('#view-site');
    host.replaceChildren();
    host.append(viewHead('Site & hero', 'These values control the loading screen, browser title, HUD, and simple version.'));
    host.append(fieldGroup('Identity', grid([
      field('First / main name', 'site.nameFirst'),
      field('Last / accent name', 'site.nameLast'),
      field('Role', 'site.role'),
      field('Contact email', 'site.email'),
      field('Site URL', 'site.url', { wide: true }),
      field('Meta description', 'site.description', { type: 'textarea', wide: true, rows: 2 }),
    ])));
    host.append(fieldGroup('Loading screen', grid([
      field('Kicker', 'site.loadingKicker'),
      field('Loading text', 'site.loadingSub'),
      field('Ready text', 'site.loadingReady'),
      field('Enter button', 'site.enterLabel'),
      field('Simple button', 'site.flatLabel'),
      field('Instruction note', 'site.loadingNote', { type: 'textarea', wide: true, rows: 2 }),
    ])));
    host.append(fieldGroup('HUD & simple version', grid([
      field('HUD hint', 'site.hint', { wide: true }),
      field('Interactions label', 'site.interactionsLabel'),
      field('Last label', 'site.lastLabel'),
      field('Simple lead', 'site.flatLead', { type: 'textarea', wide: true, rows: 2 }),
    ])));
  }

  function renderSections() {
    const host = $('#view-sections');
    host.replaceChildren();
    host.append(viewHead('Sections', 'Edit navigation labels and the title/intro text shown in each 3D panel.'));
    Object.entries(draft.sections).forEach(([key, section]) => {
      host.append(fieldGroup(key, grid([
        field('Number', `sections.${key}.number`),
        field('Nav label', `sections.${key}.navLabel`),
        field('Kicker', `sections.${key}.kicker`),
        field('Title', `sections.${key}.title`),
        field('Intro', `sections.${key}.intro`, { type: 'textarea', wide: true, rows: 3 }),
      ])));
    });
  }

  function renderMarkers() {
    const host = $('#view-markers');
    host.replaceChildren();
    host.append(viewHead('3D markers', 'Floating labels in the room. Each marker opens the panel you choose and can be moved in 3D space.'));
    const repeater = el('div', 'repeater');
    draft.markers.forEach((marker, index) => {
      const card = cardShell(marker.label || `Marker ${index + 1}`, index, 'markers');
      card.append(grid([
        field('Label', `markers.${index}.label`),
        field('Opens panel', `markers.${index}.panel`, {
          type: 'select',
          options: ['projects', 'experience', 'about', 'contact'].map(value => ({ value, label: value[0].toUpperCase() + value.slice(1) })),
        }),
        field('Color', `markers.${index}.color`, { type: 'color' }),
        field('X', `markers.${index}.position.x`, { type: 'number', step: '0.1' }),
        field('Y', `markers.${index}.position.y`, { type: 'number', step: '0.1' }),
        field('Z', `markers.${index}.position.z`, { type: 'number', step: '0.1' }),
      ]));
      repeater.append(card);
    });
    if (!draft.markers.length) repeater.append(el('div', 'empty-state', 'No markers yet. Add one below.'));
    host.append(repeater);
    const actions = el('div', 'row-actions');
    actions.append(rowButton('Add marker', 'add', 'btn ghost', 'markers'));
    host.append(actions);
  }

  function projectImagesField(project, index) {
    const group = el('fieldset', 'field-group span-2');
    group.append(el('legend', '', 'Project images'));
    group.append(el('p', 'field-help', 'Paste one image URL or link at a time. Each box below becomes an image on this project’s page; the thumbnail field above stays as the list preview.'));
    const add = rowButton('Add new image', 'gallery-add', 'btn ghost', 'projects');
    add.dataset.index = String(index);
    group.append(add);

    const gallery = Array.isArray(project.gallery) ? project.gallery : [];
    if (!gallery.length) {
      group.append(el('p', 'field-help', 'No gallery images yet. Click “Add new image” to paste the first link.'));
      return group;
    }

    const items = el('div', 'media-grid gallery-grid');
    gallery.forEach((url, imageIndex) => {
      const item = el('div', 'media-item');
      const preview = el('div', 'media-preview');
      const img = el('img');
      setImageSrc(img, url);
      img.alt = `Image ${imageIndex + 1} preview`;
      preview.append(img);

      const info = el('div', 'media-info');
      const label = el('label', 'field');
      label.append(el('span', '', `Image ${imageIndex + 1} URL or link`));
      const input = el('input');
      input.type = 'text';
      input.placeholder = 'https://… or Google Drive share link';
      input.value = url || '';
      input.dataset.index = String(index);
      input.dataset.galleryUrl = String(imageIndex);
      input.addEventListener('input', () => setImageSrc(img, input.value));
      label.append(input);
      info.append(label);
      info.append(el('p', '', project.image === url ? 'Current thumbnail' : 'Shown on this project’s page'));

      const actions = el('div', 'card-actions');
      const thumb = miniButton(project.image === url ? 'Thumbnail ✓' : 'Set thumbnail', 'gallery-thumb', 'projects', index);
      const up = miniButton('↑', 'gallery-up', 'projects', index);
      const down = miniButton('↓', 'gallery-down', 'projects', index);
      const remove = miniButton('Remove', 'gallery-remove', 'projects', index);
      [thumb, up, down, remove].forEach(button => { button.dataset.galleryIndex = String(imageIndex); });
      remove.classList.add('delete');
      actions.append(thumb, up, down, remove);
      info.append(actions);
      item.append(preview, info);
      items.append(item);
    });
    group.append(items);
    return group;
  }

  function renderProjects() {
    const host = $('#view-projects');
    host.replaceChildren();
    host.append(viewHead('Projects', 'Add, edit, reorder, or delete projects. The image field is the thumbnail; use “Add new image” below to paste one image link at a time.'));
    const repeater = el('div', 'repeater');
    draft.projects.forEach((project, index) => {
      const card = cardShell(project.title || `Project ${index + 1}`, index, 'projects');
      card.append(grid([
        field('Title', `projects.${index}.title`),
        field('Tag', `projects.${index}.tag`),
        field('Year', `projects.${index}.year`),
        field('Chips (comma separated)', `projects.${index}.chips`, { transform: 'chips' }),
        field('Description', `projects.${index}.description`, { type: 'textarea', wide: true, rows: 3 }),
        field('Thumbnail URL or data URL', `projects.${index}.image`, { type: 'textarea', wide: true, rows: 2 }),
      ]));
      card.append(projectImagesField(project, index));
      repeater.append(card);
    });
    if (!draft.projects.length) repeater.append(el('div', 'empty-state', 'No projects yet. Add one below.'));
    host.append(repeater);
    const actions = el('div', 'row-actions');
    actions.append(rowButton('Add project', 'add', 'btn ghost', 'projects'));
    host.append(actions);
  }

  function renderExperience() {
    const host = $('#view-experience');
    host.replaceChildren();
    host.append(viewHead('Experience', 'Manage the timeline shown in the Experience panel and the simple version.'));
    const repeater = el('div', 'repeater');
    draft.experience.forEach((item, index) => {
      const card = cardShell(item.title || `Entry ${index + 1}`, index, 'experience');
      card.append(grid([
        field('Title', `experience.${index}.title`),
        field('Date', `experience.${index}.date`),
        field('Place', `experience.${index}.place`),
        field('Description', `experience.${index}.description`, { type: 'textarea', wide: true, rows: 3 }),
      ]));
      repeater.append(card);
    });
    if (!draft.experience.length) repeater.append(el('div', 'empty-state', 'No experience entries yet. Add one below.'));
    host.append(repeater);
    const actions = el('div', 'row-actions');
    actions.append(rowButton('Add entry', 'add', 'btn ghost', 'experience'));
    host.append(actions);
  }

  function renderAbout() {
    const host = $('#view-about');
    host.replaceChildren();
    host.append(viewHead('About', 'Edit the profile panel copy and both lists.'));
    host.append(fieldGroup('About text', grid([
      field('Lead', 'about.lead', { type: 'textarea', wide: true, rows: 3 }),
      field('Body', 'about.body', { type: 'textarea', wide: true, rows: 5 }),
      field('First list title', 'about.whatTitle'),
      field('Second list title', 'about.currentlyTitle'),
      field('What I do (one per line)', 'about.what', { type: 'textarea', transform: 'lines', wide: true, rows: 5 }),
      field('Currently (one per line)', 'about.currently', { type: 'textarea', transform: 'lines', wide: true, rows: 5 }),
    ])));
  }

  function renderContact() {
    const host = $('#view-contact');
    host.replaceChildren();
    host.append(viewHead('Contact', 'Add as many contact links as you need: email, Facebook, GitHub, portfolio, and more.'));
    host.append(fieldGroup('Contact copy', grid([
      field('Intro', 'sections.contact.intro', { type: 'textarea', wide: true, rows: 3 }),
      field('Note', 'contact.note', { type: 'textarea', wide: true, rows: 2 }),
    ])));
    const repeater = el('div', 'repeater');
    draft.contact.links.forEach((link, index) => {
      const card = cardShell(link.label || `Link ${index + 1}`, index, 'contactLinks');
      card.append(grid([
        field('Label', `contact.links.${index}.label`),
        field('Display value', `contact.links.${index}.value`),
        field('URL', `contact.links.${index}.url`, { wide: true }),
        field('Open in new tab', `contact.links.${index}.external`, { type: 'checkbox' }),
      ]));
      repeater.append(card);
    });
    if (!draft.contact.links.length) repeater.append(el('div', 'empty-state', 'No contact links yet. Add one below.'));
    host.append(repeater);
    const actions = el('div', 'row-actions');
    actions.append(rowButton('Add link', 'add', 'btn ghost', 'contactLinks'));
    host.append(actions);
  }

  function renderTheme() {
    const host = $('#view-theme');
    host.replaceChildren();
    host.append(viewHead('Theme & scene', 'Change the room palette and scene behavior. Reload the public site to see the new look.'));
    const labels = {
      bg: 'Background', bgDeep: 'Deep background', panel: 'Panel solid', text: 'Text', muted: 'Muted text',
      wall: 'Wall', wallDark: 'Dark wall', floor: 'Floor', wood: 'Wood', darkWood: 'Dark wood',
      fabric: 'Fabric', metal: 'Metal', pewter: 'Pewter', shell: 'Scallop shell', olive: 'Olive green', nude: 'Nude',
    };
    const colors = Object.keys(draft.theme).map(key => field(labels[key] || key, `theme.${key}`, { type: 'color' }));
    host.append(fieldGroup('Palette', grid(colors)));
    host.append(fieldGroup('Scene', grid([
      field('Exposure', 'scene.exposure', { type: 'number', step: '0.01', min: '0.2', max: '2' }),
      field('Bloom strength', 'scene.bloom', { type: 'number', step: '0.01', min: '0', max: '1' }),
      field('Fog density', 'scene.fog', { type: 'number', step: '0.001', min: '0', max: '0.2' }),
      field('Auto rotate speed', 'scene.autoRotateSpeed', { type: 'number', step: '0.05', min: '0', max: '2' }),
      field('Dust particles', 'scene.dustCount', { type: 'number', step: '1', min: '0', max: '400' }),
      field('Screen slide seconds', 'scene.slideDuration', { type: 'number', step: '1', min: '1', max: '60' }),
      field('Screen fade seconds (0 = solid switch)', 'scene.slideFade', { type: 'number', step: '0.1', min: '0', max: '5' }),
    ])));
    const actions = el('div', 'row-actions');
    actions.append(rowButton('Reset palette', 'reset-theme', 'btn ghost'));
    host.append(actions);
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / Math.pow(1024, index)).toFixed(index ? 1 : 0)} ${units[index]}`;
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function uploadFiles(files) {
    const limit = remoteMode ? 10 * 1024 * 1024 : 1.5 * 1024 * 1024;
    const added = [];
    for (const file of files) {
      if (file.size > limit) {
        showToast(`Skipped ${file.name}: files must be under ${remoteMode ? '10 MB' : '1.5 MB'}.`);
        continue;
      }
      try {
        const row = remoteMode
          ? await backend.uploadFile(file)
          : { id: uid('media'), name: file.name, type: file.type || 'application/octet-stream', size: file.size, dataUrl: await readFileAsDataURL(file), createdAt: new Date().toISOString() };
        media.unshift(row);
        added.push(row);
      } catch (error) {
        showToast(`Could not upload ${file.name}: ${error.message || 'unknown error'}`);
      }
    }
    PC.saveMedia(media);
    return added;
  }

  async function handleUpload(event) {
    const added = await uploadFiles([...event.target.files]);
    renderMedia();
    renderOverview();
    showToast(added.length ? `${added.length} file${added.length > 1 ? 's' : ''} uploaded.` : 'No files uploaded.');
    event.target.value = '';
  }

  function renderMedia() {
    const host = $('#view-media');
    host.replaceChildren();
    host.append(viewHead('Media uploads', remoteMode
      ? 'Files are uploaded to Supabase Storage. Use “Insert as project” to add an image to your work, or copy its URL into any field.'
      : 'Local demo uploads are stored in this browser. Use “Insert as project” to add an image to your work, or copy its URL into any field.'));

    const upload = fieldGroup('Upload files');
    const label = el('label', 'field');
    label.append(el('span', '', remoteMode ? 'Choose images or files (max 10 MB each)' : 'Choose images or files (max 1.5 MB each)'));
    const input = el('input');
    input.type = 'file';
    input.multiple = true;
    input.addEventListener('change', handleUpload);
    label.append(input);
    upload.append(grid([label]));
    host.append(upload);

    if (!media.length) {
      host.append(el('div', 'empty-state', 'No uploads yet.'));
      return;
    }

    const fileGrid = el('div', 'media-grid');
    media.forEach((item, index) => {
      const card = el('div', 'media-item');
      const preview = el('div', 'media-preview');
      if (String(item.type).startsWith('image/')) {
        const img = el('img');
        setImageSrc(img, item.dataUrl || item.url || '');
        img.alt = item.name;
        preview.append(img);
      } else {
        preview.append(el('span', '', 'FILE'));
      }
      const info = el('div', 'media-info');
      info.append(el('p', '', `${item.name} · ${formatBytes(item.size)}`));
      const actions = el('div', 'card-actions');
      const copy = miniButton('Copy URL', 'copy-media', 'media', index);
      const insert = miniButton('Insert as project', 'insert-media', 'media', index);
      const del = miniButton('Delete', 'delete-media', 'media', index);
      del.classList.add('delete');
      actions.append(copy, insert, del);
      info.append(actions);
      card.append(preview, info);
      fileGrid.append(card);
    });
    host.append(fileGrid);
  }

  function renderData() {
    const host = $('#view-data');
    host.replaceChildren();
    host.append(viewHead('Data & backend', 'Connect Supabase, test the connection, export/import backups, or reset site content.'));

    host.append(fieldGroup('Backend preparation', grid([
      configField('Provider', 'provider', { type: 'select', options: [{ value: 'local', label: 'Local demo' }, { value: 'supabase', label: 'Supabase' }, { value: 'firebase', label: 'Firebase (not built yet)' }] }),
      configField('Project URL', 'projectUrl', { placeholder: 'https://your-project.supabase.co' }),
      configField('Publishable / anon key', 'anonKey', { placeholder: 'sb_publishable_... or eyJ...' }),
      configField('Admin email', 'adminEmail', { placeholder: 'you@example.com' }),
      configField('Notes', 'notes', { type: 'textarea', wide: true, rows: 3, help: 'Never paste a service_role key or secret key here. This page is public.' }),
    ])));

    const notice = el('div', 'notice');
    if (remoteMode) {
      notice.append(el('strong', '', 'Current mode: Supabase. '), document.createTextNode('Content and uploads are shared. After changing the URL or key, save and reload the admin page.'));
    } else {
      notice.append(el('strong', '', 'Current mode: local. '), document.createTextNode('Switch the provider to Supabase, paste the Project URL and the publishable key (sb_publishable_...) or legacy anon key, then save and reload. Never paste a secret key here.'));
    }
    host.append(notice);

    const result = el('p', 'field-help', '');
    result.id = 'backend-test-result';
    host.append(result);

    const actions = el('div', 'row-actions');
    actions.append(rowButton('Test connection', 'test-backend', 'btn'), rowButton('Export backup', 'export', 'btn ghost'), rowButton('Import backup', 'import', 'btn ghost'), rowButton('Reset site content', 'reset-content', 'btn ghost'));
    host.append(actions);
  }

  function renderAll() {
    applyAdminTheme();
    renderOverview();
    renderSite();
    renderSections();
    renderMarkers();
    renderProjects();
    renderExperience();
    renderAbout();
    renderContact();
    renderTheme();
    renderMedia();
    renderData();
    $$('.view').forEach(view => { view.hidden = view.dataset.view !== currentView; });
    $('#topbar-title').textContent = viewTitles[currentView] || currentView;
  }

  // ---------- Actions ----------
  function getCollection(name) {
    if (name === 'contactLinks') return draft.contact.links;
    if (Array.isArray(draft[name])) return draft[name];
    return [];
  }

  function newItem(collection) {
    if (collection === 'projects') return { id: uid('project'), tag: 'New', year: String(new Date().getFullYear()), title: 'New project', description: 'Describe this project.', chips: [], image: '' };
    if (collection === 'experience') return { id: uid('experience'), date: '2026 — Present', title: 'New role', place: 'Place', description: 'Describe this experience.' };
    if (collection === 'markers') return { id: uid('marker'), label: 'New', panel: 'projects', color: '#f1a17e', position: { x: 0, y: 2.2, z: -2 } };
    if (collection === 'contactLinks') return { id: uid('link'), label: 'New link', value: 'new link', url: 'https://', external: true };
    return {};
  }

  async function handleRepeaterAction(button) {
    const action = button.dataset.action;
    const collectionName = button.dataset.collection;
    const index = Number(button.dataset.index);

    if (action === 'add') {
      getCollection(collectionName).push(newItem(collectionName));
      markDirty();
      renderAll();
      return;
    }
    if (action === 'delete') {
      const list = getCollection(collectionName);
      if (!list[index]) return;
      if (!confirm(`Delete this ${collectionName === 'contactLinks' ? 'link' : collectionName.replace(/s$/, '')}?`)) return;
      list.splice(index, 1);
      markDirty();
      renderAll();
      return;
    }
    if (action === 'gallery-add') {
      const project = getCollection('projects')[index];
      if (!project) return;
      if (!Array.isArray(project.gallery)) project.gallery = [];
      project.gallery.push('');
      markDirty();
      renderAll();
      const inputs = [...document.querySelectorAll('input[data-gallery-url]')];
      const addedInput = inputs.find(input => Number(input.dataset.index) === index && Number(input.dataset.galleryUrl) === project.gallery.length - 1);
      if (addedInput) { addedInput.focus(); addedInput.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return;
    }
    if (action && action.indexOf('gallery-') === 0) {
      const project = getCollection('projects')[index];
      if (!project) return;
      if (!Array.isArray(project.gallery)) project.gallery = [];
      const imageIndex = Number(button.dataset.galleryIndex);
      const url = project.gallery[imageIndex];
      if (url === undefined) return;
      const cleanUrl = String(url).trim();
      if (action === 'gallery-remove') project.gallery.splice(imageIndex, 1);
      else if (action === 'gallery-thumb') {
        if (!cleanUrl) { showToast('Paste an image link before setting it as the thumbnail.'); return; }
        project.image = cleanUrl;
      }
      else if (action === 'gallery-up' || action === 'gallery-down') {
        const target = action === 'gallery-up' ? imageIndex - 1 : imageIndex + 1;
        if (target < 0 || target >= project.gallery.length) return;
        [project.gallery[imageIndex], project.gallery[target]] = [project.gallery[target], project.gallery[imageIndex]];
      } else return;
      markDirty();
      renderAll();
      return;
    }
    if (action === 'up' || action === 'down') {
      const list = getCollection(collectionName);
      const target = action === 'up' ? index - 1 : index + 1;
      if (target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      markDirty();
      renderAll();
      return;
    }
    if (action === 'reset-theme') {
      if (!confirm('Reset all theme colors to defaults?')) return;
      draft.theme = PC.clone(PC.defaults.theme);
      markDirty();
      renderAll();
      return;
    }
    if (action === 'open-site') {
      window.open('index.html', '_blank', 'noopener');
      return;
    }
    if (action === 'export') {
      downloadBackup();
      return;
    }
    if (action === 'import') {
      $('#import-input').click();
      return;
    }
    if (action === 'reset-content') {
      if (!confirm('Reset all site content to defaults? Uploads and admin login are kept.')) return;
      draft = PC.resetContent();
      try {
        if (remoteMode) await backend.saveContent(draft);
      } catch (error) {
        showToast('Could not reset cloud content: ' + (error.message || 'unknown error'));
        return;
      }
      clearDirty();
      renderAll();
      showToast('Site content reset to defaults.');
      return;
    }
    if (action === 'test-backend') {
      const result = $('#backend-test-result');
      if (result) result.textContent = 'Testing connection…';
      try {
        const check = await backend.testConnection();
        if (!check.signedIn) {
          if (result) result.textContent = 'Connected publicly. Sign in to check admin access.';
        } else if (check.admin) {
          if (result) result.textContent = `Connected as ${check.email || 'admin'}. Admin access confirmed.`;
        } else {
          if (result) result.textContent = `Signed in as ${check.email || 'user'}, but this email is not in the admin allowlist.`;
        }
      } catch (error) {
        if (result) result.textContent = 'Connection failed: ' + (error.message || 'unknown error');
      }
      return;
    }
    if (action === 'copy-media') {
      const item = media[index];
      const url = item && (item.dataUrl || item.url);
      if (!url || !navigator.clipboard) { showToast('Clipboard is not available here.'); return; }
      navigator.clipboard.writeText(url).then(() => showToast('Media URL copied.'));
      return;
    }
    if (action === 'insert-media') {
      const item = media[index];
      if (!item) return;
      draft.projects.unshift({
        id: uid('project'), tag: 'Upload', year: String(new Date().getFullYear()),
        title: item.name.replace(/\.[^.]+$/, ''), description: '', chips: [], image: item.dataUrl || item.url || '', gallery: [],
      });
      markDirty();
      renderAll();
      switchView('projects');
      showToast('Inserted as a new project. Edit the details above.');
      return;
    }
    if (action === 'delete-media') {
      const item = media[index];
      if (!item || !confirm(`Delete ${item.name} from uploads?`)) return;
      try {
        if (remoteMode) await backend.deleteMedia(item);
        media.splice(index, 1);
        PC.saveMedia(media);
        renderAll();
        showToast('Upload deleted.');
      } catch (error) {
        showToast('Could not delete upload: ' + (error.message || 'unknown error'));
      }
    }
  }

  function downloadBackup() {
    const blob = new Blob([PC.exportJSON()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = el('a');
    anchor.href = url;
    anchor.download = `rafid-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Backup downloaded.');
  }

  function handleInput(event) {
    const target = event.target;
    if (target.dataset.galleryUrl !== undefined) {
      const projectIndex = Number(target.dataset.index);
      const imageIndex = Number(target.dataset.galleryUrl);
      const project = (draft.projects || [])[projectIndex];
      if (!project) return;
      if (!Array.isArray(project.gallery)) project.gallery = [];
      project.gallery[imageIndex] = target.value;
      markDirty();
      return;
    }
    if (target.dataset.path !== undefined) {
      let value = target.value;
      if (target.type === 'checkbox') value = target.checked;
      if (target.dataset.transform === 'lines') value = value.split('\n').map(line => line.trim()).filter(Boolean);
      if (target.dataset.transform === 'chips') value = value.split(',').map(chip => chip.trim()).filter(Boolean);
      setPath(draft, target.dataset.path, value);
      if (String(target.dataset.path).startsWith('theme.')) applyAdminTheme();
      markDirty();
      return;
    }
    if (target.dataset.configPath !== undefined) {
      setPath(config, target.dataset.configPath, target.value);
      markDirty();
    }
  }

  // ---------- Events ----------
  $('#show-setup').addEventListener('click', showSetup);
  $('#back-to-login').addEventListener('click', showLogin);
  $('#forgot-password').addEventListener('click', showForgotPassword);
  $('#forgot-back').addEventListener('click', showLogin);

  $('#forgot-form').addEventListener('submit', async event => {
    event.preventDefault();
    setAuthError('');
    const status = $('#forgot-status');
    if (status) { status.hidden = true; status.textContent = ''; }
    if (!remoteMode) { setAuthError('Password recovery is only available with Supabase.'); return; }
    const email = $('#forgot-email').value.trim();
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) { setAuthError('Enter a valid email address.'); return; }
    const submit = event.target.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.textContent = 'Sending…'; }
    try {
      await backend.requestPasswordReset(email);
      if (status) {
        status.textContent = `If ${email} is an admin account, a reset link is on its way. Check the inbox and spam folder, then open the link on this device.`;
        status.hidden = false;
      }
    } catch (error) {
      setAuthError(error.message || 'Could not send the reset email.');
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = 'Send reset link'; }
    }
  });

  $('#recovery-form').addEventListener('submit', async event => {
    event.preventDefault();
    setAuthError('');
    if (!remoteMode) { setAuthError('Password recovery is only available with Supabase.'); return; }
    const password = $('#recovery-password').value;
    const confirm = $('#recovery-confirm').value;
    if (password.length < 6) { setAuthError('Use at least 6 characters.'); return; }
    if (password !== confirm) { setAuthError('Passwords do not match.'); return; }
    const submit = event.target.querySelector('button[type="submit"]');
    if (submit) { submit.disabled = true; submit.textContent = 'Updating…'; }
    let email = '';
    try { email = await backend.currentEmail(); } catch (error) { /* best effort */ }
    try {
      await backend.updatePassword(password);
      try { await backend.signOut(); } catch (error) { /* ignore sign-out errors */ }
      sessionStorage.removeItem(SESSION_KEY);
      remoteReady = false;
      recoveryActive = false;
      $('#recovery-password').value = '';
      $('#recovery-confirm').value = '';
      clearAuthParams();
      showLogin();
      if (email) $('#login-email').value = email;
      showToast('Password updated. Sign in with your new password.');
    } catch (error) {
      setAuthError(error.message || 'Could not update the password. Open a fresh reset link and try again.');
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = 'Update password'; }
    }
  });

  $('#recovery-cancel').addEventListener('click', async () => {
    try { await backend.signOut(); } catch (error) { /* ignore sign-out errors */ }
    sessionStorage.removeItem(SESSION_KEY);
    remoteReady = false;
    recoveryActive = false;
    clearAuthParams();
    showLogin();
  });

  $('#login-form').addEventListener('submit', async event => {
    event.preventDefault();
    setAuthError('');
    const email = $('#login-email').value.trim();
    const password = $('#login-password').value;
    if (!email || !password) { setAuthError('Enter your email and password.'); return; }

    if (remoteMode) {
      try {
        await backend.signIn(email, password);
        const allowed = await backend.isAdmin();
        if (!allowed) {
          await backend.signOut();
          setAuthError('This account is not in the admin allowlist.');
          return;
        }
        sessionStorage.setItem(SESSION_KEY, '1');
        remoteReady = false;
        $('#login-password').value = '';
        await showAdmin();
        showToast('Signed in with Supabase.');
      } catch (error) {
        setAuthError(error.message || 'Supabase sign-in failed.');
      }
      return;
    }

    if (!admin) { setAuthError('No local admin exists yet. Create one first.'); return; }
    try {
      const hash = await PC.hashPassword(password, admin.salt);
      if (email.toLowerCase() === String(admin.email).toLowerCase() && hash === admin.hash) {
        sessionStorage.setItem(SESSION_KEY, '1');
        $('#login-password').value = '';
        await showAdmin();
        showToast('Signed in.');
      } else {
        setAuthError('Email or password is incorrect.');
      }
    } catch (error) {
      setAuthError('Could not sign in. Try again.');
    }
  });

  $('#setup-form').addEventListener('submit', async event => {
    event.preventDefault();
    setAuthError('');
    const email = $('#setup-email').value.trim();
    const password = $('#setup-password').value;
    const confirm = $('#setup-confirm').value;
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) { setAuthError('Enter a valid email address.'); return; }
    if (password.length < 6) { setAuthError('Use at least 6 characters.'); return; }
    if (password !== confirm) { setAuthError('Passwords do not match.'); return; }
    try {
      const salt = PC.createSalt();
      const hash = await PC.hashPassword(password, salt);
      admin = { email, salt, hash, createdAt: new Date().toISOString() };
      PC.saveAdmin(admin);
      sessionStorage.setItem(SESSION_KEY, '1');
      $('#setup-password').value = '';
      $('#setup-confirm').value = '';
      await showAdmin();
      showToast('Local admin created.');
    } catch (error) {
      setAuthError('Could not create admin. Try again.');
    }
  });

  $('#reset-admin').addEventListener('click', () => {
    if (!confirm('Reset the local admin? Your site content will be kept.')) return;
    PC.clearAdmin();
    admin = null;
    sessionStorage.removeItem(SESSION_KEY);
    showSetup();
    showToast('Local admin reset.');
  });

  $('#logout-btn').addEventListener('click', async () => {
    try { if (remoteMode) await backend.signOut(); } catch (error) { /* ignore sign-out errors */ }
    sessionStorage.removeItem(SESSION_KEY);
    remoteReady = false;
    showAuth();
    showToast('Signed out.');
  });

  $('#side-nav').addEventListener('click', event => {
    const button = event.target.closest('button[data-view]');
    if (button) switchView(button.dataset.view);
  });

  $('#views').addEventListener('input', handleInput);
  $('#views').addEventListener('change', handleInput);
  $('#views').addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (button) handleRepeaterAction(button);
  });

  $('#save-btn').addEventListener('click', async () => {
    const configChanged = JSON.stringify(config) !== JSON.stringify(PC.loadConfig());
    try {
      if (remoteMode) await backend.saveContent(draft);
      PC.saveContent(draft);
      PC.saveMedia(media);
      backend.saveConfig(config);
      clearDirty();
      renderAll();
      if (configChanged) {
        showToast('Backend settings saved. Reloading admin…');
        setTimeout(() => window.location.reload(), 900);
        return;
      }
      showToast('Saved. Reload the public site to see your changes.');
    } catch (error) {
      showToast('Could not save: ' + (error.message || 'unknown error'));
    }
  });

  $('#export-btn').addEventListener('click', downloadBackup);

  $('#import-input').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    const oldConfig = JSON.stringify(PC.loadConfig());
    try {
      const text = await file.text();
      PC.importJSON(text);
      draft = PC.load();
      normalizeGalleries();
      media = PC.loadMedia();
      config = PC.loadConfig();
      if (remoteMode) await backend.saveContent(draft);
      backend.saveConfig(config);
      clearDirty();
      renderAll();
      if (oldConfig !== JSON.stringify(config)) {
        showToast('Backend settings changed. Reloading admin…');
        setTimeout(() => window.location.reload(), 900);
        return;
      }
      showToast('Backup imported.');
    } catch (error) {
      showToast('Import failed: ' + (error.message || 'not a valid backup.'));
    }
    event.target.value = '';
  });

  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  (async function init() {
    updateModeLabels();
    if (remoteMode) {
      showAuth();
      try {
        // Password-recovery links sign the user in temporarily and fire this
        // event. Show the new-password form instead of the dashboard.
        try {
          await backend.onAuthStateChange(event => {
            if (event === 'PASSWORD_RECOVERY') {
              recoveryActive = true;
              showRecovery();
            }
          });
        } catch (error) { /* the listener is best effort */ }

        // Newer Supabase email templates can use ?token_hash=...&type=recovery,
        // which must be verified explicitly. GET requests from email scanners
        // do not consume this kind of token.
        let tokenHashError = '';
        if (recoveryTokenHash) {
          try {
            await backend.verifyRecoveryToken(recoveryTokenHash);
          } catch (error) {
            tokenHashError = error.message || 'This reset link is invalid or has expired.';
          }
        }

        const session = await backend.getSession();
        if (recoveryActive) {
          clearAuthParams();
          if (session && !tokenHashError) {
            showRecovery();
            return;
          }
          showLogin();
          setAuthError(tokenHashError || initialAuthError || 'This reset link is invalid or has expired. Request a new link from the admin page.');
          return;
        }
        if (initialAuthError) {
          clearAuthParams();
          setAuthError(initialAuthError);
          return;
        }
        if (session && await backend.isAdmin()) {
          sessionStorage.setItem(SESSION_KEY, '1');
          await showAdmin();
        } else if (session) {
          await backend.signOut();
          sessionStorage.removeItem(SESSION_KEY);
          setAuthError('That account is not in the admin allowlist.');
        }
      } catch (error) {
        setAuthError(initialAuthError || 'Could not check Supabase session: ' + (error.message || 'unknown error'));
      }
      return;
    }
    if (sessionStorage.getItem(SESSION_KEY) === '1' && admin) await showAdmin();
    else showAuth();
  })();
})();
