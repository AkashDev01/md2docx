export type DragonPointerPoint = { x: number; y: number };

type Segment = { x: number; y: number; vx: number; vy: number };

export type DragonPointerRuntimeOptions = {
  /** When true, skip animation and clear the trail. */
  reducedMotion: () => boolean;
  /** Master switch for the overlay. */
  enabled: () => boolean;
  segmentCount?: number;
  stiffness?: number;
  damping?: number;
};

/**
 * Optional canvas overlay: spring-linked segments follow the pointer for a lightweight
 * "dragon tail" effect. Text deformation is handled separately in the preview pane.
 */
export function createDragonPointerRuntime(
  canvas: HTMLCanvasElement,
  options: DragonPointerRuntimeOptions
): {
  setPointer: (clientX: number, clientY: number) => void;
  start: () => void;
  stop: () => void;
  dispose: () => void;
} {
  const segmentCount = options.segmentCount ?? 24;
  const stiffness = options.stiffness ?? 0.18;
  const damping = options.damping ?? 0.86;
  const segments: Segment[] = Array.from({ length: segmentCount }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
  }));

  let target: DragonPointerPoint | null = null;
  let raf = 0;
  let running = false;
  let cssW = 1;
  let cssH = 1;

  const ctx = canvas.getContext('2d');

  const resize = (): void => {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const rect = canvas.getBoundingClientRect();
    cssW = Math.max(1, rect.width);
    cssH = Math.max(1, rect.height);
    canvas.width = Math.max(1, Math.floor(cssW * dpr));
    canvas.height = Math.max(1, Math.floor(cssH * dpr));
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  };

  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          resize();
        })
      : null;
  ro?.observe(canvas);

  const step = (): void => {
    if (!ctx || !running) {
      return;
    }
    if (options.reducedMotion() || !options.enabled()) {
      ctx.clearRect(0, 0, cssW, cssH);
      raf = requestAnimationFrame(step);
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const head = segments[0];
    if (target) {
      const ax = (target.x - rect.left - head.x) * stiffness;
      const ay = (target.y - rect.top - head.y) * stiffness;
      head.vx = (head.vx + ax) * damping;
      head.vy = (head.vy + ay) * damping;
      head.x += head.vx;
      head.y += head.vy;
    }

    for (let i = 1; i < segments.length; i += 1) {
      const prev = segments[i - 1]!;
      const cur = segments[i]!;
      const dx = prev.x - cur.x;
      const dy = prev.y - cur.y;
      cur.x += dx * 0.35;
      cur.y += dy * 0.35;
    }

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < segments.length - 1; i += 1) {
      const a = segments[i]!;
      const b = segments[i + 1]!;
      const alpha = 1 - i / segments.length;
      ctx.strokeStyle = `rgba(80,120,200,${0.15 + alpha * 0.45})`;
      ctx.lineWidth = 3 + alpha * 4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    raf = requestAnimationFrame(step);
  };

  return {
    setPointer(clientX: number, clientY: number): void {
      target = { x: clientX, y: clientY };
    },
    start(): void {
      if (running) {
        return;
      }
      running = true;
      resize();
      raf = requestAnimationFrame(step);
    },
    stop(): void {
      running = false;
      cancelAnimationFrame(raf);
      ctx?.clearRect(0, 0, cssW, cssH);
    },
    dispose(): void {
      ro?.disconnect();
      this.stop();
    },
  };
}

const MAX_SHIFT_PX = 6;

/**
 * Subtle DOM shift for preview lines based on pointer proximity (optional Dragon mode).
 */
export function applyDragonLineInfluence(
  lineElements: readonly HTMLElement[],
  pointerClient: DragonPointerPoint | null,
  enabled: boolean,
  reducedMotion: boolean
): void {
  if (!pointerClient || !enabled || reducedMotion) {
    for (const el of lineElements) {
      el.style.transform = '';
    }
    return;
  }
  for (const el of lineElements) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = pointerClient.x - cx;
    const dy = pointerClient.y - cy;
    const dist = Math.hypot(dx, dy) + 48;
    const pull = Math.min(1, 420 / dist);
    const sx = (dx / dist) * MAX_SHIFT_PX * pull;
    const sy = (dy / dist) * MAX_SHIFT_PX * pull;
    el.style.transform = `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px)`;
  }
}
