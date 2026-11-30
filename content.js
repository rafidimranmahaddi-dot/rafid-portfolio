(function () {
  'use strict';

  const VERSION = 1;
  const CONTENT_KEY = 'rafid-portfolio-content-v1';
  const MEDIA_KEY = 'rafid-portfolio-media-v1';
  const CONFIG_KEY = 'rafid-portfolio-backend-v1';
  const ADMIN_KEY = 'rafid-portfolio-admin-v1';
  const SAVED_KEY = 'rafid-portfolio-saved-at';

  const defaults = {
    site: {
      nameFirst: 'Rafid Imran',
      nameLast: 'Mahaddi',
      role: 'Designer & Creative Developer',
      description: 'An interactive 3D portfolio by Rafid Imran Mahaddi.',
      url: 'https://rafidimranmahaddi-dot.github.io/rafid-portfolio/',
      loadingKicker: '2026 / Interactive Portfolio',
      loadingSub: 'Loading scene',
      loadingReady: 'Scene ready',
      loadingNote: 'Left drag rotate · Right drag pan · Scroll zoom · Click objects to interact',
      enterLabel: 'Enter',
      flatLabel: 'Simple version',
      hint: 'Drag to look around · Click glowing markers',
      interactionsLabel: 'Interactions',
      lastLabel: 'Last',
      flatLead: 'Simple version of my interactive 3D portfolio.',
      email: 'rafidimranmahaddi@gmail.com',
    },
    sections: {
      projects: { number: '01', navLabel: 'Projects', kicker: '01 / Selected work', title: 'Projects', intro: 'A selection of work, ideas, and experiments.' },
      experience: { number: '02', navLabel: 'Experience', kicker: '02 / Journey', title: 'Experience', intro: 'A short timeline of where I have been and what I am building.' },
      about: { number: '03', navLabel: 'About', kicker: '03 / Profile', title: 'About', intro: 'A little context about the person behind the work.' },
      contact: { number: '04', navLabel: 'Contact', kicker: '04 / Say hello', title: 'Contact', intro: 'Have a project, an idea, or just want to say hi? I’d love to hear from you.' },
    },
    markers: [
      { label: 'Projects', panel: 'projects', color: '#f1a17e', position: { x: -1.1, y: 2.2, z: -2.8 } },
      { label: 'Experience', panel: 'experience', color: '#e7b46a', position: { x: 2.7, y: 2.3, z: -4.1 } },
      { label: 'About', panel: 'about', color: '#a3aa5a', position: { x: -3.2, y: 3.5, z: -4.1 } },
      { label: 'Contact', panel: 'contact', color: '#dfdfe3', position: { x: 1.0, y: 2.2, z: -2.8 } },
    ],
    projects: [
      { id: 'project-1', tag: 'Web Design', year: '2026', title: 'Project One', description: 'A brand and website concept with clear typography and warm color.', chips: ['Identity', 'UI', 'Frontend'], image: '', gallery: [] },
      { id: 'project-2', tag: 'Interface', year: '2026', title: 'Project Two', description: 'A product interface exploring hierarchy, responsiveness, and interaction.', chips: ['UX', 'System', 'Prototype'], image: '', gallery: [] },
      { id: 'project-3', tag: 'Motion', year: '2026', title: 'Project Three', description: 'A landing page motion study — transitions that guide attention.', chips: ['Animation', 'Web'], image: '', gallery: [] },
    ],
    experience: [
      { id: 'experience-1', date: '2026 — Present', title: 'Freelance Designer & Developer', place: 'Independent', description: 'Designing and building web experiences with focus on clean visuals and usability.' },
      { id: 'experience-2', date: '2025 — 2026', title: 'Creative Projects', place: 'Personal work', description: 'Exploring front-end development, visual design, and interactive storytelling.' },
      { id: 'experience-3', date: 'Earlier', title: 'Your next chapter', place: 'Add your story here', description: 'Add education, internship, or any experience you want visitors to see.' },
    ],
    about: {
      lead: 'I’m Rafid Imran Mahaddi — a designer and creative developer who likes making digital spaces feel clear, warm, and alive.',
      body: 'I care about typography that breathes, color that carries mood, and interactions that feel natural. I’m building my craft across design and front-end development, one thoughtful project at a time.',
      whatTitle: 'What I do',
      currentlyTitle: 'Currently',
      what: ['Web design', 'Interface design', 'Front-end development', 'Creative interaction'],
      currently: ['Open to freelance work', 'Building new projects', 'Based in Bangladesh'],
    },
    contact: {
      note: 'Sound effects are on by default. No background music.',
      links: [
        { id: 'contact-email', label: 'Email', value: 'rafidimranmahaddi@gmail.com', url: 'mailto:rafidimranmahaddi@gmail.com', external: false },
        { id: 'contact-facebook', label: 'Facebook', value: 'Rafid Imran Mahaddi', url: 'https://www.facebook.com/profile.php?id=61583273601719', external: true },
      ],
    },
    theme: {
      bg: '#111110',
      bgDeep: '#0e0e0c',
      panel: '#1c1c19',
      text: '#f2f0ea',
      muted: '#a8a7a0',
      wall: '#1f1e1b',
      wallDark: '#191816',
      floor: '#161514',
      wood: '#3a332a',
      darkWood: '#2a2520',
      fabric: '#242320',
      metal: '#171615',
      pewter: '#dfdfe3',
      shell: '#f1a17e',
      olive: '#a3aa5a',
      nude: '#e7b46a',
    },
    scene: {
      exposure: 1.08,
      bloom: 0.25,
      fog: 0.028,
      autoRotateSpeed: 0.3,
      dustCount: 100,
      slideDuration: 5,
      slideFade: 0,
    },
  };

  const defaultsConfig = {
    provider: 'local',
    projectUrl: '',
    anonKey: '',
    adminEmail: '',
    notes: '',
  };

  function clone(value) {
    return value === null || value === undefined ? value : JSON.parse(JSON.stringify(value));
  }

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function merge(base, extra) {
    if (Array.isArray(extra)) return clone(extra);
    if (!isObject(extra)) return clone(base);
    const out = clone(base);
    Object.keys(extra).forEach(function (key) {
      if (isObject(out[key]) && isObject(extra[key])) out[key] = merge(out[key], extra[key]);
      else out[key] = clone(extra[key]);
    });
    return out;
  }

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : clone(fallback);
    } catch (error) {
      return clone(fallback);
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function load() {
    const stored = read(CONTENT_KEY, null);
    return stored ? merge(defaults, stored) : clone(defaults);
  }

  function saveContent(data) {
    write(CONTENT_KEY, data);
    localStorage.setItem(SAVED_KEY, new Date().toISOString());
    return data;
  }

  function resetContent() {
    localStorage.removeItem(CONTENT_KEY);
    localStorage.removeItem(SAVED_KEY);
    return clone(defaults);
  }

  function loadMedia() {
    const value = read(MEDIA_KEY, []);
    return Array.isArray(value) ? value : [];
  }

  function saveMedia(value) {
    write(MEDIA_KEY, Array.isArray(value) ? value : []);
  }

  function siteConfig() {
    const value = window.PortfolioSiteConfig;
    return value && typeof value === 'object' ? value : {};
  }

  // Deployed public settings first, then any per-browser override from admin.
  function loadConfig() {
    return merge(merge(defaultsConfig, siteConfig()), read(CONFIG_KEY, {}) || {});
  }

  function saveConfig(value) {
    write(CONFIG_KEY, merge(merge(defaultsConfig, siteConfig()), value || {}));
  }

  function loadAdmin() {
    return read(ADMIN_KEY, null);
  }

  function saveAdmin(value) {
    write(ADMIN_KEY, value);
  }

  function clearAdmin() {
    localStorage.removeItem(ADMIN_KEY);
  }

  function simpleHash(text) {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return ('00000000' + (hash >>> 0).toString(16)).slice(-8);
  }

  async function hashPassword(password, salt) {
    const input = String(salt) + ':' + String(password) + ':v' + VERSION;
    try {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        const buffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        return Array.from(new Uint8Array(buffer)).map(function (byte) {
          return byte.toString(16).padStart(2, '0');
        }).join('');
      }
    } catch (error) {
      /* fall through to local fallback */
    }
    return simpleHash(input);
  }

  function createSalt() {
    try {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    } catch (error) {
      /* fall through */
    }
    return String(Date.now()) + '-' + Math.random().toString(36).slice(2);
  }

  function lastSaved() {
    return localStorage.getItem(SAVED_KEY) || '';
  }

  function exportJSON() {
    return JSON.stringify({
      version: VERSION,
      exportedAt: new Date().toISOString(),
      content: load(),
      media: loadMedia(),
      config: loadConfig(),
    }, null, 2);
  }

  function importJSON(text) {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object') throw new Error('This file is not a valid backup.');
    if (data.content) saveContent(merge(defaults, data.content));
    if (Array.isArray(data.media)) saveMedia(data.media);
    if (data.config) saveConfig(merge(defaultsConfig, data.config));
    return true;
  }

  window.PortfolioContent = {
    VERSION: VERSION,
    defaults: defaults,
    defaultsConfig: defaultsConfig,
    clone: clone,
    merge: merge,
    load: load,
    saveContent: saveContent,
    resetContent: resetContent,
    loadMedia: loadMedia,
    saveMedia: saveMedia,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    loadAdmin: loadAdmin,
    saveAdmin: saveAdmin,
    clearAdmin: clearAdmin,
    hashPassword: hashPassword,
    createSalt: createSalt,
    lastSaved: lastSaved,
    exportJSON: exportJSON,
    importJSON: importJSON,
  };
})();
