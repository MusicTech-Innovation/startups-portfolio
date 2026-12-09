/* Portfolio page + one-pager viewer.
   Content comes from data/site.json and data/companies.json (edited through the admin).
   The viewer opens at ?c=<company-name> and renders the PDF with PDF.js (vendor/pdfjs). */
{
  const PDFJS_BASE = window.__PDFJS_BASE__ || 'vendor/pdfjs/';

  // The three themes. Names and descriptions come from data/site.json (editable in the admin);
  // these are only the fallback. The id is what companies point to and what links use (?theme=health).
  const DEFAULT_THEMES = [
    { id: 'health', name: 'Health & Wellbeing', description: 'Hearing, neuroscience, longevity, accessibility and care' },
    { id: 'media', name: 'Media & Entertainment', description: 'Music, studios, video, gaming and the creator economy' },
    { id: 'industry', name: 'Deep Tech & Industry', description: 'Defense, mobility, climate, infrastructure and smart devices' }
  ];

  const $ = id => document.getElementById(id);
  const slugify = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const asset = p => !p ? '' : /^(https?:|data:|blob:)/i.test(p) ? p : String(p).trim().replace(/^\/+/, '');
  const safeUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

  function h(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  }
  const icon = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = d; return s; };
  const EXT = '<path d="M8 16 16 8M10 8h6v6"/>';
  const DOC = '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>';

  let SITE = {}, ALL = [], THEMES = [], gridScroll = 0, viewerToken = 0;
  const state = { theme: 'all', q: '' };
  const themeName = id => (THEMES.find(t => t.id === id) || {}).name || '';
  // Exit band text: "Acquired by BandLab in 2026" or "Now part of Ondas since 2026".
  const exitText = e => !e ? '' : e.type === 'merged'
    ? (e.by ? `Now part of ${e.by}` : 'Exit') + (e.year ? ` since ${e.year}` : '')
    : (e.by ? `Acquired by ${e.by}` : 'Acquired') + (e.year ? ` in ${e.year}` : '');
  const TROPHY = '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 6h3a3 3 0 0 1-3 4M7 6H4a3 3 0 0 0 3 4"/>';

  async function getJSON(path) {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(path + ' ' + r.status);
    return r.json();
  }

  async function load() {
    let site = {}, list = [];
    try {
      if (window.__PREVIEW__) ({ site, companies: list } = window.__PREVIEW__);
      else [site, list] = await Promise.all([getJSON('data/site.json').catch(() => ({})), getJSON('data/companies.json')]);
    } catch (e) {
      $('grid').replaceChildren(h('p', { class: 'status', text: 'The startup list could not be loaded. Refresh the page to try again.' }));
      return;
    }
    SITE = site || {};
    const given = Array.isArray(SITE.themes) && SITE.themes.length ? SITE.themes : DEFAULT_THEMES;
    THEMES = given.filter(t => t && t.id).map(t => ({ id: slugify(t.id), name: String(t.name || t.id).trim(), description: String(t.description || '').trim() }));
    const raw = Array.isArray(list) ? list : (list && list.companies) || [];
    const seen = new Set();
    ALL = raw.filter(c => c && c.name && c.visible !== false && c.visible !== 'false').map(c => {
      let slug = slugify(c.name) || 'company';
      while (seen.has(slug)) slug += '-2';
      seen.add(slug);
      const themes = (Array.isArray(c.themes) ? c.themes : c.themes ? [c.themes] : [])
        .map(slugify).filter((t, i, a) => THEMES.some(x => x.id === t) && a.indexOf(t) === i);
      const pdf = asset(c.pdf), url = safeUrl(c.url);
      let kind = c.link_type === 'website' ? 'website' : 'pdf';
      if (kind === 'pdf' && !pdf) kind = url ? 'website' : 'none';
      if (kind === 'website' && !url) kind = pdf ? 'pdf' : 'none';
      const exitType = ['acquired', 'merged'].includes(c.exit_type) ? c.exit_type : '';
      const year = String(c.exit_year || '').trim();
      const exit = exitType ? { type: exitType, by: String(c.acquirer || '').trim(), year: /^\d{4}$/.test(year) ? year : '' } : null;
      const logoBg = /^#[0-9A-Fa-f]{6}$/.test(String(c.logo_bg || '').trim()) ? String(c.logo_bg).trim() : '';
      return { name: String(c.name).trim(), slug, logo: asset(c.logo), logoBg, description: String(c.description || '').trim(), themes, pdf, url, kind, exit };
    });
    if (SITE.sort !== 'manual') ALL.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

    for (const t of THEMES) t.n = ALL.filter(c => c.themes.includes(t.id)).length;

    applySite();
    buildChips();
    route();
  }

  function applySite() {
    const s = SITE;
    if (/^#[0-9a-f]{6}$/i.test(s.accent || '')) {
      const hex = s.accent, n = parseInt(hex.slice(1), 16);
      const lum = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
      const L = .2126 * lum[0] + .7152 * lum[1] + .0722 * lum[2];
      document.documentElement.style.setProperty('--accent', hex);
      document.documentElement.style.setProperty('--on-accent', L > .45 ? '#1C1830' : '#fff');
      document.documentElement.style.setProperty('--tint', `color-mix(in srgb, ${hex} 11%, var(--surface))`);
      const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = hex;
    }
    $('band').classList.toggle('light', s.header_style === 'light');
    if (s.header_logo) {
      const img = $('brand-logo');
      img.src = asset(s.header_logo); img.alt = s.wordmark_main ? [s.wordmark_main, s.wordmark_sub].filter(Boolean).join(' ') : 'Logo';
      img.hidden = false; $('brand-mark').hidden = true; $('brand-words').hidden = true;
    }
    if (s.wordmark_main) $('wm1').textContent = s.wordmark_main;
    if (s.wordmark_sub != null) { $('wm2').textContent = s.wordmark_sub; $('wm2').hidden = !s.wordmark_sub; }
    if (s.title) $('title').textContent = s.title;
    if (s.intro != null) { $('intro').textContent = s.intro; $('intro').hidden = !s.intro; }
    $('footer-text').textContent = s.footer || '';
    const mail = String(s.contact_email || '').trim();
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { const a = $('footer-mail'); a.href = 'mailto:' + mail; a.textContent = mail; a.hidden = false; }
  }

  /* ---------------- Portfolio grid ---------------- */
  function buildChips() {
    const mk = (id, name, n, desc) => {
      const b = h('button', { class: 'theme', type: 'button', 'data-id': id },
        h('span', { class: 'th-top' }, h('span', { class: 'th-name', text: name }), h('span', { class: 'th-n', text: String(n) })),
        desc ? h('span', { class: 'th-desc', text: desc }) : null);
      b.addEventListener('click', () => setTheme(id));
      return b;
    };
    $('chips').replaceChildren(mk('all', 'All startups', ALL.length, 'The full portfolio'), ...THEMES.map(t => mk(t.id, t.name, t.n, t.description)));
    $('controls').hidden = ALL.length === 0;
  }

  function card(c) {
    const logo = h('span', { class: c.logoBg ? 'logo filled' : 'logo' });
    if (c.logoBg) logo.style.background = c.logoBg;
    const fallback = () => logo.replaceChildren(h('span', { class: 'fb', text: c.name }));
    if (c.logo) {
      const img = h('img', { src: c.logo, alt: c.name + ' logo', loading: 'lazy', decoding: 'async' });
      img.addEventListener('error', fallback);
      logo.append(img);
    } else fallback();

    const band = c.exit ? h('span', { class: 'exit', 'data-type': c.exit.type }, icon(TROPHY), h('span', { text: exitText(c.exit) })) : null;
    const tags = h('span', { class: 'tags' }, ...c.themes.map(t => h('span', { class: 'tag', 'data-t': t, text: themeName(t) })));
    let kind = null;
    if (c.kind === 'pdf') kind = h('span', { class: 'kind' }, icon(DOC), 'One-pager');
    if (c.kind === 'website') kind = h('span', { class: 'kind' }, 'Website', icon(EXT));
    const meta = h('span', { class: 'meta' },
      h('span', { class: 'top' }, h('span', { class: 'nm', text: c.name }), kind),
      c.description ? h('span', { class: 'ds', text: c.description }) : null,
      tags);

    if (c.kind === 'none') return h('div', { class: 'card' }, logo, band, meta);
    const a = c.kind === 'website'
      ? h('a', { class: 'card', href: c.url, target: '_blank', rel: 'noopener', 'aria-label': `${c.name}, website (opens in a new tab)` }, logo, band, meta)
      : h('a', { class: 'card', href: '?c=' + encodeURIComponent(c.slug), 'aria-label': `${c.name}, one-pager` }, logo, band, meta);
    if (c.kind === 'pdf') a.addEventListener('click', e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault(); gridScroll = window.scrollY;
      history.pushState({ app: 1 }, '', '?c=' + encodeURIComponent(c.slug));
      route();
    });
    return a;
  }

  function renderGrid() {
    const q = state.q.trim().toLowerCase();
    const list = ALL.filter(c =>
      (state.theme === 'all' || c.themes.includes(state.theme)) &&
      (!q || [c.name, c.description, ...c.themes.map(themeName)].join(' ').toLowerCase().includes(q)));
    $('grid').replaceChildren(...list.map(card));
    $('empty').hidden = list.length > 0 || ALL.length === 0;
    if (!ALL.length) $('grid').replaceChildren(h('p', { class: 'status', text: 'No startups have been added yet.' }));
    for (const b of $('chips').children) b.setAttribute('aria-pressed', String(b.dataset.id === state.theme));
    const th = THEMES.find(t => t.id === state.theme);
    const exits = ALL.filter(c => c.exit).length;
    $('count').textContent = th
      ? `${list.length} of ${ALL.length} startups in ${th.name}`
      : q ? `${list.length} of ${ALL.length} startups match your search`
      : `${ALL.length} startups across ${THEMES.length} themes` + (exits ? `, including ${exits} ${exits === 1 ? 'exit' : 'exits'}` : '');
  }

  function syncUrl() {
    const p = new URLSearchParams();
    if (state.theme !== 'all') p.set('theme', state.theme);
    if (state.q.trim()) p.set('q', state.q.trim());
    const qs = p.toString();
    history.replaceState(history.state, '', qs ? '?' + qs : location.pathname);
  }
  function setTheme(id) { state.theme = id; renderGrid(); syncUrl(); }

  function showGrid(p) {
    viewerToken++;
    document.body.classList.remove('viewing');
    $('viewer-view').hidden = true; $('grid-view').hidden = false;
    document.title = SITE.page_title || document.title;
    const want = p.get('theme');
    state.theme = THEMES.some(t => t.id === want) ? want : 'all';
    state.q = p.get('q') || '';
    $('q').value = state.q;
    renderGrid();
    requestAnimationFrame(() => window.scrollTo(0, gridScroll));
  }

  /* ---------------- One-pager viewer ---------------- */
  let pdfjsReady = null;
  function loadPdfjs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return pdfjsReady ||= new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = PDFJS_BASE + 'pdf.min.js';
      s.onload = () => window.pdfjsLib ? res(window.pdfjsLib) : rej(new Error('pdf.js missing'));
      s.onerror = () => { pdfjsReady = null; rej(new Error('pdf.js failed to load')); };
      document.head.append(s);
    });
  }

  function vStatus(msg, { progress = null, alt = null } = {}) {
    $('v-status').hidden = !msg;
    $('v-msg').textContent = msg || '';
    $('v-bar').hidden = progress == null;
    if (progress != null) $('v-prog').style.width = Math.round(progress * 100) + '%';
    $('v-alt').hidden = !alt;
    if (alt) $('v-alt').replaceChildren(...alt);
  }

  function showViewer(slug) {
    const token = ++viewerToken;
    const c = ALL.find(x => x.slug === slug);
    document.body.classList.add('viewing');
    $('grid-view').hidden = true; $('viewer-view').hidden = false;
    window.scrollTo(0, 0);
    $('pages').replaceChildren();
    const all = h('a', { href: './', text: 'See all startups' });

    if (!c) {
      $('v-name').textContent = 'Startup not found'; $('v-desc').textContent = '';
      $('v-logo-box').hidden = true; $('v-site').hidden = true; $('v-dl').hidden = true;
      document.title = 'Not found | ' + (SITE.page_title || '');
      vStatus('This link doesn’t match any startup on the page.', { alt: [all] });
      return;
    }
    document.title = `${c.name} one-pager | ${SITE.page_title || ''}`.replace(/ \| $/, '');
    $('v-name').textContent = c.name;
    $('v-desc').textContent = c.exit ? [exitText(c.exit) + '.', c.description].join(' ').trim() : c.description;
    $('v-logo-box').hidden = !c.logo;
    if (c.logo) { $('v-logo').src = c.logo; $('v-logo').alt = c.name + ' logo'; }
    $('v-site').hidden = !c.url; if (c.url) $('v-site').href = c.url;
    $('v-dl').hidden = !c.pdf;
    if (c.pdf) { $('v-dl').href = c.pdf; $('v-dl').setAttribute('download', c.slug + '-one-pager.pdf'); }

    if (!c.pdf) {
      vStatus(`${c.name} doesn’t have a one-pager on this page yet.`, { alt: c.url ? [h('a', { href: c.url, target: '_blank', rel: 'noopener', text: 'Visit the website' })] : [all] });
      return;
    }
    renderPdf(c, token);
  }

  async function renderPdf(c, token) {
    const openRaw = h('a', { href: c.pdf, target: '_blank', rel: 'noopener', text: 'Open the PDF directly' });
    vStatus('Loading one-pager…', { progress: 0 });
    let doc, loaded = false;
    try {
      const lib = await loadPdfjs();
      lib.GlobalWorkerOptions.workerSrc = PDFJS_BASE + 'pdf.worker.min.js';
      const task = lib.getDocument({ url: c.pdf, isEvalSupported: false });
      task.onProgress = (p) => { if (!loaded && token === viewerToken && p.total) vStatus('Loading one-pager…', { progress: p.loaded / p.total }); };
      doc = await task.promise;
      loaded = true;
    } catch (e) {
      if (token === viewerToken) vStatus('The one-pager couldn’t be shown here.', { alt: [openRaw] });
      return;
    }
    if (token !== viewerToken) return;
    vStatus('');
    const lib = window.pdfjsLib;
    const holder = $('pages');
    const pages = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      if (token !== viewerToken) return;
      const box = h('div', { class: 'pg', 'aria-label': `Page ${i} of ${doc.numPages}`, role: 'img' });
      holder.append(box);
      pages.push({ page, box });
      await drawPage(page, box, lib);
      addLinks(page, box, lib).catch(() => {});
    }
    let lastW = holder.clientWidth, t;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        if (token !== viewerToken) { window.removeEventListener('resize', onResize); return; }
        const w = holder.clientWidth;
        if (Math.abs(w - lastW) / lastW < .12) return;
        lastW = w;
        for (const p of pages) { if (token !== viewerToken) return; await drawPage(p.page, p.box, lib); }
      }, 250);
    };
    window.addEventListener('resize', onResize);
  }

  async function drawPage(page, box, lib) {
    const base = page.getViewport({ scale: 1 });
    const cssW = Math.max(box.clientWidth || $('pages').clientWidth || 800, 300);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const vp = page.getViewport({ scale: (cssW / base.width) * dpr });
    const canvas = h('canvas', { width: Math.floor(vp.width), height: Math.floor(vp.height) });
    canvas.style.aspectRatio = `${base.width} / ${base.height}`;
    await page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport: vp }).promise;
    const old = box.querySelector('canvas');
    old ? old.replaceWith(canvas) : box.prepend(canvas);
  }

  // Make web links inside the PDF clickable (positions in %, so they survive resizing).
  async function addLinks(page, box, lib) {
    const base = page.getViewport({ scale: 1 });
    for (const a of await page.getAnnotations()) {
      const url = a.subtype === 'Link' && safeUrl(a.url || a.unsafeUrl);
      if (!url) continue;
      const [x1, y1, x2, y2] = lib.Util.normalizeRect(base.convertToViewportRectangle(a.rect));
      const link = h('a', { class: 'lnk', href: url, target: '_blank', rel: 'noopener', title: url, 'aria-label': url });
      Object.assign(link.style, { left: x1 / base.width * 100 + '%', top: y1 / base.height * 100 + '%', width: (x2 - x1) / base.width * 100 + '%', height: (y2 - y1) / base.height * 100 + '%' });
      box.append(link);
    }
  }

  function goBack(e) {
    if (e) e.preventDefault();
    if (history.state && history.state.app) history.back();
    else { gridScroll = 0; history.pushState(null, '', location.pathname); route(); }
  }

  /* ---------------- Routing ---------------- */
  function route() {
    const p = new URLSearchParams(location.search);
    const c = p.get('c');
    if (c) showViewer(slugify(c)); else showGrid(p);
  }

  $('back').addEventListener('click', goBack);
  $('reset').addEventListener('click', () => { state.q = ''; $('q').value = ''; setTheme('all'); });
  let qt;
  $('q').addEventListener('input', e => { clearTimeout(qt); qt = setTimeout(() => { state.q = e.target.value; renderGrid(); syncUrl(); }, 120); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('viewing')) goBack(); });
  window.addEventListener('popstate', route);
  load();
}
