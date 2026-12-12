import React, { useState, useEffect, useRef } from 'react';
import {
  isPureTouchDevice,
  prefersReducedMotion,
  subscribePureTouchDevice,
  subscribeReducedMotion,
} from '../utils/touchDevice';
import {
  PIXEL_ENGINE_FRAME_INTERVAL_MS,
  PIXEL_ENGINE_MAX_DPR,
  createPixelFieldState,
  stepPixelFieldState,
  computePixelFieldFrame,
  getPixelPalette,
  formatRgba,
  PixelFieldState,
} from '../utils/pixelFieldEngine';

interface TrailTile {
  cellIndex: number;
  timestamp: number;
  colorIndex: number;
}

const BRAND_GLOW_COLORS = [
  { bg: 'rgba(26, 115, 232, 0.24)', border: 'rgba(26, 115, 232, 0.55)' }, // Google Blue
  { bg: 'rgba(16, 163, 127, 0.22)', border: 'rgba(16, 163, 127, 0.50)' }, // OpenAI Emerald
  { bg: 'rgba(139, 92, 246, 0.22)', border: 'rgba(139, 92, 246, 0.50)' }, // Gemini Violet
  { bg: 'rgba(217, 119, 87, 0.22)', border: 'rgba(217, 119, 87, 0.50)' }, // Claude Terracotta
];

export const HERO_GRID_COLS = 16;
export const HERO_GRID_ROWS = 16;
export const HERO_TOTAL_TILES = HERO_GRID_COLS * HERO_GRID_ROWS;

/**
 * Full-page bottom fade-out gradient mask:
 * Fully visible (100% black mask) from top through 85% of `<main>`,
 * smoothly fading to transparent (100%) over the bottom 15% before hitting the footer.
 */
export const FULL_PAGE_GRID_MASK_IMAGE =
  'linear-gradient(to bottom, black 85%, transparent 100%)';

export interface FloatingAiLogoMeta {
  id: 'chatgpt' | 'claude' | 'grok' | 'gemini' | 'copilot' | 'deepseek';
  brandName: string;
  side: 'left' | 'right';
  animationDuration: string;
  animationDelay: string;
  positionClasses: string;
}

/**
 * 6 Recognizable Floating AI Brand Logos:
 * - 3 placed on the left margin (`chatgpt`, `claude`, `grok`)
 * - 3 placed on the right margin (`gemini`, `copilot`, `deepseek`)
 * - Each logo has a unique `animationDuration` and `animationDelay` for organic, asynchronous motion.
 */
export const FLOATING_AI_LOGOS_META: FloatingAiLogoMeta[] = [
  {
    id: 'chatgpt',
    brandName: 'ChatGPT (OpenAI)',
    side: 'left',
    animationDuration: '4.2s',
    animationDelay: '0s',
    positionClasses: 'top-12 left-6 xl:left-14',
  },
  {
    id: 'claude',
    brandName: 'Claude (Anthropic)',
    side: 'left',
    animationDuration: '5.6s',
    animationDelay: '-1.8s',
    positionClasses: 'top-48 left-12 xl:left-22',
  },
  {
    id: 'grok',
    brandName: 'Grok (xAI)',
    side: 'left',
    animationDuration: '6.8s',
    animationDelay: '-3.4s',
    positionClasses: 'top-84 left-7 xl:left-16',
  },
  {
    id: 'gemini',
    brandName: 'Gemini (Google)',
    side: 'right',
    animationDuration: '4.8s',
    animationDelay: '-0.9s',
    positionClasses: 'top-14 right-6 xl:right-14',
  },
  {
    id: 'copilot',
    brandName: 'Microsoft Copilot',
    side: 'right',
    animationDuration: '6.1s',
    animationDelay: '-2.6s',
    positionClasses: 'top-50 right-12 xl:right-22',
  },
  {
    id: 'deepseek',
    brandName: 'DeepSeek AI',
    side: 'right',
    animationDuration: '7.3s',
    animationDelay: '-4.1s',
    positionClasses: 'top-86 right-7 xl:right-16',
  },
];

/**
 * Pure coordinate-to-grid-cell mapper.
 * Because the grid container explicitly sets `dir="ltr"`, column 0 is ALWAYS on the physical left edge (`rectLeft`)
 * and column `cols - 1` is ALWAYS on the physical right edge (`rectLeft + rectWidth`), preventing RTL inversion.
 */
export function computeHoveredGridCell(params: {
  clientX: number;
  clientY: number;
  rectLeft: number;
  rectTop: number;
  rectWidth: number;
  rectHeight: number;
  cols?: number;
  rows?: number;
}): {
  col: number;
  row: number;
  cellIndex: number;
  relX: number;
  relY: number;
} | null {
  const cols = params.cols ?? HERO_GRID_COLS;
  const rows = params.rows ?? HERO_GRID_ROWS;

  if (
    params.rectWidth <= 0 ||
    params.rectHeight <= 0 ||
    params.clientX < params.rectLeft ||
    params.clientX > params.rectLeft + params.rectWidth ||
    params.clientY < params.rectTop ||
    params.clientY > params.rectTop + params.rectHeight
  ) {
    return null;
  }

  const relX = params.clientX - params.rectLeft;
  const relY = params.clientY - params.rectTop;

  const col = Math.min(
    cols - 1,
    Math.max(0, Math.floor((relX / params.rectWidth) * cols))
  );
  const row = Math.min(
    rows - 1,
    Math.max(0, Math.floor((relY / params.rectHeight) * rows))
  );

  return {
    col,
    row,
    cellIndex: row * cols + col,
    relX,
    relY,
  };
}

/**
 * Renders crisp, 100% transparent inline `<svg>` artwork for each of the 6 AI brands
 * (ChatGPT, Claude, Grok, Gemini, Copilot, DeepSeek) with zero white background boxes.
 */
const TransparentAiBrandSvg: React.FC<{
  id: FloatingAiLogoMeta['id'];
}> = ({ id }) => {
  switch (id) {
    case 'chatgpt':
      return (
        <svg
          viewBox="0 0 24 24"
          className="w-12 h-12 xl:w-14 xl:h-14 text-[#0F172A] dark:text-slate-100 drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
        </svg>
      );

    case 'claude':
      return (
        <svg
          viewBox="0 0 100 100"
          className="w-12 h-12 xl:w-14 xl:h-14 text-[#D97757] drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="51" cy="51" r="14.5" />
          <path
            d="M51 51 L30 7 M51 51 L58 6 M51 51 L82 15 M51 51 L95 42 M51 51 L95 59 M51 51 L86 81 M51 51 L73 90 M51 51 L47 95 M51 51 L25 90 M51 51 L13 74 M51 51 L5 49 M51 51 L11 22"
            stroke="currentColor"
            strokeWidth="8.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'grok':
      return (
        <svg
          viewBox="0 0 100 100"
          className="w-12 h-12 xl:w-14 xl:h-14 text-[#0F172A] dark:text-slate-100 drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M33.5 67.5 C19.5 52.5 21.5 29.0 37.5 18.0 C48.0 10.8 61.5 11.8 71.2 19.2 L62.0 24.4 C54.8 19.8 45.2 20.4 38.4 26.2 C27.2 35.8 26.8 52.5 37.5 63.2 Z" />
          <path d="M6.0 94.0 L32.5 67.5 C29.5 63.5 26.5 58.0 24.5 52.0 C24.5 59.5 27.5 65.5 33.5 67.5 L6.0 94.0 Z" />
          <path d="M94.5 5.5 L39.5 62.5 L70.2 38.8 C72.8 36.8 75.5 38.5 76.2 42.2 C79.5 57.5 69.5 72.8 54.0 75.2 C48.5 76.0 43.2 74.8 38.5 72.6 L29.5 77.6 C37.2 83.2 47.5 85.5 58.0 83.5 C77.8 79.8 90.2 60.2 85.2 40.5 C82.5 29.8 85.2 18.2 94.5 5.5 Z" />
          <polygon points="6,94 37,65 31,61" />
        </svg>
      );

    case 'gemini':
      return (
        <svg
          viewBox="0 0 100 100"
          className="w-12 h-12 xl:w-14 xl:h-14 drop-shadow-xs"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="geminiFloatingSparkleGrad"
              x1="12"
              y1="82"
              x2="88"
              y2="18"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#0075FF" />
              <stop offset="52%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#A78BFA" />
            </linearGradient>
          </defs>
          <path
            d="M50 2 C50 31.5 68.5 50 98 50 C68.5 50 50 68.5 50 98 C50 68.5 31.5 50 2 50 C31.5 50 50 31.5 50 2 Z"
            fill="url(#geminiFloatingSparkleGrad)"
          />
        </svg>
      );

    case 'copilot':
      return (
        <svg
          viewBox="0 0 100 100"
          className="w-12 h-12 xl:w-14 xl:h-14 drop-shadow-xs"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="copilotLeftRibbon"
              x1="18"
              y1="18"
              x2="42"
              y2="66"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#00B4FF" />
              <stop offset="48%" stopColor="#1FA463" />
              <stop offset="100%" stopColor="#FACC15" />
            </linearGradient>
            <linearGradient
              id="copilotTopFold"
              x1="44"
              y1="18"
              x2="68"
              y2="40"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#0047AB" />
              <stop offset="100%" stopColor="#0096FF" />
            </linearGradient>
            <linearGradient
              id="copilotBottomFold"
              x1="28"
              y1="62"
              x2="52"
              y2="82"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
            <linearGradient
              id="copilotRightRibbon"
              x1="76"
              y1="34"
              x2="52"
              y2="82"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#9333EA" />
              <stop offset="48%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#FDBA74" />
            </linearGradient>
          </defs>
          <path
            d="M46 18 H57 C63 18 66 23 68 30 C69.5 34.5 72 36 77 36 H52 C47 36 44 39 42 44 L46 18 Z"
            fill="url(#copilotTopFold)"
          />
          <path
            d="M24 64 H48 C52 64 55 61 57 56 L51 82 H40 C34 82 31 77 29 70 C27.5 65.5 26 64 24 64 Z"
            fill="url(#copilotBottomFold)"
          />
          <path
            d="M34 18 H56 C51 18 48 22 46 28 L38 56 C36.5 61 33 64 27 64 H23 C16 64 12 58 14 50 L21 27 C23 21 28 18 34 18 Z"
            fill="url(#copilotLeftRibbon)"
          />
          <path
            d="M64 36 H75 C82 36 86 42 84 50 L77 73 C75 79 70 82 64 82 H42 C47 82 50 78 52 72 L60 44 C61.5 39 62 36 64 36 Z"
            fill="url(#copilotRightRibbon)"
          />
        </svg>
      );

    case 'deepseek':
      return (
        <svg
          viewBox="0 0 100 100"
          className="w-12 h-12 xl:w-14 xl:h-14 text-[#4D6BFE] drop-shadow-xs"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M89.5 27.5 C86.5 29.8 81.8 30.2 78.2 33.8 C75.2 29.5 71.2 28.5 68.5 23.0 C67.5 21.0 65.5 23.5 65.0 27.8 C64.2 34.5 67.5 39.2 72.2 42.2 L70.2 46.8 C65.8 46.0 60.5 40.2 53.8 34.5 C50.5 31.8 51.8 27.8 54.8 25.5 C51.2 23.8 46.2 25.5 41.8 27.5 C26.5 25.8 13.8 35.8 12.2 51.2 C10.8 66.5 21.2 79.8 37.5 81.5 C46.8 82.5 55.2 79.5 61.2 75.2 C66.2 76.8 73.2 77.2 74.8 75.2 C76.2 73.2 72.8 70.5 67.8 69.2 C74.5 63.0 78.8 54.2 78.8 44.2 C84.5 43.8 89.8 39.8 91.5 33.0 C92.2 29.5 91.2 26.2 89.5 27.5 Z M39.5 71.5 C38.2 69.2 37.5 66.5 39.2 66.2 C43.5 66.8 49.5 73.8 58.2 74.5 C51.2 78.5 41.2 78.8 32.5 74.5 C22.5 69.5 16.8 57.5 18.2 45.8 C28.2 44.5 38.2 51.5 45.5 61.5 C49.5 67.2 53.8 72.2 58.2 74.5 C50.5 75.8 43.2 74.2 39.5 71.5 Z M60.2 57.8 C57.2 56.5 57.8 52.8 57.2 50.8 C56.5 48.8 53.5 49.2 53.5 47.2 C53.8 44.8 57.8 45.8 60.5 48.5 C63.2 51.2 65.8 55.8 64.5 57.5 C63.2 58.8 61.8 58.5 60.2 57.8 Z M54.5 52.2 A1.8 1.8 0 1 1 54.5 48.6 A1.8 1.8 0 1 1 54.5 52.2 Z" />
        </svg>
      );
  }
};

export const InteractiveHeroBackground: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchCanvasRef = useRef<HTMLCanvasElement>(null);

  const [isPureTouch, setIsPureTouch] = useState<boolean>(() =>
    isPureTouchDevice()
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    prefersReducedMotion()
  );

  const [gridCols, setGridCols] = useState<number>(HERO_GRID_COLS);
  const [gridRows, setGridRows] = useState<number>(HERO_GRID_ROWS);
  const [activeTile, setActiveTile] = useState<number | null>(null);
  const [cursorCoords, setCursorCoords] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [trailTiles, setTrailTiles] = useState<TrailTile[]>([]);

  // Subscribe cleanly to pure touch & reduced-motion media queries
  useEffect(() => {
    setIsPureTouch(isPureTouchDevice());
    setReducedMotion(prefersReducedMotion());

    const unsubTouch = subscribePureTouchDevice((next) => {
      setIsPureTouch(next);
      if (next) {
        setActiveTile(null);
        setCursorCoords(null);
        setTrailTiles([]);
      }
    });
    const unsubMotion = subscribeReducedMotion((next) => {
      setReducedMotion(next);
    });

    return () => {
      unsubTouch();
      unsubMotion();
    };
  }, []);

  // Dynamically size grid rows (and mobile-proportional columns on pure touch)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateDimensions = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextCols = isPureTouch
          ? rect.width < 520
            ? 8
            : rect.width < 900
            ? 12
            : HERO_GRID_COLS
          : HERO_GRID_COLS;
        const cellSize = isPureTouch ? Math.max(44, rect.width / nextCols) : 78;
        const computedRows = Math.max(
          10,
          Math.min(36, Math.ceil(rect.height / cellSize))
        );
        setGridCols(nextCols);
        setGridRows(computedRows);
      }
    };

    updateDimensions();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateDimensions());
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [isPureTouch]);

  // Desktop / Laptop / Touchscreen-Laptop ONLY: Mouse-driven hover grid & trail
  useEffect(() => {
    if (isPureTouch) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();

      const hit = computeHoveredGridCell({
        clientX: e.clientX,
        clientY: e.clientY,
        rectLeft: rect.left,
        rectTop: rect.top,
        rectWidth: rect.width,
        rectHeight: rect.height,
        cols: HERO_GRID_COLS,
        rows: gridRows,
      });

      if (!hit) {
        setActiveTile(null);
        setCursorCoords(null);
        return;
      }

      setActiveTile(hit.cellIndex);
      setCursorCoords({ x: hit.relX, y: hit.relY });

      const now = Date.now();
      setTrailTiles((prev) => {
        const filtered = prev.filter(
          (item) => now - item.timestamp < 850 && item.cellIndex !== hit.cellIndex
        );
        return [
          {
            cellIndex: hit.cellIndex,
            timestamp: now,
            colorIndex: hit.cellIndex % BRAND_GLOW_COLORS.length,
          },
          ...filtered.slice(0, 14),
        ];
      });
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [gridRows, isPureTouch]);

  // Desktop / Laptop trail decay timer
  useEffect(() => {
    if (isPureTouch || trailTiles.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setTrailTiles((prev) =>
        prev.filter((item) => now - item.timestamp < 850)
      );
    }, 160);
    return () => clearInterval(timer);
  }, [isPureTouch, trailTiles.length]);

  // Strictly Phones & Tablets ONLY: Autonomous Generative Pixel Canvas Loop
  useEffect(() => {
    if (!isPureTouch || reducedMotion) return;

    const canvas = touchCanvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId: number | null = null;
    let isRunning = false;
    let lastFrameTime = 0;
    let width = 0;
    let height = 0;
    let isDark =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark');

    let fieldState: PixelFieldState = createPixelFieldState(gridCols, gridRows);

    const syncCanvasSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(
        typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
        PIXEL_ENGINE_MAX_DPR
      );
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    syncCanvasSize();

    const drawFrame = () => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);

      const palette = getPixelPalette(isDark);
      const cellW = width / fieldState.cols;
      const cellH = height / fieldState.rows;

      // Soft ambient aura around drifting virtual attractors
      for (const attr of fieldState.attractors) {
        const cx = attr.x * cellW;
        const cy = attr.y * cellH;
        const radiusPx = Math.max(cellW, cellH) * attr.radius * 1.15;
        const color = palette[attr.colorIndex % palette.length];
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radiusPx);
        grad.addColorStop(0, formatRgba(color.rgb, color.auraAlphaMax));
        grad.addColorStop(1, formatRgba(color.rgb, 0));
        ctx.fillStyle = grad;
        ctx.fillRect(
          cx - radiusPx,
          cy - radiusPx,
          radiusPx * 2,
          radiusPx * 2
        );
      }

      const { cells, links } = computePixelFieldFrame(fieldState);

      // Glowing pixel cells aligned snugly inside grid squares
      for (const cell of cells) {
        const color = palette[cell.colorIndex % palette.length];
        const x = cell.col * cellW + 1;
        const y = cell.row * cellH + 1;
        const w = Math.max(2, cellW - 2);
        const h = Math.max(2, cellH - 2);

        ctx.fillStyle = formatRgba(
          color.rgb,
          cell.intensity * color.fillAlphaMax
        );
        ctx.fillRect(x, y, w, h);

        if (cell.intensity > 0.22) {
          ctx.strokeStyle = formatRgba(
            color.rgb,
            cell.intensity * color.borderAlphaMax
          );
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, h - 1));
        }
      }

      // Faint constellation trails connecting active wandering cluster nodes
      ctx.lineWidth = 1;
      for (const link of links) {
        const color = palette[link.colorIndex % palette.length];
        ctx.strokeStyle = formatRgba(
          color.rgb,
          link.intensity * color.borderAlphaMax * 0.65
        );
        ctx.beginPath();
        ctx.moveTo((link.fromCol + 0.5) * cellW, (link.fromRow + 0.5) * cellH);
        ctx.lineTo((link.toCol + 0.5) * cellW, (link.toRow + 0.5) * cellH);
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      if (!isRunning) return;

      if (lastFrameTime === 0) {
        lastFrameTime = now;
        drawFrame();
      } else {
        const elapsedMs = now - lastFrameTime;
        if (elapsedMs >= PIXEL_ENGINE_FRAME_INTERVAL_MS) {
          lastFrameTime = now;
          stepPixelFieldState(fieldState, elapsedMs / 1000);
          drawFrame();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (isRunning || document.hidden) return;
      isRunning = true;
      lastFrameTime = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      isRunning = false;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const themeObserver = new MutationObserver(() => {
      isDark = document.documentElement.classList.contains('dark');
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => syncCanvasSize())
        : null;
    resizeObserver?.observe(container);

    document.addEventListener('visibilitychange', handleVisibilityChange);
    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      themeObserver.disconnect();
      resizeObserver?.disconnect();
      ctx.clearRect(0, 0, width, height);
    };
  }, [isPureTouch, reducedMotion, gridCols, gridRows]);

  const trailMap = new Map<number, TrailTile>();
  if (!isPureTouch) {
    trailTiles.forEach((t) => trailMap.set(t.cellIndex, t));
  }

  const totalTiles = gridCols * gridRows;

  return (
    <div
      ref={containerRef}
      dir="ltr"
      data-testid="interactive-hero-background"
      data-interaction-mode={isPureTouch ? 'autonomous-touch' : 'mouse-hover'}
      data-reduced-motion={reducedMotion ? 'true' : 'false'}
      aria-hidden="true"
      style={{
        zIndex: -1,
        maskImage: FULL_PAGE_GRID_MASK_IMAGE,
        WebkitMaskImage: FULL_PAGE_GRID_MASK_IMAGE,
      }}
      className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none"
    >
      {/* Desktop / Laptop / Touchscreen-Laptop ONLY: Radial cursor spotlight */}
      {!isPureTouch && cursorCoords && (
        <div
          data-testid="hero-cursor-spotlight"
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(240px circle at ${cursorCoords.x}px ${cursorCoords.y}px, rgba(26, 115, 232, 0.14), transparent 78%)`,
          }}
        />
      )}

      {/* Strictly Phones & Tablets ONLY: 30fps Battery-Safe Autonomous Generative Pixel Canvas */}
      {isPureTouch && !reducedMotion && (
        <canvas
          ref={touchCanvasRef}
          data-testid="touch-autonomous-pixel-canvas"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      )}

      {/* 1. Full-Page Subtle Pixel Grid Lines (Mouse-Interactive on Desktop/Laptop, Ambient Frame on Touch) */}
      <div
        dir="ltr"
        data-testid="interactive-hero-grid"
        className="w-full h-full grid opacity-85"
        style={{
          direction: 'ltr',
          gridTemplateColumns: `repeat(${gridCols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${gridRows}, minmax(0, 1fr))`,
          maskImage: FULL_PAGE_GRID_MASK_IMAGE,
          WebkitMaskImage: FULL_PAGE_GRID_MASK_IMAGE,
        }}
      >
        {Array.from({ length: totalTiles }).map((_, idx) => {
          const isCurrent = !isPureTouch && activeTile === idx;
          const trail = !isPureTouch ? trailMap.get(idx) : undefined;
          const isHighlighted = isCurrent || Boolean(trail);
          const colorSpec =
            BRAND_GLOW_COLORS[
              (trail?.colorIndex ?? idx) % BRAND_GLOW_COLORS.length
            ];

          return (
            <div
              key={idx}
              data-grid-index={idx}
              data-grid-active={isCurrent ? 'true' : 'false'}
              className="border border-slate-300/35 dark:border-slate-700/35 transition-colors duration-300 ease-out"
              style={
                isHighlighted
                  ? {
                      backgroundColor: colorSpec.bg,
                      borderColor: colorSpec.border,
                      boxShadow: isCurrent
                        ? `0 0 24px ${colorSpec.bg}`
                        : 'none',
                    }
                  : undefined
              }
            />
          );
        })}
      </div>

      {/* 2. 6 Transparent Floating AI Brand Logos (3 Left Margin + 3 Right Margin, Desktop >= lg) */}
      {FLOATING_AI_LOGOS_META.map((logo) => (
        <div
          key={logo.id}
          data-testid={`floating-ai-logo-${logo.id}`}
          data-logo-side={logo.side}
          title={logo.brandName}
          style={{
            zIndex: 0,
            animationDuration: logo.animationDuration,
            animationDelay: logo.animationDelay,
          }}
          className={`hidden lg:flex items-center justify-center absolute ${logo.positionClasses} animate-ai-float opacity-40 dark:opacity-45 bg-transparent pointer-events-none select-none`}
        >
          <TransparentAiBrandSvg id={logo.id} />
        </div>
      ))}
    </div>
  );
};
