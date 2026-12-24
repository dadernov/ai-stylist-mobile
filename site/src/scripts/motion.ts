/**
 * The site's one script: reveals, the header, the dock, the menu, the before/after, the timer and, for
 * a mouse only, the cursor, the magnets, the tilt and the light that follows. Everything moves by
 * transform and opacity; the pointer-driven things are real springs integrated per frame; nothing is
 * bound to the page's scroll position (the dots under the row of app screens read that row's own
 * scroll) and nothing takes the scroll over. Without this script the page is complete and static (global.css styles html.motion only once the inline head script allows motion).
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

/** Wrap every word of the element's text in .w (keeps &nbsp;-joined words together, keeps markup). */
function splitWords(el: HTMLElement) {
  let i = 0;
  const walk = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === 3) {
        const parts = (child.textContent ?? '').split(/([ \t\n\r]+)/);
        const frag = document.createDocumentFragment();
        for (const part of parts) {
          if (!part) continue;
          if (/^[ \t\n\r]+$/.test(part)) { frag.append(' '); continue; }
          const w = document.createElement('span');
          w.className = 'w';
          w.style.setProperty('--wi', String(Math.min(i++, 48)));
          w.textContent = part;
          frag.append(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && !(child as Element).matches('.sr-only')) {
        walk(child);
      }
    }
  };
  walk(el);
  el.classList.add('split');
}

function reveals() {
  const sel = '[data-rv], [data-rv-lines], [data-rv-words], [data-rv-mask], [data-rv-stagger]';
  const els = $$(sel);
  for (const el of els) {
    if (el.hasAttribute('data-rv-words')) splitWords(el);
    if (el.hasAttribute('data-rv-stagger')) Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--si', String(i)));
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io.unobserve(el);
        el.classList.add('in');
        if (el.hasAttribute('data-rv-lines')) {
          const n = el.querySelectorAll('.ln').length;
          const d = parseFloat(getComputedStyle(el).getPropertyValue('--d')) || 0;
          window.setTimeout(() => el.classList.add('done'), 1300 + d + n * 85);
        }
        el.dispatchEvent(new CustomEvent('reveal'));
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
  );
  for (const el of els) io.observe(el);
}

/* ------------------------------------------------------------------ the header and the dock */

function header() {
  const head = document.querySelector<HTMLElement>('[data-header]');
  if (!head) return;
  const surfaces = $$('main [data-light], main .show, main .studio, .site-footer').filter((el) => !el.closest('[data-header], [data-menu], [data-dock]'));
  const lightOf = (el: Element) => (el.getAttribute('data-light') ?? (el.classList.contains('studio') ? 'studio' : 'show')) as 'show' | 'studio';
  let ticking = false;
  const update = () => {
    ticking = false;
    head.classList.toggle('is-scrolled', window.scrollY > 8);
    if (html.classList.contains('menu-open')) { head.dataset.light = 'show'; return; }
    const y = head.offsetHeight / 2;
    let light: 'show' | 'studio' | null = null;
    // the innermost surface under the header's middle line wins
    for (const s of surfaces) {
      const r = s.getBoundingClientRect();
      if (r.top <= y && r.bottom > y) light = lightOf(s);
    }
    if (light && head.dataset.light !== light) head.dataset.light = light;
  };
  const onScroll = () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();
  (window as unknown as { __headerUpdate: () => void }).__headerUpdate = update;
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
    (window as unknown as { __headerUpdate?: () => void }).__headerUpdate?.();
  };
  const close = (focusBack = true) => {
    panel.classList.remove('open');
    html.classList.remove('menu-open');
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-label');
    document.body.style.overflow = '';
    closing = window.setTimeout(() => (panel.hidden = true), motion ? 420 : 0);
    if (focusBack) btn.focus({ preventScroll: true });
    (window as unknown as { __headerUpdate?: () => void }).__headerUpdate?.();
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
  window.matchMedia('(min-width: 1040px)').addEventListener('change', (m) => m.matches && panel.classList.contains('open') && close(false));
}

/* ------------------------------------------------------------------ the first screen's timer */

function timer() {
  const el = document.querySelector<HTMLElement>('[data-count-time]');
  if (!el || !motion) return;
  const end = 30;
  const pad = (n: number) => String(n).padStart(2, '0');
  const t0 = performance.now() + 350;
  el.textContent = '00:00:00';
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - t0) / 1500));
    el.textContent = `00:00:${pad(Math.round(end * (1 - Math.pow(1 - t, 3))))}`;
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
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

/* ------------------------------------------------------------------ the mouse: cursor, magnets, tilt, light */

function pointer() {
  if (!fine) return;
  const cur = document.querySelector<HTMLElement>('[data-cursor]');
  if (cur) {
    html.classList.add('has-cursor');
    const ring = cur.querySelector<HTMLElement>('.cursor-ring')!;
    const dot = cur.querySelector<HTMLElement>('.cursor-dot')!;
    const label = cur.querySelector<HTMLElement>('.cursor-label')!;
    const rx = new Spring(-100, 260, 30, 0.05), ry = new Spring(-100, 260, 30, 0.05);
    const dx = new Spring(-100, 1400, 75, 0.05), dy = new Spring(-100, 1400, 75, 0.05);
    const body: Body = (dt) => {
      const busy = [rx.step(dt), ry.step(dt), dx.step(dt), dy.step(dt)].some(Boolean);
      ring.style.transform = `translate3d(${rx.x}px,${ry.x}px,0)`;
      dot.style.transform = `translate3d(${dx.x}px,${dy.x}px,0)`;
      label.style.transform = `translate3d(${rx.x + 18}px,${ry.x - 5}px,0)`;
      return busy;
    };
    let first = true;
    let lastTarget: Element | null = null;
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (first) { rx.x = dx.x = e.clientX; ry.x = dy.x = e.clientY; first = false; }
      rx.target = dx.target = e.clientX;
      ry.target = dy.target = e.clientY;
      cur.classList.add('on');
      wake(body);
      const t = e.target as Element;
      if (t === lastTarget) return;
      lastTarget = t;
      const drag = t.closest<HTMLElement>('[data-cursor-label]');
      const link = t.closest('a, button, summary, label, [role="slider"], [role="tab"]');
      cur.classList.toggle('is-drag', !!drag);
      cur.classList.toggle('is-link', !drag && !!link);
      label.textContent = drag?.dataset.cursorLabel ?? '';
      const surf = t.closest('[data-light], .show, .studio');
      cur.dataset.light = surf ? (surf.getAttribute('data-light') ?? (surf.classList.contains('studio') ? 'studio' : 'show')) : 'show';
    }, { passive: true });
    document.addEventListener('pointerdown', () => cur.classList.add('is-down'));
    document.addEventListener('pointerup', () => cur.classList.remove('is-down'));
    document.documentElement.addEventListener('mouseleave', () => cur.classList.remove('on'));
    document.documentElement.addEventListener('mouseenter', () => cur.classList.add('on'));
  }

  // magnets: the button leans toward the pointer, its label a little further
  for (const el of $$('[data-magnetic]')) {
    const inner = el.querySelector<HTMLElement>('.btn-in');
    el.classList.add('mag');
    const x = new Spring(0, 200, 16, 0.02), y = new Spring(0, 200, 16, 0.02);
    const body: Body = (dt) => {
      const a = x.step(dt);
      const b = y.step(dt);
      el.style.transform = `translate3d(${x.x * 0.16}px,${y.x * 0.22}px,0)`;
      if (inner) inner.style.transform = `translate3d(${x.x * 0.08}px,${y.x * 0.1}px,0)`;
      return a || b;
    };
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      x.target = e.clientX - (r.left + r.width / 2);
      y.target = e.clientY - (r.top + r.height / 2);
      el.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      el.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
      wake(body);
    });
    el.addEventListener('pointerleave', () => {
      x.target = 0;
      y.target = 0;
      wake(body);
    });
  }

  // board cells: the cell lifts and leans toward the pointer (its inner layer, so the reveal keeps its own)
  for (const el of $$('[data-lift]')) {
    const inner = el.firstElementChild as HTMLElement | null;
    if (!inner) continue;
    const rx = new Spring(0, 220, 20, 0.002), ry = new Spring(0, 220, 20, 0.002), lift = new Spring(0, 260, 22, 0.01);
    const body: Body = (dt) => {
      const busy = [rx.step(dt), ry.step(dt), lift.step(dt)].some(Boolean);
      inner.style.transform = `perspective(700px) translate3d(0,${(-lift.x).toFixed(2)}px,0) rotateX(${rx.x.toFixed(3)}deg) rotateY(${ry.x.toFixed(3)}deg)`;
      return busy;
    };
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      ry.target = (((e.clientX - r.left) / r.width) * 2 - 1) * 7;
      rx.target = -(((e.clientY - r.top) / r.height) * 2 - 1) * 7;
      lift.target = 6;
      wake(body);
    });
    el.addEventListener('pointerleave', () => {
      rx.target = ry.target = lift.target = 0;
      wake(body);
    });
  }

  // zones: tilt (data-tilt="deg"), parallax by depth (data-depth="px") and the following light
  for (const zone of $$('[data-zone]')) {
    const tilts = $$('[data-tilt]', zone);
    const layers = $$('[data-depth]', zone);
    let light: HTMLElement | null = null;
    if (zone.hasAttribute('data-follow-light')) {
      light = document.createElement('span');
      light.className = 'follow-light';
      light.setAttribute('aria-hidden', 'true');
      zone.prepend(light);
    }
    const nx = new Spring(0, 60, 14, 0.001), ny = new Spring(0, 60, 14, 0.001);
    const lx = new Spring(0, 90, 18, 0.1), ly = new Spring(0, 90, 18, 0.1);
    const body: Body = (dt) => {
      const busy = [nx.step(dt), ny.step(dt), lx.step(dt), ly.step(dt)].some(Boolean);
      for (const t of tilts) {
        const deg = parseFloat(t.dataset.tilt || '4');
        t.style.transform = `perspective(1100px) rotateX(${(-ny.x * deg).toFixed(3)}deg) rotateY(${(nx.x * deg).toFixed(3)}deg)`;
      }
      for (const l of layers) {
        const d = parseFloat(l.dataset.depth || '8');
        l.style.transform = `translate3d(${(nx.x * d).toFixed(2)}px,${(ny.x * d).toFixed(2)}px,0)`;
      }
      if (light) light.style.transform = `translate3d(${lx.x}px,${ly.x}px,0)`;
      return busy;
    };
    let entered = false;
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = zone.getBoundingClientRect();
      nx.target = ((e.clientX - r.left) / r.width) * 2 - 1;
      ny.target = ((e.clientY - r.top) / r.height) * 2 - 1;
      lx.target = e.clientX - r.left;
      ly.target = e.clientY - r.top;
      if (!entered) { lx.x = lx.target; ly.x = ly.target; entered = true; }
      light?.classList.add('on');
      wake(body);
    });
    zone.addEventListener('pointerleave', () => {
      nx.target = 0;
      ny.target = 0;
      entered = false;
      light?.classList.remove('on');
      wake(body);
    });
  }
}

/* ------------------------------------------------------------------ go */

const start = () => {
  if (motion) reveals();
  header();
  dock();
  menu();
  timer();
  compare();
  rail();
  pointer();
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();

export {};
