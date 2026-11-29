/* =========================================================
   Rafid Imran Mahaddi — portfolio interactions
   ========================================================= */

const prefersReduced = window.matchMedia(
  "(prefers-reduced-motion: reduce)"
).matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;

/* ---------- page load ---------- */

function revealPage() {
  document.body.classList.add("loaded");
}

if (document.readyState === "complete") {
  revealPage();
} else {
  window.addEventListener("load", revealPage, { once: true });
}
window.setTimeout(revealPage, 1500);

/* ---------- footer year ---------- */

const year = document.getElementById("year");
if (year) year.textContent = String(new Date().getFullYear());

/* ---------- scroll progress + header ---------- */

const header = document.querySelector(".site-header");
const progress = document.querySelector(".scroll-progress");
let lastScrollY = window.scrollY;
let scrollTicking = false;

function updateScrollUI() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;

  if (header) {
    header.classList.toggle("is-scrolled", y > 24);
    header.classList.toggle("is-hidden", y > lastScrollY && y > 260);
  }

  if (progress) {
    const ratio = max > 0 ? Math.min(y / max, 1) : 0;
    progress.style.transform = `scaleX(${ratio})`;
  }

  lastScrollY = y;
  scrollTicking = false;
}

window.addEventListener(
  "scroll",
  () => {
    if (!scrollTicking) {
      scrollTicking = true;
      requestAnimationFrame(updateScrollUI);
    }
  },
  { passive: true }
);
updateScrollUI();

/* ---------- reveal on scroll ---------- */

const revealElements = Array.from(document.querySelectorAll(".reveal"));

if (!prefersReduced && "IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        revealObserver.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" }
  );

  for (const el of revealElements) {
    const siblings = Array.from(el.parentElement?.children || []).filter((c) =>
      c.classList.contains("reveal")
    );
    const index = siblings.indexOf(el);
    el.style.setProperty("--delay", `${Math.min(index, 5) * 70}ms`);
    revealObserver.observe(el);
  }
} else {
  for (const el of revealElements) el.classList.add("is-visible");
}

/* ---------- custom cursor ---------- */

if (finePointer && !prefersReduced) {
  const cursor = document.querySelector(".cursor");

  if (cursor) {
    let currentX = window.innerWidth / 2;
    let currentY = window.innerHeight / 2;
    let targetX = currentX;
    let targetY = currentY;

    window.addEventListener(
      "pointermove",
      (event) => {
        targetX = event.clientX;
        targetY = event.clientY;
        cursor.classList.remove("is-hidden");
      },
      { passive: true }
    );

    document.addEventListener("pointerleave", () => {
      cursor.classList.add("is-hidden");
    });

    const hoverTargets = document.querySelectorAll(
      "a, button, .project, .service, .portrait-frame"
    );
    for (const el of hoverTargets) {
      el.addEventListener("pointerenter", () =>
        cursor.classList.add("is-hover")
      );
      el.addEventListener("pointerleave", () =>
        cursor.classList.remove("is-hover")
      );
    }

    const follow = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      cursor.style.transform = `translate(${currentX}px, ${currentY}px) translate(-50%, -50%)`;
      requestAnimationFrame(follow);
    };
    follow();
  }
}

/* ---------- magnetic buttons ---------- */

if (finePointer && !prefersReduced) {
  const magnets = document.querySelectorAll(".magnetic");

  for (const el of magnets) {
    el.addEventListener("pointermove", (event) => {
      const rect = el.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      el.style.transform = `translate(${dx * 0.16}px, ${dy * 0.16}px)`;
    });

    el.addEventListener("pointerleave", () => {
      el.style.transform = "";
    });
  }
}

/* ---------- copy email ---------- */

const copyButton = document.querySelector(".copy-email");

if (copyButton) {
  const originalLabel = copyButton.textContent.trim();

  copyButton.addEventListener("click", async () => {
    const email = copyButton.dataset.email || "";
    if (!email) return;

    try {
      await navigator.clipboard.writeText(email);
      copyButton.textContent = "Copied ✓";
      window.setTimeout(() => {
        copyButton.textContent = originalLabel;
      }, 2000);
    } catch {
      window.location.href = `mailto:${email}`;
    }
  });
}

/* ---------- hero canvas: flow field ---------- */

const canvas = document.getElementById("hero-canvas");
const hero = document.querySelector(".hero");

if (canvas && hero && canvas.getContext) {
  const ctx = canvas.getContext("2d");
  const palette = [
    "241, 161, 126",
    "163, 170, 90",
    "231, 180, 106",
    "18, 18, 17",
  ];

  let width = 0;
  let height = 0;
  let particles = [];
  let running = false;
  let frameID = 0;
  let time = 0;
  let lastFrame = 0;
  let resizeFrame = 0;

  const pointer = { x: -9999, y: -9999, active: false };

  function makeParticle() {
    return {
      x: Math.random() * width,
      y: Math.random() * height,
      speed: 0.35 + Math.random() * 0.95,
      length: 7 + Math.random() * 26,
      alpha: 0.07 + Math.random() * 0.2,
      color: palette[Math.floor(Math.random() * palette.length)],
      life: 0,
      maxLife: 220 + Math.random() * 420,
    };
  }

  function seedParticles() {
    const count = Math.max(
      90,
      Math.min(620, Math.floor((width * height) / 2600))
    );
    particles = Array.from({ length: count }, makeParticle);
  }

  function flowAngle(x, y, t) {
    const nx = width ? x / width : 0;
    const ny = height ? y / height : 0;

    return (
      Math.sin(nx * 3.4 + t * 0.22) * Math.PI +
      Math.cos(ny * 2.9 - t * 0.18) * Math.PI * 0.62 +
      Math.sin((nx + ny) * 2.2 + t * 0.11) * Math.PI * 0.38
    );
  }

  function drawFrame(dt) {
    time += dt;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineCap = "round";

    for (const p of particles) {
      let angle = flowAngle(p.x, p.y, time);

      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const distance = Math.hypot(dx, dy);

        if (distance < 190 && distance > 0.001) {
          const force = (1 - distance / 190) * 1.5;
          angle += force;
          p.x += (dx / distance) * force * 1.3;
          p.y += (dy / distance) * force * 1.3;
        }
      }

      const endX = p.x + Math.cos(angle) * p.length;
      const endY = p.y + Math.sin(angle) * p.length;

      ctx.strokeStyle = `rgba(${p.color}, ${p.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      p.x += Math.cos(angle) * p.speed * dt * 60;
      p.y += Math.sin(angle) * p.speed * dt * 60;
      p.life += 1;

      if (
        p.life > p.maxLife ||
        p.x < -30 ||
        p.x > width + 30 ||
        p.y < -30 ||
        p.y > height + 30
      ) {
        Object.assign(p, makeParticle());
      }
    }
  }

  function drawStill() {
    time = 0;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
    ctx.lineCap = "round";

    for (const p of particles) {
      const angle = flowAngle(p.x, p.y, 0);
      ctx.strokeStyle = `rgba(${p.color}, ${p.alpha})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(
        p.x + Math.cos(angle) * p.length,
        p.y + Math.sin(angle) * p.length
      );
      ctx.stroke();
    }
  }

  function animate(now) {
    if (!running) return;
    if (!lastFrame) lastFrame = now;
    const dt = Math.min((now - lastFrame) / 1000, 0.05);
    lastFrame = now;
    drawFrame(dt);
    frameID = requestAnimationFrame(animate);
  }

  function start() {
    if (running || prefersReduced) return;
    running = true;
    lastFrame = 0;
    frameID = requestAnimationFrame(animate);
  }

  function stop() {
    running = false;
    cancelAnimationFrame(frameID);
  }

  function resize() {
    const rect = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    seedParticles();

    if (prefersReduced) {
      drawStill();
    } else if (running) {
      drawFrame(0);
    }
  }

  function scheduleResize() {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(resize);
  }

  hero.addEventListener(
    "pointermove",
    (event) => {
      const rect = hero.getBoundingClientRect();
      pointer.x = event.clientX - rect.left;
      pointer.y = event.clientY - rect.top;
      pointer.active = true;
    },
    { passive: true }
  );

  hero.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(scheduleResize).observe(hero);
  } else {
    window.addEventListener("resize", scheduleResize, { passive: true });
  }

  if ("IntersectionObserver" in window) {
    const canvasObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((entry) => entry.isIntersecting);
        if (visible && !document.hidden) start();
        else stop();
      },
      { threshold: 0.01 }
    );
    canvasObserver.observe(hero);
  } else {
    start();
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else if (!prefersReduced) start();
  });

  resize();
  if (!prefersReduced && !("IntersectionObserver" in window)) start();
}
