import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

const PC = window.PortfolioContent;
const backend = window.PortfolioBackend;
let content = PC.load();

if (backend && backend.isConfigured()) {
  try {
    const remote = await backend.loadContent();
    if (remote && Object.keys(remote).length) {
      content = PC.merge(PC.defaults, remote);
      PC.saveContent(content);
    }
  } catch (error) {
    console.warn('Could not load cloud content; using local content instead.', error);
  }
}

function hexNum(hex, fallback) {
  if (typeof hex !== 'string') return fallback;
  let s = hex.trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map(ch => ch + ch).join('');
  if (!/^[0-9a-f]{6}$/i.test(s)) return fallback;
  return parseInt(s, 16);
}
function shadeHex(hex, amount) {
  const n = hexNum(hex, 0x1f1e1b);
  const adjust = v => Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  const r = adjust((n >> 16) & 255), g = adjust((n >> 8) & 255), b = adjust(n & 255);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}
function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function setName(el, first, last) {
  if (!el) return;
  el.replaceChildren();
  const f = String(first || '').trim();
  if (f) el.append(document.createTextNode(f + ' '));
  el.append(node('em', '', last || ''));
}
function fillList(el, items) {
  if (!el) return;
  el.replaceChildren();
  (Array.isArray(items) ? items : []).forEach(item => el.append(node('li', '', item)));
}

const PALETTE = {
  bg: hexNum(content.theme.bg, 0x111110),
  wall: hexNum(content.theme.wall, 0x1f1e1b),
  wallDark: hexNum(content.theme.wallDark, 0x191816),
  floor: hexNum(content.theme.floor, 0x161514),
  wood: hexNum(content.theme.wood, 0x3a332a),
  darkWood: hexNum(content.theme.darkWood, 0x2a2520),
  fabric: hexNum(content.theme.fabric, 0x242320),
  metal: hexNum(content.theme.metal, 0x171615),
  pewter: hexNum(content.theme.pewter, 0xdfdfe3),
  shell: hexNum(content.theme.shell, 0xf1a17e),
  olive: hexNum(content.theme.olive, 0xa3aa5a),
  nude: hexNum(content.theme.nude, 0xe7b46a),
};

// --- SFX (no music, sound effects only) ---
const SFX = (() => {
  let ctx = null, enabled = true, master = null;
  function ensure() {
    if (ctx) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.18;
      master.connect(ctx.destination);
    } catch (error) { enabled = false; }
    return ctx;
  }
  function tone(freq = 440, dur = 0.08, type = 'sine', vol = 0.6) {
    if (!enabled) return;
    const c = ensure(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, c.currentTime);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g); g.connect(master);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }
  function noise(dur = 0.05, vol = 0.15) {
    if (!enabled) return;
    const c = ensure(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const g = c.createGain(); g.gain.value = vol;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
    src.connect(hp); hp.connect(g); g.connect(master);
    src.start();
  }
  return {
    enable() { enabled = true; ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); },
    disable() { enabled = false; },
    toggle() { enabled = !enabled; if (enabled) { ensure(); if (ctx && ctx.state === 'suspended') ctx.resume(); } return enabled; },
    isEnabled() { return enabled; },
    click() { tone(640, 0.06, 'triangle', 0.35); noise(0.025, 0.08); },
    hover() { tone(520, 0.04, 'sine', 0.18); },
    open() { tone(420, 0.09, 'sine', 0.3); setTimeout(() => tone(660, 0.11, 'sine', 0.25), 60); },
    close() { tone(520, 0.08, 'sine', 0.25); setTimeout(() => tone(360, 0.1, 'sine', 0.2), 55); },
    enter() { tone(320, 0.12, 'sine', 0.35); setTimeout(() => tone(480, 0.14, 'triangle', 0.28), 90); },
  };
})();

function applyTheme(theme) {
  const vars = {
    bg: '--bg', bgDeep: '--bg-deep', panel: '--panel-solid', text: '--text', muted: '--muted',
    pewter: '--pewter', shell: '--shell', olive: '--olive', nude: '--nude',
  };
  Object.entries(vars).forEach(([key, cssVar]) => {
    if (theme[key]) document.documentElement.style.setProperty(cssVar, theme[key]);
  });
}

function hydrateDOM(data) {
  const fullName = [data.site.nameFirst, data.site.nameLast].filter(Boolean).join(' ');
  document.title = `${fullName} — Interactive Portfolio`;
  const metaDescription = $('meta[name="description"]');
  const metaTheme = $('meta[name="theme-color"]');
  const ogTitle = $('meta[property="og:title"]');
  const ogDescription = $('meta[property="og:description"]');
  const ogUrl = $('meta[property="og:url"]');
  if (metaDescription) metaDescription.setAttribute('content', data.site.description || '');
  if (metaTheme) metaTheme.setAttribute('content', data.theme.bg || '#111110');
  if (ogTitle) ogTitle.setAttribute('content', document.title);
  if (ogDescription) ogDescription.setAttribute('content', data.site.description || '');
  if (ogUrl) ogUrl.setAttribute('content', data.site.url || '');

  $('#loading-kicker').textContent = data.site.loadingKicker || '';
  setName($('#loading-name'), data.site.nameFirst, data.site.nameLast);
  $('#loading-sub').textContent = data.site.loadingSub || '';
  $('#loading-note').textContent = data.site.loadingNote || '';
  $('#enter-btn').textContent = data.site.enterLabel || 'Enter';
  $('#enter-flat').textContent = data.site.flatLabel || 'Simple version';
  $('#brand-name').textContent = fullName;
  $('#brand-role').textContent = data.site.role || '';
  $('#hint-text').textContent = data.site.hint || '';
  $('#interactions-label').textContent = data.site.interactionsLabel || 'Interactions';
  $('#last-label').textContent = data.site.lastLabel || 'Last';
  $('#interaction-count').textContent = `0 / ${interactionTarget}`;

  Object.entries(data.sections).forEach(([key, section]) => {
    const btn = $(`.nav-btn[data-panel="${key}"]`);
    if (btn) {
      btn.replaceChildren();
      btn.textContent = section.navLabel || key;
    }
    const kicker = $(`#${key}-kicker`);
    const title = $(`#${key}-title`);
    const intro = $(`#${key}-intro`);
    if (kicker) kicker.textContent = section.kicker || '';
    if (title) title.textContent = section.title || key;
    if (intro) intro.textContent = section.intro || '';
  });

  const projectsHost = $('#projects-list');
  if (projectsHost) {
    projectsHost.replaceChildren();
    data.projects.forEach(project => {
      const card = node('article', 'info-card');
      const href = `project.html?id=${encodeURIComponent(project.id || '')}`;
      if (project.image) {
        const link = node('a', 'card-image-link');
        link.href = href;
        link.setAttribute('aria-label', `View images for ${project.title || 'project'}`);
        const img = document.createElement('img');
        img.className = 'card-image';
        setImageSrc(img, project.image);
        img.alt = project.title || '';
        img.loading = 'eager';
        link.append(img);
        card.append(link);
      }
      const meta = node('div', 'card-meta');
      meta.append(node('span', 'card-tag', project.tag || ''), node('span', 'card-year', project.year || ''));
      card.append(meta, node('h3', '', project.title || ''), node('p', '', project.description || ''));
      if (Array.isArray(project.chips) && project.chips.length) {
        const chips = node('div', 'card-chips');
        project.chips.forEach(chip => chips.append(node('span', '', chip)));
        card.append(chips);
      }
      const view = node('a', 'card-link', 'View images →');
      view.href = href;
      card.append(view);
      projectsHost.append(card);
    });
  }

  const experienceHost = $('#experience-list');
  if (experienceHost) {
    experienceHost.replaceChildren();
    data.experience.forEach(item => {
      const article = node('article', 'timeline-item');
      const contentBox = node('div', 'timeline-content');
      contentBox.append(node('h3', '', item.title || ''), node('p', 'timeline-place', item.place || ''), node('p', '', item.description || ''));
      article.append(node('div', 'timeline-date', item.date || ''), contentBox);
      experienceHost.append(article);
    });
  }

  $('#about-lead').textContent = data.about.lead || '';
  $('#about-body').textContent = data.about.body || '';
  $('#about-what-title').textContent = data.about.whatTitle || 'What I do';
  $('#about-currently-title').textContent = data.about.currentlyTitle || 'Currently';
  fillList($('#about-what'), data.about.what);
  fillList($('#about-currently'), data.about.currently);

  const contactHost = $('#contact-links');
  if (contactHost) {
    contactHost.replaceChildren();
    data.contact.links.forEach(link => {
      const url = link.url || '#';
      const anchor = node('a', 'contact-row');
      anchor.setAttribute('href', url);
      if (link.external && /^https?:/i.test(url)) {
        anchor.setAttribute('target', '_blank');
        anchor.setAttribute('rel', 'noopener noreferrer');
      }
      anchor.append(node('span', 'contact-label', link.label || ''), node('span', 'contact-value', link.value || ''), node('span', 'contact-arrow', '↗'));
      contactHost.append(anchor);
    });
  }
  $('#contact-note').textContent = data.contact.note || '';

  $('#flat-kicker').textContent = data.site.role || '';
  setName($('#flat-name'), data.site.nameFirst, data.site.nameLast);
  $('#flat-lead').textContent = data.site.flatLead || '';
  const flatEmail = $('#flat-email');
  const flatSocial = $('#flat-social');
  if (flatEmail) {
    flatEmail.setAttribute('href', `mailto:${data.site.email || ''}`);
    flatEmail.textContent = 'Email me';
  }
  const social = data.contact.links.find(link => /^https?:/i.test(link.url || ''));
  if (flatSocial && social) {
    flatSocial.setAttribute('href', social.url);
    flatSocial.setAttribute('target', '_blank');
    flatSocial.setAttribute('rel', 'noopener noreferrer');
    flatSocial.textContent = social.label || 'Social';
  }

  const flatProjects = $('#flat-projects-body');
  if (flatProjects) {
    flatProjects.replaceChildren();
    const list = node('ul', 'flat-list');
    data.projects.forEach(p => list.append(node('li', '', `${p.title || 'Untitled'} — ${p.tag || ''} ${p.year || ''}`.trim())));
    flatProjects.append(list);
  }
  const flatExperience = $('#flat-experience-body');
  if (flatExperience) {
    flatExperience.replaceChildren();
    const list = node('ul', 'flat-list');
    data.experience.forEach(item => list.append(node('li', '', `${item.date || ''} — ${item.title || ''}`.trim())));
    flatExperience.append(list);
  }
  const flatAbout = $('#flat-about-body');
  if (flatAbout) {
    flatAbout.replaceChildren();
    flatAbout.append(node('p', '', data.about.lead || ''), node('p', '', data.about.body || ''));
  }
  const flatContact = $('#flat-contact-body');
  if (flatContact) {
    flatContact.replaceChildren();
    const list = node('ul', 'flat-list');
    data.contact.links.forEach(link => {
      const item = node('li');
      const a = node('a', '', link.value || link.label || '');
      a.setAttribute('href', link.url || '#');
      if (link.external) {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
      }
      item.append(a);
      list.append(item);
    });
    flatContact.append(list);
  }
}

applyTheme(content.theme);

const canvas = $('#room-canvas');
const loadingScreen = $('#loading-screen');
const loadingFill = $('#loading-bar-fill');
const loadingPct = $('#loading-pct');
const loadingSub = $('#loading-sub');
const enterBtn = $('#enter-btn');
const enterFlat = $('#enter-flat');
const hud = $('#hud');
const hudHint = $('#hud-hint');
const backdrop = $('#panel-backdrop');
const qualityBtn = $('#quality-btn');
const soundBtn = $('#sound-btn');
const interactionEl = $('#interaction-count');
const lastInteractionEl = $('#last-interaction');

const state = {
  ready: false, entered: false, activePanel: null, quality: 'high',
  markers: [], raycaster: new THREE.Raycaster(), pointer: new THREE.Vector2(-2, -2),
  clock: new THREE.Clock(), dust: null, screenCanvas: null, screenCtx: null, screenTexture: null,
  windowCtx: null, windowTexture: null, slideIndex: 0, slideStart: 0, slideDrawAt: 0,
  slideProgress: 0, slideImages: [], slideProjects: [], slideFadeFrom: -1, slideFadeStart: 0,
  slideCanvasB: null, slideCtxB: null,
  windowMeshes: [], windowFocus: false, viewTween: null, autoRotateBeforeFocus: true,
  interactions: 0,
};
const interactionTarget = Math.max(8, (content.markers || []).length + 8);
hydrateDOM(content);

function addInteraction(label) {
  state.interactions++;
  if (interactionEl) interactionEl.textContent = `${state.interactions} / ${interactionTarget}`;
  if (lastInteractionEl) lastInteractionEl.textContent = label || '—';
}

function isWebGLAvailable() {
  try { const c = document.createElement('canvas'); return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl'))); }
  catch { return false; }
}
if (!isWebGLAvailable()) { document.documentElement.classList.add('flat'); }

// ---------- Renderer ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Number(content.scene.exposure) || 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.bg);
scene.fog = new THREE.FogExp2(PALETTE.bg, Number(content.scene.fog) || 0.028);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(6.2, 3.2, 6.8);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0.2, 1.35, -1.2);
const HOME_VIEW = { position: camera.position.clone(), target: controls.target.clone() };
controls.enableDamping = true; controls.dampingFactor = 0.045;
controls.enablePan = true;
controls.minDistance = 3.8; controls.maxDistance = 10;
controls.maxPolarAngle = Math.PI * 0.55; controls.minPolarAngle = Math.PI * 0.22;
controls.minAzimuthAngle = -Math.PI * 0.6; controls.maxAzimuthAngle = Math.PI * 0.65;
controls.rotateSpeed = 0.5;
controls.autoRotate = true;
const AUTO_SPEED = Math.abs(Number(content.scene.autoRotateSpeed) || 0.3);
controls.autoRotateSpeed = AUTO_SPEED;
// Automatic sway uses only the middle 60% of the viewing range; manual drag
// can still go all the way. Positive speed lowers the azimuth, negative raises it.
const autoMid = (controls.minAzimuthAngle + controls.maxAzimuthAngle) / 2;
const autoHalf = (controls.maxAzimuthAngle - controls.minAzimuthAngle) * 0.3;
const AUTO_MIN = autoMid - autoHalf;
const AUTO_MAX = autoMid + autoHalf;
let autoDir = 1;

const baseBloom = Number(content.scene.bloom) || 0.25;
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), baseBloom, 0.8, 0.85);
composer.addPass(bloom);

// ---- helpers (texture/material/geom) ----
function makeCanvasTexture(w,h,draw){ const c=document.createElement('canvas'); c.width=w; c.height=h; const ctx=c.getContext('2d'); draw(ctx,w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return {canvas:c,ctx,texture:t}; }
function woodTexture(base,grain){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,w,h); g.addColorStop(0,base); g.addColorStop(1,shadeHex(base,-0.22)); ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    for(let i=0;i<220;i++){ ctx.strokeStyle=grain; ctx.globalAlpha=0.03+Math.random()*0.08; ctx.lineWidth=0.8+Math.random()*2.8; ctx.beginPath(); const y=Math.random()*h; ctx.moveTo(0,y); for(let x=0;x<=w;x+=20){ ctx.lineTo(x,y+Math.sin(x*0.018+i*0.7)*7+(Math.random()-0.5)*2); } ctx.stroke(); }
    ctx.globalAlpha=0.06; for(let k=0;k<5;k++){ const kx=Math.random()*w, ky=Math.random()*h; ctx.strokeStyle=shadeHex(base,-0.4); ctx.lineWidth=1.5; ctx.beginPath(); ctx.ellipse(kx,ky,8+Math.random()*12,4+Math.random()*6,Math.random()*0.5,0,Math.PI*2); ctx.stroke(); }
    ctx.globalAlpha=0.035; for(let i=0;i<3500;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=1;
  }).texture;
}
function wallTexture(base){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h); g.addColorStop(0,shadeHex(base,0.12)); g.addColorStop(0.7,base); g.addColorStop(1,shadeHex(base,-0.18)); ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=0.05; for(let i=0;i<6000;i++){ ctx.fillStyle=Math.random()>0.55?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=0.025; for(let i=0;i<18;i++){ ctx.fillStyle='#000'; ctx.fillRect(Math.random()*w,Math.random()*h,40+Math.random()*120,20+Math.random()*80); }
    ctx.globalAlpha=0.05; ctx.strokeStyle='rgba(255,255,255,0.04)'; for(let i=0;i<5;i++){ ctx.beginPath(); ctx.moveTo(Math.random()*w,0); ctx.lineTo(Math.random()*w,h); ctx.stroke(); }
    ctx.globalAlpha=1;
  }).texture;
}
function floorTexture(base){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle=base; ctx.fillRect(0,0,w,h);
    const plankH=64;
    for(let y=0;y<h;y+=plankH){
      const offset = (Math.floor(y/plankH)%2)*96;
      for(let x=-96;x<w;x+=192){
        const px=x+offset;
        ctx.fillStyle=`rgba(255,255,255,${0.01+Math.random()*0.025})`; ctx.fillRect(px+1,y+1,190,plankH-2);
        ctx.strokeStyle='rgba(0,0,0,0.35)'; ctx.lineWidth=2; ctx.strokeRect(px,y,192,plankH);
        ctx.globalAlpha=0.04; ctx.strokeStyle=shadeHex(base,0.35);
        for(let i=0;i<8;i++){ ctx.beginPath(); const gy=y+8+Math.random()*(plankH-16); ctx.moveTo(px+6,gy); ctx.lineTo(px+186,gy+(Math.random()-0.5)*6); ctx.stroke(); }
        ctx.globalAlpha=1;
      }
    }
    ctx.globalAlpha=0.04; for(let i=0;i<4000;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=1;
  }).texture;
}
function fabricTexture(base){ return makeCanvasTexture(256,256,(ctx,w,h)=>{ ctx.fillStyle=base; ctx.fillRect(0,0,w,h); ctx.globalAlpha=0.08; for(let y=0;y<h;y+=4){ ctx.fillStyle='#fff'; ctx.fillRect(0,y,w,1); } for(let x=0;x<w;x+=4){ ctx.fillStyle='#000'; ctx.fillRect(x,0,1,h); } ctx.globalAlpha=0.05; for(let i=0;i<2000;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1);} ctx.globalAlpha=1; }).texture; }

const woodTex = woodTexture(content.theme.wood, shadeHex(content.theme.wood,-0.38)); woodTex.wrapS=woodTex.wrapT=THREE.RepeatWrapping; woodTex.repeat.set(1.5,1.5);
const wallTex = wallTexture(content.theme.wall); wallTex.wrapS=wallTex.wrapT=THREE.RepeatWrapping; wallTex.repeat.set(2,1.5);
const floorTex = floorTexture(content.theme.floor); floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping; floorTex.repeat.set(4,4);
const fabricTex = fabricTexture(content.theme.fabric); fabricTex.wrapS=fabricTex.wrapT=THREE.RepeatWrapping; fabricTex.repeat.set(2,2);

function screenDisplay(){
  const d = makeCanvasTexture(1024,640,(ctx,w,h)=>{
    ctx.fillStyle=content.theme.bgDeep || '#0f1824'; ctx.fillRect(0,0,w,h);
    ctx.fillStyle=content.theme.shell || '#f1a17e'; ctx.globalAlpha=0.35; ctx.fillRect(40,40,200,6); ctx.globalAlpha=1;
    ctx.fillStyle=content.theme.text || '#dfe3ea'; ctx.font='bold 42px Georgia'; ctx.fillText(`${content.site.nameFirst || ''} ${content.site.nameLast || ''}`.trim(),40,110);
    ctx.fillStyle='rgba(223,223,227,0.55)'; ctx.font='20px monospace'; ctx.fillText(String(content.site.role || '').toUpperCase(),40,145);
    ctx.strokeStyle='rgba(223,223,227,0.1)'; ctx.strokeRect(40,190,400,170); ctx.strokeRect(470,190,200,170);
    ctx.fillStyle=content.theme.olive || '#a3aa5a'; ctx.fillRect(60,220,120,6);
    ctx.fillStyle='rgba(223,223,227,0.2)'; for(let i=0;i<5;i++) ctx.fillRect(60,250+i*24,340-i*30,6);
    ctx.fillStyle=content.theme.nude || '#e7b46a'; ctx.font='18px monospace'; ctx.fillText('> interactive portfolio ready_',60,440);
  });
  state.screenCanvas=d.canvas; state.screenCtx=d.ctx; state.screenTexture=d.texture; return d.texture;
}

// ---- Big window display: rotating project thumbnails ----
const SLIDE_SECONDS = Math.max(1, Number(content.scene.slideDuration) || 5);
// Keep the fade comfortably shorter than a slide so transitions never overlap.
const FADE_SECONDS = Math.max(0, Math.min(Number(content.scene.slideFade ?? 0), SLIDE_SECONDS / 2));

function paintSlide(ctx,index,progress){
  const w=1024,h=640;
  const projects=Array.isArray(state.slideProjects)?state.slideProjects:[];
  const p=projects[index]||null;
  const img=state.slideImages[index];

  ctx.globalAlpha=1;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle=content.theme.bgDeep||'#0e0e0c'; ctx.fillRect(0,0,w,h);

  if(img && img.naturalWidth){
    const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight);
    const dw=img.naturalWidth*scale, dh=img.naturalHeight*scale;
    ctx.drawImage(img,(w-dw)/2,(h-dh)/2,dw,dh);
    const shade=ctx.createLinearGradient(0,h*0.4,0,h);
    shade.addColorStop(0,'rgba(8,9,12,0)'); shade.addColorStop(1,'rgba(8,9,12,0.9)');
    ctx.fillStyle=shade; ctx.fillRect(0,h*0.4,w,h*0.6);
  } else {
    ctx.globalAlpha=0.06; ctx.fillStyle=content.theme.shell||'#f1a17e';
    for(let i=0;i<7;i++) ctx.fillRect(70+i*132,100,92,400);
    ctx.globalAlpha=1;
    ctx.strokeStyle='rgba(223,223,227,0.12)'; ctx.lineWidth=2; ctx.strokeRect(48,48,w-96,h-96);
  }

  ctx.fillStyle=content.theme.shell||'#f1a17e'; ctx.fillRect(48,48,150,5);
  ctx.fillStyle='rgba(223,223,227,0.78)'; ctx.font='18px monospace'; ctx.textAlign='left';
  ctx.fillText('SELECTED WORK',48,92);
  ctx.textAlign='right';
  ctx.fillText(`${String(index+1).padStart(2,'0')} / ${String(Math.max(1,projects.length)).padStart(2,'0')}`,w-48,92);
  ctx.textAlign='left';

  ctx.fillStyle=content.theme.text||'#f2f0ea'; ctx.font='bold 52px Georgia';
  ctx.fillText(p?String(p.title||'Project').slice(0,32):'Add projects in the admin panel',48,h-152,w-96);
  if(p){
    ctx.fillStyle=content.theme.nude||'#e7b46a'; ctx.font='18px monospace';
    ctx.fillText(`${String(p.tag||'')}  /  ${String(p.year||'')}`.trim(),48,h-114,w-96);
    if(Array.isArray(p.chips)&&p.chips.length){
      ctx.fillStyle='rgba(223,223,227,0.6)'; ctx.font='16px monospace';
      ctx.fillText(p.chips.join('  ·  ').toUpperCase(),48,h-82,w-96);
    }
  }

  ctx.fillStyle='rgba(223,223,227,0.18)'; ctx.fillRect(48,h-42,w-96,4);
  ctx.fillStyle=content.theme.olive||'#a3aa5a'; ctx.fillRect(48,h-42,(w-96)*progress,4);
}

// Paint the outgoing slide as an opaque base, then dissolve the incoming one
// over it. Keeping the canvas fully opaque avoids dark pulsing / flicker.
function drawSlide(now){
  const ctx=state.windowCtx, tex=state.windowTexture;
  if(!ctx||!tex) return;
  const fading=state.slideFadeFrom>=0 && FADE_SECONDS>0;
  const mix=fading?Math.min(1,(now-state.slideFadeStart)/FADE_SECONDS):1;
  const showFade=fading && mix<1;
  ctx.globalAlpha=1;
  paintSlide(ctx,showFade?state.slideFadeFrom:state.slideIndex,showFade?1:state.slideProgress);
  if(showFade){
    paintSlide(state.slideCtxB,state.slideIndex,state.slideProgress);
    ctx.globalAlpha=mix;
    ctx.drawImage(state.slideCanvasB,0,0);
    ctx.globalAlpha=1;
  }
  tex.needsUpdate=true;
}

// Google Drive "share" links point to a webpage, not an image, and Drive's
// uc?export endpoint has no CORS headers. Googleusercontent serves the same
// public file as an image with CORS enabled, which WebGL textures require.
function imageCandidates(src){
  const value=String(src||'').trim();
  if(!value) return [];
  const urls=[];
  const fileMatch=value.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
  const idMatch=value.match(/[?&]id=([\w-]+)/i);
  const id=fileMatch?fileMatch[1]:(idMatch?idMatch[1]:'');
  if(id && /google\.com/i.test(value)){
    urls.push(`https://lh3.googleusercontent.com/d/${id}=w1400`);
    urls.push(`https://lh3.googleusercontent.com/d/${id}=s1400`);
    urls.push(`https://lh3.googleusercontent.com/d/${id}`);
  }
  urls.push(value);
  return urls.filter((url,index)=>urls.indexOf(url)===index);
}

function setImageSrc(img, src){
  const urls=imageCandidates(src);
  if(!urls.length) return;
  let i=0;
  const tryNext=()=>{ if(i<urls.length) img.src=urls[i++]; };
  img.addEventListener('error',tryNext);
  tryNext();
}

function loadSlideImage(src, done){
  const urls=imageCandidates(src);
  let i=0;
  const next=()=>{
    if(i>=urls.length){ done(null); return; }
    const img=new Image();
    img.crossOrigin='anonymous';
    img.onload=()=>done(img.naturalWidth?img:null);
    img.onerror=()=>{ i++; next(); };
    img.src=urls[i++];
  };
  next();
}

function windowSlideshow(){
  const d=makeCanvasTexture(1024,640,(ctx,w,h)=>{ ctx.fillStyle=content.theme.bgDeep||'#0e0e0c'; ctx.fillRect(0,0,w,h); });
  state.windowCtx=d.ctx; state.windowTexture=d.texture;
  const layer=()=>{ const c=document.createElement('canvas'); c.width=1024; c.height=640; return {canvas:c,ctx:c.getContext('2d')}; };
  const b=layer();
  state.slideCanvasB=b.canvas; state.slideCtxB=b.ctx;
  const all=Array.isArray(content.projects)?content.projects:[];
  // Only cycle real thumbnails — an empty image would flash a blank title card.
  const projects=all.filter(p=>p && String(p.image||'').trim());
  state.slideProjects=projects;
  state.slideImages=projects.map(()=>null);
  projects.forEach((project,i)=>{
    loadSlideImage(project&&project.image,img=>{
      state.slideImages[i]=img;
      if(state.slideIndex===i) drawSlide(state.clock.getElapsedTime());
    });
  });
  drawSlide(0);
  return d.texture;
}

const M = {
  wall: new THREE.MeshStandardMaterial({map:wallTex,roughness:0.96}),
  floor: new THREE.MeshStandardMaterial({map:floorTex,roughness:0.97}),
  wood: new THREE.MeshStandardMaterial({map:woodTex,roughness:0.74,metalness:0.03}),
  darkWood: new THREE.MeshStandardMaterial({color:PALETTE.darkWood,roughness:0.8}),
  fabric: new THREE.MeshStandardMaterial({map:fabricTex,color:0xffffff,roughness:0.95}),
  metal: new THREE.MeshStandardMaterial({color:PALETTE.metal,roughness:0.4,metalness:0.6}),
  matte: new THREE.MeshStandardMaterial({color:0x161614,roughness:0.55,metalness:0.15}),
  white: new THREE.MeshStandardMaterial({color:PALETTE.pewter,roughness:0.9}),
  shell: new THREE.MeshStandardMaterial({color:PALETTE.shell,roughness:0.85}),
  olive: new THREE.MeshStandardMaterial({color:PALETTE.olive,roughness:0.9}),
  nude: new THREE.MeshStandardMaterial({color:PALETTE.nude,roughness:0.88}),
};
function add(m,sh=true){ m.castShadow=sh; m.receiveShadow=sh; scene.add(m); return m; }
function B(w,h,d,m,x,y,z){ return add(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m).translateX(x).translateY(y).translateZ(z)); }
function C(rt,rb,h,s,m,x,y,z){ return add(new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,s),m).translateX(x).translateY(y).translateZ(z)); }
function S(r,s,m,x,y,z){ return add(new THREE.Mesh(new THREE.SphereGeometry(r,s,s),m).translateX(x).translateY(y).translateZ(z)); }

// ---- build scene ----
B(14,0.3,12,M.floor,0,-0.15,0);
B(14,6,0.2,M.wall,0,2.7,-4.4);
// Both side walls: full-height at the back, then a low half wall at the front.
B(0.2,6,5,M.wall,-5.4,2.7,-2.1);
B(0.2,1.4,4,M.wall,-5.4,0.4,2.2);
B(0.2,6,5,M.wall,5.4,2.7,-2.1);
B(0.2,1.4,4,M.wall,5.4,0.4,2.2);
// rug
C(2.2,2.2,0.03,48,new THREE.MeshStandardMaterial({color:0x282622,roughness:1}),0.5,0.015,0.8);
const rugRing=new THREE.Mesh(new THREE.RingGeometry(1.8,1.95,48),new THREE.MeshStandardMaterial({color:PALETTE.shell,roughness:0.9,side:THREE.DoubleSide})); rugRing.rotation.x=-Math.PI/2; rugRing.position.set(0.5,0.035,0.8); scene.add(rugRing);
// big display behind the monitor — rotating project thumbnails
const windowFrame=B(4,2.8,0.12,M.darkWood,0,3.1,-4.32);
windowFrame.userData.windowDisplay=true;
const windowTex=windowSlideshow();
const windowScreen=new THREE.Mesh(new THREE.PlaneGeometry(3.6,2.3),new THREE.MeshBasicMaterial({map:windowTex,toneMapped:false}));
// Keep the screen clearly in front of the frame (box face sits at -4.26)
// so the two surfaces never z-fight and flicker.
windowScreen.userData.windowDisplay=true;
windowScreen.position.set(0,3.1,-4.19); scene.add(windowScreen);
state.windowMeshes=[windowFrame,windowScreen];
// desk
B(3.4,0.1,1.5,M.wood,0,1.02,-2.7);
B(0.08,0.98,1.2,M.darkWood,-1.6,0.5,-2.7);
B(0.08,0.98,1.2,M.darkWood,1.6,0.5,-2.7);
B(1.7,1.05,0.07,M.matte,0,1.72,-3.0);
const screenTex=screenDisplay();
const screenMesh=new THREE.Mesh(new THREE.PlaneGeometry(1.54,0.9),new THREE.MeshStandardMaterial({map:screenTex,emissive:0xffffff,emissiveMap:screenTex,emissiveIntensity:0.5,roughness:0.2}));
screenMesh.position.set(0,1.72,-2.96); scene.add(screenMesh);
B(0.1,0.35,0.08,M.matte,0,1.22,-3.0);
B(0.52,0.03,0.3,M.matte,0,1.055,-2.95);
B(0.78,0.03,0.28,M.matte,-0.05,1.09,-2.4);
C(0.045,0.038,0.1,18,M.white,1.15,1.12,-2.5);
B(0.3,0.02,0.4,new THREE.MeshStandardMaterial({color:0x2e2c28,roughness:0.9}),-1.2,1.08,-2.4);
// lamp
C(0.14,0.16,0.04,24,M.metal,-1.3,1.08,-3.05);
C(0.02,0.02,0.5,12,M.metal,-1.3,1.35,-3.05);
const shade=new THREE.Mesh(new THREE.ConeGeometry(0.2,0.24,24,1,true),new THREE.MeshStandardMaterial({color:PALETTE.nude,roughness:0.85,side:THREE.DoubleSide})); shade.position.set(-1.1,1.62,-2.9); shade.rotation.z=0.4; shade.castShadow=true; scene.add(shade);
S(0.035,16,new THREE.MeshBasicMaterial({color:0xfff1cc}),-1.12,1.56,-2.92,false);
// chair
B(0.95,0.1,0.95,M.fabric,0,0.7,-1.3);
B(0.92,1.0,0.12,M.fabric,0,1.24,-0.92);
C(0.04,0.04,0.4,12,M.metal,0,0.46,-1.3);
C(0.24,0.24,0.04,20,M.metal,0,0.24,-1.3);
for(let i=0;i<5;i++){ const a=i/5*Math.PI*2; const leg=B(0.06,0.035,0.38,M.metal,Math.cos(a)*0.22,0.2,-1.3+Math.sin(a)*0.22); leg.rotation.y=-a; S(0.035,12,new THREE.MeshStandardMaterial({color:0x111,roughness:0.5}),Math.cos(a)*0.4,0.035,-1.3+Math.sin(a)*0.4,false); }
// shelf
B(2,0.06,0.32,M.darkWood,-3.3,2.4,-4.22);
for(let i=0;i<4;i++) B(0.1,0.3-i*0.02,0.22,new THREE.MeshStandardMaterial({color:[PALETTE.shell,PALETTE.olive,PALETTE.nude,PALETTE.pewter][i],roughness:0.9}),-3.9+i*0.13,2.58,-4.22);
C(0.15,0.12,0.22,16,new THREE.MeshStandardMaterial({color:0x36322d,roughness:0.95}),-2.7,2.54,-4.22);
S(0.16,14,new THREE.MeshStandardMaterial({color:0x5d7240,roughness:1}),-2.7,2.76,-4.22);
// lights
scene.add(new THREE.AmbientLight(0xffefe0,0.36));
scene.add(new THREE.HemisphereLight(0xc5d4ff,0x2a251c,0.2));
const key=new THREE.DirectionalLight(0xffe4c4,1.2); key.position.set(5,7,4); key.castShadow=true; key.shadow.mapSize.set(1024,1024); scene.add(key);
const winL=new THREE.PointLight(0x8aaed4,1.5,10,2); winL.position.set(0,3.1,-3.1); scene.add(winL);
const deskL=new THREE.PointLight(0xffd89a,2.2,5,2); deskL.position.set(-1.05,1.6,-2.6); deskL.castShadow=true; scene.add(deskL);
const screenL=new THREE.PointLight(0x6ab8ff,0.6,3.5,2); screenL.position.set(0,1.7,-2.4); scene.add(screenL);

// dust
const dustCount = Math.max(0, Math.min(400, Math.floor(Number(content.scene.dustCount) || 100)));
const dustGeo=new THREE.BufferGeometry(); const dp=new Float32Array(dustCount*3);
for(let i=0;i<dustCount;i++){ dp[i*3]=(Math.random()-0.5)*7; dp[i*3+1]=0.2+Math.random()*4; dp[i*3+2]=(Math.random()-0.5)*6; }
dustGeo.setAttribute('position',new THREE.BufferAttribute(dp,3));
state.dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xffe8c0,size:0.022,transparent:true,opacity:0.3,depthWrite:false})); scene.add(state.dust);

// markers
function makeLabel(text){
  const c=document.createElement('canvas'); c.width=512; c.height=128;
  const ctx=c.getContext('2d');
  ctx.clearRect(0,0,c.width,c.height);
  ctx.fillStyle='rgba(20,20,18,0.72)';
  const padX=28, h=64, y=(c.height-h)/2, r=18, w=c.width-padX*2;
  ctx.beginPath();
  ctx.moveTo(padX+r,y); ctx.arcTo(padX+w,y,padX+w,y+h,r); ctx.arcTo(padX+w,y+h,padX,y+h,r); ctx.arcTo(padX,y+h,padX,y,r); ctx.arcTo(padX,y,padX+w,y,r); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle='rgba(223,223,227,0.22)'; ctx.lineWidth=2; ctx.stroke();
  ctx.fillStyle='#f2f0ea'; ctx.font='600 30px Inter, sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(text, c.width/2, c.height/2+1, c.width-padX*2-16);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.SpriteMaterial({map:tex, transparent:true, depthTest:false, depthWrite:false});
  const sprite=new THREE.Sprite(mat);
  sprite.scale.set(Math.max(1.25, String(text).length*0.17), 0.32, 1);
  sprite.renderOrder=10;
  return sprite;
}
function makeMarker(label,panel,color,pos){
  const g=new THREE.Group(); g.position.copy(pos);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(0.16,16,16),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.2}));
  const core=new THREE.Mesh(new THREE.SphereGeometry(0.06,16,16),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2.2}));
  const ring=new THREE.Mesh(new THREE.RingGeometry(0.1,0.12,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.75,side:THREE.DoubleSide})); ring.rotation.x=-Math.PI/2; ring.position.y=-0.26;
  const labelSprite=makeLabel(label);
  labelSprite.position.set(0, 0.42, 0);
  g.add(glow,core,ring,labelSprite); g.userData={type:'marker',panel,label,glow,core,ring,labelSprite,baseY:pos.y}; scene.add(g); state.markers.push(g);
}
content.markers.forEach(marker => {
  const panel = panelsKey(marker.panel);
  const color = hexNum(marker.color, PALETTE.shell);
  const p = marker.position || {};
  makeMarker(marker.label || panel, panel, color, new THREE.Vector3(Number(p.x)||0, Number(p.y)||2, Number(p.z)||-2));
});
function panelsKey(value){
  return ['projects','experience','about','contact'].includes(value) ? value : 'projects';
}

// panels
const panels={projects:$('#panel-projects'),experience:$('#panel-experience'),about:$('#panel-about'),contact:$('#panel-contact')};
function openPanel(name){
  if(!name||!panels[name]) return;
  SFX.open(); addInteraction(`Open ${name}`);
  Object.entries(panels).forEach(([k,p])=>{ const a=k===name; p.hidden=!a; p.classList.toggle('is-open',a); p.setAttribute('aria-modal',a?'true':'false'); });
  backdrop.classList.add('is-open'); state.activePanel=name;
  $$('.nav-btn').forEach(b=>b.classList.toggle('is-active',b.dataset.panel===name));
  hudHint.classList.add('is-hidden');
}
function closePanel(){ if(!state.activePanel) return; SFX.close(); addInteraction('Close panel'); Object.values(panels).forEach(p=>{ p.classList.remove('is-open'); p.setAttribute('aria-modal','false'); p.hidden=true; }); backdrop.classList.remove('is-open'); state.activePanel=null; $$('.nav-btn').forEach(b=>b.classList.remove('is-active')); }
$$('.nav-btn').forEach(btn=>btn.addEventListener('click',()=>{ SFX.click(); const n=btn.dataset.panel; state.activePanel===n?closePanel():openPanel(n); }));
$$('[data-close]').forEach(btn=>btn.addEventListener('click',closePanel));
backdrop.addEventListener('click',closePanel);
window.addEventListener('keydown',e=>{ if(e.key==='Escape') closePanel(); });

// loading/enter
let progress=0;
function setProgress(v){ progress=Math.max(progress,Math.min(100,v)); loadingFill.style.width=progress+'%'; loadingPct.textContent=Math.floor(progress)+'%'; $('.loading-bar').setAttribute('aria-valuenow',String(Math.floor(progress))); }
const progTimer=setInterval(()=>{ setProgress(progress+(100-progress)*0.08+0.4); if(progress>=99){ clearInterval(progTimer); setProgress(100); } },120);
function markReady(){ setProgress(100); clearInterval(progTimer); state.ready=true; enterBtn.disabled=false; if(loadingSub) loadingSub.textContent=content.site.loadingReady || 'Scene ready'; }
THREE.DefaultLoadingManager.onLoad=markReady;
window.addEventListener('load',()=>setTimeout(markReady,700));
enterBtn.addEventListener('click',()=>{ SFX.enter(); addInteraction('Enter scene'); loadingScreen.classList.add('is-hidden'); hud.classList.add('is-visible'); hud.setAttribute('aria-hidden','false'); state.entered=true; SFX.enable(); });
enterFlat.addEventListener('click',()=>{ SFX.click(); document.documentElement.classList.add('flat'); document.body.style.overflow='auto'; });

// sound/quality
soundBtn?.addEventListener('click',()=>{ const on=SFX.toggle(); soundBtn.textContent=on?'SFX':'MUT'; soundBtn.classList.toggle('is-off',!on); addInteraction(on?'Sound on':'Sound off'); });
qualityBtn?.addEventListener('click',()=>{ SFX.click(); const high=state.quality==='high'; state.quality=high?'low':'high'; renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,high?1:1.75)); renderer.shadowMap.enabled=!high; bloom.strength=high?Math.max(0.05,baseBloom*0.5):baseBloom; qualityBtn.textContent=high?'LQ':'HQ'; addInteraction(high?'Quality low':'Quality high'); });

// ---- Big display focus toggle ----
// Zoom in far enough to fit the whole frame in the current viewport, including
// its border, then return to the original home camera when clicked again.
function displayFocusView(){
  const center=new THREE.Vector3(0,3.1,-4.19);
  const halfH=1.4; // frame height 2.8
  const halfW=2;   // frame width 4
  const vFov=THREE.MathUtils.degToRad(camera.fov);
  const distH=halfH/Math.tan(vFov/2);
  const hFov=2*Math.atan(Math.tan(vFov/2)*camera.aspect);
  const distW=halfW/Math.tan(hFov/2);
  const distance=Math.max(3.9,Math.max(distH,distW)*1.12);
  return { position:new THREE.Vector3(center.x,center.y,center.z+distance), target:center };
}

function tweenCamera(position,target,restoreAutoRotate){
  state.viewTween={
    fromPos:camera.position.clone(), fromTarget:controls.target.clone(),
    toPos:position.clone(), toTarget:target.clone(),
    start:performance.now(), duration:850, restoreAutoRotate
  };
  controls.enabled=false;
  controls.autoRotate=false;
}

function toggleWindowFocus(autoRotateToRestore=controls.autoRotate){
  if(state.viewTween) return;
  if(!state.windowFocus){
    state.autoRotateBeforeFocus=autoRotateToRestore;
    state.windowFocus=true;
    SFX.click(); addInteraction('Focus display');
    const view=displayFocusView();
    tweenCamera(view.position,view.target,false);
  }else{
    state.windowFocus=false;
    SFX.close(); addInteraction('Back to room');
    tweenCamera(HOME_VIEW.position,HOME_VIEW.target,state.autoRotateBeforeFocus);
  }
}

function updateViewTween(now=performance.now()){
  if(!state.viewTween) return;
  const tw=state.viewTween;
  const p=Math.min(1,(now-tw.start)/tw.duration);
  const e=1-Math.pow(1-p,3);
  camera.position.lerpVectors(tw.fromPos,tw.toPos,e);
  controls.target.lerpVectors(tw.fromTarget,tw.toTarget,e);
  camera.lookAt(controls.target);
  if(p>=1){
    state.viewTween=null;
    controls.enabled=true;
    controls.autoRotate=tw.restoreAutoRotate;
    autoDir=1;
    controls.update();
  }
}

// interaction
function updatePointer(cx,cy){ const r=canvas.getBoundingClientRect(); state.pointer.x=((cx-r.left)/r.width)*2-1; state.pointer.y=-((cy-r.top)/r.height)*2+1; }
let pointerStart={x:0,y:0};
let markerClickAt=0;
let pointerAutoRotate=controls.autoRotate;
let windowCandidate=false;
// Capture phase runs before OrbitControls' own pointerdown handler, so we can
// remember the auto-rotation state before a focus click switches it off.
canvas.addEventListener('pointerdown',e=>{
  pointerAutoRotate=controls.autoRotate;
  windowCandidate=false;
  if(!state.entered) return;
  updatePointer(e.clientX,e.clientY);
  state.raycaster.setFromCamera(state.pointer,camera);
  windowCandidate=state.raycaster.intersectObjects(state.windowMeshes,false).length>0;
},true);
canvas.addEventListener('pointermove',e=>updatePointer(e.clientX,e.clientY));
canvas.addEventListener('pointerdown',e=>{
  pointerStart={x:e.clientX,y:e.clientY};
  if(!state.entered) return;
  updatePointer(e.clientX,e.clientY);
  state.raycaster.setFromCamera(state.pointer,camera);
  const hits=state.raycaster.intersectObjects(state.markers,true);
  if(hits.length){
    markerClickAt=performance.now();
    SFX.click(); addInteraction('Marker click');
    let obj=hits[0].object; while(obj&&!obj.userData.panel) obj=obj.parent;
    if(obj?.userData.panel) openPanel(obj.userData.panel);
  }
});
canvas.addEventListener('click',e=>{
  if(!state.entered||state.viewTween) return;
  if(Math.hypot(e.clientX-pointerStart.x,e.clientY-pointerStart.y)>6) return;
  if(performance.now()-markerClickAt<300) return;
  updatePointer(e.clientX,e.clientY);
  state.raycaster.setFromCamera(state.pointer,camera);
  if(windowCandidate && state.raycaster.intersectObjects(state.windowMeshes,false).length) toggleWindowFocus(pointerAutoRotate);
});
controls.addEventListener('start',()=>{ if(state.entered) addInteraction('Camera drag'); controls.autoRotate=false; },{once:false});

window.addEventListener('resize',()=>{ const m=window.innerWidth<=640; const w=window.innerWidth; const h=m?Math.round(window.innerHeight*0.55):window.innerHeight; camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h); composer.setSize(w,h); bloom.setSize(w,h); if(state.windowFocus && !state.viewTween){ const view=displayFocusView(); camera.position.copy(view.position); controls.target.copy(view.target); controls.update(); } });
window.dispatchEvent(new Event('resize'));

// animate
function tick(){
  requestAnimationFrame(tick);
  const t=state.clock.getElapsedTime();
  if(state.viewTween){
    updateViewTween();
  }else{
    if(controls.autoRotate){
      const az=controls.getAzimuthalAngle();
      if(autoDir>0 && az<=AUTO_MIN+0.02) autoDir=-1;
      else if(autoDir<0 && az>=AUTO_MAX-0.02) autoDir=1;
      controls.autoRotateSpeed=AUTO_SPEED*autoDir;
    }
    controls.update();
  }
  state.markers.forEach((m,i)=>{ const d=m.userData; m.position.y=d.baseY+Math.sin(t*1.5+i)*0.04; d.glow.scale.setScalar(1+Math.sin(t*2+i)*0.12); d.ring.rotation.z+=0.006; });
  const pos=state.dust.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){ pos.array[i*3+1]+=0.0012; if(pos.array[i*3+1]>4.2) pos.array[i*3+1]=0.1; }
  pos.needsUpdate=true;
  screenMesh.material.emissiveIntensity=0.48+Math.sin(t*1.4)*0.04;
  if(state.screenCtx && state.screenTexture){
    const blink=Math.sin(t*3)>0;
    state.screenCtx.fillStyle=content.theme.bgDeep || '#0f1824'; state.screenCtx.fillRect(320,424,16,20);
    if(blink){ state.screenCtx.fillStyle=content.theme.nude || '#e7b46a'; state.screenCtx.fillRect(320,424,10,16); }
    state.screenTexture.needsUpdate=true;
  }
  if(state.windowTexture){
    const projects=Array.isArray(state.slideProjects)?state.slideProjects:[];
    if(projects.length && t-state.slideStart>=SLIDE_SECONDS){
      if(projects.length>1 && FADE_SECONDS>0){ state.slideFadeFrom=state.slideIndex; state.slideFadeStart=t; }
      state.slideIndex=(state.slideIndex+1)%projects.length;
      state.slideStart=t;
      state.slideProgress=0;
    }
    state.slideProgress=projects.length?Math.min(1,(t-state.slideStart)/SLIDE_SECONDS):0;
    const fading=state.slideFadeFrom>=0 && t-state.slideFadeStart<FADE_SECONDS;
    if(t-state.slideDrawAt>(fading?0.03:0.1)){ state.slideDrawAt=t; drawSlide(t); }
    if(state.slideFadeFrom>=0 && t-state.slideFadeStart>=FADE_SECONDS) state.slideFadeFrom=-1;
  }
  if(state.entered){
    state.raycaster.setFromCamera(state.pointer,camera);
    const hits=state.raycaster.intersectObjects(state.markers,true);
    let markerObj=hits.length?hits[0].object:null; while(markerObj&&!markerObj.userData.panel) markerObj=markerObj.parent;
    const windowHit=state.raycaster.intersectObjects(state.windowMeshes,false).length>0;
    canvas.style.cursor=(markerObj||windowHit)?'pointer':'grab';
    state.markers.forEach(m=>{ const a=markerObj===m; m.userData.core.material.emissiveIntensity=a?3.2:2.2; m.userData.glow.material.opacity=a?0.35:0.2; });
  }
  composer.render();
}
tick();
// The scene is fully built and the first frame is rendered by this point.
// Enable Enter here instead of relying on window.load or requestAnimationFrame:
// both may already have fired / be throttled while the top-level Supabase await
// above was pending or the tab was in the background.
markReady();
const requestedPanel = new URLSearchParams(location.search).get('panel');
if (requestedPanel && panels[requestedPanel]) {
  // Returning from a project image page: skip the loading screen so the
  // requested panel is visible immediately.
  loadingScreen.classList.add('is-hidden');
  hud.classList.add('is-visible');
  hud.setAttribute('aria-hidden', 'false');
  state.entered = true;
  openPanel(requestedPanel);
}
