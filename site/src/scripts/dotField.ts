/**
 * The app's generation picture (src/components/studio/dotField.ts in the Expo app), ported to canvas 2D:
 * a matrix of dots whose size and brightness follow slowly drifting soft blobs. `reveal` (0..1) opens the
 * brightest dots first, each growing past its cell with the picture under the canvas showing inside,
 * until nothing of the ground is left — the same maths as the app's shader, one dot at a time.
 */

const DOT_COLUMNS = 28;
const MIN_PITCH = 6;
const BLOBS = 5;
const RIM_CELLS = 4;
const DOT_MIN_RADIUS = 0.045;
const DOT_MAX_RADIUS = 0.235;
const DOT_MIN_ALPHA = 0.2;

interface DotGrid { pitch: number; columns: number; rows: number; originX: number; originY: number }

function dotGrid(width: number, height: number, across = DOT_COLUMNS): DotGrid {
  const pitch = Math.max(width / (across + 1), MIN_PITCH);
  const columns = Math.max(1, Math.floor(width / pitch + 1e-6) - 1);
  const rows = Math.max(1, Math.floor(height / pitch + 1e-6) - 1);
  return { pitch, columns, rows, originX: (width - columns * pitch) / 2, originY: (height - rows * pitch) / 2 };
}

/** Blobs at a moment: x, y (0..1 of the frame), radius (of the shorter side), weight — four numbers each. */
export function blobsAt(seconds: number, seed = 0): number[] {
  const out: number[] = [];
  for (let i = 0; i < BLOBS; i++) {
    const phase = seed * 0.37 + i * 2.399;
    out.push(
      0.5 + 0.34 * Math.sin(seconds / (9 + i * 2.3) + phase),
      0.5 + 0.36 * Math.cos(seconds / (11 + i * 1.7) + phase * 1.3),
      0.25 + 0.08 * Math.sin(seconds / (7 + i) + phase * 0.7),
      0.55 + 0.32 * Math.sin(seconds / (6 + i * 1.3) + phase * 2.1),
    );
  }
  return out;
}

const smooth = (from: number, to: number, value: number) => {
  const at = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return at * at * (3 - 2 * at);
};

type Rgb = [number, number, number];

function parseColor(css: string, fallback: Rgb): Rgb {
  const hex = css.trim().match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const rgb = css.match(/(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)[ ,]+(\d+(?:\.\d+)?)/);
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : fallback;
}

export interface DotPainter {
  /** Draws one frame. `cover` (0..1) fades the whole field in; `reveal` (0..1) opens it onto what lies under the canvas. */
  draw(seconds: number, reveal: number, cover?: number): void;
  clear(): void;
}

/**
 * A painter for this canvas; it follows the canvas's CSS size and the screen's pixel density on each frame.
 * `pitch` (CSS px) overrides the app's 28-dots-across matrix, for wide frames.
 */
export function dotPainter(canvas: HTMLCanvasElement, groundCss: string, opts: { dot?: string; seed?: number; pitch?: number } = {}): DotPainter {
  const { dot: dotCss = '#1A1B1D', seed = 7, pitch } = opts;
  const ctx = canvas.getContext('2d');
  const ground = parseColor(groundCss, [242, 242, 242]);
  const dot = parseColor(dotCss, [26, 27, 29]);
  const groundStyle = `rgb(${ground.join(',')})`;
  // «lit» = ground mixed towards the dot colour by the dot's alpha; 64 steps are plenty and keep strings cached.
  const lit: string[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = i / 64;
    lit.push(`rgb(${ground.map((g, k) => Math.round(g + (dot[k] - g) * a)).join(',')})`);
  }
  let width = 0;
  let height = 0;

  const fit = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w !== width || h !== height || canvas.width !== Math.round(w * dpr)) {
      width = w;
      height = h;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx?.setTransform(canvas.width / Math.max(w, 1), 0, 0, canvas.height / Math.max(h, 1), 0, 0);
  };

  return {
    clear() {
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    draw(seconds, reveal, cover = 1) {
      if (!ctx) return;
      fit();
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, width, height);
      if (width < 2 || height < 2) return;

      const fade = (1 - smooth(0.9, 1, reveal)) * cover;
      if (fade <= 0) return;
      const grid = dotGrid(width, height, pitch ? Math.max(1, Math.round(width / pitch) - 1) : DOT_COLUMNS);
      const blobs = blobsAt(seconds, seed);
      const side = Math.min(width, height);

      ctx.globalAlpha = fade;
      ctx.fillStyle = groundStyle;
      ctx.fillRect(0, 0, width, height);

      for (let row = 0; row < grid.rows; row++) {
        for (let column = 0; column < grid.columns; column++) {
          const corner = (column === 0 || column === grid.columns - 1) && (row === 0 || row === grid.rows - 1);
          if (corner) continue;
          const x = grid.originX + (column + 0.5) * grid.pitch;
          const y = grid.originY + (row + 0.5) * grid.pitch;
          let sum = 0;
          for (let i = 0; i < BLOBS; i++) {
            const dx = (x - blobs[i * 4] * width) / (blobs[i * 4 + 2] * side);
            const dy = (y - blobs[i * 4 + 1] * height) / (blobs[i * 4 + 2] * side);
            sum += blobs[i * 4 + 3] * Math.exp(-(dx * dx + dy * dy));
          }
          const edge = Math.min(column, row, grid.columns - 1 - column, grid.rows - 1 - row);
          const glow = smooth(0.1, 1.05, sum) * smooth(0, RIM_CELLS, edge);
          const radius = grid.pitch * (DOT_MIN_RADIUS + (DOT_MAX_RADIUS - DOT_MIN_RADIUS) * glow);
          const alpha = DOT_MIN_ALPHA + (1 - DOT_MIN_ALPHA) * Math.pow(glow, 0.6);

          const local = Math.min(1, Math.max(0, reveal * 1.6 - 0.6 * (1 - glow)));
          const grow = local * local * (3 - 2 * local);
          const opened = smooth(0, 0.3, local);
          const r = radius + (grid.pitch * 0.8 - radius) * grow;
          const keep = 1 - opened;

          if (opened > 0) {
            // Punch the ground out inside the dot so the picture shows through…
            ctx.globalCompositeOperation = 'destination-out';
            ctx.globalAlpha = 1;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalCompositeOperation = 'source-over';
          }
          // …and lay the dot itself over it, thinning as it opens.
          const a = fade * keep;
          if (a <= 0.002) continue;
          ctx.globalAlpha = a;
          ctx.fillStyle = lit[Math.round(alpha * 64)];
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
