/**
 * The site's one script: reveals, the header, the dock, the menu, the theme, the before/after, the row of app screens and,
 * for a mouse only, a light drift and tilt. Everything moves by transform and opacity; nothing is bound to the page's
 * scroll position. Without this script the page is complete and static (global.css styles html.motion only once the
 * inline head script allows motion).
 */

declare global {
  interface Window { __tl?: number }
}
window.__tl = 1;

const html = document.documentElement;
const motion = html.classList.contains('motion');
const fine = motion && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => Array.from(root.querySelectorAll<T>(sel) as NodeListOf<T>) as T[];

/* ------------------------------------------------------------------ springs and the frame loop */

/** A damped spring toward a target (semi-implicit Euler, per-frame dt). */
class Spring {
  x: number;
  v = 0;
  target: number;
  constructor(value = 0, public k = 170, public c = 24, public eps = 0.01) {
    this.x = value;
    this.target = value;
  }
  step(dt: number): boolean {
    const a = -this.k * (this.x - this.target) - this.c * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
    const busy = Math.abs(this.v) > this.eps || Math.abs(this.x - this.target) > this.eps;
    if (!busy) { this.x = this.target; this.v = 0; }
    return busy;
  }
}

type Body = (dt: number) => boolean;
const bodies = new Set<Body>();
let raf = 0;
let last = 0;
const frame = (now: number) => {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  for (const b of bodies) if (!b(dt)) bodies.delete(b);
  raf = bodies.size ? requestAnimationFrame(frame) : 0;
  if (!raf) last = 0;
};
const wake = (b: Body) => {
  bodies.add(b);
  if (!raf) raf = requestAnimationFrame(frame);
};

/* ------------------------------------------------------------------ reveals */

/** A block marked data-rv comes up once, when it first comes into view; data-rv="set": its children one after another. */
function reveals() {
  const els = $$('[data-rv]');
  for (const el of els) {
    if (el.dataset.rv === 'set') Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--si', String(i)));
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.classList.add('in');
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  for (const el of els) io.observe(el);
}

/* ------------------------------------------------------------------ the header, the dock, the menu, the theme */

/** The bar shows once the page has moved: a mark at the top of the page tells, no scroll listener. */
function header() {
  const head = document.querySelector<HTMLElement>('[data-header]');
  const top = document.querySelector('[data-top]');
  if (!head || !top) return;
  new IntersectionObserver(([e]) => head.classList.toggle('is-scrolled', !e.isIntersecting)).observe(top);
}

/** The dock waits below the screen while any of the page's own action rows is in view. */
function dock() {
  const marks = $$('[data-dock-hide]');
  if (!marks.length) { html.classList.add('dock-on'); return; }
  const seen = new Set<Element>();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
    html.classList.toggle('dock-on', seen.size === 0);
  });
  for (const m of marks) io.observe(m);
}

function menu() {
  const btn = document.querySelector<HTMLButtonElement>('[data-menu-btn]');
  const panel = document.querySelector<HTMLElement>('[data-menu]');
  if (!btn || !panel) return;
  let closing = 0;
  const open = () => {
    window.clearTimeout(closing);
    panel.hidden = false;
    html.classList.add('menu-open');
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', 'Закрыть меню');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add('open')));
    panel.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  };
  const close = (focusBack = true) => {
    panel.classList.remove('open');
    html.classList.remove('menu-open');
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-label');
    document.body.style.overflow = '';
    closing = window.setTimeout(() => (panel.hidden = true), motion ? 420 : 0);
    if (focusBack) btn.focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => (panel.classList.contains('open') ? close() : open()));
  panel.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) close(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panel.classList.contains('open')) close();
    // keep Tab inside the open menu and its button
    if (e.key === 'Tab' && panel.classList.contains('open')) {
      const items = [btn, ...$$<HTMLElement>('a, button', panel)];
      const i = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length;
      e.preventDefault();
      items[next].focus();
    }
  });
  window.matchMedia('(min-width: 1000px)').addEventListener('change', (m) => m.matches && panel.classList.contains('open') && close(false));
}

/** Light or dark: the system's until the switch is used, then the choice is kept on this device. */
function theme() {
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (html.dataset.theme ? html.dataset.theme === 'dark' : system.matches);
  const buttons = $$<HTMLButtonElement>('[data-theme-switch]');
  const say = () => {
    for (const b of buttons) b.setAttribute('aria-label', isDark() ? 'Включить светлую тему' : 'Включить тёмную тему');
    const color = getComputedStyle(html).getPropertyValue('--ground').trim();
    for (const m of $$('meta[name="theme-color"]')) m.setAttribute('content', color);
  };
  for (const b of buttons) {
    b.addEventListener('click', () => {
      html.dataset.theme = isDark() ? 'light' : 'dark';
      try { localStorage.setItem('theme', html.dataset.theme); } catch { /* private mode: the choice lasts for this page */ }
      say();
    });
  }
  system.addEventListener('change', say);
  say();
}

/* ------------------------------------------------------------------ before / after */

function compare() {
  for (const root of $$('[data-compare]')) {
    const frame = root.querySelector<HTMLElement>('.cmp-frame');
    const clip = root.querySelector<HTMLElement>('.cmp-clip');
    const inner = root.querySelector<HTMLElement>('.cmp-inner');
    const handle = root.querySelector<HTMLElement>('.cmp-handle');
    if (!frame || !clip || !inner || !handle) continue;
    root.classList.add('is-live');
    const s = new Spring(50, 140, 22, 0.02);
    const paint = () => {
      const p = s.x;
      clip.style.transform = `translate3d(${p}%,0,0)`;
      inner.style.transform = `translate3d(${-p}%,0,0)`;
      handle.style.transform = `translate3d(${(p / 100) * frame.clientWidth}px,0,0)`;
    };
    const set = (p: number, instant = false) => {
      s.target = Math.max(0, Math.min(100, p));
      const v = Math.round(s.target);
      handle.setAttribute('aria-valuenow', String(v));
      handle.setAttribute('aria-valuetext', `${v}% — граница между «До» и «После»`);
      if (instant || !motion) { s.x = s.target; s.v = 0; paint(); return; }
      wake((dt) => { const busy = s.step(dt); paint(); return busy; });
    };
    paint();
    const fromX = (x: number) => ((x - frame.getBoundingClientRect().left) / frame.clientWidth) * 100;
    let dragging = false;
    // a finger: the line must not jump to a thumb that is only scrolling the page past the frame. It waits
    // to see which way the finger goes: across (≥ 6 px, more than down) takes the line; down leaves the
    // page to the browser (touch-action: pan-y); a tap that does not move sets the line where it was.
    let finger = -1, fx = 0, fy = 0, decided = false;
    frame.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') {
        dragging = true;
        frame.setPointerCapture(e.pointerId);
        set(fromX(e.clientX));
        return;
      }
      finger = e.pointerId; fx = e.clientX; fy = e.clientY; decided = false; dragging = false;
    });
    frame.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') {
        if (dragging || fine) set(fromX(e.clientX));
        return;
      }
      if (e.pointerId !== finger) return;
      if (!decided) {
        const dx = Math.abs(e.clientX - fx), dy = Math.abs(e.clientY - fy);
        if (dx < 6 && dy < 6) return;
        decided = true;
        if (dx <= dy) return;
        dragging = true;
        frame.setPointerCapture(e.pointerId);
      }
      if (dragging) set(fromX(e.clientX));
    });
    const stop = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerId === finger && !decided && e.type === 'pointerup') set(fromX(e.clientX));
      dragging = false; finger = -1; decided = false;
    };
    frame.addEventListener('pointerup', stop);
    frame.addEventListener('pointercancel', stop);
    handle.addEventListener('keydown', (e) => {
      const now = s.target;
      const map: Record<string, number> = { ArrowLeft: now - 5, ArrowDown: now - 5, ArrowRight: now + 5, ArrowUp: now + 5, PageDown: now - 20, PageUp: now + 20, Home: 0, End: 100 };
      if (e.key in map) { e.preventDefault(); set(map[e.key]); }
    });
    window.addEventListener('resize', paint, { passive: true });
    // it rests in the middle; once, when it first comes into view, it nudges right and springs back
    set(50, true);
    if (motion) {
      let touched = false;
      frame.addEventListener('pointerdown', () => (touched = true), { once: true });
      const io = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        window.setTimeout(() => !touched && set(60), 420);
        window.setTimeout(() => !touched && set(50), 1000);
      }, { threshold: 0.5 });
      io.observe(frame);
    }
  }
}

/* ------------------------------------------------------------------ the row of app screens (phones, tablets) */

/** Three dots say which screen is in view (the rail's own scroll, read on a frame); a dot scrolls to its screen;
 *  the «Листай» hint goes once the row has moved. */
function rail() {
  for (const r of $$('[data-rail]')) {
    const slides = Array.from(r.firstElementChild?.children ?? []) as HTMLElement[];
    const foot = r.parentElement;
    const dots = foot ? $$<HTMLButtonElement>('[data-rail-to]', foot) : [];
    const hint = foot?.querySelector<HTMLElement>('[data-rail-hint]') ?? null;
    if (!slides.length || !dots.length) continue;
    let cur = 0;
    let ticking = false;
    const update = () => {
      ticking = false;
      const base = slides[0].offsetLeft;
      let best = 0, bd = Infinity;
      slides.forEach((sl, i) => {
        const d = Math.abs(sl.offsetLeft - base - r.scrollLeft);
        if (d < bd) { bd = d; best = i; }
      });
      if (best !== cur) {
        cur = best;
        dots.forEach((d, i) => { d.classList.toggle('on', i === cur); d.setAttribute('aria-pressed', String(i === cur)); });
      }
      if (r.scrollLeft > 24) hint?.classList.add('off');
    };
    r.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    dots.forEach((d, i) => d.addEventListener('click', () => r.scrollTo({ left: slides[i].offsetLeft - slides[0].offsetLeft, behavior: motion ? 'smooth' : 'auto' })));
  }
}

/* ------------------------------------------------------------------ the mouse: a light drift and tilt */

/** Inside a data-zone, data-depth="px" layers drift against the pointer and data-tilt="deg" ones lean to it. */
function pointer() {
  if (!fine) return;
  for (const zone of $$('[data-zone]')) {
    const tilts = $$('[data-tilt]', zone);
    const layers = $$('[data-depth]', zone);
    const nx = new Spring(0, 60, 14, 0.001), ny = new Spring(0, 60, 14, 0.001);
    const body: Body = (dt) => {
      const busy = [nx.step(dt), ny.step(dt)].some(Boolean);
      for (const t of tilts) {
        const deg = parseFloat(t.dataset.tilt || '4');
        t.style.transform = `perspective(1100px) rotateX(${(-ny.x * deg).toFixed(3)}deg) rotateY(${(nx.x * deg).toFixed(3)}deg)`;
      }
      for (const l of layers) {
        const d = parseFloat(l.dataset.depth || '8');
        l.style.transform = `translate3d(${(nx.x * d).toFixed(2)}px,${(ny.x * d).toFixed(2)}px,0)`;
      }
      return busy;
    };
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = zone.getBoundingClientRect();
      nx.target = ((e.clientX - r.left) / r.width) * 2 - 1;
      ny.target = ((e.clientY - r.top) / r.height) * 2 - 1;
      wake(body);
    });
    zone.addEventListener('pointerleave', () => { nx.target = ny.target = 0; wake(body); });
  }
}

/* ------------------------------------------------------------------ go */

const start = () => {
  if (motion) reveals();
  header();
  dock();
  menu();
  theme();
  compare();
  rail();
  pointer();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();

export {};
