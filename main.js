import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];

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

const PALETTE = {
  bg: 0x111110, wall: 0x1f1e1b, wallDark: 0x191816, floor: 0x161514, wood: 0x3a332a, darkWood: 0x2a2520,
  fabric: 0x242320, metal: 0x171615, pewter: 0xdfdfe3, shell: 0xf1a17e, olive: 0xa3aa5a, nude: 0xe7b46a,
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
    } catch (e) { enabled = false; }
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

const state = {
  ready: false, entered: false, activePanel: null, quality: 'high',
  markers: [], raycaster: new THREE.Raycaster(), pointer: new THREE.Vector2(-2, -2),
  clock: new THREE.Clock(), dust: null, screenCanvas: null, screenCtx: null, screenTexture: null,
  interactions: 0,
};

function addInteraction(label) {
  state.interactions++;
  if (interactionEl) interactionEl.textContent = `${state.interactions} / 12`;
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
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.bg);
scene.fog = new THREE.FogExp2(PALETTE.bg, 0.028);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 50);
camera.position.set(6.2, 3.2, 6.8);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0.2, 1.35, -1.2);
controls.enableDamping = true; controls.dampingFactor = 0.045;
controls.enablePan = true;
controls.minDistance = 3.8; controls.maxDistance = 10;
controls.maxPolarAngle = Math.PI * 0.55; controls.minPolarAngle = Math.PI * 0.22;
controls.minAzimuthAngle = -Math.PI * 0.6; controls.maxAzimuthAngle = Math.PI * 0.65;
controls.rotateSpeed = 0.5;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.3;

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.25, 0.8, 0.85);
composer.addPass(bloom);

// ---- helpers (texture/material/geom) ----
function makeCanvasTexture(w,h,draw){ const c=document.createElement('canvas'); c.width=w; c.height=h; const ctx=c.getContext('2d'); draw(ctx,w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; return {canvas:c,ctx,texture:t}; }
function woodTexture(base='#3b332a',grain='#2a241c'){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,w,h); g.addColorStop(0,base); g.addColorStop(1,'#302920'); ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    for(let i=0;i<220;i++){ ctx.strokeStyle=grain; ctx.globalAlpha=0.03+Math.random()*0.08; ctx.lineWidth=0.8+Math.random()*2.8; ctx.beginPath(); const y=Math.random()*h; ctx.moveTo(0,y); for(let x=0;x<=w;x+=20){ ctx.lineTo(x,y+Math.sin(x*0.018+i*0.7)*7+(Math.random()-0.5)*2); } ctx.stroke(); }
    ctx.globalAlpha=0.06; for(let k=0;k<5;k++){ const kx=Math.random()*w, ky=Math.random()*h; ctx.strokeStyle='#241e18'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.ellipse(kx,ky,8+Math.random()*12,4+Math.random()*6,Math.random()*0.5,0,Math.PI*2); ctx.stroke(); }
    ctx.globalAlpha=0.035; for(let i=0;i<3500;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=1;
  }).texture;
}
function wallTexture(){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h); g.addColorStop(0,'#24221e'); g.addColorStop(0.7,'#1e1d1a'); g.addColorStop(1,'#191815'); ctx.fillStyle=g; ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=0.05; for(let i=0;i<6000;i++){ ctx.fillStyle=Math.random()>0.55?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=0.025; for(let i=0;i<18;i++){ ctx.fillStyle='#000'; ctx.fillRect(Math.random()*w,Math.random()*h,40+Math.random()*120,20+Math.random()*80); }
    ctx.globalAlpha=0.05; ctx.strokeStyle='rgba(255,255,255,0.04)'; for(let i=0;i<5;i++){ ctx.beginPath(); ctx.moveTo(Math.random()*w,0); ctx.lineTo(Math.random()*w,h); ctx.stroke(); }
    ctx.globalAlpha=1;
  }).texture;
}
function floorTexture(){
  return makeCanvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#151412'; ctx.fillRect(0,0,w,h);
    const plankH=64;
    for(let y=0;y<h;y+=plankH){
      const offset = (Math.floor(y/plankH)%2)*96;
      for(let x=-96;x<w;x+=192){
        const px=x+offset;
        ctx.fillStyle=`rgba(255,255,255,${0.01+Math.random()*0.025})`; ctx.fillRect(px+1,y+1,190,plankH-2);
        ctx.strokeStyle='rgba(0,0,0,0.35)'; ctx.lineWidth=2; ctx.strokeRect(px,y,192,plankH);
        ctx.globalAlpha=0.04; ctx.strokeStyle='#8a7a62';
        for(let i=0;i<8;i++){ ctx.beginPath(); const gy=y+8+Math.random()*(plankH-16); ctx.moveTo(px+6,gy); ctx.lineTo(px+186,gy+(Math.random()-0.5)*6); ctx.stroke(); }
        ctx.globalAlpha=1;
      }
    }
    ctx.globalAlpha=0.04; for(let i=0;i<4000;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1); }
    ctx.globalAlpha=1;
  }).texture;
}

const woodTex = woodTexture(); woodTex.wrapS=woodTex.wrapT=THREE.RepeatWrapping; woodTex.repeat.set(1.5,1.5);
const wallTex = wallTexture(); wallTex.wrapS=wallTex.wrapT=THREE.RepeatWrapping; wallTex.repeat.set(2,1.5);
const floorTex = floorTexture(); floorTex.wrapS=floorTex.wrapT=THREE.RepeatWrapping; floorTex.repeat.set(4,4);
function fabricTexture(){ return makeCanvasTexture(256,256,(ctx,w,h)=>{ ctx.fillStyle='#242320'; ctx.fillRect(0,0,w,h); ctx.globalAlpha=0.08; for(let y=0;y<h;y+=4){ ctx.fillStyle='#fff'; ctx.fillRect(0,y,w,1); } for(let x=0;x<w;x+=4){ ctx.fillStyle='#000'; ctx.fillRect(x,0,1,h); } ctx.globalAlpha=0.05; for(let i=0;i<2000;i++){ ctx.fillStyle=Math.random()>0.5?'#fff':'#000'; ctx.fillRect(Math.random()*w,Math.random()*h,1,1);} ctx.globalAlpha=1; }).texture; }
const fabricTex = fabricTexture(); fabricTex.wrapS=fabricTex.wrapT=THREE.RepeatWrapping; fabricTex.repeat.set(2,2);

function screenDisplay(){
  const d = makeCanvasTexture(1024,640,(ctx,w,h)=>{
    ctx.fillStyle='#0f1824'; ctx.fillRect(0,0,w,h);
    ctx.fillStyle='rgba(241,161,126,0.15)'; ctx.fillRect(40,40,200,6);
    ctx.fillStyle='#dfe3ea'; ctx.font='bold 42px Georgia'; ctx.fillText('Rafid Imran Mahaddi',40,110);
    ctx.fillStyle='rgba(223,223,227,0.55)'; ctx.font='20px monospace'; ctx.fillText('DESIGNER & CREATIVE DEVELOPER',40,145);
    ctx.strokeStyle='rgba(223,223,227,0.1)'; ctx.strokeRect(40,190,400,170); ctx.strokeRect(470,190,200,170);
    ctx.fillStyle='rgba(163,170,90,0.8)'; ctx.fillRect(60,220,120,6);
    ctx.fillStyle='rgba(223,223,227,0.2)'; for(let i=0;i<5;i++) ctx.fillRect(60,250+i*24,340-i*30,6);
    ctx.fillStyle='#e7b46a'; ctx.font='18px monospace'; ctx.fillText('> interactive portfolio ready_',60,440);
  });
  state.screenCanvas=d.canvas; state.screenCtx=d.ctx; state.screenTexture=d.texture; return d.texture;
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

// ---- build scene (abbreviated but complete) ----
B(14,0.3,12,M.floor,0,-0.15,0);
B(14,6,0.2,M.wall,0,2.7,-4.4);
B(0.2,6,12,M.wall,-5.4,2.7,0);
B(0.2,6,5,M.wall,5.4,2.7,-2.1);
B(0.2,1.4,4,M.wall,5.4,0.4,2.2);
// rug
C(2.2,2.2,0.03,48,new THREE.MeshStandardMaterial({color:0x282622,roughness:1}),0.5,0.015,0.8);
const rugRing=new THREE.Mesh(new THREE.RingGeometry(1.8,1.95,48),new THREE.MeshStandardMaterial({color:PALETTE.shell,roughness:0.9,side:THREE.DoubleSide})); rugRing.rotation.x=-Math.PI/2; rugRing.position.set(0.5,0.035,0.8); scene.add(rugRing);
// window
B(4,2.8,0.12,M.darkWood,0,3.1,-4.32);
const pane=new THREE.Mesh(new THREE.PlaneGeometry(3.6,2.3),new THREE.MeshStandardMaterial({color:0x15202f,emissive:0x0a1020,emissiveIntensity:0.7,roughness:0.1})); pane.position.set(0,3.1,-4.26); scene.add(pane);
for(let i=0;i<20;i++){ const bw=0.1+Math.random()*0.3,bh=0.15+Math.random()*1.0; const b=new THREE.Mesh(new THREE.PlaneGeometry(bw,bh),new THREE.MeshBasicMaterial({color:0x080c14,transparent:true,opacity:0.85})); b.position.set(-1.6+i*0.17,2.1+bh/2,-4.27); scene.add(b); }
const moon=new THREE.Mesh(new THREE.CircleGeometry(0.14,32),new THREE.MeshBasicMaterial({color:0xfff3d8})); moon.position.set(1.2,3.8,-4.25); scene.add(moon);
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
const dustGeo=new THREE.BufferGeometry(); const dp=new Float32Array(100*3);
for(let i=0;i<100;i++){ dp[i*3]=(Math.random()-0.5)*7; dp[i*3+1]=0.2+Math.random()*4; dp[i*3+2]=(Math.random()-0.5)*6; }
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
  ctx.fillText(text, c.width/2, c.height/2+1);
  const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.SpriteMaterial({map:tex, transparent:true, depthTest:false, depthWrite:false});
  const sprite=new THREE.Sprite(mat);
  sprite.scale.set(1.25, 0.32, 1);
  sprite.renderOrder=10;
  return sprite;
}
function makeMarker(label,panel,color,pos,actionText){
  const g=new THREE.Group(); g.position.copy(pos);
  const glow=new THREE.Mesh(new THREE.SphereGeometry(0.16,16,16),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.2}));
  const core=new THREE.Mesh(new THREE.SphereGeometry(0.06,16,16),new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2.2}));
  const ring=new THREE.Mesh(new THREE.RingGeometry(0.1,0.12,32),new THREE.MeshBasicMaterial({color,transparent:true,opacity:0.75,side:THREE.DoubleSide})); ring.rotation.x=-Math.PI/2; ring.position.y=-0.26;
  const labelSprite=makeLabel(actionText || label);
  labelSprite.position.set(0, 0.42, 0);
  g.add(glow,core,ring,labelSprite); g.userData={type:'marker',panel,label,glow,core,ring,labelSprite,baseY:pos.y}; scene.add(g); state.markers.push(g);
}
makeMarker('Projects','projects',PALETTE.shell,new THREE.Vector3(-1.1,2.2,-2.8),'Projects');
makeMarker('Experience','experience',PALETTE.nude,new THREE.Vector3(2.7,2.3,-4.1),'Experience');
makeMarker('About','about',PALETTE.olive,new THREE.Vector3(-3.2,3.5,-4.1),'About');
makeMarker('Contact','contact',PALETTE.pewter,new THREE.Vector3(1.0,2.2,-2.8),'Contact');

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
function markReady(){ setProgress(100); clearInterval(progTimer); state.ready=true; enterBtn.disabled=false; if(loadingSub) loadingSub.textContent='Scene ready'; }
THREE.DefaultLoadingManager.onLoad=markReady;
window.addEventListener('load',()=>setTimeout(markReady,700));
enterBtn.addEventListener('click',()=>{ SFX.enter(); addInteraction('Enter scene'); loadingScreen.classList.add('is-hidden'); hud.classList.add('is-visible'); hud.setAttribute('aria-hidden','false'); state.entered=true; SFX.enable(); });
enterFlat.addEventListener('click',()=>{ SFX.click(); document.documentElement.classList.add('flat'); document.body.style.overflow='auto'; });

// sound/quality
soundBtn?.addEventListener('click',()=>{ const on=SFX.toggle(); soundBtn.textContent=on?'SFX':'MUT'; soundBtn.classList.toggle('is-off',!on); addInteraction(on?'Sound on':'Sound off'); });
qualityBtn?.addEventListener('click',()=>{ SFX.click(); const high=state.quality==='high'; state.quality=high?'low':'high'; renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,high?1:1.75)); renderer.shadowMap.enabled=!high; bloom.strength=high?0.12:0.25; qualityBtn.textContent=high?'LQ':'HQ'; addInteraction(high?'Quality low':'Quality high'); });

// interaction
function updatePointer(cx,cy){ const r=canvas.getBoundingClientRect(); state.pointer.x=((cx-r.left)/r.width)*2-1; state.pointer.y=-((cy-r.top)/r.height)*2+1; }
canvas.addEventListener('pointermove',e=>updatePointer(e.clientX,e.clientY));
canvas.addEventListener('pointerdown',e=>{ if(!state.entered) return; updatePointer(e.clientX,e.clientY); state.raycaster.setFromCamera(state.pointer,camera); const hits=state.raycaster.intersectObjects(state.markers,true); if(hits.length){ SFX.click(); addInteraction('Marker click'); let obj=hits[0].object; while(obj&&!obj.userData.panel) obj=obj.parent; if(obj?.userData.panel) openPanel(obj.userData.panel); } });
controls.addEventListener('start',()=>{ if(state.entered) addInteraction('Camera drag'); controls.autoRotate=false; },{once:false});

window.addEventListener('resize',()=>{ const m=window.innerWidth<=640; const w=window.innerWidth; const h=m?Math.round(window.innerHeight*0.55):window.innerHeight; camera.aspect=w/h; camera.updateProjectionMatrix(); renderer.setSize(w,h); composer.setSize(w,h); bloom.setSize(w,h); });
window.dispatchEvent(new Event('resize'));

// animate
function tick(){
  requestAnimationFrame(tick);
  const t=state.clock.getElapsedTime();
  controls.update();
  state.markers.forEach((m,i)=>{ const d=m.userData; m.position.y=d.baseY+Math.sin(t*1.5+i)*0.04; d.glow.scale.setScalar(1+Math.sin(t*2+i)*0.12); d.ring.rotation.z+=0.006; });
  const pos=state.dust.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){ pos.array[i*3+1]+=0.0012; if(pos.array[i*3+1]>4.2) pos.array[i*3+1]=0.1; }
  pos.needsUpdate=true;
  if(state.screenMat && state.screenTexture && state.screenCtx){ screenMesh.material.emissiveIntensity=0.48+Math.sin(t*1.4)*0.04; }
  if(state.screenCtx && state.screenTexture){ const blink=Math.sin(t*3)>0; state.screenCtx.fillStyle='#0f1824'; state.screenCtx.fillRect(320,424,16,20); if(blink){ state.screenCtx.fillStyle='#e7b46a'; state.screenCtx.fillRect(320,424,10,16); } state.screenTexture.needsUpdate=true; }
  // hover
  if(state.entered){
    state.raycaster.setFromCamera(state.pointer,camera);
    const hits=state.raycaster.intersectObjects(state.markers,true);
    let obj=hits.length?hits[0].object:null; while(obj&&!obj.userData.panel) obj=obj.parent;
    canvas.style.cursor=obj?'pointer':'grab';
    state.markers.forEach(m=>{ const a=obj===m; m.userData.core.material.emissiveIntensity=a?3.2:2.2; m.userData.glow.material.opacity=a?0.35:0.2; });
  }
  composer.render();
}
tick();
