(function () {
  'use strict';

  const PC = window.PortfolioContent;
  const backend = window.PortfolioBackend;
  const root = document.getElementById('project-root');

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  // Google Drive share links point to a webpage, not an image. Use Google's
  // CORS-friendly image endpoint, with a few fallbacks.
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
    if (!urls.length) return;
    let i = 0;
    const tryNext = () => { if (i < urls.length) img.src = urls[i++]; };
    img.addEventListener('error', tryNext);
    tryNext();
  }

  function projectImages(project) {
    const urls = [];
    const add = value => {
      const url = String(value || '').trim();
      if (url && urls.indexOf(url) === -1) urls.push(url);
    };
    add(project && project.image);
    const gallery = project && project.gallery;
    if (Array.isArray(gallery)) gallery.forEach(add);
    return urls;
  }

  async function loadProject() {
    let data = null;
    if (backend && backend.isConfigured()) {
      try {
        data = await backend.loadContent();
      } catch (error) {
        data = null;
      }
    }
    if (!data || !Array.isArray(data.projects)) data = PC.load();

    const id = new URLSearchParams(location.search).get('id') || '';
    const projects = Array.isArray(data.projects) ? data.projects : [];
    const project = projects.find(item => item && item.id === id) || projects[0];
    root.replaceChildren();

    if (!project) {
      root.append(el('p', 'detail-status', 'No projects have been added yet.'));
      return;
    }

    const head = el('div', 'detail-head');
    const kicker = [project.tag, project.year].filter(Boolean).join(' / ');
    head.append(el('p', 'detail-kicker', kicker || 'Project'));
    head.append(el('h1', '', project.title || 'Untitled project'));
    if (project.description) head.append(el('p', 'detail-desc', project.description));
    if (Array.isArray(project.chips) && project.chips.length) {
      const chips = el('div', 'card-chips');
      project.chips.forEach(chip => chips.append(el('span', '', chip)));
      head.append(chips);
    }
    root.append(head);

    const images = projectImages(project);
    if (!images.length) {
      root.append(el('p', 'detail-status', 'No images have been added to this project yet.'));
      return;
    }

    const grid = el('div', 'detail-grid');
    images.forEach((src, index) => {
      const figure = el('figure', 'detail-shot');
      const link = el('a', 'detail-shot-link');
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const img = el('img');
      setImageSrc(img, src);
      img.alt = `${project.title || 'Project'} image ${index + 1}`;
      img.loading = index > 1 ? 'lazy' : 'eager';
      img.addEventListener('load', () => { link.href = img.currentSrc || src; });
      link.href = src;
      link.append(img);
      figure.append(link, el('figcaption', '', String(index + 1).padStart(2, '0')));
      grid.append(figure);
    });
    root.append(grid);
  }

  loadProject();
})();
